import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  userFindOne: vi.fn(),
  userUpdateOne: vi.fn(),
  userExists: vi.fn(),
  batchFindOne: vi.fn(),
  batchCreate: vi.fn(),
  batchUpdate: vi.fn(),
  enrollmentExists: vi.fn(),
  enrollmentCreate: vi.fn(),
  enrollmentDeleteOne: vi.fn(),
  auditCreate: vi.fn()
}));

vi.mock('../src/middleware/authenticate.js', () => ({
  authenticateRequest(req, res, next) {
    req.user = { id: 'admin-test-id', role: 'admin' };
    next();
  },
  requireRoles: () => (req, res, next) => next()
}));
vi.mock('../src/models/institute.js', () => ({
  AdmissionRequest: {},
  Batch: { findOne: mocks.batchFindOne, create: mocks.batchCreate, findByIdAndUpdate: mocks.batchUpdate },
  Enrollment: { exists: mocks.enrollmentExists, create: mocks.enrollmentCreate, deleteOne: mocks.enrollmentDeleteOne },
  FinancialRecord: {}
}));
vi.mock('../src/models/user.js', () => ({ User: { findOne: mocks.userFindOne, updateOne: mocks.userUpdateOne, exists: mocks.userExists } }));
vi.mock('../src/models/audit-log.js', () => ({ AuditLog: { create: mocks.auditCreate } }));
vi.mock('../src/services/institute-service.js', () => ({ resolveBatchIdentifier: vi.fn() }));

const { instituteRouter } = await import('../src/routes/institute.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');
const app = express();
app.use(express.json());
app.use('/api/v1', instituteRouter);
app.use(errorHandler);

describe('Batch descriptions', () => {
  const batch = { name: 'Morning', level: 'A1', timezone: 'Asia/Kolkata', startDate: '2027-01-01', endDate: '2027-04-01' };

  it('saves a multiline description and lets an admin clear it later', async () => {
    mocks.batchCreate.mockImplementationOnce(async body => ({ ...body, id: 'batch' }));
    const description = 'Conversation practice\nMondays at 9';
    const created = await request(app).post('/api/v1/batches').send({ ...batch, description }).expect(201);
    expect(created.body.data.description).toBe(description);
    mocks.batchUpdate.mockImplementationOnce(async (id, update) => ({ id, ...update.$set }));
    const updated = await request(app).patch('/api/v1/batches/batch').send({ description: '' }).expect(200);
    expect(updated.body.data.description).toBe('');
  });
});

describe('POST /api/v1/enrollments', () => {
  let maxConcurrentQueries;

  beforeEach(() => {
    vi.clearAllMocks();
    delete mongoose.connection.client;
    let activeQueries = 0;
    maxConcurrentQueries = 0;
    const query = value => ({
      session: vi.fn(async () => {
        activeQueries++;
        maxConcurrentQueries = Math.max(maxConcurrentQueries, activeQueries);
        await new Promise(resolve => setTimeout(resolve, 2));
        activeQueries--;
        return value;
      })
    });
    const student = {
      _id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      academicHistory: [],
      save: vi.fn().mockResolvedValue(undefined)
    };
    mocks.userFindOne.mockReturnValue(query(student));
    mocks.batchFindOne.mockReturnValue(query({ _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', level: 'A1' }));
    mocks.enrollmentExists.mockReturnValue(query(null));
    mocks.enrollmentCreate.mockResolvedValue([{
      _id: 'cccccccccccccccccccccccc',
      id: 'cccccccccccccccccccccccc'
    }]);
    mocks.enrollmentDeleteOne.mockResolvedValue({ deletedCount: 1 });
    mocks.auditCreate.mockResolvedValue([]);
    vi.spyOn(mongoose, 'startSession').mockResolvedValue({
      withTransaction: async callback => callback(),
      endSession: vi.fn().mockResolvedValue(undefined)
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete mongoose.connection.client;
  });

  it('creates the enrollment using sequential operations within the transaction', async () => {
    const response = await request(app).post('/api/v1/enrollments').send({
      student: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      batch: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      startDate: '2026-12-28'
    });

    expect(response.status).toBe(201);
    expect(response.body.data._id).toBe('cccccccccccccccccccccccc');
    expect(maxConcurrentQueries).toBe(1);
    expect(mocks.enrollmentCreate).toHaveBeenCalledOnce();
    expect(mocks.auditCreate).toHaveBeenCalledOnce();
  });

  it('creates an enrollment on a standalone MongoDB server without opening a transaction', async () => {
    const student = {
      _id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      currentLevel: 'A2',
      currentBatch: 'dddddddddddddddddddddddd',
      academicHistory: []
    };
    const batch = { _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', level: 'A1' };
    mongoose.connection.client = { topology: { description: { type: 'Single' } } };
    mocks.userFindOne.mockResolvedValue(student);
    mocks.batchFindOne.mockResolvedValue(batch);
    mocks.enrollmentExists.mockResolvedValue(null);
    mocks.userUpdateOne.mockResolvedValue({ modifiedCount: 1 });

    const response = await request(app).post('/api/v1/enrollments').send({
      student: student._id,
      batch: batch._id,
      startDate: '2026-12-28'
    });

    expect(response.status).toBe(201);
    expect(mongoose.startSession).not.toHaveBeenCalled();
    expect(mocks.userUpdateOne).toHaveBeenCalledWith(
      expect.objectContaining({ currentEnrollment: { $in: [null] } }),
      expect.objectContaining({
        $set: expect.objectContaining({ currentLevel: 'A1', currentBatch: batch._id }),
        $push: { academicHistory: expect.objectContaining({ level: 'A1', batch: batch._id }) }
      }),
      { runValidators: true }
    );
    expect(mocks.auditCreate).toHaveBeenCalledOnce();
    expect(mocks.enrollmentDeleteOne).not.toHaveBeenCalled();
  });

  it('rolls back standalone writes when auditing fails', async () => {
    const student = {
      _id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      currentLevel: 'A2',
      currentBatch: 'dddddddddddddddddddddddd',
      academicHistory: []
    };
    const batch = { _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', level: 'A1' };
    mongoose.connection.client = { topology: { description: { type: 'Single' } } };
    mocks.userFindOne.mockResolvedValue(student);
    mocks.batchFindOne.mockResolvedValue(batch);
    mocks.enrollmentExists.mockResolvedValue(null);
    mocks.userUpdateOne
      .mockResolvedValueOnce({ modifiedCount: 1 })
      .mockResolvedValueOnce({ modifiedCount: 1 });
    mocks.auditCreate.mockRejectedValue(new Error('Audit insert failed'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app).post('/api/v1/enrollments').send({
      student: student._id,
      batch: batch._id,
      startDate: '2026-12-28'
    });

    expect(response.status).toBe(500);
    expect(mocks.userUpdateOne).toHaveBeenCalledTimes(2);
    expect(mocks.userUpdateOne.mock.calls[1][0]).toMatchObject({ currentEnrollment: 'cccccccccccccccccccccccc' });
    expect(mocks.userUpdateOne.mock.calls[1][1].$pull).toEqual({ academicHistory: { enrollment: 'cccccccccccccccccccccccc' } });
    expect(mocks.enrollmentDeleteOne).toHaveBeenCalledWith({ _id: 'cccccccccccccccccccccccc' });
  });
});
