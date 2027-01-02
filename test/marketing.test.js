import { randomUUID, randomBytes } from 'node:crypto'
import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { utc, wall } from '../frontend/src/marketing/time.ts'
import { attribution } from '../src/marketing/attribution.js'
import { env } from '../src/config/env.js'
import { User } from '../src/models/user.js'
import { RefreshSession } from '../src/models/refresh-session.js'
import { errorHandler } from '../src/middleware/error-handler.js'
import { marketingRouter } from '../src/marketing/router.js'
import { Account, Post, settings } from '../src/marketing/models.js'
import { Media, presets } from '../src/marketing/media.js'
import { generationInput, outputSchema, providers } from '../src/marketing/ai.js'
import { seal, unlock, validate } from '../src/marketing/meta.js'
import { deletePrivateFile } from '../src/storage/local-files.js'

const app = express().use(express.json()).use(marketingRouter).use(errorHandler)
const base = '/admin/marketing'
const content = {
  title: 'French',
  category: 'Vocabulary',
  language: 'French',
  level: 'A1',
  format: 'text',
  body: 'Bonjour',
  caption: 'Hello',
  hashtags: '',
  cta: '',
  link: '',
  slides: [],
  headline: '',
  graphicBody: '',
  consent: false,
  utm: false,
  media: [],
  targets: [],
}
const ai = {
  field: 'caption',
  topic: 'French',
  tone: 'Friendly',
  country: '',
  audience: 'Beginner',
  instructions: '',
  length: 'Short',
  count: 1,
  platforms: ['facebook'],
  tags: true,
  variants: false,
}
it('round-trips the institute zone and rejects nonexistent or repeated local times', () => {
  expect(utc('2040-01-10T14:45', 'Asia/Kolkata')).toBe('2040-01-10T09:15:00.000Z')
  expect(wall('2040-01-10T09:15:00Z', 'Asia/Kolkata')).toBe('2040-01-10T14:45')
  expect(() => utc('2040-03-11T02:30', 'America/New_York')).toThrow()
  expect(() => utc('2040-11-04T01:30', 'America/New_York')).toThrow()
})
it('requires a session on marketing routes', async () => {
  for (const path of ['', '/media/123', '/settings', '/accounts'])
    await request(app)
      .get(base + path)
      .expect(401)
  await request(app).post('/marketing/worker').expect(401)
})
it('rejects unrelated generated fields, invalid zones and text-only Instagram posts', () => {
  const schema = outputSchema(generationInput.parse(ai))
  expect(schema.parse({ caption: 'only' })).toEqual({ caption: 'only' })
  expect(() => schema.parse({ caption: 'only', title: 'oops' })).toThrow()
  expect(() => settings.parse({ timezone: 'invalid' })).toThrow()
  expect(() => validate(content, { enabled: true, health: 'connected', platform: 'instagram' }, [])).toThrow()
})
describe.runIf(process.env.TEST_MONGO_URI)('Marketing API with isolated Mongo and mocked external accounts', () => {
  let admin, student, teacher, fb
  const dbName = 'marketing_' + randomUUID()
  const auth = async (role) => {
    const user = new mongoose.Types.ObjectId(),
      jti = randomUUID()
    await User.collection.insertOne({
      _id: user,
      role,
      email: jti + '@example.test',
      firstName: 'Test',
      lastName: 'Author',
      status: 'active',
      tokenVersion: 0,
    })
    await RefreshSession.collection.insertOne({ user, jti, expiresAt: new Date(Date.now() + 300000) })
    return (
      'Bearer ' +
      jwt.sign({ sub: String(user), ver: 0, jti }, env.JWT_ACCESS_SECRET, {
        issuer: 'maboxfrench-api',
        audience: 'maboxfrench-client',
        expiresIn: 300,
      })
    )
  }
  beforeAll(async () => {
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName, serverSelectionTimeoutMS: 3000 })
    expect(mongoose.connection.name).toBe(dbName)
    admin = await auth('admin')
    student = await auth('student')
    teacher = await auth('teacher')
    for (const [k, v] of Object.entries({
      MARKETING_TOKEN_KEY: randomBytes(32).toString('base64'),
      META_APP_ID: 'test',
      META_APP_SECRET: 'fake',
      MARKETING_ORIGIN: 'https://example.test',
      MARKETING_PUBLISH_ENABLED: 'true',
      MARKETING_AI_ENABLED: 'true',
      GEMINI_API_KEY: 'mock',
    }))
      vi.stubEnv(k, v)
    fb = await Account.create({
      platform: 'facebook',
      name: 'Page',
      externalId: '123',
      token: seal('fake-secret', 'facebook123'),
      enabled: true,
      health: 'connected',
    })
    content.targets = [{ account: fb.id }]
  })
  afterAll(async () => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    if (mongoose.connection.name === dbName) {
      for (const m of await Media.find().select('+key')) await deletePrivateFile(m.key)
      await mongoose.connection.dropDatabase()
    }
    await mongoose.disconnect()
  })
  const call = async (method, path, body, status = 200) => {
    const r = await request(app)
      [method](base + path)
      .set('Authorization', admin)
      .send(body)
    expect(r.status, JSON.stringify(r.body?.error)).toBe(status)
    return r.body.data
  }
  const post = (value = content) => call('post', '/posts', { content: value })
  const act = (p, action, extra = {}, status = 200) =>
    call('post', '/posts/' + p._id + '/action', { version: p.__v, action, ...extra }, status)
  it('blocks students and teachers and never returns tokens', async () => {
    for (const user of [student, teacher])
      for (const path of ['/settings', '/media', '/posts', '/connect', '/graphics'])
        await request(app)
          .post(base + path)
          .set('Authorization', user)
          .send({})
          .expect(403)
    const data = await call('get', '')
    expect(data.accounts[0].token).toBeUndefined()
    expect(unlock(fb)).toBe('fake-secret')
  })
  it('binds one-time OAuth state to the admin and stores only encrypted Page credentials', async () => {
    const mock = vi.fn()
    for (const item of [
      { access_token: 'one-time' },
      { access_token: 'extended', expires_in: 3600 },
      {
        data: ['pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish'].map(
          (permission) => ({ permission, status: 'granted' })
        ),
      },
      {
        data: [
          {
            id: '5001',
            name: 'School',
            tasks: ['CREATE_CONTENT'],
            access_token: 'opaque-page-secret',
            instagram_business_account: { id: '5002', username: 'school' },
          },
        ],
      },
    ]) {
      mock.mockResolvedValueOnce(Response.json(item))
    }
    vi.stubGlobal('fetch', mock)
    try {
      const url = new URL(await call('post', '/connect', {}))
      expect(url.hostname).toBe('www.facebook.com')
      const payload = { state: url.searchParams.get('state'), code: 'fixture' }
      await request(app)
        .post(base + '/callback')
        .set('Authorization', await auth('admin'))
        .send(payload)
        .expect(403)
      expect(await call('post', '/callback', payload)).toBe(2)
      await call('post', '/callback', payload, 403)
      expect(mock).toHaveBeenCalledTimes(4)
      const account = await Account.findOne({ externalId: '5002' }).select('+token')
      expect(account.enabled).toBe(false)
      expect(account.token).not.toContain('opaque-page-secret')
      expect(unlock(account)).toBe('opaque-page-secret')
      expect(JSON.stringify(await call('get', ''))).not.toContain('opaque-page-secret')
      await call('post', '/accounts/' + account.id, { action: 'disconnect' })
      expect((await Account.findById(account.id).select('+token')).token).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('saves manually with AI disabled, schedules in UTC and cancels, prevents stale publication', async () => {
    const p = await post()
    const due = new Date(Date.now() + 60000).toISOString()
    const scheduled = await act(p, 'schedule', { times: { [fb.id]: due } })
    expect(scheduled.jobs[0].due).toBe(due)
    await act(p, 'publish', {}, 409)
    const canceled = await act(scheduled, 'cancel')
    expect(canceled.status).toBe('canceled')
    expect((await act(canceled, 'duplicate')).status).toBe('draft')
    const instant = await act(await post(), 'publish')
    expect(instant.jobs[0].state).toBe('queued')
  })
  it('isolates generation, blocks unapproved requests, invalidates approval and handles provider failure', async () => {
    const p = await post()
    await call('post', '/settings', { dailyLimit: 3 })
    const provider = vi
      .spyOn(providers, 'gemini')
      .mockResolvedValueOnce({ data: { caption: 'Salut' }, tokens: 10 })
      .mockRejectedValueOnce({ status: 429 })
    const generate = (p, status) => call('post', '/posts/' + p._id + '/generate', { ...ai, version: p.__v }, status)
    const g = await generate(p)
    expect(g.post.content).toEqual(content)
    expect(g.result.caption).toBe('Salut')
    await act(g.post, 'publish', {}, 409)
    const approved = await act(g.post, 'approve')
    const edited = await call('patch', '/posts/' + p._id, { version: approved.__v, content: { ...content, caption: 'Salut' } })
    expect(edited.approvedRevision).toBeUndefined()
    expect(edited.ai).toBe(true)
    await act(edited, 'publish', {}, 409)
    const rejected = await act(edited, 'reject')
    await act(rejected, 'publish', {}, 409)
    await generate(rejected, 429)
    expect((await Post.findById(p._id)).status).toBe('rejected')
    expect(provider).toHaveBeenCalledTimes(2)
  })
  it('counts tagged admissions only after success without retaining a visitor record', async () => {
    vi.stubEnv('MARKETING_ATTRIBUTION_ENABLED', 'true')
    const p = await act(await post({ ...content, utm: true }), 'publish')
    await Post.updateOne({ _id: p._id }, { 'jobs.0.state': 'published' })
    const ref = 'https://example.test/?utm_medium=social&utm_source=facebook&utm_campaign=' + p.jobs[0]._id
    const fixture = express()
      .use(attribution)
      .post('/admission-requests', (req, res) => res.sendStatus(req.query.fail ? 400 : 201))
    for (const [suffix, dnt] of [
      ['?fail=1', '0'],
      ['', '1'],
      ['', '0'],
    ]) {
      await request(fixture)
        .post('/admission-requests' + suffix)
        .set('Referer', ref)
        .set('DNT', dnt)
    }
    await vi.waitFor(async () => expect((await Post.findById(p._id)).jobs[0].inquiries).toBe(1))
  })
  it('previews a graphic, checks actual bytes, protects private media and rejects linked deletes', async () => {
    const input = { design: presets[0], size: '1080x1080', type: 'jpeg', headline: 'Bonjour', body: 'Hello', cta: '' }
    const r = await request(app)
      .post(base + '/graphics')
      .set('Authorization', admin)
      .send(input)
      .expect(200)
    const upload = (b) =>
      request(app)
        .post(base + '/media')
        .set('Authorization', admin)
        .attach('file', b, { filename: 'lesson.jpg', contentType: 'image/jpeg' })
    await upload(Buffer.from('not a jpeg')).expect(422)
    const m = (await upload(r.body).expect(200)).body.data
    expect(m.width).toBe(1080)
    expect(m.key).toBeUndefined()
    await request(app)
      .get(base + '/media/' + m._id)
      .set('Authorization', teacher)
      .expect(403)
    await request(app)
      .get(base + '/media/' + m._id)
      .set('Authorization', admin)
      .expect(200)
    await post({ ...content, format: 'image', media: [m._id] })
    await call('delete', '/media/' + m._id, {}, 409)
  })
})
