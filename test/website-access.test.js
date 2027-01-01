import express from 'express';
import { randomUUID } from 'node:crypto';
import { writeFile, unlink } from 'node:fs/promises';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { User } from '../src/models/user.js';
import { RefreshSession } from '../src/models/refresh-session.js';
import { WebsiteContent, Testimonial } from '../src/models/website.js';
import { websiteRouter } from '../src/routes/website.js';
import { privateFilesRouter } from '../src/routes/private-files.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { filePathForKey } from '../src/storage/local-files.js';

const app = express().use(express.json()).use('/private-files', privateFilesRouter).use(websiteRouter).use(errorHandler);

it('blocks anonymous submissions, moderation and website resource requests', async () => {
  await request(app).post('/testimonials').expect(401);
  await request(app).get('/admin/testimonials').expect(401);
  await request(app).get('/website-content/resources').expect(401);
  await request(app).get('/website-content/resources/example/download').expect(401);
});

it.runIf(process.env.TEST_MONGO_URI)('moderates submissions and limits resource files to the requesting account', async () => {
  const dbName = 'website_access_' + randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  const key = randomUUID();
  const auth = async role => {
    const user = new mongoose.Types.ObjectId();
    const jti = randomUUID();
    await User.collection.insertOne({ _id: user, role, email: jti + '@example.test', firstName: 'Test', lastName: 'Author', status: 'active', tokenVersion: 0 });
    await RefreshSession.collection.insertOne({ user, jti, expiresAt: new Date(Date.now() + 60000) });
    return 'Bearer ' + jwt.sign({ sub: String(user), ver: 0, jti }, env.JWT_ACCESS_SECRET,
      { issuer: 'maboxfrench-api', audience: 'maboxfrench-client', expiresIn: 60 });
  };
  try {
    const student = await auth('student');
    const admin = await auth('admin');
    const teacher = await auth('teacher');
    const resource = { _id: 'one', titleEn: 'Private file', storageKey: key, source: 'upload', mimeType: 'text/plain' };
    await WebsiteContent.create({ key: 'main', sections: { testimonials: [{ name: 'Existing' }],
      resources: [resource, { ...resource, _id: 'hidden', visible: false }] } });
    const publicData = async () => (await request(app).get('/website-content/public').expect(200)).body.data;
    const submit = body => request(app).post('/testimonials').set('Authorization', student).send(body);
    await submit({ content: ' ' }).expect(422);
    await submit({ content: 'Nice', status: 'approved' }).expect(422);
    await submit({ content: 'Very helpful' }).expect(201);
    const pending = await publicData();
    expect(pending.testimonials).toHaveLength(1);
    expect(pending).not.toHaveProperty('resources');
    const [item] = (await request(app).get('/admin/testimonials').set('Authorization', admin).expect(200)).body.data;
    expect(item).toMatchObject({ name: 'Test Author', content: 'Very helpful', status: 'pending' });
    expect(item.createdAt).toBeTruthy();
    const path = '/admin/testimonials/' + item._id;
    for (const token of [student, teacher]) {
      await request(app).get('/admin/testimonials').set('Authorization', token).expect(403);
      await request(app).patch(path + '/approve').set('Authorization', token).expect(403);
      await request(app).delete(path).set('Authorization', token).expect(403);
    }
    const approved = await request(app).patch(path + '/approve').set('Authorization', admin).expect(200);
    expect(approved.body.data.approvedAt).toBeTruthy();
    const reviews = (await publicData()).testimonials;
    expect(reviews.map(r => r.name)).toEqual(['Existing', 'Test Author']);
    expect(reviews[1]).not.toHaveProperty('author');
    await request(app).delete(path).set('Authorization', admin).expect(200);
    expect(await Testimonial.countDocuments()).toBe(0);
    expect((await publicData()).testimonials).toHaveLength(1);
    const remaining = async () => (await request(app).get('/testimonials/remaining').set('Authorization', student).expect(200)).body.data.remaining;
    expect(await remaining()).toBe(3);
    const concurrent = await Promise.all(Array.from({ length: 5 }, (_, i) => submit({ content: 'Review ' + i })));
    expect(concurrent.map(result => result.status).sort()).toEqual([201, 201, 201, 409, 409]);
    expect(await remaining()).toBe(0);
    const first = await Testimonial.findOne();
    await request(app).patch('/admin/testimonials/' + first.id + '/approve').set('Authorization', admin).expect(200);
    await submit({ content: 'Fourth' }).expect(409);
    const other = await auth('student');
    await request(app).post('/testimonials').set('Authorization', other).send({ content: 'Independent' }).expect(201);
    await request(app).delete('/admin/testimonials/' + first.id).set('Authorization', admin).expect(200);
    expect(await remaining()).toBe(1);
    await submit({ content: 'Replacement' }).expect(201);
    expect(await remaining()).toBe(0);
    const list = await request(app).get('/website-content/resources').set('Authorization', student).expect(200);
    expect(list.body.data).toEqual([{ _id: 'one', titleEn: 'Private file', source: 'upload' }]);
    await request(app).get('/website-content/resources/hidden/download').set('Authorization', student).expect(404);
    const result = await request(app).get('/website-content/resources/one/download').set('Authorization', student).expect(200);
    const url = '/' + result.body.data.url;
    await writeFile(filePathForKey(key), 'protected', { flag: 'wx' });
    await request(app).get(url).expect(401);
    await request(app).get(url).set('Authorization', teacher).expect(403);
    await request(app).get(url).set('Authorization', student).expect(200, 'protected');
    await RefreshSession.deleteMany({});
    await request(app).get(url).set('Authorization', student).expect(401);
  } finally {
    await unlink(filePathForKey(key)).catch(() => {});
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
