import express from 'express';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

const configuredFileStorageDir = process.env.FILE_STORAGE_DIR;
const testStorageDir = await mkdtemp(path.join(os.tmpdir(), 'mabox-private-files-'));
process.env.FILE_STORAGE_DIR = testStorageDir;
const { filePathForKey, getPrivatePlaybackUrl } = await import('../src/storage/local-files.js');
const { privateFilesRouter } = await import('../src/routes/private-files.js');

const app = express();
app.use('/api/v1/private-files', privateFilesRouter);

afterAll(async () => {
  if (configuredFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = configuredFileStorageDir;
  await rm(testStorageDir, { recursive: true, force: true });
});

describe('signed local file route', () => {
  it('streams authorized bytes and supports a single byte range', async () => {
    const key = 'exam-audio-01';
    const bytes = Buffer.from('local private audio content');
    await writeFile(filePathForKey(key), bytes);
    const url = getPrivatePlaybackUrl(key, 'écoute.mp3', 'audio/mpeg', 60);
    const pathName = new URL(url, 'http://api.example/api/v1/').pathname;

    const response = await request(app).get(pathName).set('Range', 'bytes=6-12');

    expect(response.status).toBe(206);
    expect(response.headers['content-range']).toBe(`bytes 6-12/${bytes.length}`);
    expect(response.headers['content-type']).toBe('audio/mpeg');
    expect(response.headers['content-disposition']).toContain('inline;');
    expect(response.body).toEqual(bytes.subarray(6, 13));
  });

  it('rejects altered tokens and invalid ranges', async () => {
    const key = 'exam-audio-02';
    await writeFile(filePathForKey(key), Buffer.from('audio bytes'));
    const url = getPrivatePlaybackUrl(key, 'audio.mp3', 'audio/mpeg', 60);
    const pathName = new URL(url, 'http://api.example/api/v1/').pathname;
    const token = pathName.split('/').pop();
    const [payload, signature] = token.split('.');
    const alteredSignature = `${signature.startsWith('A') ? 'B' : 'A'}${signature.slice(1)}`;
    const alteredToken = `${payload}.${alteredSignature}`;

    const altered = await request(app).get(`/api/v1/private-files/${alteredToken}`);
    expect(altered.status).toBe(404);

    const invalidRange = await request(app).get(pathName).set('Range', 'bytes=99-100');
    expect(invalidRange.status).toBe(416);
    expect(invalidRange.headers['content-range']).toBe('bytes */11');
  });

  it('does not resolve storage keys outside the configured directory', () => {
    expect(() => filePathForKey('../outside-file')).toThrow();
    expect(() => filePathForKey('..\\outside-file')).toThrow();
  });
});
