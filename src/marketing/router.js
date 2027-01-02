import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { requireRoles, authenticateRequest } from '../middleware/authenticate.js'
import { User } from '../models/user.js'
import { AuditLog } from '../models/audit-log.js'
import { HttpError } from '../utils/http-error.js'
import { Account, Post, Generation, Settings, Quota, config, settings, content, id, idsOf, send, check } from './models.js'
import { Media, Template, mediaRoutes, presets } from './media.js'
import { accountRoutes, ready, serveDelivery, graph, unlock } from './meta.js'
import { generate, generationInput } from './ai.js'
import { worker, destination, status, authorized } from './worker.js'

export const marketingRouter = Router()
marketingRouter.post('/marketing/worker', worker)
marketingRouter.get('/marketing/delivery/:key', serveDelivery)
const r = Router()
marketingRouter.use('/admin/marketing', authenticateRequest, requireRoles('admin'), r)
r.use(
  rateLimit({ windowMs: 60000, limit: 180, legacyHeaders: false, standardHeaders: 'draft-8', keyGenerator: (req) => req.user.id })
)
r.use(async (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method !== 'GET') {
    await AuditLog.create({
      actor: req.user.id,
      action: 'marketing.' + req.method + '.' + req.path.split('/')[1].slice(0, 50),
      resourceType: 'Marketing',
      resourceId: req.path.slice(0, 64),
      requestId: req.id,
    })
  }
  next()
})
r.use(
  ['/graphics', '/media', '/posts/:id/generate'],
  rateLimit({ windowMs: 60000, limit: 30, skip: (req) => req.method === 'GET', keyGenerator: (req) => req.user.id })
)
mediaRoutes(r)
accountRoutes(r)
r.get('/', async (req, res) => {
  const [posts, accounts, media, templates, generations, values, main, quota] = await Promise.all([
    Post.find().select('-history').sort({ createdAt: -1 }).lean(),
    Account.find().lean(),
    Media.find({ deleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .lean(),
    Template.find().lean(),
    Generation.find().sort({ createdAt: -1 }).limit(100).lean(),
    config(),
    Settings.findById('main'),
    Quota.findById(new Date().toISOString().slice(0, 10)),
  ])
  if (req.query.edit) {
    const selected = posts.find((p) => String(p._id) === id.parse(req.query.edit))
    if (selected) selected.history = (await Post.findById(selected._id).select('history').lean())?.history || []
  }
  const owners = await User.find({
    _id: { $in: [...posts.flatMap((p) => [p.owner, ...p.decisions.map((d) => d.owner)]), ...media.map((m) => m.owner)] },
    role: 'admin',
  }).select('firstName lastName')
  send(res, {
    posts,
    accounts,
    media,
    templates,
    presets,
    generations,
    settings: values,
    used: quota?.used || 0,
    owners: Object.fromEntries(owners.map((u) => [u.id, [u.firstName, u.lastName].join(' ')])),
    heartbeat: main?.heartbeat,
    meta: ready(),
    ai: Boolean(process.env.GEMINI_API_KEY && process.env.MARKETING_AI_ENABLED === 'true'),
    publishing: process.env.MARKETING_PUBLISH_ENABLED === 'true',
  })
})
r.post('/settings', async (req, res) => {
  const values = settings.parse(req.body)
  await Settings.updateOne({ _id: 'main' }, { $set: { values } }, { upsert: true })
  send(res, values)
})
const editable = ['draft', 'pending', 'approved', 'rejected', 'canceled']
async function current(req) {
  const p = await Post.findById(id.parse(req.params.id))
  check(p, 'Post not found', 404)
  check(p.__v === req.body.version, 'Refresh before editing', 409)
  return p
}
function decision(p, req, action) {
  p.decisions.push({ action, at: new Date(), owner: req.user.id, revision: p.revision })
}
function invalidate(p) {
  p.approvedRevision = undefined
  p.authorizedBy = undefined
  p.authorizedRevision = undefined
  p.status = 'draft'
}
async function setContent(p, input) {
  const value = content.parse(input)
  const assets = idsOf(value)
  const media = await Media.find({ _id: { $in: assets }, deleted: { $ne: true } })
  check(media.length === assets.length, 'Media unavailable')
  p.ai = Boolean(p.ai || media.some((m) => m.ai))
  p.assets = assets
  p.content = value
  invalidate(p)
}
r.post('/posts', async (req, res) => {
  const p = new Post({ owner: req.user.id })
  await setContent(p, req.body.content)
  decision(p, req, 'create')
  send(res, await p.save())
})
r.patch('/posts/:id', async (req, res) => {
  const p = await current(req)
  check(editable.includes(p.status), 'Cancel before editing', 409)
  p.history = [...p.history.slice(-9), { revision: p.revision, content: p.content }]
  p.revision++
  await setContent(p, req.body.content)
  decision(p, req, 'edit')
  send(res, await p.save())
})
r.post('/posts/:id/generate', async (req, res) => {
  const p = await current(req)
  check(editable.includes(p.status), 'Cancel before editing', 409)
  const options = generationInput.parse(req.body)
  const result = await generate(p, options, req.user.id)
  invalidate(p)
  p.ai = true
  decision(p, req, 'generate')
  await p.save()
  send(res, { post: p, result })
})
const actionSchema = z.object({
  action: z.enum([
    'pending',
    'approve',
    'reject',
    'draft',
    'schedule',
    'publish',
    'cancel',
    'archive',
    'delete',
    'duplicate',
    'retry',
    'reschedule',
    'reconcile',
  ]),
  times: z.record(id, z.iso.datetime()).default({}),
  account: id.optional(),
  remoteId: z
    .string()
    .regex(/^[0-9_]+$/)
    .optional(),
})
r.post('/posts/:id/action', async (req, res) => {
  const p = await current(req)
  const { action, times, account, remoteId } = actionSchema.parse(req.body)
  const canEdit = editable.includes(p.status)
  const done = p.jobs.some((j) => j.state === 'published' || j.error === 'uncertain')
  if (action === 'duplicate') {
    const clone = new Post({ owner: req.user.id, ai: p.ai })
    await setContent(clone, { ...p.content, title: p.content.title.slice(0, 290) + ' (copy)' })
    decision(clone, req, action)
    return send(res, await clone.save())
  }
  check(p.status !== 'publishing', 'Publication running', 409)
  if (action === 'delete') {
    check((canEdit || p.status === 'archived' || p.status === 'failed') && !done, 'Cannot delete this post')
    const result = await Post.deleteOne({ _id: p.id, __v: p.__v })
    check(result.deletedCount, 'Refresh before editing', 409)
    return send(res, true)
  }
  if (action === 'archive') {
    check(p.status !== 'scheduled' && !p.jobs.some((j) => j.error === 'uncertain'), 'Cancel or reconcile first')
    p.status = 'archived'
  } else if (action === 'reconcile') {
    const j = p.jobs.find((x) => String(x.account) === account && x.error === 'uncertain')
    check(j && remoteId, 'Review required')
    const { a } = await destination(p, account)
    const ig = a.platform === 'instagram'
    const item = await graph(remoteId + '?fields=' + (ig ? 'id,owner,permalink' : 'id,from,permalink_url'), unlock(a))
    check((ig ? item.owner : item.from)?.id === a.externalId, 'Account mismatch')
    j.remoteId = item.id
    j.url = item.permalink || item.permalink_url
    j.published = new Date()
    j.error = undefined
    j.state = 'published'
    p.status = status(p.jobs)
  } else if (action === 'cancel') {
    check(p.status === 'scheduled', 'Not scheduled')
    for (const j of p.jobs) if (j.state === 'queued') j.state = 'canceled'
    p.status = status(p.jobs)
    if (p.status === 'canceled') p.authorizedRevision = undefined
  } else if (action === 'retry') {
    const j = p.jobs.find((j) => String(j.account) === account && j.state === 'failed')
    check(authorized(p) && p.status !== 'archived' && j && j.error !== 'uncertain' && !j.remoteId, 'Retry not allowed')
    await destination(p, account)
    j.due = new Date()
    j.state = 'queued'
    j.error = undefined
    p.status = 'scheduled'
  } else if (['publish', 'schedule', 'reschedule'].includes(action)) {
    const reschedule = action === 'reschedule'
    check(
      reschedule
        ? p.status === 'scheduled' && !done && p.jobs.every((j) => j.state === 'queued' && !j.attempts)
        : p.status === 'approved' || (!p.ai && p.status === 'draft'),
      'Approval required',
      409
    )
    check(!p.ai || p.approvedRevision === p.revision, 'Approval required', 409)
    check(process.env.MARKETING_PUBLISH_ENABLED === 'true' && ready(), 'Publishing disabled', 503)
    check(p.content.targets.length, 'Select an account')
    check(!/testimonial|success stor|témoignage/i.test(p.content.category) || p.content.consent, 'Consent required')
    const jobs = []
    for (const target of p.content.targets) {
      const { a } = await destination(p, target.account)
      const due = action === 'publish' ? new Date() : new Date(times[target.account])
      check(action === 'publish' || due > new Date(), 'Choose a future time')
      jobs.push({ account: a.id, platform: a.platform, state: 'queued', due, attempts: 0 })
    }
    p.jobs = jobs
    p.authorizedRevision = p.revision
    p.authorizedBy = req.user.id
    p.status = 'scheduled'
  } else {
    check(canEdit, 'Cancel before editing', 409)
    invalidate(p)
    if (action === 'approve') {
      check(p.content.consent || !/testimonial|success stor|témoignage/i.test(p.content.category), 'Consent required')
      p.status = 'approved'
      p.approvedRevision = p.revision
    }
    if (action === 'pending') p.status = 'pending'
    if (action === 'reject') p.status = 'rejected'
  }
  decision(p, req, action)
  send(res, await p.save())
})
marketingRouter.use((error, req, res, next) => {
  if (error.name === 'VersionError') return next(new HttpError(409, 'STALE', 'Refresh before editing'))
  if (error.name === 'MulterError') return next(new HttpError(422, 'UPLOAD', 'Check file size and format'))
  if (error.reason) return next(new HttpError(502, 'META', 'Meta request failed'))
  if (!(error instanceof HttpError) && !['ValidationError', 'ZodError', 'CastError'].includes(error.name) && error.code !== 11000)
    return next(new HttpError(500, 'MARKETING', 'Marketing operation failed'))
  next(error)
})
