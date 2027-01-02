import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import express from 'express'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { errorHandler } from '../src/middleware/error-handler.js'
import { Account, Attempt, Metrics, Nonce, Post, Settings } from '../src/marketing/models.js'
import { Media } from '../src/marketing/media.js'
import { seal } from '../src/marketing/meta.js'
import { worker } from '../src/marketing/worker.js'

// Mongo and Express are real. Meta, tokens, origin, and worker credentials are test-only.
const route = '/api/v1/marketing/worker'
const app = express().post(route, worker).use(errorHandler)
const key = randomBytes(32).toString('hex')
const remote = vi.fn()
const owner = new mongoose.Types.ObjectId()
const dbName = 'marketing_worker_' + randomUUID()
const connect = () => mongoose.connect(process.env.TEST_MONGO_URI, { dbName, serverSelectionTimeoutMS: 5000 })
const reply = (data, status = 200) => remote.mockResolvedValueOnce(Response.json(data, { status }))
const message = (action, suffix = '', timestamp = Date.now()) => [action, timestamp, randomUUID()].join(':') + suffix
function signed(payload, secret = key) {
  return request(app)
    .post(route)
    .set('x-marketing-message', payload)
    .set('x-marketing-signature', createHmac('sha256', secret).update(payload).digest('hex'))
}
const run = (post, index = 0) => signed(message('execute', ':' + post.id + ':' + post.jobs[index].id))
const poll = async (platform = 'facebook') => (await signed(message(platform)).expect(200)).body.data

async function account(platform, externalId) {
  const token = seal('mock-' + externalId, platform + externalId)
  return Account.create({ owner, platform, externalId, enabled: true, health: 'connected', name: platform, token })
}
async function schedule({ due = new Date(Date.now() - 1000), instagram = false, ...options } = {}) {
  const page = await account('facebook', '1001')
  const targets = [{ account: page.id }]
  const jobs = [{ account: page.id, platform: page.platform, due, attempts: 0, state: 'queued' }]
  if (instagram) {
    const ig = await account('instagram', '1002')
    const file = await Media.create({ owner, mime: 'image/jpeg', width: 1080, height: 1080, bytes: 4000 })
    targets.push({ account: ig.id, format: 'image', caption: 'Révision', media: [file.id] })
    jobs.push({ account: ig.id, platform: ig.platform, due, attempts: 0, state: 'queued' })
  }
  return Post.create({
    owner,
    authorizedBy: owner,
    authorizedRevision: 1,
    status: 'scheduled',
    jobs,
    content: { title: 'Test', body: 'Bonjour', format: 'text', media: [], targets },
    ...options,
  })
}

describe.runIf(process.env.TEST_MONGO_URI)('Marketing worker with mocked Meta API', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', remote)
    vi.stubEnv('MARKETING_WORKER_SECRET', key)
    vi.stubEnv('MARKETING_TOKEN_KEY', randomBytes(32).toString('base64'))
    vi.stubEnv('MARKETING_ORIGIN', 'https://mock.invalid')
    vi.stubEnv('MARKETING_PUBLISH_ENABLED', 'true')
    await connect()
    await Promise.all([Post, Account, Attempt, Settings, Nonce, Media, Metrics].map((m) => m.init()))
  })
  beforeEach(async () => {
    expect(mongoose.connection.name).toBe(dbName)
    await Promise.all([Post, Account, Attempt, Settings, Nonce, Media, Metrics].map((m) => m.deleteMany({})))
    remote.mockReset().mockRejectedValue(new Error('Unexpected provider call'))
  })
  afterAll(async () => {
    try {
      if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase()
    } finally {
      await mongoose.disconnect()
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('rejects missing, invalid, stale and replayed credentials before dispatch', async () => {
    const payload = message('facebook')
    await request(app).post(route).expect(401)
    await signed(payload, 'different').expect(401)
    await signed(message('facebook', '', Date.now() - 120000)).expect(401)
    expect(await Nonce.countDocuments()).toBe(0)
    await signed(payload).expect(200)
    await signed(payload).expect(409)
    expect(await Nonce.countDocuments()).toBe(1)
    expect(remote).not.toHaveBeenCalled()
  })

  it('observes UTC deadlines, resumes overdue work after reconnect and rechecks approvals', async () => {
    const post = await schedule({ due: new Date(Date.now() + 3600000), ai: true, approvedRevision: 1 })
    expect(await poll()).toEqual({ authorized: false })
    await run(post).expect(409)
    post.jobs[0].due = new Date('2020-09-09T15:00:00+05:30')
    await post.save()
    await mongoose.disconnect()
    await connect()
    expect(await poll()).toMatchObject({ authorized: true, post: post.id, job: post.jobs[0].id, revision: 1 })
    await Post.updateOne({ _id: post.id }, { $unset: { approvedRevision: 1 } })
    await run(post).expect(409)
    await Post.updateOne({ _id: post.id }, { $set: { approvedRevision: 1, status: 'canceled' } })
    await run(post).expect(409)
    expect(await Attempt.countDocuments()).toBe(0)
    expect(remote).not.toHaveBeenCalled()
  })

  it('allows exactly one remote call when two schedulers race to execute a manual publication', async () => {
    const post = await schedule()
    reply({ id: 'p1' })
    const responses = await Promise.all([run(post), run(post)])
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409])
    await run(post).expect(409)
    expect(remote).toHaveBeenCalledTimes(1)
    const [url, init] = remote.mock.calls[0]
    expect(url).toMatch(/\/1001\/feed$/)
    expect(init.headers.Authorization).toBe('Bearer mock-1001')
    expect(init.body.get('message')).toBe('Bonjour')
    expect(await Attempt.countDocuments({ remoteId: 'p1' })).toBe(1)
    expect((await Post.findById(post.id)).status).toBe('published')
    expect(await poll()).toEqual({ authorized: false })
  })

  it('keeps a successful Facebook result when the Instagram access token expires', async () => {
    const post = await schedule({ instagram: true })
    reply({ id: 'page-result' })
    await run(post).expect(200)
    expect(await poll('instagram')).toMatchObject({ job: post.jobs[1].id })
    reply({ error: { code: 190 } }, 400)
    const ig = await run(post, 1).expect(200)
    expect(ig.body.data).toMatchObject({ state: 'failed', error: 'expired' })
    const current = await Post.findById(post.id)
    expect(current.status).toBe('partial')
    expect(current.jobs[0].remoteId).toBe('page-result')
    expect(await Account.findById(post.jobs[1].account)).toMatchObject({ enabled: false, health: 'expired' })
    await run(post).expect(409)
    expect(remote).toHaveBeenCalledTimes(2)
  })

  it('creates and checks an Instagram container, stores its result and uses platform-specific copy', async () => {
    const post = await schedule({ instagram: true })
    reply({ id: 'container-1' })
    reply({ status_code: 'FINISHED' })
    reply({ id: 'ig-result' })
    const result = await run(post, 1).expect(200)
    expect(result.body.data.remoteId).toBe('ig-result')
    const calls = remote.mock.calls
    expect(calls).toHaveLength(3)
    expect(calls[0][1].body.get('caption')).toBe('Bonjour\n\nRévision')
    expect(calls[0][1].body.get('image_url')).toMatch(/^https:\/\/mock\.invalid\/api\/v1\/marketing\/delivery\//)
    expect(calls[1][0]).toContain('container-1?fields=status_code')
    expect(calls[2][1].body.get('creation_id')).toBe('container-1')
    expect((await Post.findById(post.id)).jobs[1].container).toBe('container-1')
  })

  it('enforces bounded exponential backoff for explicit rate limits only', async () => {
    const post = await schedule()
    await Settings.create({ _id: 'main', values: { retries: 2 } })
    for (const delay of [120000, 240000]) {
      reply({ error: { code: 4 } }, 429)
      const start = Date.now()
      const result = await run(post).expect(200)
      expect(result.body.data).toMatchObject({ state: 'queued', error: 'limited' })
      expect((await Post.findById(post.id)).jobs[0].due.getTime()).toBeGreaterThanOrEqual(start + delay)
      expect(await poll()).toEqual({ authorized: false })
      await Post.updateOne({ _id: post.id }, { $set: { 'jobs.0.due': new Date(0) } })
    }
    reply({ error: { code: 4 } }, 429)
    await run(post).expect(200)
    expect((await Post.findById(post.id)).status).toBe('failed')
    expect(remote).toHaveBeenCalledTimes(3)
    expect(await Attempt.countDocuments()).toBe(3)
  })

  it('holds an ambiguous transport failure for reconciliation instead of retrying it', async () => {
    const post = await schedule()
    remote.mockRejectedValueOnce(new Error('Connection lost after submit'))
    const result = await run(post).expect(200)
    expect(result.body.data).toMatchObject({ state: 'failed', error: 'uncertain' })
    expect(await poll()).toEqual({ authorized: false })
    await run(post).expect(409)
    expect(remote).toHaveBeenCalledTimes(1)
  })

  it('recovers only durable remote IDs and flags other interrupted attempts as uncertain', async () => {
    const post = await schedule({ instagram: true, status: 'publishing' })
    for (const job of post.jobs) {
      Object.assign(job, { state: 'running', started: new Date(Date.now() - 7200000), run: randomUUID() })
    }
    await post.save()
    await Attempt.create({ post: post.id, run: post.jobs[0].run, state: 'published', remoteId: 'previous' })
    expect(await poll()).toEqual({ authorized: false })
    const current = await Post.findById(post.id)
    expect(current.status).toBe('partial')
    expect(current.jobs[0]).toMatchObject({ state: 'published', remoteId: 'previous' })
    expect(current.jobs[1]).toMatchObject({ state: 'failed', error: 'uncertain' })
    expect(remote).not.toHaveBeenCalled()
  })

  it('monitors accounts and distinguishes measured zero from missing analytics', async () => {
    const post = await schedule()
    reply({ id: 'post-metrics' })
    await run(post).expect(200)
    reply({ id: '1001', name: 'Test Page' })
    await signed(message('monitor')).expect(200)
    await signed(message('analytics')).expect(200)
    expect(await Metrics.countDocuments()).toBe(0)
    await Settings.updateOne({ _id: 'main' }, { $set: { values: { analytics: true } } }, { upsert: true })
    reply({ reactions: { summary: { total_count: 0 } }, comments: { summary: { total_count: 3 } } })
    await signed(message('analytics')).expect(200)
    const snapshot = await Metrics.findOne({ post: post.id })
    expect(snapshot.values).toEqual({ likes: 0, comments: 3 })
    expect(snapshot.values).not.toHaveProperty('shares')
    expect(remote).toHaveBeenCalledTimes(3)
  })
})
