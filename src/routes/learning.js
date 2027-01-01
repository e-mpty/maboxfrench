import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { Syllabus, Resource } from '../models/learning.js';
import { AuditLog } from '../models/audit-log.js';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { HttpError } from '../utils/http-error.js';
import { deletePrivateFile, getPrivateDownloadUrl, hashFile, privateUploadStorage, readFileHeader, storageKeyForUpload } from '../storage/local-files.js';

export const learningRouter = Router();
learningRouter.use(authenticateRequest);
const admin = requireRoles('admin');
const level = z.enum(['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada']);
const upload = multer({ storage: privateUploadStorage, limits: { fileSize: 25 * 1024 * 1024, files: 1 }, fileFilter: (req, file, cb) => { const allowed = new Set(['application/pdf', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'image/jpeg', 'image/png', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']); cb(allowed.has(file.mimetype) ? null : new Error('Unsupported file type'), allowed.has(file.mimetype)); } });
const sanitizeResource = resource => {
  const value = resource.toObject ? resource.toObject() : structuredClone(resource);
  if (value.file) delete value.file.storageKey;
  return value;
};
function verifyFileSignature(file) {
  const b = file.buffer;
  if (file.mimetype === 'application/pdf') return b.subarray(0, 5).toString() === '%PDF-';
  if (file.mimetype === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (file.mimetype === 'image/png') return b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (file.mimetype === 'audio/wav') return b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WAVE';
  if (file.mimetype === 'audio/ogg') return b.subarray(0, 4).toString() === 'OggS';
  if (file.mimetype === 'audio/mpeg') return b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return b[0] === 0x50 && b[1] === 0x4b;
  return false;
}
const audit = (req, action, type, id, changes) => AuditLog.create({ actor: req.user.id, action, resourceType: type, resourceId: String(id), changes, requestId: req.id });

learningRouter.post('/syllabus', admin, async (req, res, next) => {
  try { const body = z.object({ level, title: z.string().trim().min(1).max(200), description: z.string().max(10_000).optional(), modules: z.array(z.object({ title: z.string().min(1).max(200), description: z.string().max(4000).optional(), order: z.number().int().min(0) })).default([]), status: z.enum(['draft', 'published']).default('draft') }).strict().parse(req.body); const item = await Syllabus.create({ ...body, createdBy: req.user.id, ...(body.status === 'published' ? { publishedAt: new Date() } : {}) }); await audit(req, 'syllabus.create', 'syllabus', item.id); res.status(201).json({ success: true, data: item }); } catch (e) { next(e); }
});
learningRouter.get('/syllabus', async (req, res, next) => { try { const filter = req.user.role === 'admin' ? {} : { status: 'published' }; if (req.query.level) filter.level = level.parse(req.query.level); const items = await Syllabus.find(filter).sort({ level: 1, updatedAt: -1 }); res.json({ success: true, data: items }); } catch (e) { next(e); } });
learningRouter.get('/syllabus/:id', async (req, res, next) => { try { const item = await Syllabus.findById(req.params.id); if (!item || (req.user.role !== 'admin' && item.status !== 'published')) throw new HttpError(404, 'NOT_FOUND', 'Syllabus not found'); res.json({ success: true, data: item }); } catch (e) { next(e); } });
learningRouter.patch('/syllabus/:id', admin, async (req, res, next) => { try { const body = z.object({ level: level.optional(), title: z.string().trim().min(1).max(200).optional(), description: z.string().max(10_000).optional(), modules: z.array(z.object({ title: z.string().min(1).max(200), description: z.string().max(4000).optional(), order: z.number().int().min(0) })).optional(), status: z.enum(['draft', 'published', 'archived']).optional() }).strict().parse(req.body); const item = await Syllabus.findByIdAndUpdate(req.params.id, { $set: { ...body, ...(body.status === 'published' ? { publishedAt: new Date() } : {}) } }, { new: true, runValidators: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Syllabus not found'); await audit(req, 'syllabus.update', 'syllabus', item.id, body); res.json({ success: true, data: item }); } catch (e) { next(e); } });
learningRouter.delete('/syllabus/:id', admin, async (req, res, next) => { try { const item = await Syllabus.findByIdAndUpdate(req.params.id, { $set: { status: 'archived' } }, { new: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Syllabus not found'); await audit(req, 'syllabus.archive', 'syllabus', item.id); res.json({ success: true, data: item }); } catch (e) { next(e); } });

learningRouter.post('/resources', admin, upload.single('file'), async (req, res, next) => {
  let storageKey;
  let keepFile = false;
  try {
    if (!req.file) throw new HttpError(422, 'FILE_REQUIRED', 'A file is required');
    storageKey = storageKeyForUpload(req.file);
    if (!verifyFileSignature({ ...req.file, buffer: await readFileHeader(req.file.path) })) throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'File content does not match its declared type');
    const body = z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(4000).optional(), type: z.enum(['document', 'practical', 'audio', 'video', 'other']), levels: z.preprocess(value => typeof value === 'string' ? [value] : value, z.array(level).default([])), visibility: z.enum(['students', 'teachers', 'students_and_teachers']).default('students_and_teachers') }).parse(req.body);
    const item = await Resource.create({ ...body, createdBy: req.user.id, file: { storageKey, originalName: req.file.originalname.slice(0, 255), contentType: req.file.mimetype, size: req.file.size, checksumSha256: await hashFile(req.file.path) } });
    keepFile = true;
    await audit(req, 'resource.create', 'resource', item.id, { type: item.type, size: item.file.size });
    res.status(201).json({ success: true, data: sanitizeResource(item) });
  } catch (e) {
    if (storageKey && !keepFile) {
      try {
        await deletePrivateFile(storageKey);
      } catch (cleanupError) {
        console.error({ message: 'Failed to remove an incomplete learning-resource upload', storageKey, requestId: req.id, error: cleanupError });
        return next(new HttpError(503, 'RESOURCE_UPLOAD_CLEANUP_FAILED', 'The upload failed and its file could not be removed'));
      }
    }
    next(e);
  }
});
learningRouter.get('/resources', async (req, res, next) => { try { const visibility = req.user.role === 'student' ? { $in: ['students', 'students_and_teachers'] } : req.user.role === 'teacher' ? { $in: ['teachers', 'students_and_teachers'] } : undefined; const filter = req.user.role === 'admin' ? {} : { status: 'active', visibility }; if (req.user.role === 'student') { const user = await (await import('../models/user.js')).User.findById(req.user.id).select('currentLevel'); filter.$or = [{ levels: { $size: 0 } }, { levels: user.currentLevel }]; } const items = await Resource.find(filter).sort({ createdAt: -1 }).select('-file.storageKey'); res.json({ success: true, data: items }); } catch (e) { next(e); } });
learningRouter.get('/resources/:id', async (req, res, next) => { try { const item = await Resource.findById(req.params.id).select('-file.storageKey'); if (!item || (req.user.role !== 'admin' && (item.status !== 'active' || !(['students', 'students_and_teachers'].includes(item.visibility) && req.user.role === 'student') && !(['teachers', 'students_and_teachers'].includes(item.visibility) && req.user.role === 'teacher')))) throw new HttpError(404, 'NOT_FOUND', 'Resource not found'); if (req.user.role === 'student') { const user = await (await import('../models/user.js')).User.findById(req.user.id).select('currentLevel'); if (item.levels.length && !item.levels.includes(user.currentLevel)) throw new HttpError(404, 'NOT_FOUND', 'Resource not found'); } res.json({ success: true, data: item }); } catch (e) { next(e); } });
learningRouter.patch('/resources/:id', admin, async (req, res, next) => { try { const body = z.object({ title: z.string().trim().min(1).max(200).optional(), description: z.string().max(4000).nullable().optional(), type: z.enum(['document', 'practical', 'audio', 'video', 'other']).optional(), levels: z.array(level).optional(), visibility: z.enum(['students', 'teachers', 'students_and_teachers']).optional(), status: z.enum(['active', 'archived']).optional() }).strict().parse(req.body); const item = await Resource.findByIdAndUpdate(req.params.id, { $set: body }, { new: true, runValidators: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Resource not found'); await audit(req, 'resource.update', 'resource', item.id, body); res.json({ success: true, data: sanitizeResource(item) }); } catch (e) { next(e); } });
learningRouter.delete('/resources/:id', admin, async (req, res, next) => { try { const item = await Resource.findByIdAndUpdate(req.params.id, { $set: { status: 'archived' } }, { new: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Resource not found'); await audit(req, 'resource.archive', 'resource', item.id); res.json({ success: true, data: sanitizeResource(item) }); } catch (e) { next(e); } });
learningRouter.get('/resources/:id/download', async (req, res, next) => { try { const item = await Resource.findById(req.params.id); const allowed = item && (req.user.role === 'admin' || (item.status === 'active' && (req.user.role === 'student' ? ['students', 'students_and_teachers'].includes(item.visibility) : ['teachers', 'students_and_teachers'].includes(item.visibility)))); if (!allowed) throw new HttpError(404, 'NOT_FOUND', 'Resource not found'); if (req.user.role === 'student') { const user = await (await import('../models/user.js')).User.findById(req.user.id).select('currentLevel'); if (item.levels.length && !item.levels.includes(user.currentLevel)) throw new HttpError(404, 'NOT_FOUND', 'Resource not found'); } res.json({ success: true, data: { url: await getPrivateDownloadUrl(item.file.storageKey, item.file.originalName, item.file.contentType, req.user.id), expiresInSeconds: 120 } }); } catch (e) { next(e); } });
