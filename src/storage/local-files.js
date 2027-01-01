import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

const storageDirectory = path.resolve(env.FILE_STORAGE_DIR);

export const privateUploadStorage = multer.diskStorage({
  destination(req, file, callback) {
    mkdir(storageDirectory, { recursive: true, mode: 0o700 }).then(() => callback(null, storageDirectory), callback);
  },
  filename(req, file, callback) {
    callback(null, randomUUID());
  }
});

export function storageKeyForUpload(file) {
  if (!file || !/^[0-9a-f-]{36}$/i.test(file.filename ?? '')) {
    throw new Error('Uploaded file has an invalid server-generated name');
  }
  return file.filename;
}

export function filePathForKey(key) {
  if (typeof key !== 'string' || !key || key.includes('\\')) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
  }
  const segments = key.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || !/^[a-zA-Z0-9._-]+$/.test(segment))) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
  }
  const filePath = path.resolve(storageDirectory, ...segments);
  if (!filePath.startsWith(`${storageDirectory}${path.sep}`)) {
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
  }
  return filePath;
}

export async function readFileHeader(filePath, length = 32) {
  const handle = await open(filePath, 'r');
  try {
    const header = Buffer.alloc(length);
    const { bytesRead } = await handle.read(header, 0, length, 0);
    return header.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function hashFile(filePath) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest('hex');
}

export async function deletePrivateFile(key) {
  try {
    await unlink(filePathForKey(key));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function signPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', env.JWT_ACCESS_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function createFileUrl(key, name, contentType, expiresIn, disposition, resourceUser) {
  filePathForKey(key);
  const token = signPayload({
    resourceUser: resourceUser ?? null,
    key,
    name: String(name || 'download').slice(0, 255),
    contentType,
    disposition,
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn
  });
  return `private-files/${token}`;
}

export function getPrivateDownloadUrl(key, name, contentType, resourceUser) {
  return createFileUrl(key, name, contentType, 120, 'attachment', resourceUser);
}

export function getPrivatePlaybackUrl(key, name, contentType, expiresIn = 6 * 60 * 60) {
  return createFileUrl(key, name, contentType, expiresIn, 'inline');
}

export function verifyPrivateFileToken(token) {
  try {
    if (typeof token !== 'string' || token.length > 4096) throw new Error('Invalid token');
    const [encoded, suppliedSignature, extra] = token.split('.');
    if (!encoded || !suppliedSignature || extra !== undefined) throw new Error('Invalid token');
    const expectedSignature = createHmac('sha256', env.JWT_ACCESS_SECRET).update(encoded).digest();
    const actualSignature = Buffer.from(suppliedSignature, 'base64url');
    if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
      throw new Error('Invalid token signature');
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (typeof payload.key !== 'string' || typeof payload.name !== 'string' ||
      typeof payload.contentType !== 'string' || !['inline', 'attachment'].includes(payload.disposition) ||
      !Number.isInteger(payload.expiresAt)) {
      throw new Error('Invalid token payload');
    }
    if (payload.expiresAt <= Math.floor(Date.now() / 1000)) throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
    filePathForKey(payload.key);
    return payload;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
  }
}

export async function getPrivateFileInfo(key) {
  const filePath = filePathForKey(key);
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
    throw error;
  }
  if (!fileStat.isFile()) throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
  return { filePath, size: fileStat.size };
}
