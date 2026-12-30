import { HttpError } from '../utils/http-error.js';

export function notFound(req, res) {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let status = err instanceof HttpError ? err.status : 500;
  let code = err instanceof HttpError ? err.code : 'INTERNAL_ERROR';
  let message = err instanceof HttpError ? err.message : 'An unexpected error occurred';
  let details = err instanceof HttpError ? err.details : undefined;
  if (err?.name === 'ValidationError') { status = 422; code = 'VALIDATION_ERROR'; message = 'Request validation failed'; details = Object.values(err.errors).map(e => ({ field: e.path, message: e.message })); }
  if (err?.name === 'ZodError') { status = 422; code = 'VALIDATION_ERROR'; message = 'Request validation failed'; details = err.issues.map(e => ({ field: e.path.join('.'), message: e.message })); }
  if (err?.code === 11000) { status = 409; code = 'DUPLICATE'; message = 'A record with this unique value already exists'; }
  if (err?.name === 'CastError') { status = 400; code = 'INVALID_ID'; message = 'Invalid resource identifier'; }
  if ((err?.code === 20 || err?.codeName === 'IllegalOperation') && /transaction numbers are only allowed|transaction.*replica set/i.test(String(err?.message ?? ''))) {
    status = 503; code = 'TRANSACTIONS_UNAVAILABLE'; message = 'This operation requires MongoDB transaction support; configure the database as a replica set.';
  }
  if (err?.name === 'VersionError') { status = 409; code = 'CONCURRENT_MODIFICATION'; message = 'The record changed during this request; reload and retry'; }
  if (err?.name === 'MulterError') {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = 'UPLOAD_ERROR';
    const limitMb = Math.ceil(Number(err.limit || 25 * 1024 * 1024) / (1024 * 1024));
    message = err.code === 'LIMIT_FILE_SIZE' ? `File exceeds the ${limitMb} MB limit` : 'Invalid file upload';
  }
  if (err?.message === 'Unsupported file type') { status = 415; code = 'UNSUPPORTED_MEDIA_TYPE'; message = err.message; }
  if (status >= 500) console.error({ error: err, requestId: req.id });
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}), requestId: req.id } });
}
