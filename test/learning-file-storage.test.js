import express from 'express';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa', role: 'admin' }));

vi.mock('../src/middleware/authenticate.js', () => ({
  authenticateRequest(req, res, next) {
    req.user = { ...authState };
    next();
  },
  requireRoles: (...roles) => (req, res, next) => roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Forbidden' } })
}));
vi.mock('../src/models/audit-log.js', () => ({ AuditLog: { create: vi.fn().mockResolvedValue({}) } }));

const configuredFileStorageDir = process.env.FILE_STORAGE_DIR;
const testStorageDir = await mkdtemp(path.join(os.tmpdir(), 'mabox-learning-files-'));
process.env.FILE_STORAGE_DIR = testStorageDir;
const { AuditLog } = await import('../src/models/audit-log.js');
const { Resource } = await import('../src/models/learning.js');
const { filePathForKey } = await import('../src/storage/local-files.js');
const { learningRouter } = await import('../src/routes/learning.js');
const { privateFilesRouter } = await import('../src/routes/private-files.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');

const app = express();
app.use(express.json());
app.use('/api/v1', learningRouter);
app.use('/api/v1/private-files', privateFilesRouter);
app.use(errorHandler);

afterAll(async () => {
  if (configuredFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = configuredFileStorageDir;
  await rm(testStorageDir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.restoreAllMocks();
  authState.role = 'admin';
  vi.spyOn(AuditLog, 'create').mockResolvedValue({});
});

describe('learning resource local storage', () => {
  it('stores Multer uploads privately and serves them using an authorized short-lived URL', async () => {
    let storedResource;
    vi.spyOn(Resource, 'create').mockImplementation(async values => {
      storedResource = { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', ...values };
      return storedResource;
    });

    const upload = await request(app)
      .post('/api/v1/resources')
      .field('title', 'Practice worksheet')
      .field('type', 'document')
      .field('visibility', 'students_and_teachers')
      .attach('file', Buffer.from('%PDF-1.7 worksheet'), { filename: 'worksheet.pdf', contentType: 'application/pdf' });

    expect(upload.status).toBe(201);
    expect(upload.body.data.file).not.toHaveProperty('storageKey');
    expect(storedResource.file.storageKey).toMatch(/^[0-9a-f-]{36}$/i);
    await expect(stat(filePathForKey(storedResource.file.storageKey))).resolves.toBeDefined();

    vi.spyOn(Resource, 'findById').mockResolvedValue(storedResource);
    const download = await request(app).get(`/api/v1/resources/${storedResource.id}/download`);

    expect(download.status).toBe(200);
    const filePath = new URL(download.body.data.url, 'http://api.example/api/v1/').pathname;
    const fileResponse = await request(app).get(filePath);
    expect(fileResponse.status).toBe(200);
    expect(fileResponse.body.toString()).toBe('%PDF-1.7 worksheet');
    expect(fileResponse.headers['content-disposition']).toContain('attachment;');
  });
});
