import mongoose from 'mongoose'
import { z } from 'zod'
import { HttpError } from '../utils/http-error.js'
const { Schema } = mongoose
const object = Schema.Types.ObjectId
const mixed = Schema.Types.Mixed
export function model(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true, optimisticConcurrency: true, minimize: false })
  for (const [keys, options] of indexes) schema.index(keys, options)
  return mongoose.model(name, schema)
}
export const id = z.string().regex(/^[a-f0-9]{24}$/)
export const text = z.string().trim().max(12000)
const short = text.max(300)
const link = z.union([
  z.literal(''),
  z
    .url({ protocol: /^https$/ })
    .max(2000)
    .refine((v) => {
      const u = new URL(v)
      return !u.username && !u.password
    }),
])
const attachments = z.array(id).max(10)
const formats = z.enum(['text', 'link', 'image', 'carousel', 'video', 'reel'])
const copy = z.object({ caption: text, hashtags: short.max(300), cta: short, link, media: attachments, format: formats })
export const content = copy
  .extend({
    title: short.min(1),
    body: text,
    category: short,
    language: short,
    level: short,
    headline: short,
    graphicBody: text,
    slides: z.array(text).max(10),
    consent: z.boolean(),
    utm: z.boolean(),
    targets: z.array(copy.partial().extend({ account: id })).max(20),
  })
  .refine((v) => new Set(v.targets.map((t) => t.account)).size === v.targets.length)
export const settings = z.object({
  accounts: z.array(id).max(20).default([]),
  language: short.default('English'),
  tone: short.default('Educational'),
  audience: short.default('Beginner French learners'),
  template: short.default(''),
  size: short.default('1080x1080'),
  timezone: short
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: zone })
        return true
      } catch {
        return false
      }
    })
    .default('Asia/Kolkata'),
  hashtags: short.default(''),
  cta: short.default(''),
  provider: z.literal('gemini').default('gemini'),
  model: short.regex(/^[a-zA-Z0-9.-]+$/).default('gemini-3.5-flash-lite'),
  dailyLimit: z.number().int().min(0).max(200).default(0),
  retries: z.number().int().min(0).max(5).default(2),
  notifications: z.boolean().default(true),
  analytics: z.boolean().default(false),
  brand: short.default('Mabox French'),
  contact: short.default('maboxfrench.in'),
})
export const Settings = model('MarketingSettings', { _id: String, values: mixed, heartbeat: Date })
export async function config() {
  return settings.parse((await Settings.findById('main'))?.values || {})
}
export function check(ok, message, status = 422) {
  if (!ok) throw new HttpError(status, 'MARKETING', message)
}
export function send(res, data) {
  res.json({ success: true, data })
}
export const Post = model(
  'MarketingPost',
  {
    owner: { type: object, required: true },
    content: { type: mixed, required: true },
    ai: Boolean,
    revision: { type: Number, default: 1 },
    history: [mixed],
    decisions: [mixed],
    approvedRevision: Number,
    authorizedRevision: Number,
    authorizedBy: object,
    status: {
      type: String,
      default: 'draft',
      enum: [
        'draft',
        'pending',
        'approved',
        'scheduled',
        'publishing',
        'published',
        'partial',
        'failed',
        'rejected',
        'canceled',
        'archived',
      ],
    },
    jobs: [
      {
        account: object,
        platform: String,
        due: Date,
        state: String,
        attempts: Number,
        started: Date,
        run: String,
        remoteId: String,
        url: String,
        error: String,
        published: Date,
        metrics: mixed,
        container: String,
        landings: Number,
        inquiries: Number,
      },
    ],
    assets: [object],
  },
  [[{ status: 1, 'jobs.due': 1 }], [{ assets: 1 }], [{ createdAt: -1 }]]
)
export const Account = model(
  'SocialAccount',
  {
    platform: { type: String, enum: ['facebook', 'instagram'] },
    externalId: String,
    name: String,
    token: { type: String, select: false },
    enabled: Boolean,
    video: Boolean,
    health: String,
    expires: Date,
    owner: object,
  },
  [[{ platform: 1, externalId: 1 }, { unique: true }]]
)
export const Generation = model(
  'AIGeneration',
  { post: object, owner: object, field: String, model: String, result: mixed, error: String, tokens: Number },
  [[{ owner: 1, createdAt: -1 }], [{ createdAt: 1 }, { expireAfterSeconds: 7776000 }]]
)
export const Attempt = model(
  'PublicationAttempt',
  { post: object, account: object, run: String, state: String, error: String, remoteId: String },
  [[{ run: 1 }, { unique: true }]]
)
export const Metrics = model('MarketingAnalytics', { account: object, post: object, values: mixed }, [
  [{ account: 1, createdAt: -1 }],
])
export const Nonce = model('MarketingNonce', { _id: String, expires: Date, owner: object }, [
  [{ expires: 1 }, { expireAfterSeconds: 0 }],
])
export const Quota = model('MarketingQuota', { _id: String, used: Number })
export const idsOf = (c) => [...new Set([...c.media, ...c.targets.flatMap((t) => t.media || [])])]
