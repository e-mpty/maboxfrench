import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { User } from '../models/user.js';
import { Enrollment } from '../models/institute.js';
import { AuditLog } from '../models/audit-log.js';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { HttpError } from '../utils/http-error.js';
import { resolveBatchIdentifier } from '../services/institute-service.js';

export const usersRouter = Router();
usersRouter.use(authenticateRequest);
const admin = requireRoles('admin');
const level = z.enum(['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada']);
const pageArgs = req => ({ page: Math.max(1, Number(req.query.page) || 1), limit: Math.min(100, Math.max(1, Number(req.query.limit) || 25)) });
const safeUser = user => { const value = user.toObject ? user.toObject() : user; delete value.passwordHash; delete value.tokenVersion; return value; };

usersRouter.post('/', admin, async (req, res, next) => {
  try {
    const body = z.object({ firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().min(1).max(100), email: z.email().max(254), phone: z.string().max(32).optional(), password: z.string().min(12).max(128), role: z.enum(['admin', 'student', 'teacher']), currentLevel: level.optional(), currentBatch: z.string().optional() }).parse(req.body);
    if (body.role !== 'student' && (body.currentLevel || body.currentBatch)) throw new HttpError(422, 'INVALID_USER', 'Only student accounts may have a current academic assignment');
    let batch;
    if (body.currentBatch) {
      batch = await resolveBatchIdentifier(body.currentBatch, { level: body.currentLevel });
      if (!batch || batch.status === 'archived' || (body.currentLevel && batch.level !== body.currentLevel)) throw new HttpError(422, 'INVALID_BATCH', 'Batch is unavailable or does not match the selected level');
    }
    const user = await User.create({ firstName: body.firstName, lastName: body.lastName, email: body.email, phone: body.phone, passwordHash: await argon2.hash(body.password, { type: argon2.argon2id }), role: body.role, currentLevel: body.currentLevel, currentBatch: batch?._id, mustChangePassword: body.role === 'student' });
    await AuditLog.create({ actor: req.user.id, action: 'user.create', resourceType: 'user', resourceId: user.id, requestId: req.id, changes: { role: user.role } });
    res.status(201).json({ success: true, data: safeUser(user) });
  } catch (err) { next(err); }
});

usersRouter.get('/', admin, async (req, res, next) => {
  try {
    const { page, limit } = pageArgs(req);
    const filter = {};
    if (req.query.role && ['admin', 'student', 'teacher'].includes(req.query.role)) filter.role = req.query.role;
    if (req.query.status && ['active', 'inactive', 'suspended'].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.search) filter.$or = ['firstName', 'lastName', 'email'].map(field => ({ [field]: { $regex: String(req.query.search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
    const [items, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), User.countDocuments(filter)]);
    res.json({ success: true, data: { items: items.map(safeUser), pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (err) { next(err); }
});

usersRouter.get('/:id', async (req, res, next) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) throw new HttpError(403, 'FORBIDDEN', 'You may only view your own profile');
    const user = await User.findById(req.params.id).populate('currentBatch').populate('currentEnrollment');
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    res.json({ success: true, data: safeUser(user) });
  } catch (err) { next(err); }
});

usersRouter.patch('/:id', admin, async (req, res, next) => {
  try {
    const body = z.object({ firstName: z.string().trim().min(1).max(100).optional(), lastName: z.string().trim().min(1).max(100).optional(), email: z.email().max(254).optional(), phone: z.string().max(32).nullable().optional() }).strict().parse(req.body);
    const user = await User.findByIdAndUpdate(req.params.id, { $set: body }, { new: true, runValidators: true });
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await AuditLog.create({ actor: req.user.id, action: 'user.update', resourceType: 'user', resourceId: user.id, changes: body, requestId: req.id });
    res.json({ success: true, data: safeUser(user) });
  } catch (err) { next(err); }
});

usersRouter.patch('/:id/status', admin, async (req, res, next) => {
  try {
    const { status } = z.object({ status: z.enum(['active', 'inactive', 'suspended']) }).parse(req.body);
    if (req.params.id === req.user.id && status !== 'active') throw new HttpError(409, 'SELF_DEACTIVATION', 'An administrator cannot deactivate the current account');
    const user = await User.findByIdAndUpdate(req.params.id, { $set: { status }, $inc: { tokenVersion: 1 } }, { new: true, runValidators: true }).select('+tokenVersion');
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await AuditLog.create({ actor: req.user.id, action: 'user.status', resourceType: 'user', resourceId: user.id, changes: { status }, requestId: req.id });
    res.json({ success: true, data: safeUser(user) });
  } catch (err) { next(err); }
});

usersRouter.patch('/:id/archive', admin, async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) throw new HttpError(409, 'SELF_ARCHIVE', 'An administrator cannot archive the current account');
    const user = await User.findByIdAndUpdate(req.params.id, { $set: { archivedAt: new Date(), status: 'inactive' }, $inc: { tokenVersion: 1 } }, { new: true, runValidators: true });
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await AuditLog.create({ actor: req.user.id, action: 'user.archive', resourceType: 'user', resourceId: user.id, requestId: req.id });
    res.json({ success: true, data: safeUser(user) });
  } catch (err) { next(err); }
});

usersRouter.post('/:id/reset-password', admin, async (req, res, next) => {
  try {
    const { password } = z.object({ password: z.string().min(12).max(128) }).parse(req.body);
    const user = await User.findById(req.params.id).select('+tokenVersion');
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    user.passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    user.mustChangePassword = user.role === 'student';
    user.tokenVersion += 1;
    await user.save();
    await AuditLog.create({ actor: req.user.id, action: 'user.password_reset', resourceType: 'user', resourceId: user.id, requestId: req.id });
    res.json({ success: true, data: { reset: true, mustChangePassword: true } });
  } catch (err) { next(err); }
});

usersRouter.get('/:id/academic-history', async (req, res, next) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) throw new HttpError(403, 'FORBIDDEN', 'You may only view your own academic history');
    const user = await User.findById(req.params.id).select('academicHistory');
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    const enrollments = await Enrollment.find({ student: user._id }).populate('batch').sort({ startDate: -1 });
    res.json({ success: true, data: enrollments });
  } catch (err) { next(err); }
});
