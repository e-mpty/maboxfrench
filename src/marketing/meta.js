import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { filePathForKey } from '../storage/local-files.js'
import { Account, Nonce, model, check, send, id } from './models.js'
import { Media } from './media.js'

const version = () => process.env.META_GRAPH_VERSION || 'v27.0'
const origin = () => process.env.MARKETING_ORIGIN
const redirect = () => origin() + '/admin/marketing-accounts'
const secret = () => Buffer.from(process.env.MARKETING_TOKEN_KEY || '', 'base64')
const scopes = [
  'pages_show_list',
  'pages_manage_posts',
  'pages_read_engagement',
  'instagram_basic',
  'instagram_content_publish',
  'instagram_manage_insights',
]
const login = () =>
  process.env.META_LOGIN_CONFIG_ID
    ? { config_id: process.env.META_LOGIN_CONFIG_ID }
    : { scope: [...scopes, ...(process.env.META_VIDEO_ENABLED === 'true' ? ['publish_video'] : [])].join(',') }
export const ready = () =>
  Boolean(
    process.env.META_APP_ID && process.env.META_APP_SECRET && secret().length === 32 && /^https:\/\/[\w.-]+$/.test(origin())
  )
export function seal(value, aad) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', secret(), iv)
  cipher.setAAD(Buffer.from(aad))
  return Buffer.concat([iv, cipher.update(value), cipher.final(), cipher.getAuthTag()]).toString('base64')
}
export function unlock(account) {
  const b = Buffer.from(account.token, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', secret(), b.subarray(0, 12))
  decipher.setAAD(Buffer.from(account.platform + account.externalId))
  decipher.setAuthTag(b.subarray(-16))
  return Buffer.concat([decipher.update(b.subarray(12, -16)), decipher.final()]).toString()
}
export async function graph(path, token, body) {
  const res = await fetch('https://graph.facebook.com/' + version() + '/' + path, {
    method: body ? 'POST' : 'GET',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: body ? new URLSearchParams(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  const data = await res.json()
  if (!res.ok || data.error) {
    const code = data.error?.code
    const reason =
      code === 190
        ? 'expired'
        : res.status === 429 || [4, 17, 32, 613].includes(code)
          ? 'limited'
          : res.status >= 500
            ? 'uncertain'
            : 'denied'
    throw Object.assign(new Error('Meta request failed'), { reason })
  }
  return data
}
export async function verify(a) {
  try {
    check(!a.expires || a.expires > new Date(), 'Expired')
    const token = unlock(a)
    const data = await graph(a.externalId + '?fields=id,name', token)
    check(data.id === a.externalId, 'Account mismatch')
    if (a.platform === 'instagram') await graph(a.externalId + '/content_publishing_limit', token)
    a.health = 'connected'
  } catch (e) {
    a.health = e.reason || 'reconnect'
  }
  await a.save()
  return a.health
}
export function accountRoutes(r) {
  r.post('/connect', async (req, res) => {
    check(ready(), 'Meta is not configured', 503)
    const state = randomUUID()
    await Nonce.create({ _id: 'oauth:' + state, owner: req.user.id, expires: Date.now() + 600000 })
    send(
      res,
      'https://www.facebook.com/' +
        version() +
        '/dialog/oauth?' +
        new URLSearchParams({
          client_id: process.env.META_APP_ID,
          redirect_uri: redirect(),
          state,
          ...login(),
          response_type: 'code',
        })
    )
  })
  r.post('/callback', async (req, res) => {
    const { state, code } = z.object({ state: z.uuid(), code: z.string().min(1).max(4096) }).parse(req.body)
    check(
      ready() && (await Nonce.findOneAndDelete({ _id: 'oauth:' + state, owner: req.user.id, expires: { $gt: new Date() } })),
      'Authorization expired',
      403
    )
    const credentials = { client_id: process.env.META_APP_ID, client_secret: process.env.META_APP_SECRET }
    const first = await graph('oauth/access_token', null, { ...credentials, redirect_uri: redirect(), code })
    const grant = await graph('oauth/access_token', null, {
      ...credentials,
      grant_type: 'fb_exchange_token',
      fb_exchange_token: first.access_token,
    })
    const permissions = await graph('me/permissions', grant.access_token)
    const has = (p) => permissions.data.some((v) => v.permission === p && v.status === 'granted')
    const pages = await graph(
      'me/accounts?fields=id,name,access_token,tasks,instagram_business_account{id,username}&limit=100',
      grant.access_token
    )
    let count = 0
    for (const page of pages.data) {
      if (!page.access_token || !page.tasks?.some((t) => ['CREATE_CONTENT', 'MANAGE', 'PROFILE_PLUS_CREATE_CONTENT'].includes(t)))
        continue
      const ig = page.instagram_business_account
      for (const [platform, externalId, name] of [
        ['facebook', page.id, page.name],
        ['instagram', ig?.id, ig?.username],
      ]) {
        if (
          !externalId ||
          !has('pages_read_engagement') ||
          !(platform === 'facebook' ? has('pages_manage_posts') : has('instagram_basic') && has('instagram_content_publish'))
        )
          continue
        await Account.findOneAndUpdate(
          { platform, externalId },
          {
            $set: {
              name,
              owner: req.user.id,
              health: 'connected',
              video: has('publish_video'),
              token: seal(page.access_token, platform + externalId),
              expires: grant.expires_in ? new Date(Date.now() + grant.expires_in * 1000) : null,
            },
            $setOnInsert: { enabled: false },
            $inc: { __v: 1 },
          },
          { upsert: true }
        )
        count++
      }
    }
    check(count, 'No eligible accounts')
    send(res, count)
  })
  r.post('/accounts/:id', async (req, res) => {
    const a = await Account.findById(id.parse(req.params.id)).select('+token')
    check(a, 'Account missing', 404)
    const action = z.enum(['enable', 'disable', 'disconnect', 'test']).parse(req.body.action)
    if (action === 'test') return send(res, await verify(a))
    if (action === 'enable') check(a.token && (await verify(a)) === 'connected', 'Reconnect account')
    a.enabled = action === 'enable'
    if (action === 'disconnect') {
      a.token = undefined
      a.health = 'disconnected'
    }
    await a.save()
    send(res, true)
  })
}
const Delivery = model('MarketingDelivery', { _id: String, asset: String, expires: Date }, [
  [{ expires: 1 }, { expireAfterSeconds: 0 }],
])
async function delivery(asset) {
  const key = randomBytes(32).toString('hex')
  await Delivery.create({ _id: key, asset, expires: Date.now() + 1800000 })
  return origin() + '/api/v1/marketing/delivery/' + key
}
export async function serveDelivery(req, res) {
  const grant = await Delivery.findOne({ _id: req.params.key, expires: { $gt: new Date() } })
  check(grant, 'Expired', 404)
  const m = await Media.findById(grant.asset).select('+key')
  check(m && !m.deleted, 'Unavailable', 404)
  res
    .set({ 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Robots-Tag': 'noindex, nofollow' })
    .type(m.mime)
    .sendFile(filePathForKey(m.key))
}
export function variant(content, account, campaign) {
  const v = { ...content, ...content.targets.find((t) => t.account === String(account._id)) }
  let link = v.link
  if (link && v.utm) {
    const u = new URL(link)
    if (['maboxfrench.in', 'www.maboxfrench.in'].includes(u.hostname)) {
      u.searchParams.set('utm_source', account.platform)
      u.searchParams.set('utm_medium', 'social')
      u.searchParams.set('utm_campaign', campaign || '000000000000000000000000')
      link = u.toString()
    }
  }
  const message = [v.body, v.caption, v.cta, v.hashtags, v.format === 'link' ? '' : link].filter(Boolean).join('\n\n')
  return { ...v, message, link }
}
export function validate(v, account, files) {
  check(
    account.enabled && account.health === 'connected' && (!account.expires || account.expires > new Date()),
    'Reconnect account'
  )
  const ig = account.platform === 'instagram',
    video = ['video', 'reel'].includes(v.format)
  check((!ig || ['image', 'carousel', 'reel'].includes(v.format)) && (ig || v.format !== 'reel'), 'Unsupported platform format')
  check(
    v.message.length <= (ig ? 2200 : 63206) && (!ig || (v.message.match(/#/g) || []).length <= 5),
    'Shorten caption or hashtags'
  )
  check(v.format !== 'text' || v.message, 'Text required')
  check(v.format !== 'link' || v.link, 'Link required')
  check(files.length === v.media.length && files.every((f) => f && !f.deleted), 'Media unavailable')
  check(
    v.format === 'carousel'
      ? files.length >= 2 && files.length <= 10
      : files.length === (['text', 'link'].includes(v.format) ? 0 : 1),
    'Invalid attachment count'
  )
  for (const f of files) {
    if (video && !ig) check(account.video, 'Reconnect with Facebook video access')
    if (video)
      check(
        f.mime === 'video/mp4' &&
          f.duration >= 3 &&
          f.duration <= 90 &&
          f.bytes <= 100 * 1024 * 1024 &&
          f.width >= 540 &&
          f.width <= 1920 &&
          (!ig || Math.abs(f.width / f.height - 9 / 16) < 0.01),
        'Use a 3–90 second MP4, vertical for Instagram'
      )
    else
      check(
        f.mime.startsWith('image/') &&
          f.bytes <= 8 * 1024 * 1024 &&
          f.width >= 320 &&
          f.width <= 1440 &&
          f.height >= 200 &&
          (!ig || (f.mime === 'image/jpeg' && f.width / f.height >= 0.8 && f.width / f.height <= 1.91)),
        'Check image size, ratio and type'
      )
  }
}
export async function publish(a, v, saveContainer) {
  const token = unlock(a),
    call = (edge, body) => graph(a.externalId + '/' + edge, token, body)
  const urls = await Promise.all(v.media.map(delivery))
  if (a.platform === 'facebook') {
    if (v.format === 'image') return call('photos', { url: urls[0], message: v.message })
    if (v.format === 'video') return call('videos', { file_url: urls[0], description: v.message })
    const body = { message: v.message }
    if (v.format === 'link') body.link = v.link
    if (v.format === 'carousel') {
      for (const [i, url] of urls.entries()) {
        const photo = await call('photos', { url, published: 'false' })
        check(photo.id, 'Upload failed')
        body['attached_media[' + i + ']'] = JSON.stringify({ media_fbid: photo.id })
      }
    }
    return call('feed', body)
  }
  async function container(body) {
    const item = await call('media', body)
    check(item.id, 'Missing container')
    for (let n = 0; n < 24; n++) {
      const status = await graph(item.id + '?fields=status_code', token)
      if (status.status_code === 'FINISHED') return item.id
      if (['ERROR', 'EXPIRED'].includes(status.status_code)) break
      await new Promise((r) => setTimeout(r, 5000))
    }
    throw Object.assign(new Error('Container unavailable'), { reason: 'processing' })
  }
  const body = { caption: v.message }
  if (v.format === 'carousel') {
    const children = []
    for (const url of urls) children.push(await container({ image_url: url, is_carousel_item: 'true' }))
    Object.assign(body, { media_type: 'CAROUSEL', children: children.join(',') })
  } else if (v.format === 'reel') Object.assign(body, { media_type: 'REELS', video_url: urls[0] })
  else body.image_url = urls[0]
  const creation_id = await container(body)
  await saveContainer(creation_id)
  return call('media_publish', { creation_id })
}
