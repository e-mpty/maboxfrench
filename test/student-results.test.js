import { randomUUID } from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { studentResult } from '../src/services/student-results.js';
import { ExamResult, ExamAttempt } from '../src/models/exam.js';
import { User } from '../src/models/user.js';
import { dashboardsRouter } from '../src/routes/dashboards.js';
import attempts from '../src/routes/exams/attempts.js';
import { errorHandler } from '../src/middleware/error-handler.js';

vi.mock('../src/middleware/authenticate.js', async original => ({
  ...await original(),
  authenticateRequest(req, res, next) {
    req.user = { id: '111111111111111111111111', role: req.get('X-Role') || 'student' };
    next();
  }
}));

const subjects = [
  { code: 'EE', score: 20, maximumScore: 25, status: 'confirmed', gradingType: 'manual' },
  { code: 'CE', score: 0, maximumScore: 25, status: 'awaiting_release', gradingType: 'automatic' }
];
const previous = { program: 'TCF Canada', testNumber: 1, status: 'pending', subjects, createdAt: new Date('2026-12-31T23:34:56.149Z') };

it('counts automatic zeroes and only exempts complete pre-existing Test 1 grades', () => {
  expect(studentResult(previous)).toMatchObject({ totalScore: 20, maximumScore: 50, averageOutOfTen: 4 });
  expect(studentResult({ ...previous, testNumber: 2 })).toBeNull();
  expect(studentResult({ ...previous, createdAt: new Date('2027-01-02') })).toBeNull();
  expect(studentResult({ ...previous, requiresConfirmation: true })).toBeNull();
  expect(studentResult({ ...previous, subjects: [{ maximumScore: 25 }] })).toBeNull();
  expect(studentResult({ ...previous, status: 'published', subjects: [subjects[1]] }).averageOutOfTen).toBe(0);
});

it.runIf(process.env.TEST_MONGO_URI)('gates all student result routes on admin confirmation and hides later edits', async () => {
  const dbName = 'result_visibility_' + randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  try {
    const app = express().use(express.json()).use(dashboardsRouter).use(attempts).use(errorHandler);
    const student = new mongoose.Types.ObjectId('111111111111111111111111');
    const template = new mongoose.Types.ObjectId();
    await User.collection.insertOne({ _id: student, currentLevel: previous.program });
    await ExamResult.collection.insertOne({ ...previous, student, template, examSession: new mongoose.Types.ObjectId() });
    const examSession = new mongoose.Types.ObjectId();
    const next = await ExamResult.create({
      student, template, examSession, testNumber: 2, program: previous.program, status: 'awaiting_confirmation', releaseAt: new Date(Date.now() + 86400000),
      subjects: subjects.map(s => ({ ...s, score: 0 }))
    });
    const attempt = await ExamAttempt.collection.insertOne({
      student, examSession, status: 'submitted', subjects: [{ code: 'CE', score: 0, feedback: 'private', answers: [{ isCorrect: false }] }]
    });
    const get = async path => (await request(app).get('/student/' + path).expect(200)).body.data;
    const studentPath = '/student/exam-results/' + next.id;
    const adminPath = '/admin/exam-results/' + next.id;
    expect((await get('dashboard')).results).toMatchObject([{ testNumber: 1, averageOutOfTen: 4, subjects: [{score:20},{score:0}] }]);
    expect(await get('tests')).toHaveLength(1);
    expect(await get('exam-results')).toHaveLength(1);
    await request(app).get(studentPath).expect(404);
    const snapshot = await request(app).get('/exam-attempts/' + attempt.insertedId).expect(200);
    const submitted = snapshot.body.data.subjects[0];
    expect(submitted).not.toHaveProperty('score');
    expect(submitted).not.toHaveProperty('feedback');
    expect(submitted.answers[0]).not.toHaveProperty('isCorrect');
    await request(app).post(adminPath + '/confirm').set('X-Role', 'teacher').expect(403);
    await request(app).post(adminPath + '/confirm').set('X-Role', 'admin').expect(200);
    expect((await get('dashboard')).results).toHaveLength(2);
    expect(await get('exam-results/' + next.id)).toMatchObject({ averageOutOfTen: 0, totalScore: 0 });
    await request(app).patch(adminPath).set('X-Role', 'admin').send({ subjects: [{ code: 'EE', score: 18, status: 'confirmed' }] }).expect(200);
    await request(app).get(studentPath).expect(404);
  } finally {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
