import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import argon2 from 'argon2';
import { AdmissionRequest, Batch, Enrollment, FinancialRecord } from '../models/institute.js';
import { User } from '../models/user.js';
import { AuditLog } from '../models/audit-log.js';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { HttpError } from '../utils/http-error.js';
import { objectIdSchema } from '../utils/validation.js';
import { resolveBatchIdentifier } from '../services/institute-service.js';
import { deletePrivateFile, getPrivateDownloadUrl, hashFile, privateUploadStorage, readFileHeader, storageKeyForUpload } from '../storage/local-files.js';

export const instituteRouter = Router();
const admin = requireRoles('admin');
const batchDescription = z.string().trim().max(2000).optional();
const level = z.enum(['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada']);
const publicLimit = rateLimit({ windowMs: 60 * 60_000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false });
const page = req => ({ page: Math.max(1, Number(req.query.page) || 1), limit: Math.min(100, Math.max(1, Number(req.query.limit) || 25)) });
const safeFinancialRecord = record => {
  const value = record.toObject ? record.toObject() : structuredClone(record);
  if (value.bill) delete value.bill.storageKey;
  return value;
};
const list = async (req, res, Model, filter = {}, transform = value => value) => {
  const { page: n, limit } = page(req);
  const query = Model.find(filter).sort({ createdAt: -1 }).skip((n - 1) * limit).limit(limit);
  if (Model === Enrollment && req.user.role === 'admin') {
    query.populate('student', 'firstName lastName').populate('batch', 'name');
  }
  const [items, total] = await Promise.all([query, Model.countDocuments(filter)]);
  res.json({ success: true, data: { items: items.map(transform), pagination: { page: n, limit, total, pages: Math.ceil(total / limit) } } });
};
const audit = (req, action, type, id, changes) => AuditLog.create({ actor: req.user.id, action, resourceType: type, resourceId: String(id), changes, requestId: req.id });
const paymentBillUpload = multer({ storage: privateUploadStorage, limits: { fileSize: 25 * 1024 * 1024, files: 1 }, fileFilter: (req, file, callback) => callback(file.mimetype === 'application/pdf' ? null : new Error('Only PDF payment bills are accepted'), file.mimetype === 'application/pdf') });

// Admission submissions create requests only; they never create an account.
instituteRouter.post('/admission-requests', publicLimit, async (req, res, next) => {
  try {
    const body = z.object({ firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().min(1).max(100), email: z.email().max(254), phone: z.string().max(32).optional(), requestedLevel: level, message: z.string().max(4000).optional() }).strict().parse(req.body);
    const item = await AdmissionRequest.create(body);
    res.status(201).json({ success: true, data: item });
  } catch (err) { next(err); }
});
instituteRouter.use(authenticateRequest);
instituteRouter.get('/admission-requests', admin, (req, res, next) => list(req, res, AdmissionRequest).catch(next));
instituteRouter.get('/admission-requests/:id', admin, async (req, res, next) => {
  try { const item = await AdmissionRequest.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Admission request not found'); res.json({ success: true, data: item }); } catch (e) { next(e); }
});
instituteRouter.patch('/admission-requests/:id/notes', admin, async (req, res, next) => {
  try { const { adminNotes } = z.object({ adminNotes: z.string().max(4000) }).parse(req.body); const item = await AdmissionRequest.findByIdAndUpdate(req.params.id, { $set: { adminNotes } }, { new: true, runValidators: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Admission request not found'); await audit(req, 'admission.notes', 'admission_request', item.id, { adminNotes }); res.json({ success: true, data: item }); } catch (e) { next(e); }
});
instituteRouter.patch('/admission-requests/:id/status', admin, async (req, res, next) => {
  try {
    const body = z.object({ status: z.enum(['accepted', 'rejected']), createStudent: z.boolean().default(false), password: z.string().min(12).max(128).optional(), currentBatch: z.string().optional(), startDate: z.coerce.date().optional() }).parse(req.body);
    if (body.createStudent && (body.status !== 'accepted' || !body.password)) throw new HttpError(422, 'INVALID_ADMISSION', 'Accepting and creating a student requires an initial password');
    const session = await mongoose.startSession();
    let item;
    try {
      await session.withTransaction(async () => {
        item = await AdmissionRequest.findById(req.params.id).session(session);
        if (!item) throw new HttpError(404, 'NOT_FOUND', 'Admission request not found');
        if (item.status !== 'pending') throw new HttpError(409, 'ALREADY_REVIEWED', 'Admission request has already been reviewed');
        item.status = body.status; item.reviewedBy = req.user.id; item.reviewedAt = new Date();
        if (body.createStudent) {
          if (await User.exists({ email: item.email }).session(session)) throw new HttpError(409, 'DUPLICATE_EMAIL', 'An account with this email already exists');
          let batch;
          if (body.currentBatch) {
            batch = await resolveBatchIdentifier(body.currentBatch, { level: item.requestedLevel, session });
            if (!batch || batch.status === 'archived' || batch.level !== item.requestedLevel) throw new HttpError(422, 'INVALID_BATCH', 'Batch is unavailable or does not match the requested level');
          }
          const user = await User.create([{ firstName: item.firstName, lastName: item.lastName, email: item.email, phone: item.phone, role: 'student', status: 'active', currentLevel: item.requestedLevel, currentBatch: batch?._id, passwordHash: await argon2.hash(body.password, { type: argon2.argon2id }), mustChangePassword: true }], { session });
          if (batch) {
            const startDate = body.startDate ?? new Date();
            const enrollment = (await Enrollment.create([{ student: user[0]._id, batch: batch._id, level: batch.level, startDate, status: 'active' }], { session }))[0];
            user[0].currentEnrollment = enrollment._id;
            user[0].academicHistory.push({ level: batch.level, batch: batch._id, enrollment: enrollment._id, startDate, status: 'in_progress' });
            await user[0].save({ session });
          }
          item.createdStudent = user[0]._id;
        }
        await item.save({ session });
        await AuditLog.create([{ actor: req.user.id, action: 'admission.review', resourceType: 'admission_request', resourceId: item.id, changes: { status: body.status, createdStudent: Boolean(item.createdStudent) }, requestId: req.id }], { session });
      });
    } finally { await session.endSession(); }
    res.json({ success: true, data: item });
  } catch (e) { next(e); }
});

instituteRouter.post('/batches', admin, async (req, res, next) => {
  try { const body = z.object({ name: z.string().trim().min(1).max(120), description: batchDescription, level, timezone: z.string().min(1).max(64), startDate: z.coerce.date(), endDate: z.coerce.date(), teacher: objectIdSchema.optional() }).strict().parse(req.body); if (body.startDate >= body.endDate) throw new HttpError(422, 'INVALID_DATE_RANGE', 'Batch end date must be after start date'); if (body.teacher && !await User.exists({ _id: body.teacher, role: 'teacher', status: 'active' })) throw new HttpError(422, 'INVALID_TEACHER', 'Active teacher not found'); const item = await Batch.create(body); await audit(req, 'batch.create', 'batch', item.id); res.status(201).json({ success: true, data: item }); } catch (e) { next(e); }
});
instituteRouter.get('/batches', async (req, res, next) => { try { const filter = req.user.role === 'teacher' ? { teacher: req.user.id } : {}; await list(req, res, Batch, filter); } catch (e) { next(e); } });
instituteRouter.get('/batches/:id', async (req, res, next) => { try { const item = await Batch.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Batch not found'); if (req.user.role === 'teacher' && String(item.teacher) !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this batch'); res.json({ success: true, data: item }); } catch (e) { next(e); } });
instituteRouter.patch('/batches/:id', admin, async (req, res, next) => { try { const body = z.object({ name: z.string().trim().min(1).max(120).optional(), description: batchDescription, timezone: z.string().min(1).max(64).optional(), startDate: z.coerce.date().optional(), endDate: z.coerce.date().optional(), teacher: objectIdSchema.nullable().optional() }).strict().parse(req.body); const item = await Batch.findByIdAndUpdate(req.params.id, { $set: body }, { new: true, runValidators: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Batch not found'); await audit(req, 'batch.update', 'batch', item.id, body); res.json({ success: true, data: item }); } catch (e) { next(e); } });
instituteRouter.patch('/batches/:id/status', admin, async (req, res, next) => { try { const { status } = z.object({ status: z.enum(['planned', 'active', 'completed', 'archived']) }).parse(req.body); const item = await Batch.findByIdAndUpdate(req.params.id, { $set: { status, ...(status === 'archived' ? { archivedAt: new Date() } : {}) } }, { new: true, runValidators: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Batch not found'); await audit(req, 'batch.status', 'batch', item.id, { status }); res.json({ success: true, data: item }); } catch (e) { next(e); } });
instituteRouter.get('/batches/:id/students', requireRoles('admin', 'teacher'), async (req, res, next) => { try { if (req.user.role === 'teacher' && !await Batch.exists({ _id: req.params.id, teacher: req.user.id })) throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this batch'); const students = await User.find({ role: 'student', currentBatch: req.params.id, status: 'active' }).select('firstName lastName email currentLevel status'); res.json({ success: true, data: students }); } catch (e) { next(e); } });

async function createEnrollmentWithoutTransaction(body, req) {
  const student = await User.findOne({ _id: body.student, role: 'student', status: 'active' });
  const batch = await Batch.findOne({ _id: body.batch, status: { $ne: 'archived' } });
  if (!student || !batch) throw new HttpError(422, 'INVALID_ENROLLMENT', 'Active student and non-archived batch are required');
  if (student.currentEnrollment || await Enrollment.exists({ student: student._id, status: 'active' })) throw new HttpError(409, 'ACTIVE_ENROLLMENT_EXISTS', 'Student already has an active enrollment');

  const enrollment = (await Enrollment.create([{ student: student._id, batch: batch._id, level: batch.level, startDate: body.startDate, endDate: body.endDate }]))[0];
  const currentFields = { currentLevel: batch.level, currentBatch: batch._id, currentEnrollment: enrollment._id };
  const historyEntry = { level: batch.level, batch: batch._id, enrollment: enrollment._id, startDate: body.startDate, endDate: body.endDate, status: 'in_progress' };
  let assignmentAttempted = false;
  try {
    assignmentAttempted = true;
    const result = await User.updateOne(
      { _id: student._id, role: 'student', status: 'active', currentEnrollment: { $in: [null] } },
      { $set: currentFields, $push: { academicHistory: historyEntry } },
      { runValidators: true }
    );
    if (!result.modifiedCount) {
      assignmentAttempted = false;
      throw new HttpError(409, 'ACTIVE_ENROLLMENT_EXISTS', 'Student already has an active enrollment');
    }
    await audit(req, 'enrollment.create', 'enrollment', enrollment.id);
    return enrollment;
  } catch (error) {
    if (assignmentAttempted) {
      const restore = {};
      const unset = {};
      for (const key of ['currentLevel', 'currentBatch', 'currentEnrollment']) {
        if (student[key] === undefined) unset[key] = 1;
        else restore[key] = student[key];
      }
      const rollback = await User.updateOne(
        { _id: student._id, currentEnrollment: enrollment._id },
        { $set: restore, $unset: unset, $pull: { academicHistory: { enrollment: enrollment._id } } },
        { runValidators: true }
      );
      if (!rollback.modifiedCount && await User.exists({ _id: student._id, currentEnrollment: enrollment._id })) {
        throw new HttpError(500, 'ENROLLMENT_ROLLBACK_FAILED', 'Enrollment creation failed and could not be rolled back; contact an administrator');
      }
    }
    await Enrollment.deleteOne({ _id: enrollment._id });
    throw error;
  }
}

instituteRouter.post('/enrollments', admin, async (req, res, next) => {
  try {
    const body = z.object({ student: objectIdSchema, batch: objectIdSchema, startDate: z.coerce.date(), endDate: z.coerce.date().optional() }).strict().parse(req.body);
    if (mongoose.connection.client?.topology?.description?.type === 'Single') {
      const enrollment = await createEnrollmentWithoutTransaction(body, req);
      return res.status(201).json({ success: true, data: enrollment });
    }
    const session = await mongoose.startSession();
    let enrollment;
    try {
      await session.withTransaction(async () => {
        const student = await User.findOne({ _id: body.student, role: 'student', status: 'active' }).session(session);
        const batch = await Batch.findOne({ _id: body.batch, status: { $ne: 'archived' } }).session(session);
        if (!student || !batch) throw new HttpError(422, 'INVALID_ENROLLMENT', 'Active student and non-archived batch are required');
        if (await Enrollment.exists({ student: student._id, status: 'active' }).session(session)) throw new HttpError(409, 'ACTIVE_ENROLLMENT_EXISTS', 'Student already has an active enrollment');
        enrollment = (await Enrollment.create([{ student: student._id, batch: batch._id, level: batch.level, startDate: body.startDate, endDate: body.endDate }], { session }))[0];
        student.currentLevel = batch.level;
        student.currentBatch = batch._id;
        student.currentEnrollment = enrollment._id;
        student.academicHistory.push({ level: batch.level, batch: batch._id, enrollment: enrollment._id, startDate: body.startDate, endDate: body.endDate, status: 'in_progress' });
        await student.save({ session });
        await AuditLog.create([{ actor: req.user.id, action: 'enrollment.create', resourceType: 'enrollment', resourceId: enrollment.id, requestId: req.id }], { session });
      });
    } finally { await session.endSession(); }
    res.status(201).json({ success: true, data: enrollment });
  } catch (e) { next(e); }
});
instituteRouter.get('/enrollments', admin, (req, res, next) => list(req, res, Enrollment).catch(next));
instituteRouter.patch('/enrollments/:id', admin, async (req, res, next) => { try { const body = z.object({ startDate: z.coerce.date().optional(), endDate: z.coerce.date().nullable().optional() }).strict().parse(req.body); const item = await Enrollment.findByIdAndUpdate(req.params.id, { $set: body }, { new: true, runValidators: true }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Enrollment not found'); await audit(req, 'enrollment.update', 'enrollment', item.id, body); res.json({ success: true, data: item }); } catch (e) { next(e); } });
instituteRouter.patch('/enrollments/:id/status', admin, async (req, res, next) => { try { const { status } = z.object({ status: z.enum(['active', 'completed', 'withdrawn']) }).parse(req.body); const session = await mongoose.startSession(); let item; try { await session.withTransaction(async () => { item = await Enrollment.findById(req.params.id).session(session); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Enrollment not found'); const student = await User.findOne({ _id: item.student, role: 'student' }).session(session); if (status === 'active' && await Enrollment.exists({ student: item.student, status: 'active', _id: { $ne: item._id } }).session(session)) throw new HttpError(409, 'ACTIVE_ENROLLMENT_EXISTS', 'Student already has another active enrollment'); item.status = status; if (status !== 'active' && !item.endDate) item.endDate = new Date(); await item.save({ session }); const history = student.academicHistory.find(entry => String(entry.enrollment) === item.id); if (history) { history.status = status === 'active' ? 'in_progress' : status; history.endDate = item.endDate; } if (status === 'active') { student.currentLevel = item.level; student.currentBatch = item.batch; student.currentEnrollment = item._id; } else if (String(student.currentEnrollment) === item.id) { student.currentLevel = undefined; student.currentBatch = undefined; student.currentEnrollment = undefined; } await student.save({ session }); await AuditLog.create([{ actor: req.user.id, action: 'enrollment.status', resourceType: 'enrollment', resourceId: item.id, changes: { status }, requestId: req.id }], { session }); }); } finally { await session.endSession(); } res.json({ success: true, data: item }); } catch (e) { next(e); } });
instituteRouter.get('/enrollments/:id', async (req, res, next) => { try { const item = await Enrollment.findById(req.params.id).populate('batch', 'name level timezone teacher'); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Enrollment not found'); if (req.user.role === 'student' && String(item.student) !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'You may only view your own enrollment'); if (req.user.role === 'teacher' && String(item.batch?.teacher) !== req.user.id) throw new HttpError(403, 'FORBIDDEN', 'Student is not in an assigned batch'); res.json({ success: true, data: item }); } catch (e) { next(e); } });
instituteRouter.get('/students/:studentId/enrollments', async (req, res, next) => { try { if (req.user.role === 'student' && req.user.id !== req.params.studentId) throw new HttpError(403, 'FORBIDDEN', 'You may only view your own enrollments'); if (req.user.role === 'teacher' && !await Enrollment.exists({ student: req.params.studentId, batch: { $in: await Batch.find({ teacher: req.user.id }).distinct('_id') } })) throw new HttpError(403, 'FORBIDDEN', 'Student is not in your assigned batches'); const items = await Enrollment.find({ student: req.params.studentId }).populate('batch').sort({ startDate: -1 }); res.json({ success: true, data: items }); } catch (e) { next(e); } });

instituteRouter.post('/financial-records', admin, async (req, res, next) => {
  try {
    const body = z.object({ amount: z.number().positive(), currency: z.string().length(3), date: z.coerce.date(), description: z.string().trim().min(1).max(2000), type: z.enum(['revenue', 'expense']), category: z.string().trim().min(1).max(80), student: objectIdSchema.optional() }).strict().parse(req.body);
    if (body.student && !await User.exists({ _id: body.student, role: 'student' })) throw new HttpError(422, 'INVALID_STUDENT', 'Student not found');
    const item = await FinancialRecord.create({ ...body, createdBy: req.user.id });
    await audit(req, 'financial_record.create', 'financial_record', item.id, { type: item.type, amount: item.amount, currency: item.currency });
    res.status(201).json({ success: true, data: safeFinancialRecord(item) });
  } catch (e) { next(e); }
});
instituteRouter.get('/financial-records', admin, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.type) filter.type = z.enum(['revenue', 'expense']).parse(req.query.type);
    if (req.query.student) filter.student = req.query.student;
    if (req.query.from || req.query.to) { filter.date = {}; if (req.query.from) filter.date.$gte = z.coerce.date().parse(req.query.from); if (req.query.to) filter.date.$lte = z.coerce.date().parse(req.query.to); }
    await list(req, res, FinancialRecord, filter, safeFinancialRecord);
  } catch (e) { next(e); }
});
instituteRouter.get('/financial-records/:id', admin, async (req, res, next) => { try { const item = await FinancialRecord.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Financial record not found'); res.json({ success: true, data: safeFinancialRecord(item) }); } catch (e) { next(e); } });
instituteRouter.post('/financial-records/:id/bill', admin, paymentBillUpload.single('file'), async (req, res, next) => {
  let storageKey;
  let keepFile = false;
  try {
    if (!req.file) throw new HttpError(422, 'FILE_REQUIRED', 'Choose a PDF payment bill to upload');
    storageKey = storageKeyForUpload(req.file);
    const header = await readFileHeader(req.file.path);
    if (header.subarray(0, 5).toString() !== '%PDF-') throw new HttpError(415, 'INVALID_PDF', 'The uploaded file is not a valid PDF');
    const item = await FinancialRecord.findById(req.params.id);
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Financial record not found');
    if (item.type !== 'revenue' || !item.student) throw new HttpError(422, 'BILL_REQUIRES_STUDENT_PAYMENT', 'A bill can only be attached to a student payment record');
    const previousKey = item.bill?.storageKey;
    item.bill = { storageKey, originalName: req.file.originalname.slice(0, 255), contentType: 'application/pdf', size: req.file.size, checksumSha256: await hashFile(req.file.path), uploadedAt: new Date() };
    await item.save();
    keepFile = true;
    if (previousKey) await deletePrivateFile(previousKey).catch(error => console.error({ message: 'Unable to remove the previous payment bill', resourceId: item.id, error }));
    await audit(req, 'financial_record.bill.upload', 'financial_record', item.id, { filename: item.bill.originalName, size: item.bill.size });
    res.status(201).json({ success: true, data: safeFinancialRecord(item) });
  } catch (e) {
    if (storageKey && !keepFile) await deletePrivateFile(storageKey).catch(() => {});
    next(e);
  }
});
instituteRouter.get('/financial-records/:id/bill/download', async (req, res, next) => {
  try {
    const item = await FinancialRecord.findById(req.params.id);
    if (!item || item.type !== 'revenue' || !item.bill) throw new HttpError(404, 'NOT_FOUND', 'Payment bill not found');
    if (req.user.role === 'teacher' || (req.user.role === 'student' && String(item.student) !== req.user.id)) throw new HttpError(404, 'NOT_FOUND', 'Payment bill not found');
    res.json({ success: true, data: { url: getPrivateDownloadUrl(item.bill.storageKey, item.bill.originalName, 'application/pdf'), expiresInSeconds: 120 } });
  } catch (e) { next(e); }
});
instituteRouter.patch('/financial-records/:id', admin, async (req, res, next) => {
  try {
    const body = z.object({ amount: z.number().positive().optional(), currency: z.string().length(3).optional(), date: z.coerce.date().optional(), description: z.string().trim().min(1).max(2000).optional(), type: z.enum(['revenue', 'expense']).optional(), category: z.string().trim().min(1).max(80).optional(), student: objectIdSchema.nullable().optional() }).strict().parse(req.body);
    if (body.student && !await User.exists({ _id: body.student, role: 'student' })) throw new HttpError(422, 'INVALID_STUDENT', 'Student not found');
    const before = await FinancialRecord.findById(req.params.id);
    if (!before) throw new HttpError(404, 'NOT_FOUND', 'Financial record not found');
    const removeBill = Boolean(before.bill && ((body.type && body.type !== 'revenue') || ('student' in body && String(body.student ?? '') !== String(before.student ?? ''))));
    const item = await FinancialRecord.findByIdAndUpdate(req.params.id, { $set: body, ...(removeBill ? { $unset: { bill: 1 } } : {}) }, { new: true, runValidators: true });
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Financial record not found');
    if (removeBill) await deletePrivateFile(before.bill.storageKey).catch(error => console.error({ message: 'Unable to remove detached payment bill', resourceId: item.id, error }));
    await audit(req, 'financial_record.update', 'financial_record', item.id, { before: { amount: before.amount, currency: before.currency, date: before.date, description: before.description, type: before.type, category: before.category, student: before.student }, after: body });
    res.json({ success: true, data: safeFinancialRecord(item) });
  } catch (e) { next(e); }
});
instituteRouter.delete('/financial-records/:id', admin, async (req, res, next) => {
  try {
    const item = await FinancialRecord.findById(req.params.id);
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Financial record not found');
    await audit(req, 'financial_record.delete', 'financial_record', item.id, { amount: item.amount, currency: item.currency, type: item.type, description: item.description });
    await item.deleteOne();
    if (item.bill?.storageKey) await deletePrivateFile(item.bill.storageKey).catch(error => console.error({ message: 'Unable to remove deleted payment bill', resourceId: item.id, error }));
    res.json({ success: true, data: { deleted: true } });
  } catch (e) { next(e); }
});
instituteRouter.get('/students/:studentId/financial-records', async (req, res, next) => {
  try {
    if (req.user.role === 'teacher') throw new HttpError(403, 'FORBIDDEN', 'Teachers cannot view financial records');
    if (req.user.role === 'student' && req.user.id !== req.params.studentId) throw new HttpError(403, 'FORBIDDEN', 'You may only view your own financial history');
    await list(req, res, FinancialRecord, { student: req.params.studentId, type: 'revenue' }, safeFinancialRecord);
  } catch (e) { next(e); }
});
instituteRouter.get('/finance/summary', admin, async (req, res, next) => {
  try {
    const match = {};
    if (req.query.from || req.query.to) { match.date = {}; if (req.query.from) match.date.$gte = z.coerce.date().parse(req.query.from); if (req.query.to) match.date.$lte = z.coerce.date().parse(req.query.to); }
    const [totals, studentSpending] = await Promise.all([
      FinancialRecord.aggregate([{ $match: match }, { $group: { _id: { type: '$type', currency: '$currency' }, totalAmount: { $sum: '$amount' }, recordCount: { $sum: 1 } } }]),
      FinancialRecord.aggregate([{ $match: { ...match, type: 'revenue', student: { $exists: true } } }, { $group: { _id: { student: '$student', currency: '$currency' }, totalAmount: { $sum: '$amount' } } }])
    ]);
    res.json({ success: true, data: { totals: totals.map(row => ({ type: row._id.type, currency: row._id.currency, totalAmount: row.totalAmount, recordCount: row.recordCount })), studentSpending: studentSpending.map(row => ({ student: row._id.student, currency: row._id.currency, totalAmount: row.totalAmount })) } });
  } catch (e) { next(e); }
});
