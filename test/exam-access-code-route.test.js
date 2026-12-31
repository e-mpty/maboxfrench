import express from 'express';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const serviceState = vi.hoisted(() => ({
  decryptCode: vi.fn(),
  generateSessionAccessCodes: vi.fn(),
  loadSessionForStudent: vi.fn()
}));
const authState = vi.hoisted(() => ({ role: 'student' }));

vi.mock('../src/middleware/authenticate.js', () => ({
  authenticateRequest(req, res, next) {
    req.user = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', role: authState.role };
    next();
  },
  requireRoles: (...roles) => (req, res, next) => roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Forbidden' } })
}));
vi.mock('../src/services/exam-service.js', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    decryptCode: serviceState.decryptCode,
    generateSessionAccessCodes: serviceState.generateSessionAccessCodes,
    loadSessionForStudent: serviceState.loadSessionForStudent
  };
});

const { examsRouter } = await import('../src/routes/exams.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');
const { AuditLog } = await import('../src/models/audit-log.js');
const { ExamAccessCode, ExamAttempt, ExamSession, TestTemplate } = await import('../src/models/exam.js');
const app = express();
app.use(express.json());
app.use('/api/v1', examsRouter);
app.use(errorHandler);

describe('administrator-managed examination access codes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.role = 'student';
  });
  afterEach(() => vi.restoreAllMocks());

  it('derives the end on scheduling and edits, counting breaks only once', async () => {
    authState.role = 'admin';
    const path = '/api/v1/exam-sessions/bbbbbbbbbbbbbbbbbbbbbbbb';
    const paper = { subject: 'GRAMMAIRE', status: 'published', durationMinutes: 60,
      exercises: [{ content: 'Test', questions: [] }], toObject: () => ({}) };
    const session = { status: 'draft', program: 'A1', students: ['student'], testNumber: 1,
      papers: [paper], save: vi.fn() };
    vi.spyOn(ExamSession, 'findById').mockReturnValue({ populate: async () => session });
    vi.spyOn(ExamAttempt, 'exists').mockResolvedValue(null);
    vi.spyOn(TestTemplate, 'findById').mockResolvedValue({ tests: [{ testNumber: 1, maximumScore: 100,
      subjects: [{ code: 'GRAMMAIRE', maximumScore: 100 }] }], toObject: () => ({}) });
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});
    const timing = { timezone: 'UTC', accessOpensAt: '2099-01-01T23:30:00Z', totalDurationMinutes: 70, breakMinutes: 10 };
    await request(app).post(path + '/schedule').send({ ...timing, totalDurationMinutes: 0 }).expect(422);
    await request(app).post(path + '/schedule').send(timing).expect(200);
    expect(session.accessClosesAt.toISOString()).toBe('2099-01-02T00:40:00.000Z');
    await request(app).patch(path + '/timing').send({ ...timing, totalDurationMinutes: 90,
      accessClosesAt: '2099-01-05T00:00:00Z' }).expect(200);
    expect(session.accessClosesAt.toISOString()).toBe('2099-01-02T01:00:00.000Z');
  });

  it('lets an admin generate codes before the scheduled opening and see assigned student codes', async () => {
    authState.role = 'admin';
    const session = {
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      program: 'TCF Canada',
      status: 'scheduled',
      students: ['aaaaaaaaaaaaaaaaaaaaaaaa'],
      accessOpensAt: new Date(Date.now() + 60_000),
      accessClosesAt: new Date(Date.now() + 60_000)
    };
    const generatedAt = new Date();
    const codeQuery = {
      select: vi.fn().mockReturnThis(),
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockResolvedValue([{
        student: { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.test' },
        encryptedCode: 'encrypted-code',
        status: 'active',
        generatedAt
      }])
    };
    vi.spyOn(ExamSession, 'findById').mockResolvedValue(session);
    vi.spyOn(ExamAccessCode, 'find').mockReturnValue(codeQuery);
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});
    serviceState.generateSessionAccessCodes.mockResolvedValue(1);
    serviceState.decryptCode.mockReturnValue('retrievable-code');

    const response = await request(app)
      .post(`/api/v1/exam-sessions/${session._id}/access-codes/generate`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      generated: 1,
      items: [{
        student: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.test' },
        code: 'retrievable-code',
        status: 'active'
      }]
    });
    expect(serviceState.generateSessionAccessCodes).toHaveBeenCalledWith(session);
  });

  it('does not allow students to generate access codes', async () => {
    const findSession = vi.spyOn(ExamSession, 'findById');
    const response = await request(app)
      .post('/api/v1/exam-sessions/bbbbbbbbbbbbbbbbbbbbbbbb/access-codes/generate');

    expect(response.status).toBe(403);
    expect(findSession).not.toHaveBeenCalled();
  });

  it('does not expose a student code-retrieval endpoint', async () => {
    const response = await request(app)
      .get('/api/v1/student/exam-sessions/bbbbbbbbbbbbbbbbbbbbbbbb/access-code');

    expect(response.status).toBe(404);
  });

  it('lets a student enter a legacy-active session with a code provided by the admin', async () => {
    const session = {
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      program: 'TCF Canada',
      status: 'active',
      testNumber: 1,
      accessOpensAt: new Date(Date.now() - 60_000),
      accessClosesAt: new Date(Date.now() + 60_000),
      totalDurationMinutes: 30,
      configurationSnapshot: {
        papers: [{ _id: 'cccccccccccccccccccccccc', subject: 'CE' }],
        template: {}
      }
    };
    const attempt = {
      id: 'dddddddddddddddddddddddd',
      toObject: () => ({ _id: 'dddddddddddddddddddddddd', status: 'in_progress' })
    };
    serviceState.loadSessionForStudent.mockResolvedValue(session);
    vi.spyOn(ExamAccessCode, 'findOne').mockResolvedValue({
      _id: 'eeeeeeeeeeeeeeeeeeeeeeee',
      codeHash: createHash('sha256').update('retrievable-code').digest('hex'),
      status: 'active'
    });
    vi.spyOn(ExamAttempt, 'findOne').mockResolvedValue(null);
    vi.spyOn(ExamAttempt, 'create').mockResolvedValue(attempt);
    vi.spyOn(ExamAccessCode, 'updateOne').mockResolvedValue({});
    vi.spyOn(ExamSession, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});

    const response = await request(app)
      .post(`/api/v1/exam-sessions/${session._id}/enter`)
      .send({ code: 'retrievable-code' });

    expect(response.status).toBe(201);
    expect(serviceState.generateSessionAccessCodes).not.toHaveBeenCalled();
    expect(ExamSession.updateOne).toHaveBeenCalledWith(
      { _id: session._id, status: { $in: ['scheduled', 'active', 'completed'] } },
      { $set: { status: 'in_progress' } }
    );
    const createdAttempt = ExamAttempt.create.mock.calls[0][0];
    expect(createdAttempt.expiresAt.getTime()).toBeGreaterThan(session.accessClosesAt.getTime());
  });

  it('explains when a session has not reached its opening time', async () => {
    authState.role = 'student';
    const session = {
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      program: 'TCF Canada',
      status: 'scheduled',
      accessOpensAt: new Date(Date.now() + 60_000),
      accessClosesAt: new Date(Date.now() + 120_000)
    };
    serviceState.loadSessionForStudent.mockResolvedValue(session);

    const response = await request(app)
      .post(`/api/v1/exam-sessions/${session._id}/enter`)
      .send({ code: 'retrievable-code' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EXAM_NOT_OPEN');
  });

  it('does not allow entry after the access window closes', async () => {
    serviceState.loadSessionForStudent.mockResolvedValue({
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      program: 'TCF Canada',
      status: 'completed',
      accessOpensAt: new Date(Date.now() - 120_000),
      accessClosesAt: new Date(Date.now() - 1_000)
    });

    const response = await request(app)
      .post('/api/v1/exam-sessions/bbbbbbbbbbbbbbbbbbbbbbbb/enter')
      .send({ code: 'retrievable-code' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EXAM_ACCESS_WINDOW_CLOSED');
  });

  it('returns a closed-session outcome instead of student access details', async () => {
    const session = {
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      students: ['aaaaaaaaaaaaaaaaaaaaaaaa'],
      status: 'completed',
      program: 'B1',
      accessClosesAt: new Date(Date.now() - 1_000),
      toObject: () => ({ status: 'completed', papers: [{ title: 'Private paper' }], students: ['aaaaaaaaaaaaaaaaaaaaaaaa'], configurationSnapshot: { secret: true } })
    };
    const query = { populate: vi.fn().mockResolvedValue(session) };
    vi.spyOn(ExamSession, 'findById').mockReturnValue(query);
    vi.spyOn(ExamAttempt, 'findOne').mockResolvedValue(null);

    const response = await request(app).get(`/api/v1/exam-sessions/${session._id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.studentOutcome).toBe('missed');
    expect(response.body.data).not.toHaveProperty('papers');
    expect(response.body.data).not.toHaveProperty('students');
    expect(response.body.data).not.toHaveProperty('configurationSnapshot');
  });

  it('marks a closed session completed when the student started a subject', async () => {
    const session = {
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      students: ['aaaaaaaaaaaaaaaaaaaaaaaa'],
      status: 'completed',
      accessClosesAt: new Date(Date.now() - 1_000),
      toObject: () => ({ status: 'completed' })
    };
    const query = { populate: vi.fn().mockResolvedValue(session) };
    const attempt = { status: 'submitted', subjects: [{ code: 'CE', startedAt: new Date(), answers: [] }] };
    vi.spyOn(ExamSession, 'findById').mockReturnValue(query);
    vi.spyOn(ExamAttempt, 'findOne').mockResolvedValue(attempt);

    const response = await request(app).get(`/api/v1/exam-sessions/${session._id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.studentOutcome).toBe('completed');
  });

  it('hides the code form but allows a started attempt to resume after the access window', async () => {
    const session = {
      _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      students: ['aaaaaaaaaaaaaaaaaaaaaaaa'],
      status: 'in_progress',
      accessClosesAt: new Date(Date.now() - 1_000),
      toObject: () => ({ status: 'in_progress' })
    };
    const query = { populate: vi.fn().mockResolvedValue(session) };
    const attempt = {
      id: 'dddddddddddddddddddddddd',
      status: 'in_progress',
      expiresAt: new Date(Date.now() + 60_000),
      subjects: [{ code: 'CE', startedAt: new Date(), answers: [] }]
    };
    vi.spyOn(ExamSession, 'findById').mockReturnValue(query);
    vi.spyOn(ExamAttempt, 'findOne').mockResolvedValue(attempt);

    const response = await request(app).get(`/api/v1/exam-sessions/${session._id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.studentOutcome).toBe('in_progress');
    expect(response.body.data.studentAttemptId).toBe(attempt.id);
  });

  it('allows admins to read answers but not update them', async () => {
    authState.role = 'admin';
    const attempt = {
      toObject: () => ({ subjects: [{ code: 'EE', answers: [{ questionId: 'question-id', response: 'Student response' }] }], paperSnapshots: [] })
    };
    const query = { populate: vi.fn().mockResolvedValue(attempt) };
    vi.spyOn(ExamAttempt, 'findById').mockReturnValue(query);

    const detail = await request(app).get('/api/v1/admin/exam-attempts/cccccccccccccccccccccccc');
    const update = await request(app)
      .patch('/api/v1/exam-attempts/cccccccccccccccccccccccc/answers')
      .send({ subjectCode: 'EE', questionId: 'question-id', response: 'Changed response' });

    expect(detail.status).toBe(200);
    expect(detail.body.data.subjects[0].answers[0].response).toBe('Student response');
    expect(update.status).toBe(403);
  });

  it('resolves a malformed UI question ID from its exercise and question numbers', async () => {
    const questionId = 'eeeeeeeeeeeeeeeeeeeeeeee';
    const subject = { code: 'CO', status: 'in_progress', expiresAt: new Date(Date.now() + 60_000), answers: [] };
    const attempt = {
      student: 'aaaaaaaaaaaaaaaaaaaaaaaa', status: 'in_progress', expiresAt: new Date(Date.now() + 600_000),
      subjects: [subject],
      paperSnapshots: [{ subject: 'CO', exercises: [{ exerciseNumber: 1, questions: [{ _id: questionId, questionNumber: 1 }] }] }],
      save: vi.fn().mockResolvedValue(undefined)
    };
    vi.spyOn(ExamAttempt, 'findById').mockResolvedValue(attempt);

    const response = await request(app)
      .patch('/api/v1/exam-attempts/dddddddddddddddddddddddd/answers')
      .send({ subjectCode: 'CO', questionId: '[object Object]', exerciseNumber: 1, questionNumber: 1, response: '18 h' });

    expect(response.status).toBe(200);
    expect(subject.answers).toMatchObject([{ questionId, response: '18 h' }]);
    expect(attempt.save).toHaveBeenCalledOnce();
  });

});
