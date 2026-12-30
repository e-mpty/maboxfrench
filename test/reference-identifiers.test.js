import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/middleware/authenticate.js', () => ({
  authenticateRequest(req, res, next) {
    req.user = { id: 'admin-test-id', role: 'admin' };
    next();
  },
  requireRoles: () => (req, res, next) => next()
}));
vi.mock('../src/models/institute.js', () => ({
  AdmissionRequest: {},
  Batch: {},
  Enrollment: {},
  FinancialRecord: {}
}));
vi.mock('../src/models/user.js', () => ({ User: {} }));
vi.mock('../src/models/audit-log.js', () => ({ AuditLog: {} }));
vi.mock('../src/models/exam.js', () => ({
  ExamAccessCode: {},
  ExamAttempt: {},
  ExamResult: {},
  ExamSession: {},
  QuestionPaper: {},
  TestTemplate: {}
}));
vi.mock('../src/services/exam-service.js', () => ({
  autoGrade: vi.fn(),
  decryptCode: vi.fn(),
  finalizeExpiredAttempt: vi.fn(),
  generateSessionAccessCodes: vi.fn(),
  isAutoGradable: vi.fn(),
  loadSessionForStudent: vi.fn(),
  sanitizePaper: vi.fn(),
  syncAttemptStatus: vi.fn(),
  updateResultForAttempt: vi.fn()
}));

const { instituteRouter } = await import('../src/routes/institute.js');
const { examsRouter } = await import('../src/routes/exams.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');
const app = express();
app.use(express.json());
app.use('/api/v1', instituteRouter, examsRouter);
app.use(errorHandler);

describe('form resource identifiers', () => {
  it('rejects invalid enrollment references before querying MongoDB', async () => {
    const response = await request(app).post('/api/v1/enrollments').send({
      student: 'Jean Dupont',
      batch: 'Spring A1',
      startDate: '2026-12-28'
    });

    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Request validation failed' });
    expect(response.body.error.details.map(issue => issue.field)).toEqual(expect.arrayContaining(['student', 'batch']));
  });

  it('rejects invalid teacher and financial student references', async () => {
    const batch = await request(app).post('/api/v1/batches').send({
      name: 'Spring A1',
      level: 'A1',
      timezone: 'UTC',
      startDate: '2027-01-01',
      endDate: '2027-02-01',
      teacher: 'not-an-id'
    });
    const finance = await request(app).post('/api/v1/financial-records').send({
      amount: 100,
      currency: 'INR',
      date: '2026-12-28',
      description: 'Course fee',
      type: 'revenue',
      category: 'tuition',
      student: 'not-an-id'
    });

    expect(batch.status).toBe(422);
    expect(batch.body.error.details.map(issue => issue.field)).toContain('teacher');
    expect(finance.status).toBe(422);
    expect(finance.body.error.details.map(issue => issue.field)).toContain('student');
  });

  it('rejects invalid exam template, paper, and student references', async () => {
    const session = await request(app).post('/api/v1/exam-sessions').send({
      name: 'A1 test',
      program: 'A1',
      testNumber: 1,
      template: 'not-a-template',
      papers: ['not-a-paper']
    });
    const assignment = await request(app)
      .post('/api/v1/exam-sessions/0123456789abcdef01234567/assign-students')
      .send({ studentIds: ['not-a-student'] });

    expect(session.status).toBe(422);
    expect(session.body.error.details.map(issue => issue.field)).toEqual(expect.arrayContaining(['template', 'papers.0']));
    expect(assignment.status).toBe(422);
    expect(assignment.body.error.details.map(issue => issue.field)).toContain('studentIds.0');
  });
});
