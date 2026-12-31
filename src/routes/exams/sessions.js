import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { createHash, randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { ExamAccessCode, ExamAttempt, ExamResult, ExamSession, QuestionPaper, TestTemplate } from '../../models/exam.js';
import { User } from '../../models/user.js';
import { Batch } from '../../models/institute.js';
import { AuditLog } from '../../models/audit-log.js';
import { requireRoles } from '../../middleware/authenticate.js';
import { HttpError } from '../../utils/http-error.js';
import { objectIdSchema } from '../../utils/validation.js';
import { deletePrivateFile, privateUploadStorage, storageKeyForUpload } from '../../storage/local-files.js';
import { AUDIO_MIME_TYPES, audioResourceResponse, normalizeAudioMimeType, questionPaperResponse, verifyAudioUpload } from '../../services/audio-resource.js';
import { decryptCode, finalizeExpiredAttempt, generateSessionAccessCodes, gradeAutomaticallyIfConfigured, isAutoGradable, loadSessionForStudent, studentExamOutcome, syncAttemptStatus, updateResultForAttempt } from '../../services/exam-service.js';
import { admin, teacher, levels, subjects, program, subjectCode, audioUploadMiddleware, audioUrl, audioMimeType, optionalDuration, optionalOrder, audioResourceFields, externalAudioInput, audit, page, subjectForPaper, safeAttempt, validateSessionAccessWindow, finalizeAttemptIfDue, loadEditableQuestionPaper, deleteAudioFileIfUnreferenced, removeIncompleteAudioUpload, availablePaperAccess, validateSessionForSchedule, templateErrors } from './support.js'
const router = Router();
router.post('/exam-sessions', admin, async (req, res, next) => { try { const body = z.object({ name: z.string().min(1).max(200), program, testNumber: z.union([z.literal(1), z.literal(2)]), template: objectIdSchema, papers: z.array(objectIdSchema).default([]), timezone: z.string().optional(), oralExam: z.object({ meetingLink: z.url().refine(value => new URL(value).hostname === 'meet.google.com', 'Meeting link must be a Google Meet URL'), scheduledAt: z.coerce.date(), tasks: z.array(z.object({ instructions: z.string().min(1), durationMinutes: z.number().int().positive() })).min(1), totalDurationMinutes: z.number().int().positive() }).optional() }).strict().parse(req.body); const template = await TestTemplate.findOne({ _id: body.template, program: body.program, status: 'active' }); if (!template) throw new HttpError(422, 'INVALID_TEMPLATE', 'An active template for the selected program is required'); const papers = await QuestionPaper.find({ _id: { $in: body.papers }, program: body.program, testNumber: body.testNumber, status: 'published' }); if (papers.length !== body.papers.length) throw new HttpError(422, 'INVALID_PAPERS', 'Every assigned paper must be published and match the program and test'); const item = await ExamSession.create({ ...body, students: [], createdBy: req.user.id }); await audit(req, 'exam_session.create', 'exam_session', item.id); res.status(201).json({ success: true, data: item }); } catch (e) { next(e); } });
router.get('/exam-sessions', admin, async (req, res, next) => { try { const { page: n, limit } = page(req); const filter = {}; if (req.query.status) filter.status = req.query.status; const [items, total] = await Promise.all([ExamSession.find(filter).sort({ accessOpensAt: 1, createdAt: -1 }).skip((n - 1) * limit).limit(limit), ExamSession.countDocuments(filter)]); res.json({ success: true, data: { items, pagination: { page: n, limit, total, pages: Math.ceil(total / limit) } } }); } catch (e) { next(e); } });
router.get('/exam-sessions/:id', requireRoles('admin', 'student'), async (req, res, next) => {
  try {
    const item = await ExamSession.findById(req.params.id).populate('papers');
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found');
    if (req.user.role === 'student' && !item.students.some(id => String(id) === req.user.id)) throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to this examination');
    if (req.user.role !== 'admin') {
      const now = new Date();
      const closed = item.accessClosesAt && item.accessClosesAt <= now;
      const attempt = closed ? await ExamAttempt.findOne({ examSession: item._id, student: req.user.id }) : null;
      if (attempt) await finalizeExpiredAttempt(attempt, now);
      return res.json({ success: true, data: { ...item.toObject(), papers: undefined, configurationSnapshot: undefined, students: undefined, ...(closed ? { studentOutcome: studentExamOutcome(attempt, now), ...(attempt?.status === 'in_progress' ? { studentAttemptId: attempt.id } : {}) } : {}) } });
    }
    const value = item.toObject();
    value.papers = await Promise.all((value.papers ?? []).map(paper => questionPaperResponse(paper)));
    res.json({ success: true, data: value });
  } catch (e) { next(e); }
});
router.patch('/exam-sessions/:id', admin, async (req, res, next) => { try { const item = await ExamSession.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found'); if (item.status !== 'draft') throw new HttpError(409, 'SESSION_IMMUTABLE', 'Scheduled or active sessions cannot be edited'); const body = z.object({ name: z.string().min(1).max(200).optional(), papers: z.array(objectIdSchema).optional(), timezone: z.string().optional(), oralExam: z.any().optional() }).strict().parse(req.body); Object.assign(item, body); await item.save(); await audit(req, 'exam_session.update', 'exam_session', item.id, { changedFields: Object.keys(body) }); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.post('/exam-sessions/:id/replace-papers-before-attempt', admin, async (req, res, next) => {
  try {
    const body = z.object({ papers: z.array(objectIdSchema).min(1) }).strict().parse(req.body);
    const item = await ExamSession.findById(req.params.id);
    if (!item || !['scheduled', 'in_progress', 'active'].includes(item.status)) throw new HttpError(409, 'SESSION_IMMUTABLE', 'Only an open scheduled session without attempts can replace its papers');
    if (await ExamAttempt.exists({ examSession: item._id })) throw new HttpError(409, 'SESSION_ALREADY_STARTED', 'Question papers cannot be changed after a student starts an attempt');
    if (new Set(body.papers.map(String)).size !== body.papers.length) throw new HttpError(422, 'INVALID_PAPERS', 'Only one paper per subject may be assigned');
    const papers = await QuestionPaper.find({ _id: { $in: body.papers }, program: item.program, testNumber: item.testNumber, status: 'published' });
    if (papers.length !== body.papers.length) throw new HttpError(422, 'INVALID_PAPERS', 'Every replacement paper must be published and match the examination');
    const template = await TestTemplate.findById(item.template);
    const errors = validateSessionForSchedule(item, papers, template);
    if (errors.length) throw new HttpError(422, 'EXAM_CONFIGURATION_INVALID', 'Replacement papers do not satisfy the examination configuration', errors);
    item.papers = papers.map(paper => paper._id);
    item.configurationSnapshot = { template: template.toObject(), papers: papers.map(paper => paper.toObject()), subjects: template.tests.find(test => test.testNumber === item.testNumber).subjects.map(subject => subject.code), totalDurationMinutes: item.totalDurationMinutes, breakMinutes: item.breakMinutes };
    await item.save();
    await audit(req, 'exam_session.replace_papers_before_attempt', 'exam_session', item.id, { papers: body.papers });
    res.json({ success: true, data: item });
  } catch (e) { next(e); }
});
router.post('/exam-sessions/:id/assign-students', admin, async (req, res, next) => { try { const { studentIds } = z.object({ studentIds: z.array(objectIdSchema).min(1) }).parse(req.body); const item = await ExamSession.findById(req.params.id); if (!item || item.status !== 'draft') throw new HttpError(409, 'SESSION_IMMUTABLE', 'Students may only be assigned to a draft session'); const students = await User.find({ _id: { $in: studentIds }, role: 'student', status: 'active' }).select('_id currentLevel'); if (students.length !== new Set(studentIds).size || students.some(student => student.currentLevel !== item.program)) throw new HttpError(422, 'INVALID_STUDENTS', 'All assigned students must be active students in the examination program'); item.students = students.map(student => student._id); await item.save(); await audit(req, 'exam_session.assign_students', 'exam_session', item.id, { count: students.length }); res.json({ success: true, data: { assigned: students.length } }); } catch (e) { next(e); } });
const examTiming = z.strictObject({
  timezone: z.string().trim().min(1),
  accessOpensAt: z.string().min(1).pipe(z.coerce.date()),
  totalDurationMinutes: z.number().int().positive(),
  breakMinutes: z.number().int().min(0).default(0),
  // Older clients may still send this field. Always overwrite it below.
  accessClosesAt: z.unknown().optional()
}).transform(body => ({
  ...body,
  accessClosesAt: new Date(body.accessOpensAt.getTime() + body.totalDurationMinutes * 60_000)
})).refine(body => Number.isFinite(body.accessClosesAt.getTime()), 'Invalid exam duration');

router.post('/exam-sessions/:id/schedule', admin, async (req, res, next) => { try { const body = examTiming.parse(req.body); const item = await ExamSession.findById(req.params.id).populate('papers'); if (!item || item.status !== 'draft') throw new HttpError(409, 'SESSION_IMMUTABLE', 'Only a draft session can be scheduled'); Object.assign(item, body); const template = await TestTemplate.findById(item.template); const errors = validateSessionForSchedule(item, item.papers, template); if (errors.length) throw new HttpError(422, 'EXAM_CONFIGURATION_INVALID', 'Examination cannot be scheduled until configuration errors are fixed', errors); item.configurationSnapshot = { template: template.toObject(), papers: item.papers.map(paper => paper.toObject()), subjects: template.tests.find(test => test.testNumber === item.testNumber).subjects.map(subject => subject.code), totalDurationMinutes: item.totalDurationMinutes, breakMinutes: item.breakMinutes }; item.status = 'scheduled'; await item.save(); await audit(req, 'exam_session.schedule', 'exam_session', item.id, { accessOpensAt: item.accessOpensAt, accessClosesAt: item.accessClosesAt }); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.patch('/exam-sessions/:id/timing', admin, async (req, res, next) => {
  try {
    const body = examTiming.parse(req.body);
    const item = await ExamSession.findById(req.params.id).populate('papers');
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found');
    const now = new Date();
    if (item.status !== 'scheduled' || !item.accessOpensAt || item.accessOpensAt <= now || await ExamAttempt.exists({ examSession: item._id })) {
      throw new HttpError(409, 'SESSION_TIMING_LOCKED', 'Exam timing can only be changed before the scheduled opening and before any attempt starts');
    }
    if (body.accessOpensAt <= now) {
      throw new HttpError(422, 'INVALID_ACCESS_WINDOW', 'The new opening must be in the future');
    }
    Object.assign(item, body);
    const template = await TestTemplate.findById(item.template);
    const errors = validateSessionForSchedule(item, item.papers, template);
    if (errors.length) throw new HttpError(422, 'EXAM_CONFIGURATION_INVALID', 'Examination timing is not valid for this session', errors);
    item.configurationSnapshot.totalDurationMinutes = item.totalDurationMinutes;
    item.configurationSnapshot.breakMinutes = item.breakMinutes;
    await item.save();
    await audit(req, 'exam_session.timing.update', 'exam_session', item.id, { accessOpensAt: item.accessOpensAt, accessClosesAt: item.accessClosesAt, totalDurationMinutes: item.totalDurationMinutes, breakMinutes: item.breakMinutes, timezone: item.timezone });
    res.json({ success: true, data: item });
  } catch (e) { next(e); }
});
router.post('/exam-sessions/:id/cancel', admin, async (req, res, next) => { try { const item = await ExamSession.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found'); if (['in_progress', 'active'].includes(item.status) || await ExamAttempt.exists({ examSession: item._id })) throw new HttpError(409, 'SESSION_ALREADY_STARTED', 'A session with attempts cannot be cancelled'); item.status = 'cancelled'; await item.save(); await ExamAccessCode.updateMany({ examSession: item._id, status: 'active' }, { $set: { status: 'revoked' } }); await audit(req, 'exam_session.cancel', 'exam_session', item.id); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.get('/exam-sessions/:id/attempts', admin, async (req, res, next) => { try { const items = await ExamAttempt.find({ examSession: req.params.id }).populate('student', 'firstName lastName email'); res.json({ success: true, data: items.map(safeAttempt) }); } catch (e) { next(e); } });
router.get('/admin/exam-sessions/:id/access-code-status', admin, async (req, res, next) => { try { const session = await ExamSession.findById(req.params.id); if (!session) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found'); const items = await ExamAccessCode.aggregate([{ $match: { examSession: session._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]); res.json({ success: true, data: items }); } catch (e) { next(e); } });

router.post('/exam-sessions/:id/access-codes/generate', admin, async (req, res, next) => {
  try {
    const session = await ExamSession.findById(req.params.id);
    if (!session) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found');
    if (['A1', 'A2'].includes(session.program)) throw new HttpError(409, 'DOWNLOADABLE_PAPER_ONLY', 'A1/A2 examinations use downloadable question papers, not online access codes');
    if (!['scheduled', 'in_progress', 'active', 'completed'].includes(session.status)) throw new HttpError(409, 'EXAM_SESSION_UNAVAILABLE', 'Schedule the examination before generating access codes');
    if (!session.accessOpensAt || !session.accessClosesAt) throw new HttpError(409, 'EXAM_WINDOW_MISSING', 'Schedule an examination access window before generating codes');
    if (new Date() > session.accessClosesAt) throw new HttpError(409, 'EXAM_ACCESS_WINDOW_CLOSED', 'The examination access window has closed');
    const generated = await generateSessionAccessCodes(session);
    const items = await ExamAccessCode.find({ examSession: session._id })
      .select('+encryptedCode')
      .populate('student', 'firstName lastName email')
      .sort({ generatedAt: 1 });
    await audit(req, 'exam_session.generate_access_codes', 'exam_session', session.id, { generated });
    res.json({
      success: true,
      data: {
        generated,
        items: items.map(item => ({
          student: item.student ? {
            _id: item.student._id,
            firstName: item.student.firstName,
            lastName: item.student.lastName,
            email: item.student.email
          } : null,
          code: decryptCode(item.encryptedCode),
          status: item.status,
          generatedAt: item.generatedAt
        }))
      }
    });
  } catch (e) { next(e); }
});

export default router;

