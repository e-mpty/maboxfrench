import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { writeFile, mkdir, open } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import multer from 'multer'
import { z } from 'zod'
import { privateUploadStorage, filePathForKey, deletePrivateFile } from '../storage/local-files.js'
import { check, model, send, Post, config, id, text } from './models.js'

export const Media = model(
  'MarketingMedia',
  {
    key: { type: String, select: false },
    name: String,
    folder: String,
    owner: String,
    source: String,
    mime: String,
    width: Number,
    height: Number,
    bytes: Number,
    duration: Number,
    deleted: Boolean,
    deletedAt: Date,
    ai: Boolean,
  },
  [[{ createdAt: -1 }]]
)
export const Template = model('GraphicTemplate', { owner: String, design: Object })
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
export const dimensions = ['1080x1080', '1080x1350', '1080x1920', '1200x630']
const design = z.object({
  name: text.min(1).max(100),
  background: color,
  foreground: color,
  accent: color,
  font: z.enum(['sans-serif', 'serif', 'monospace']),
  layout: z.enum(['left', 'center']),
  image: z.union([id, z.literal('')]),
  logo: z.union([id, z.literal('')]),
  headline: text.max(200),
  body: text.max(600),
  enabled: z.boolean(),
  sizes: z.array(z.enum(dimensions)).min(1),
})
// These are editable starting points. Never use a template's internal name as public copy.
export const presets = [
  ['Word of the day', 'left', 'sans-serif', '#102749', '#ffffff', '#00a4f2'],
  ['Grammar', 'center', 'serif', '#fff7ec', '#1f1f1f', '#ff104e'],
  ['Conjugation', 'left', 'monospace', '#171717', '#ffffff', '#f59e0b'],
  ['Common mistakes', 'left', 'sans-serif', '#301527', '#ffffff', '#ff406a'],
  ['Expressions', 'center', 'serif', '#102749', '#fdf9ef', '#f59e0b'],
  ['Quiz', 'center', 'sans-serif', '#1f1f1f', '#ffffff', '#00a4f2'],
  ['TCF', 'left', 'sans-serif', '#edf7ff', '#102749', '#0072ab'],
  ['TEF', 'left', 'sans-serif', '#fff0f3', '#301527', '#b8103d'],
  ['Courses', 'left', 'sans-serif', '#171717', '#ffffff', '#f59e0b'],
  ['Admissions', 'center', 'sans-serif', '#102749', '#ffffff', '#ff406a'],
  ['Testimonials', 'left', 'serif', '#f9f9f9', '#262626', '#0072ab'],
  ['Motivation', 'center', 'serif', '#171717', '#fff7ec', '#ff406a'],
  ['Announcement', 'center', 'sans-serif', '#fff7ec', '#171717', '#f59e0b'],
  ['Educational carousel', 'left', 'monospace', '#102749', '#ffffff', '#00a4f2'],
].map(([name, layout, font, background, foreground, accent]) =>
  design.parse({
    name,
    layout,
    font,
    background,
    foreground,
    accent,
    image: '',
    logo: '',
    headline: '{headline}',
    body: '{body}',
    enabled: true,
    sizes: dimensions,
  })
)
const graphic = z.object({
  design,
  size: z.enum(dimensions),
  type: z.enum(['jpeg', 'png']),
  headline: text.max(200),
  body: text.max(1200),
  cta: text.max(140),
  post: id.optional(),
})
const logoPath = fileURLToPath(new URL('../../frontend/public/assets/mabox/5577fc69cd033790.svg', import.meta.url))
async function asset(key) {
  const m = await Media.findOne({ _id: key, deleted: { $ne: true }, mime: /^image/ }).select('+key')
  check(m, 'Image unavailable')
  return loadImage(filePathForKey(m.key))
}
export async function render(input, brand) {
  const { design: d, size, type, headline, body, cta } = graphic.parse(input)
  check(d.enabled && d.sizes.includes(size), 'Unsupported template size')
  const [w, h] = size.split('x').map(Number)
  const canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d')
  ctx.fillStyle = d.background
  ctx.fillRect(0, 0, w, h)
  if (d.image) {
    const bg = await asset(d.image),
      scale = Math.max(w / bg.width, h / bg.height)
    ctx.globalAlpha = 0.17
    ctx.drawImage(bg, (w - bg.width * scale) / 2, (h - bg.height * scale) / 2, bg.width * scale, bg.height * scale)
    ctx.globalAlpha = 1
  }
  const logo = d.logo ? await asset(d.logo) : await loadImage(logoPath)
  const scale = Math.min(245 / logo.width, 50 / logo.height)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(60, 40, 275, 76)
  ctx.drawImage(logo, 197.5 - (logo.width * scale) / 2, 78 - (logo.height * scale) / 2, logo.width * scale, logo.height * scale)
  ctx.fillStyle = d.accent
  ctx.fillRect(0, 0, 16, h)
  ctx.fillRect(w - 190, 70, 125, 12)
  const width = w - 144
  function lines(value, font) {
    ctx.font = font
    return value.split('\n').flatMap((p) => {
      const list = ['']
      for (const word of p.split(/\s+/)) {
        const next = (list.at(-1) + ' ' + word).trim()
        if (ctx.measureText(next).width <= width) list[list.length - 1] = next
        else list.push(word)
      }
      return list
    })
  }
  const head = d.headline.replaceAll('{headline}', () => headline),
    copy = d.body.replaceAll('{body}', () => body)
  check(head.length <= 500 && copy.length <= 2000, 'Shorten text to fit')
  check(head.trim() || copy.trim(), 'Graphic text required')
  const lum = (c) =>
    [0.2126, 0.7152, 0.0722].reduce((n, v, i) => {
      const x = parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) / 255
      return n + v * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
    }, 0.05)
  // Account for the worst possible background pixel underneath the type.
  const foreground = lum(d.foreground)
  const background = d.image
    ? '#' +
      [1, 3, 5]
        .map((i) =>
          Math.round(0.83 * parseInt(d.background.slice(i, i + 2), 16) + 0.17 * (foreground > lum(d.background) ? 255 : 0))
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    : d.background
  const ratio = lum(background) / foreground
  check(Math.max(ratio, 1 / ratio) >= 4.5, 'Increase text contrast')
  for (let f = Math.min(98, Math.floor(h * 0.115)); f >= 48; f -= 2) {
    const blocks = [
      [head, f, 700],
      [copy, Math.ceil(f * 0.55), 400],
      [cta, Math.ceil(f * 0.46), 700],
    ]
      .filter(([v]) => v)
      .map(([v, s, b]) => {
        const font = b + ' ' + s + 'px ' + d.font
        return { font, rows: lines(v, font), step: s * 1.28 }
      })
    const height = blocks.reduce((n, b) => n + b.rows.length * b.step + 22, 0)
    if (
      height > h - 223 ||
      blocks.some((b) => {
        ctx.font = b.font
        return b.rows.some((l) => ctx.measureText(l).width > width)
      })
    )
      continue
    ctx.fillStyle = d.foreground
    ctx.textAlign = d.layout
    ctx.textBaseline = 'middle'
    let y = 140 + (h - 223 - height) / 2
    for (const b of blocks) {
      ctx.font = b.font
      for (const l of b.rows) {
        ctx.fillText(l, d.layout === 'left' ? 72 : w / 2, y + b.step / 2)
        y += b.step
      }
      y += 22
    }
    ctx.font = 'bold 24px sans-serif'
    ctx.textAlign = 'left'
    const footer = [brand.brand, 'maboxfrench.in', brand.contact].filter((v, i, a) => v && a.indexOf(v) === i).join('   •   ')
    check(ctx.measureText(footer).width <= width && !footer.includes('\n'), 'Shorten brand details')
    ctx.fillText(footer, 72, h - 48)
    return canvas.encode(type, 92)
  }
  check(false, 'Shorten text to fit')
}
async function metadata(path, mime) {
  const fh = await open(path, 'r')
  const buffer = Buffer.alloc(262144)
  let b
  try {
    const { bytesRead } = await fh.read(buffer)
    b = buffer.subarray(0, bytesRead)
  } finally {
    await fh.close()
  }
  check(b.length >= 24, 'Invalid file')
  const image =
    (mime === 'image/jpeg' && b.readUInt16BE(0) === 0xffd8) || (mime === 'image/png' && b.readUInt32BE(0) === 0x89504e47)
  check(image || (mime === 'video/mp4' && b.toString('ascii', 4, 8) === 'ftyp'), 'Unsupported file')
  if (image) {
    let width, height
    if (mime === 'image/png') {
      width = b.readUInt32BE(16)
      height = b.readUInt32BE(20)
    } else {
      for (let i = 2; i + 10 < b.length && b[i] === 255;) {
        const tag = b[i + 1]
        if ([192, 193, 194].includes(tag)) {
          height = b.readUInt16BE(i + 5)
          width = b.readUInt16BE(i + 7)
          break
        }
        if (tag === 218) break
        i += 2 + b.readUInt16BE(i + 2)
      }
    }
    check(width > 0 && height > 0 && width * height <= 20000000, 'Invalid dimensions')
    const decoded = await loadImage(path).catch(() => null)
    check(decoded && decoded.width === width && decoded.height === height, 'Invalid image')
    return { width, height, duration: 0 }
  }
  let probe
  try {
    const { stdout } = await promisify(execFile)(
      process.env.FFPROBE_PATH || 'ffprobe',
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-f',
        'mov',
        '-show_entries',
        'stream=codec_name,width,height:format=duration',
        '-of',
        'json',
        path,
      ],
      { timeout: 12000 }
    )
    probe = JSON.parse(stdout)
  } catch {
    check(false, 'Cannot inspect media. Check ffprobe and file format')
  }
  const v = probe.streams.find((s) => s.width)
  check(v && v.width * v.height <= 20000000 && v.width > 0 && v.height > 0, 'Invalid dimensions')
  check(
    v.codec_name === 'h264' &&
      Number(probe.format.duration) > 0 &&
      probe.streams.every((s) => ['aac', 'h264'].includes(s.codec_name)),
    'Use H.264 MP4 with AAC audio'
  )
  return { width: v.width, height: v.height, duration: Number(probe.format.duration) }
}
function clean(m) {
  const { key, ...safe } = m.toObject()
  return safe
}
export async function purgeUnusedMedia() {
  const cutoff = new Date(Date.now() - 30 * 86400000)
  const files = await Media.find({ deleted: true, deletedAt: { $lt: cutoff } })
    .select('+key')
    .limit(50)
  for (const m of files) {
    if (
      (await Post.exists({ assets: m.id })) ||
      (await Template.exists({ $or: [{ 'design.image': m.id }, { 'design.logo': m.id }] }))
    )
      continue
    await deletePrivateFile(m.key)
    await m.deleteOne()
  }
}
export function mediaRoutes(r) {
  const upload = multer({ storage: privateUploadStorage, limits: { files: 1, fileSize: 100 * 1024 * 1024 } })
  r.post('/media', upload.single('file'), async (req, res) => {
    const f = req.file
    check(f, 'Missing file')
    try {
      const meta = await metadata(f.path, f.mimetype)
      const m = await Media.create({
        ...meta,
        name: f.originalname.slice(0, 140),
        owner: req.user.id,
        key: f.filename,
        source: 'upload',
        mime: f.mimetype,
        bytes: f.size,
      })
      send(res, clean(m))
    } catch (e) {
      await deletePrivateFile(f.filename)
      throw e
    }
  })
  r.get('/media/:id', async (req, res) => {
    const m = await Media.findOne({ _id: id.parse(req.params.id), deleted: { $ne: true } }).select('+key')
    check(m, 'Media unavailable', 404)
    res.set('Cache-Control', 'private, no-store').type(m.mime).sendFile(filePathForKey(m.key))
  })
  r.patch('/media/:id', async (req, res) =>
    send(
      res,
      await Media.findByIdAndUpdate(
        id.parse(req.params.id),
        z.object({ name: text.min(1).max(140), folder: text.max(80) }).parse(req.body),
        { returnDocument: 'after' }
      )
    )
  )
  r.delete('/media/:id', async (req, res) => {
    const key = id.parse(req.params.id)
    check(
      !(await Post.exists({ assets: key })) &&
        !(await Template.exists({ $or: [{ 'design.image': key }, { 'design.logo': key }] })),
      'Media in use',
      409
    )
    send(res, await Media.findByIdAndUpdate(key, { deleted: true, deletedAt: new Date() }, { returnDocument: 'after' }))
  })
  r.post('/graphics', async (req, res) => {
    const input = graphic.parse(req.body)
    const buffer = await render(input, await config())
    const mime = 'image/' + input.type
    if (!req.body.save) return res.type(mime).send(buffer)
    const key = randomUUID(),
      path = filePathForKey(key),
      [width, height] = input.size.split('x').map(Number)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, buffer, { mode: 0o600 })
    const post = input.post && (await Post.findById(input.post))
    send(
      res,
      clean(
        await Media.create({
          key,
          width,
          height,
          mime,
          bytes: buffer.length,
          name: input.headline || input.design.name,
          owner: req.user.id,
          source: 'graphic',
          ai: Boolean(post?.ai),
        })
      )
    )
  })
  r.post('/templates', async (req, res) => {
    const fields = { design: design.parse(req.body.design), owner: req.user.id }
    send(
      res,
      req.body.id
        ? await Template.findByIdAndUpdate(id.parse(req.body.id), fields, { returnDocument: 'after' })
        : await Template.create(fields)
    )
  })
  r.delete('/templates/:id', async (req, res) => send(res, await Template.deleteOne({ _id: id.parse(req.params.id) })))
}
