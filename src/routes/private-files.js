import { authenticateRequest } from '../middleware/authenticate.js';
import { Resource } from '../models/learning.js';
import { WebsiteContent } from '../models/website.js';
import { HttpError } from '../utils/http-error.js';
import { Router } from 'express';
import { createReadStream } from 'node:fs';
import { getPrivateFileInfo, verifyPrivateFileToken } from '../storage/local-files.js';

export const privateFilesRouter = Router();

function byteRange(value, size) {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2]) || size === 0) return false;
  let start;
  let end;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return false;
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return false;
    end = Math.min(end, size - 1);
  }
  return { start, end };
}

function encodedFilename(name) {
  return encodeURIComponent(name).replace(/[!'()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

privateFilesRouter.get('/:token', async (req, res, next) => {
  const file = verifyPrivateFileToken(req.params.token);
  res.locals.file = file;
  // Previously issued resource links lack an owner. Require a fresh link for these.
  if (file.resourceUser === undefined && (
    await WebsiteContent.exists({ 'sections.resources.storageKey': file.key }) ||
    await Resource.exists({ 'file.storageKey': file.key })
  )) throw new HttpError(404, 'FILE_NOT_FOUND', 'File not found');
  if (file.resourceUser) return authenticateRequest(req, res, next);
  next();
}, async (req, res, next) => {
  try {
    const file = res.locals.file;
    if (file.resourceUser && file.resourceUser !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'Access denied');
    const { filePath, size } = await getPrivateFileInfo(file.key);
    const range = byteRange(req.get('range'), size);
    if (range === false) {
      res.status(416).set('Content-Range', `bytes */${size}`).end();
      return;
    }

    const status = range ? 206 : 200;
    const contentLength = range ? range.end - range.start + 1 : size;
    res.status(status).set({
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `${file.disposition}; filename*=UTF-8''${encodedFilename(file.name)}`,
      'Content-Length': String(contentLength),
      'Content-Type': file.contentType,
      'X-Content-Type-Options': 'nosniff',
      ...(range ? { 'Content-Range': `bytes ${range.start}-${range.end}/${size}` } : {})
    });
    const stream = createReadStream(filePath, range ? { start: range.start, end: range.end } : undefined);
    stream.on('error', next);
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
});
