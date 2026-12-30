import express from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  userCreate: vi.fn(),
  userFindById: vi.fn(),
  batchFindById: vi.fn(),
  batchFind: vi.fn(),
  batchFindLimit: vi.fn(),
  auditCreate: vi.fn(),
  hash: vi.fn()
}));

vi.mock('../src/middleware/authenticate.js', () => ({
  authenticateRequest(req, res, next) {
    req.user = { id: 'admin-test-id', role: 'admin' };
    next();
  },
  requireRoles: (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.sendStatus(403)
}));
vi.mock('../src/models/user.js', () => ({ User: { create: mocks.userCreate, findById: mocks.userFindById } }));
vi.mock('../src/models/institute.js', () => ({
  Batch: { findById: mocks.batchFindById, find: mocks.batchFind },
  Enrollment: {}
}));
vi.mock('../src/models/audit-log.js', () => ({ AuditLog: { create: mocks.auditCreate } }));
vi.mock('argon2', () => ({ default: { hash: mocks.hash } }));

const { usersRouter } = await import('../src/routes/users.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');
const app = express();
app.use(express.json());
app.use('/api/v1/users', usersRouter);
app.use(errorHandler);

const studentRequest = overrides => ({
  firstName: 'Test',
  lastName: 'Student',
  email: 'student-route-test@example.invalid',
  password: 'Temporary-Test-Password-123!',
  role: 'student',
  currentLevel: 'A1',
  ...overrides
});

describe('POST /api/v1/users student creation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userCreate.mockImplementation(async values => ({
      ...values,
      id: 'created-student-id',
      toObject: () => ({ ...values, _id: 'created-student-id' })
    }));
    mocks.batchFindById.mockResolvedValue(null);
    mocks.batchFind.mockImplementation(() => ({ limit: mocks.batchFindLimit }));
    mocks.batchFindLimit.mockResolvedValue([]);
    mocks.auditCreate.mockResolvedValue({});
    mocks.hash.mockResolvedValue('hashed-password');
  });

  afterEach(() => vi.restoreAllMocks());

  it('creates a student when currentBatch is an exact batch name', async () => {
    const batch = { _id: 'resolved-batch-id', status: 'active', level: 'A1' };
    mocks.batchFindLimit.mockResolvedValue([batch]);

    const response = await request(app).post('/api/v1/users').send(studentRequest({ currentBatch: 'Spring A1' }));

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ role: 'student', currentLevel: 'A1' });
    expect(mocks.userCreate).toHaveBeenCalledWith(expect.objectContaining({ currentBatch: batch._id }));
    expect(response.body.error).toBeUndefined();
  });

  it('creates a student when currentBatch is a valid batch ObjectId', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const batch = { _id: id, status: 'active', level: 'A1' };
    mocks.batchFindById.mockResolvedValue(batch);

    const response = await request(app).post('/api/v1/users').send(studentRequest({ currentBatch: id }));

    expect(response.status).toBe(201);
    expect(mocks.batchFindById).toHaveBeenCalledWith(id);
    expect(mocks.userCreate).toHaveBeenCalledWith(expect.objectContaining({ currentBatch: id }));
  });

  it('returns a validation error, not a CastError, for an unknown batch value', async () => {
    const response = await request(app).post('/api/v1/users').send(studentRequest({ currentBatch: 'not-a-batch' }));

    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({ code: 'INVALID_BATCH' });
    expect(response.body.error.message).not.toBe('Invalid resource identifier');
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it('creates a student without a batch when the optional value is omitted', async () => {
    const response = await request(app).post('/api/v1/users').send(studentRequest());

    expect(response.status).toBe(201);
    expect(mocks.userCreate).toHaveBeenCalledWith(expect.objectContaining({ role: 'student', currentBatch: undefined }));
  });

  it('allows an administrator to create an administrator account without student assignments', async () => {
    const response = await request(app).post('/api/v1/users').send(studentRequest({ role: 'admin', currentLevel: undefined }));

    expect(response.status).toBe(201);
    expect(mocks.userCreate).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin', currentBatch: undefined, currentLevel: undefined }));
  });

  it('sets a student temporary password through the POST reset-password route and hashes it', async () => {
    const student = { role: 'student', tokenVersion: 0, save: vi.fn().mockResolvedValue(undefined) };
    mocks.userFindById.mockReturnValue({ select: vi.fn().mockResolvedValue(student) });
    mocks.hash.mockResolvedValue('secure-hash');

    const response = await request(app).post('/api/v1/users/student-id/reset-password').send({ password: 'New-Temporary-Password-2026!' });

    expect(response.status).toBe(200);
    expect(mocks.hash).toHaveBeenCalledWith('New-Temporary-Password-2026!', expect.any(Object));
    expect(student.passwordHash).toBe('secure-hash');
    expect(student.mustChangePassword).toBe(true);
    expect(student.tokenVersion).toBe(1);
    expect(student.save).toHaveBeenCalledOnce();
  });
});
