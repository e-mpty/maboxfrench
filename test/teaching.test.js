import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { PDFDocument } from '@napi-rs/canvas';
import { env } from '../src/config/env.js';
import { User } from '../src/models/user.js';
import { RefreshSession } from '../src/models/refresh-session.js';
import { Lesson, View } from '../src/models/teaching.js';
import { app } from '../src/app.js';
import { tick, folder } from '../src/jobs/teaching.js';
import { loadImage } from '@napi-rs/canvas';
import { rm } from 'node:fs/promises';
import path from 'node:path';
const base = '/api/v1/teaching';
it('requires authentication', async () => {
  await request(app).get(base).expect(401);
});
it.runIf(process.env.TEST_MONGO_URI)(
  'protects rendered pages, streams and originals across publication and revocation',
  async () => {
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: 'teaching_' + randomUUID() });
    async function account(role) {
      const id = new mongoose.Types.ObjectId(),
        jti = randomUUID();
      await User.create({
        _id: id,
        role,
        firstName: 'Alice',
        lastName: 'Demo',
        passwordHash: 'test',
        email: jti + '@example.test',
      });
      await RefreshSession.create({ user: id, jti, expiresAt: new Date(Date.now() + 120000) });
      const token = jwt.sign({ sub: String(id), ver: 0, jti }, env.JWT_ACCESS_SECRET, {
        issuer: 'maboxfrench-api',
        audience: 'maboxfrench-client',
        expiresIn: 120,
      });
      return { id: String(id), jti, headers: { Authorization: 'Bearer ' + token } };
    }
    try {
      const a = await account('admin'),
        t = await account('teacher'),
        other = await account('teacher'),
        student = await account('student');
      const pdf = new PDFDocument();
      pdf.beginPage(320, 440).fillRect(10, 10, 90, 30);
      pdf.endPage();
      const bytes = pdf.close();
      const files = [{ kind: 'pdf', title: 'Lesson', description: '' }];
      const data = {
        title: 'Bonjour',
        description: 'Lecture',
        level: 'A1',
        category: 'Grammaire',
        revision: 0,
        everyone: false,
        teachers: [t.id],
        files,
      };
      const create = () =>
        request(app)
          .post(base + '/upload')
          .set(a.headers);
      const media = process.env.TEST_TEACHING_MEDIA;
      if (media)
        files.push(
          { kind: 'audio', title: 'Listen', description: '' },
          { kind: 'video', title: 'Watch', description: '' },
        );
      const send = create().field('metadata', JSON.stringify(data)).attach('file0', bytes, 'test.pdf');
      if (media) send.attach('file1', path.join(media, 'test.wav')).attach('file2', path.join(media, 'test.mp4'));
      const { body } = await send.expect(200);
      const url = base + '/' + body.data._id;
      const open = (user) =>
        request(app)
          .post(url + '/view')
          .set(user.headers);
      const patch = (action, revision, extra = {}) =>
        request(app)
          .patch(url)
          .set(a.headers)
          .send({ action, revision, ...extra });
      await request(app).get(base).set(student.headers).expect(403);
      await request(app)
        .post(base + '/upload')
        .set(t.headers)
        .expect(403);
      await patch('publish', 1).expect(409);
      for (const f of files) expect(await tick()).toBe(true);
      await open(t).expect(403);
      await patch('publish', 1).expect(200);
      await open(other).expect(403);
      await request(app)
        .get(url + '/original/0')
        .set(t.headers)
        .expect(403);
      await request(app)
        .get(url + '/original/0')
        .set(a.headers)
        .expect(200);
      await request(app).delete(url).set(t.headers).expect(403);
      await request(app).patch(url).set(t.headers).send({ action: 'publish', revision: 1 }).expect(403);
      await request(app)
        .get(base + '/activity')
        .set(t.headers)
        .expect(403);
      const list = await request(app).get(base).set(t.headers).set('Origin', 'https://other.example').expect(403);
      expect(list.headers['access-control-allow-origin']).toBeUndefined();
      expect((await request(app).get(base).set(t.headers)).body.data.items[0]).not.toHaveProperty('teachers');
      expect((await request(app).get(base).set(other.headers)).body.data.items).toHaveLength(0);
      const session = (await open(t).expect(200)).body.data;
      expect(JSON.stringify(session)).not.toContain('test.pdf');
      const route = url + '/view/' + session.token;
      const get = (user, p) =>
        request(app)
          .get(route + p)
          .set(user.headers);
      await get(other, '/page/1').expect(403);
      await get(t, '/page/2').expect(422);
      const img = await get(t, '/page/1')
        .expect('Content-Type', /image\/jpeg/)
        .expect(200);
      const item = await Lesson.findById(body.data._id);
      expect(img.headers['cache-control']).toContain('no-store');
      await request(app)
        .get('/private-uploads/teaching/' + item.files[0].key + '/original')
        .expect(404);
      await User.updateOne({ _id: t.id }, { status: 'suspended' });
      await get(t, '/page/1').expect(401);
      await User.updateOne({ _id: t.id }, { status: 'active' });
      const decoded = await loadImage(img.body);
      expect(Math.max(decoded.width, decoded.height)).toBe(3200);
      if (media)
        for (const i of [1, 2]) {
          await request(app)
            .get(url + '/original/' + i)
            .set(t.headers)
            .expect(403);
          await get(t, '/stream/' + i + '/index.m3u8').expect(200);
          await get(t, '/stream/' + i + '/0.ts').expect(200);
          await get(other, '/stream/' + i + '/0.ts').expect(403);
        }
      for (let i = 0; i < 63; i++) await get(t, '/page/2').expect(422);
      await get(t, '/page/1').expect(429);
      await View.updateOne({ user: t.id }, { expires: new Date(0) });
      await get(t, '/page/1').expect(403);
      const fresh = (await open(t).expect(200)).body.data;
      await get(t, '/page/1').expect(403);
      await patch('access', 2, { everyone: false, teachers: [] }).expect(200);
      await open(t).expect(403);
      await request(app)
        .get(url + '/view/' + fresh.token + '/page/1')
        .set(t.headers)
        .expect(403);
      await patch('access', 3, { everyone: true, teachers: [] }).expect(200);
      const second = (await open(other).expect(200)).body.data;
      const stamped = await request(app)
        .get(url + '/view/' + second.token + '/page/1')
        .set(other.headers)
        .expect(200);
      expect(stamped.body.equals(img.body)).toBe(true);
      await patch('unpublish', 4).expect(200);
      await request(app)
        .get(url + '/view/' + second.token + '/page/1')
        .set(other.headers)
        .expect(403);
      const replacement = { ...data, title: 'Changed', revision: 5, files: [files[0]] };
      await request(app)
        .post(url + '/upload')
        .set(a.headers)
        .field('metadata', JSON.stringify(replacement))
        .attach('file0', Buffer.from('fake content'), 'fake.pdf')
        .expect(200);
      await tick();
      await patch('publish', 6).expect(409);
      await patch('retry', 6).expect(200);
      await tick();
      await request(app)
        .post(url + '/upload')
        .set(a.headers)
        .field('metadata', JSON.stringify({ ...replacement, revision: 7 }))
        .attach('file0', bytes, 'correct.pdf')
        .expect(200);
      await tick();
      await patch('publish', 8).expect(200);
      await open(t).expect(200);
      await RefreshSession.updateOne({ jti: t.jti }, { revokedAt: new Date() });
      await open(t).expect(401);
      await request(app)
        .get(base + '/activity')
        .set(a.headers)
        .expect(200);
      await request(app).delete(url).set(a.headers).expect(200);
      await tick();
      expect(await Lesson.countDocuments()).toBe(0);
    } finally {
      for (const l of await Lesson.find())
        for (const key of [...l.files.map((f) => f.key), ...l.retired])
          await rm(folder(key), { force: true, recursive: true });
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
  60000,
);
