import express from 'express'
import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import request from 'supertest'
import { expect, it } from 'vitest'
import { errorHandler } from '../src/middleware/error-handler.js'
import { deletePrivateFile } from '../src/storage/local-files.js'
import { marketingRouter } from '../src/marketing/router.js'
import { dimensions, Media, presets, render } from '../src/marketing/media.js'

const brand = { brand: 'Mabox French', contact: 'maboxfrench.in' }
const graphic = {
  design: presets[0],
  type: 'png',
  size: '1080x1080',
  headline: 'À bientôt !',
  body: 'On se retrouve demain ?\nSee you tomorrow?',
  cta: 'Apprendre le français',
}

it('renders each preset with real branding and decodes the exact requested size and encoding', async () => {
  expect(new Set(presets.map((p) => p.name)).size).toBeGreaterThanOrEqual(14)
  for (const [index, design] of presets.entries()) {
    const size = dimensions[index % dimensions.length]
    const type = index % 2 ? 'jpeg' : 'png'
    const buffer = await render({ ...graphic, design, type, size }, brand)
    expect(buffer.subarray(0, 2).toString('hex')).toBe(type === 'png' ? '8950' : 'ffd8')
    const image = await loadImage(buffer)
    expect(image.width + 'x' + image.height).toBe(size)
  }
}, 20000)

it('renders the supplied color, logo and unique text for each slide', async () => {
  const design = { ...presets[1], headline: 'Exemple · {headline}', accent: '#f53e16', font: 'serif' }
  const one = await render({ ...graphic, design }, brand)
  const two = await render({ ...graphic, design, body: 'Exemple suivant' }, brand)
  const ctx = createCanvas(1080, 1080).getContext('2d')
  ctx.drawImage(await loadImage(one), 0, 0)
  expect([...ctx.getImageData(4, 50, 1, 1).data]).toEqual([245, 62, 22, 255])
  const logo = ctx.getImageData(61, 41, 270, 74).data
  expect(logo.some((v) => v < 150)).toBe(true)
  const first = ctx.getImageData(72, 140, 936, 850).data
  ctx.drawImage(await loadImage(two), 0, 0)
  const next = ctx.getImageData(72, 140, 936, 850).data
  expect(first.some((v, i) => v !== next[i])).toBe(true)
})

it('refuses unreadable contrast, empty copy, unsupported sizes and overflowing text', async () => {
  const design = graphic.design
  const attempt = (patch) => render({ ...graphic, ...patch }, brand)
  await expect(attempt({ design: { ...design, foreground: design.background } })).rejects.toThrow(/contrast/i)
  await expect(attempt({ headline: '', body: '' })).rejects.toThrow(/text required/i)
  await expect(attempt({ design: { ...design, enabled: false } })).rejects.toThrow(/unsupported/i)
  await expect(attempt({ design: { ...design, sizes: ['1080x1920'] } })).rejects.toThrow(/unsupported/i)
  await expect(attempt({ headline: 'W'.repeat(180) })).rejects.toThrow(/shorten/i)
  await expect(attempt({ body: 'bonjour\n'.repeat(120) })).rejects.toThrow(/shorten/i)
  await expect(render(graphic, { ...brand, contact: 'x\ny' })).rejects.toThrow(/brand/i)
})

it('rejects remote media URLs and style injection before rendering', async () => {
  for (const entry of [
    { image: 'http://localhost:3000' },
    { logo: 'file:///etc/passwd' },
    { accent: 'url(https://example.org)' },
    { font: 'url(https://example.org)' },
  ]) {
    await expect(render({ ...graphic, design: { ...graphic.design, ...entry } }, brand)).rejects.toMatchObject({
      name: 'ZodError',
    })
  }
})

it.runIf(process.env.TEST_MONGO_URI)(
  'previews without storing media and protects the saved design dependencies',
  async () => {
    const dbName = 'marketing_media_' + randomUUID()
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName })
    const owner = new mongoose.Types.ObjectId().toString()
    const app = express()
      .use(express.json())
      .use((req, res, next) => {
        req.user = { id: owner, role: req.get('x-test-role') || 'admin' }
        next()
      })
      .use(marketingRouter)
      .use(errorHandler)
    const prefix = '/admin/marketing'
    try {
      await request(app)
        .post(prefix + '/graphics')
        .set('x-test-role', 'teacher')
        .send(graphic)
        .expect(403)
      const preview = await request(app)
        .post(prefix + '/graphics')
        .send(graphic)
        .expect(200)
        .expect('Content-Type', /image\/png/)
      expect(await Media.countDocuments()).toBe(0)
      const asset = (
        await request(app)
          .post(prefix + '/graphics')
          .send({ ...graphic, save: true })
          .expect(200)
      ).body.data
      expect(asset).toMatchObject({ source: 'graphic', owner, mime: 'image/png', width: 1080, height: 1080 })
      expect(asset).not.toHaveProperty('key')
      const media = prefix + '/media/' + asset._id
      await request(app).get(media).set('x-test-role', 'student').expect(403)
      expect((await request(app).get(media).expect(200)).body.equals(preview.body)).toBe(true)
      const design = { ...graphic.design, image: asset._id, name: 'Custom' }
      const template = (
        await request(app)
          .post(prefix + '/templates')
          .send({ design })
          .expect(200)
      ).body.data
      await request(app)
        .post(prefix + '/graphics')
        .send({ ...graphic, design })
        .expect(200)
      await request(app).delete(media).expect(409)
      await request(app)
        .delete(prefix + '/templates/' + template._id)
        .expect(200)
      await request(app).delete(media).expect(200)
      await request(app).get(media).expect(404)
    } finally {
      for (const asset of await Media.find({ owner }).select('+key')) await deletePrivateFile(asset.key)
      await mongoose.connection.dropDatabase()
      await mongoose.disconnect()
    }
  },
  20000
)
