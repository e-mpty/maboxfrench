import { randomUUID } from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { dashboardsRouter } from '../src/routes/dashboards.js';
import { User } from '../src/models/user.js';
import { ExamSession } from '../src/models/exam.js';

vi.mock('../src/middleware/authenticate.js', async original => ({
  ...await original(),
  authenticateRequest(req, res, next) {
    req.user = { id: '111111111111111111111111', role: 'student' };
    next();
  }
}));

it.runIf(process.env.TEST_MONGO_URI)('shows an assigned draft only until a confirmed exam is available', async () => {
  const dbName = 'next_test_' + randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  try {
    const app = express().use(dashboardsRouter);
    const exams = async () => (await request(app).get('/student/dashboard').expect(200)).body.data.examinations;
    const student = new mongoose.Types.ObjectId('111111111111111111111111');
    await User.collection.insertOne({ _id: student, currentLevel: 'TCF Canada' });
    const session = { students: [student], program: 'TCF Canada', testNumber: 1, timezone: 'Asia/Kolkata' };
    const now = Date.now();
    await ExamSession.collection.insertMany([
      { ...session, status: 'draft', students: [new mongoose.Types.ObjectId()] },
      { ...session, status: 'scheduled', accessClosesAt: new Date(now - 1000) },
      { ...session, status: 'cancelled', accessClosesAt: new Date(now + 60000) }
    ]);
    expect(await exams()).toEqual([]);
    await ExamSession.collection.insertOne({ ...session, status: 'draft', oralExam: { meetingLink: 'private', scheduledAt: new Date(now), tasks: [{ instructions: 'private' }] } });
    const [draft] = await exams();
    expect(draft).toMatchObject({ status: 'draft', testNumber: 1 });
    expect(draft.oralExam).toEqual({ scheduledAt: new Date(now).toISOString() });
    expect(draft.timezone).toBe('Asia/Kolkata');
    await ExamSession.collection.insertMany([2, 1].map(testNumber => ({
      ...session, testNumber, status: 'scheduled', accessOpensAt: new Date(now + testNumber * 60000),
      accessClosesAt: new Date(now + 3600000)
    })));
    const scheduled = await exams();
    expect(scheduled.map(s => s.testNumber)).toEqual([1, 2]);
    expect(scheduled[0]).toMatchObject({ timezone: 'Asia/Kolkata', accessOpensAt: new Date(now + 60000).toISOString() });
  } finally {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
