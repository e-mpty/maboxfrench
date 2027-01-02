import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { Account, Attempt, Post, Nonce, Metrics, Settings, config, check, send, id } from './models.js'
import { Media, purgeUnusedMedia } from './media.js'
import { graph, unlock, verify, variant, validate, publish } from './meta.js'

export function status(jobs) {
  const has = (s) => jobs.some((j) => j.state === s)
  if (has('running')) return 'publishing'
  if (has('queued')) return 'scheduled'
  if (jobs.every((j) => j.state === 'published')) return 'published'
  if (has('published')) return 'partial'
  return has('failed') ? 'failed' : 'canceled'
}
export function authorized(p) {
  return Boolean(p.authorizedBy && p.authorizedRevision === p.revision && (!p.ai || p.approvedRevision === p.revision))
}
export async function destination(p, key) {
  const a = await Account.findById(key).select('+token')
  check(a?.token, 'Reconnect account')
  const v = variant(p.content, a, p.jobs.find((j) => String(j.account) === String(key))?.id)
  const media = await Media.find({ _id: { $in: v.media } })
  validate(
    v,
    a,
    v.media.map((k) => media.find((m) => m.id === k))
  )
  return { a, v }
}
export function signed(message, signature, secret) {
  if (!secret || secret.length < 32 || !/^[0-9a-f]{64}$/.test(signature)) return false
  return timingSafeEqual(createHmac('sha256', secret).update(message).digest(), Buffer.from(signature, 'hex'))
}
async function authenticate(req) {
  const msg = req.get('x-marketing-message') || ''
  check(signed(msg, req.get('x-marketing-signature') || '', process.env.MARKETING_WORKER_SECRET), 'Invalid signature', 401)
  const [action, stamp, nonce, post, job] = msg.split(':')
  check(
    /^\d{13}$/.test(stamp) && Math.abs(Date.now() - Number(stamp)) < 90000 && nonce && nonce.length < 100,
    'Expired request',
    401
  )
  await Nonce.create({ _id: 'worker:' + msg, expires: Date.now() + 300000 })
  return { action, post, job }
}
async function recover() {
  const stale = await Post.find({
    status: 'publishing',
    jobs: { $elemMatch: { state: 'running', started: { $lt: new Date(Date.now() - 3600000) } } },
  }).limit(20)
  for (const p of stale) {
    for (const j of p.jobs.filter((j) => j.state === 'running' && Date.now() - j.started > 3600000)) {
      const attempt = await Attempt.findOne({ run: j.run })
      if (attempt?.remoteId) {
        j.state = 'published'
        j.remoteId = attempt.remoteId
        j.published = attempt.updatedAt
      } else {
        j.state = 'failed'
        j.error = 'uncertain'
      }
    }
    p.status = status(p.jobs)
    await p.save()
  }
}
async function nextJob(platform) {
  const now = new Date()
  await Settings.updateOne({ _id: 'main' }, { $set: { heartbeat: now } }, { upsert: true })
  await recover()
  const p = await Post.findOne({
    status: 'scheduled',
    jobs: { $elemMatch: { platform, state: 'queued', due: { $lte: now } } },
  }).sort({ 'jobs.due': 1 })
  if (!p || !authorized(p)) return { authorized: false }
  const j = p.jobs.find((j) => j.platform === platform && j.state === 'queued' && j.due <= now)
  return { authorized: true, post: p.id, job: j.id, platform, revision: p.revision }
}
export async function execute(post, job) {
  const p = await Post.findById(id.parse(post)),
    j = p?.jobs.id(id.parse(job))
  check(p?.status === 'scheduled' && j?.state === 'queued' && j.due <= new Date() && authorized(p), 'Not authorized', 409)
  check(process.env.MARKETING_PUBLISH_ENABLED === 'true', 'Publishing disabled', 503)
  const cfg = await config()
  j.state = 'running'
  j.run = randomUUID()
  j.started = new Date()
  j.attempts++
  p.status = 'publishing'
  // Optimistic concurrency makes this save the exclusive claim before any external call.
  await p.save()
  const attempt = await Attempt.create({ post: p.id, account: j.account, run: j.run, state: 'running' })
  let dispatched = false
  try {
    const { a, v } = await destination(p, j.account)
    dispatched = true
    const result = await publish(a, v, async (key) => {
      j.container = key
      await p.save()
    })
    j.remoteId = result.post_id || result.id
    check(j.remoteId, 'Missing remote identifier')
    j.published = new Date()
    j.state = 'published'
    j.error = undefined
    if (a.platform === 'facebook') j.url = 'https://www.facebook.com/' + j.remoteId
  } catch (e) {
    j.error = e.reason || (dispatched ? 'uncertain' : 'invalid')
    j.state = 'failed'
    if (j.error === 'limited' && j.attempts <= cfg.retries) {
      j.state = 'queued'
      j.due = new Date(Date.now() + 60000 * 2 ** j.attempts)
    }
    if (j.error === 'expired')
      await Account.updateOne({ _id: j.account }, { $set: { health: 'expired', enabled: false }, $inc: { __v: 1 } })
  }
  attempt.state = j.state
  attempt.remoteId = j.remoteId
  attempt.error = j.error
  await attempt.save()
  p.status = status(p.jobs)
  await p.save()
  return { run: j.run, state: j.state, remoteId: j.remoteId, error: j.error, published: j.published, url: j.url }
}
async function sync() {
  if (!(await config()).analytics) return 0
  let count = 0
  for (const a of await Account.find({ enabled: true }).select('+token')) {
    const ig = a.platform === 'instagram',
      token = unlock(a)
    const posts = await Post.find({ jobs: { $elemMatch: { account: a.id, state: 'published' } } })
      .sort({ updatedAt: -1 })
      .limit(30)
    for (const p of posts) {
      const job = p.jobs.find((j) => String(j.account) === a.id && j.remoteId)
      if (!job) continue
      try {
        const item = await graph(
          job.remoteId +
            '?fields=' +
            (ig
              ? 'like_count,comments_count,permalink'
              : 'shares,comments.limit(0).summary(true),reactions.limit(0).summary(true),permalink_url'),
          token
        )
        const values = ig
          ? { likes: item.like_count, comments: item.comments_count }
          : {
              likes: item.reactions?.summary?.total_count,
              comments: item.comments?.summary?.total_count,
              shares: item.shares?.count,
            }
        if (ig) {
          const insights = await graph(job.remoteId + '/insights?metric=reach,saved,views', token).catch(() => null)
          for (const m of insights?.data || []) if (typeof m.values?.[0]?.value === 'number') values[m.name] = m.values[0].value
        }
        await Metrics.create({ post: p.id, account: a.id, values })
        job.metrics = values
        job.url = item.permalink || item.permalink_url || job.url
        await p.save()
        count++
      } catch {
        continue
      }
    }
  }
  return count
}
export async function worker(req, res) {
  const { action, post, job } = await authenticate(req)
  if (['facebook', 'instagram'].includes(action)) return send(res, await nextJob(action))
  if (action === 'execute') return send(res, await execute(post, job))
  if (action === 'analytics') return send(res, await sync())
  if (action === 'monitor') {
    await purgeUnusedMedia()
    for (const a of await Account.find({ enabled: true }).select('+token')) await verify(a)
    return send(res, true)
  }
  check(false, 'Unknown task')
}
