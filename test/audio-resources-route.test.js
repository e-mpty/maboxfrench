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
vi.mock('../src/storage/local-files.js', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    deletePrivateFile: vi.fn(actual.deletePrivateFile),
    getPrivatePlaybackUrl: vi.fn(async key => `https://audio.example/${key}`)
  };
});

const configuredAudioLimit = process.env.QUESTION_PAPER_AUDIO_MAX_BYTES;
const configuredFileStorageDir = process.env.FILE_STORAGE_DIR;
const testStorageDir = await mkdtemp(path.join(os.tmpdir(), 'mabox-audio-tests-'));
process.env.QUESTION_PAPER_AUDIO_MAX_BYTES = String(1024 * 1024);
process.env.FILE_STORAGE_DIR = testStorageDir;
const { AuditLog } = await import('../src/models/audit-log.js');
const { ExamAttempt, ExamSession, QuestionPaper } = await import('../src/models/exam.js');
const { deletePrivateFile, filePathForKey, getPrivatePlaybackUrl } = await import('../src/storage/local-files.js');
const { examsRouter } = await import('../src/routes/exams.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');

const app = express();
app.use(express.json());
app.use('/api/v1', examsRouter);
app.use(errorHandler);

let paper;

afterAll(() => {
  if (configuredAudioLimit === undefined) delete process.env.QUESTION_PAPER_AUDIO_MAX_BYTES;
  else process.env.QUESTION_PAPER_AUDIO_MAX_BYTES = configuredAudioLimit;
  if (configuredFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = configuredFileStorageDir;
  return rm(testStorageDir, { recursive: true, force: true });
});

function makePaper(status = 'draft') {
  const value = new QuestionPaper({
    _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
    program: 'TCF Canada',
    testNumber: 1,
    subject: 'CO',
    title: 'Listening test',
    durationMinutes: 10,
    status,
    createdBy: 'cccccccccccccccccccccccc',
    exercises: []
  });
  vi.spyOn(value, 'save').mockResolvedValue(value);
  return value;
}

describe('question-paper audio resources', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    authState.id = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    authState.role = 'admin';
    paper = makePaper();
    vi.spyOn(QuestionPaper, 'findById').mockImplementation(async () => paper);
    vi.spyOn(QuestionPaper, 'exists').mockResolvedValue(null);
    vi.spyOn(ExamSession, 'exists').mockResolvedValue(null);
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});
  });

  it('adds external audio without fetching or uploading it', async () => {
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .send({
        source: 'external_url',
        title: 'Announcement one',
        url: 'https://cdn.example.com/listening/one.m4a',
        mimeType: 'audio/mp4',
        durationSeconds: 42
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      type: 'audio',
      source: 'external_url',
      title: 'Announcement one',
      url: 'https://cdn.example.com/listening/one.m4a',
      mimeType: 'audio/mp4',
      durationSeconds: 42,
      order: 0
    });
    expect(paper.resources).toHaveLength(1);
  });

  it('accepts an HTTP external URL without server-side fetching', async () => {
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .send({
        source: 'external_url',
        title: 'HTTP recording',
        url: 'http://cdn.example.com/listening.mp3',
        mimeType: 'audio/mpeg'
      });

    expect(response.status).toBe(201);
    expect(response.body.data.url).toBe('http://cdn.example.com/listening.mp3');
    expect(paper.resources[0].storageKey).toBeUndefined();
  });

  it('rejects non-HTTP external URLs', async () => {
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .send({ source: 'external_url', title: 'Bad link', url: 'javascript:alert(1)', mimeType: 'audio/mpeg' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(paper.save).not.toHaveBeenCalled();
  });

  it('uploads signature-validated audio and does not expose the storage key', async () => {
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .field('title', 'Uploaded announcement')
      .attach('file', Buffer.from('ID3\x04\x00\x00'), { filename: 'announcement.mp3', contentType: 'audio/mpeg' });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      type: 'audio',
      source: 'upload',
      title: 'Uploaded announcement',
      originalFilename: 'announcement.mp3',
      mimeType: 'audio/mpeg',
      fileSize: 6
    });
    expect(response.body.data).not.toHaveProperty('storageKey');
    await expect(stat(filePathForKey(paper.resources[0].storageKey))).resolves.toBeDefined();
  });

  it('rejects audio whose bytes do not match its MIME type', async () => {
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .field('title', 'Not really audio')
      .attach('file', Buffer.from('plain text'), { filename: 'recording.mp3', contentType: 'audio/mpeg' });

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe('INVALID_AUDIO_CONTENT');
    expect(deletePrivateFile).toHaveBeenCalledOnce();
  });

  it('enforces the configured upload limit and reports the actual limit', async () => {
    const oversized = Buffer.alloc(1024 * 1024 + 1);
    oversized.write('ID3');
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .field('title', 'Oversized recording')
      .attach('file', oversized, { filename: 'large.mp3', contentType: 'audio/mpeg' });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('UPLOAD_ERROR');
    expect(response.body.error.message).toMatch(/1 MB limit/);
  });

  it('replaces an uploaded recording with a URL and cleans its unreferenced file', async () => {
    paper.resources.push({
      type: 'audio',
      title: 'Old recording',
      source: 'upload',
      storageKey: 'question-papers/old.mp3',
      originalFilename: 'old.mp3',
      mimeType: 'audio/mpeg',
      fileSize: 10,
      durationSeconds: 42,
      order: 0
    });
    const resourceId = String(paper.resources[0]._id);
    const response = await request(app)
      .patch(`/api/v1/question-papers/${paper.id}/audio-resources/${resourceId}`)
      .send({ source: 'external_url', url: 'https://cdn.example.com/new.mp3', mimeType: 'audio/mpeg', title: 'New recording', durationSeconds: null });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ source: 'external_url', url: 'https://cdn.example.com/new.mp3', title: 'New recording' });
    expect(response.body.data.durationSeconds).toBeUndefined();
    expect(deletePrivateFile).toHaveBeenCalledWith('question-papers/old.mp3');
  });

  it('reorders every audio resource and rejects incomplete orderings', async () => {
    paper.resources.push(
      { type: 'audio', title: 'First', source: 'external_url', url: 'https://cdn.example.com/one.mp3', mimeType: 'audio/mpeg', order: 0 },
      { type: 'audio', title: 'Second', source: 'external_url', url: 'https://cdn.example.com/two.mp3', mimeType: 'audio/mpeg', order: 1 }
    );
    const [first, second] = paper.resources;
    const response = await request(app)
      .patch(`/api/v1/question-papers/${paper.id}/audio-resources/order`)
      .send({ resourceIds: [String(second._id), String(first._id)] });

    expect(response.status).toBe(200);
    expect(response.body.data.resources.map(resource => resource.order)).toEqual([1, 0]);

    const invalid = await request(app)
      .patch(`/api/v1/question-papers/${paper.id}/audio-resources/order`)
      .send({ resourceIds: [String(first._id), String(first._id)] });
    expect(invalid.status).toBe(422);
  });

  it('deletes an uploaded resource and removes its file when no paper references it', async () => {
    paper.resources.push({
      type: 'audio',
      title: 'Recording',
      source: 'upload',
      storageKey: 'question-papers/to-delete.mp3',
      originalFilename: 'recording.mp3',
      mimeType: 'audio/mpeg',
      fileSize: 10,
      order: 0
    });
    const resourceId = String(paper.resources[0]._id);
    const response = await request(app).delete(`/api/v1/question-papers/${paper.id}/audio-resources/${resourceId}`);

    expect(response.status).toBe(200);
    expect(response.body.data.deleted).toBe(true);
    expect(deletePrivateFile).toHaveBeenCalledWith('question-papers/to-delete.mp3');
    expect(paper.resources).toHaveLength(0);
  });

  it('allows only administrators to manage audio', async () => {
    authState.role = 'student';
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .send({ source: 'external_url', title: 'Recording', url: 'https://cdn.example.com/a.mp3', mimeType: 'audio/mpeg' });

    expect(response.status).toBe(403);
    expect(QuestionPaper.findById).not.toHaveBeenCalled();
  });

  it('keeps resources immutable once the paper is assigned to an active exam', async () => {
    vi.spyOn(ExamSession, 'exists').mockResolvedValue({ _id: 'dddddddddddddddddddddddd' });
    const response = await request(app)
      .post(`/api/v1/question-papers/${paper.id}/audio-resources`)
      .send({ source: 'external_url', title: 'Recording', url: 'https://cdn.example.com/a.mp3', mimeType: 'audio/mpeg' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('VERSION_IMMUTABLE');
    expect(paper.save).not.toHaveBeenCalled();
  });

  it('returns uploaded audio only for papers in an active access window without touching attempts', async () => {
    authState.role = 'student';
    paper.status = 'published';
    paper.resources.push({
      type: 'audio',
      title: 'Exam audio',
      source: 'upload',
      storageKey: 'question-papers/exam.mp3',
      originalFilename: 'exam.mp3',
      mimeType: 'audio/mpeg',
      fileSize: 20,
      order: 0
    });
    vi.spyOn(ExamSession, 'find').mockReturnValue({
      select: vi.fn().mockResolvedValue([{ papers: [paper._id], accessClosesAt: new Date(Date.now() + 120_000) }])
    });
    vi.spyOn(ExamAttempt, 'findById');

    const response = await request(app).get(`/api/v1/question-papers/${paper.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.resources[0].url).toBe('https://audio.example/question-papers/exam.mp3');
    expect(response.body.data.resources[0]).not.toHaveProperty('storageKey');
    expect(getPrivatePlaybackUrl).toHaveBeenCalledWith('question-papers/exam.mp3', 'exam.mp3', 'audio/mpeg', expect.any(Number));
    expect(ExamAttempt.findById).not.toHaveBeenCalled();
  });

  it('does not expose a paper to a student when no exam window is available', async () => {
    authState.role = 'student';
    paper.status = 'published';
    vi.spyOn(ExamSession, 'find').mockReturnValue({ select: vi.fn().mockResolvedValue([]) });

    const response = await request(app).get(`/api/v1/question-papers/${paper.id}`);

    expect(response.status).toBe(404);
    expect(getPrivatePlaybackUrl).not.toHaveBeenCalled();
  });
});
