import { requireOpenResult, writingContext } from '../../services/exam-assistance.js';
import { addEstimates } from '../../services/nclc.js';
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
router.post('/exam-sessions/:sessionId/enter', requireRoles('student'), async (req, res, next) => {
  try {
    const { code } = z.object({
      code: z.string().max(64).refine(value => value.length >= 16 || /^[A-Z0-9]+T[12]-[A-Z0-9]{6}$/.test(value), 'Access code must be 16–64 characters or use the new exam-code format')
    }).parse(req.body);
    const session = await loadSessionForStudent(req.params.sessionId, req.user.id);
    if (['A1', 'A2'].includes(session.program)) throw new HttpError(409, 'DOWNLOADABLE_PAPER_ONLY', 'A1/A2 examinations use downloadable question papers, not an online examination room');
    validateSessionAccessWindow(session);
    const accessCode = await ExamAccessCode.findOne({ examSession: session._id, student: req.user.id });
    if (!accessCode || accessCode.codeHash !== createHash('sha256').update(code).digest('hex')) throw new HttpError(403, 'INVALID_ACCESS_CODE', 'Access code is invalid');
    const existing = await ExamAttempt.findOne({ examSession: session._id, student: req.user.id });
    if (existing) { await finalizeAttemptIfDue(existing); return res.json({ success: true, data: safeAttempt(existing) }); }
    const now = new Date();
    if (accessCode.status !== 'active') throw new HttpError(403, 'ACCESS_CODE_USED', 'This access code has already been used');
    const snapshot = session.configurationSnapshot;
    const online = snapshot.papers.filter(paper => paper.subject !== 'EO');
    let attempt;
    try { attempt = await ExamAttempt.create({ student: req.user.id, examSession: session._id, testNumber: session.testNumber, accessCode: accessCode._id, status: 'in_progress', startedAt: now, expiresAt: new Date(now.getTime() + session.totalDurationMinutes * 60_000), subjects: online.map(paper => ({ code: paper.subject, paper: paper._id, status: 'not_started' })), templateSnapshot: snapshot.template, paperSnapshots: online }); }
    catch (error) { if (error.code !== 11000) throw error; const raced = await ExamAttempt.findOne({ examSession: session._id, student: req.user.id }); if (!raced) throw error; return res.json({ success: true, data: safeAttempt(raced) }); }
    await ExamAccessCode.updateOne({ _id: accessCode._id, status: 'active' }, { $set: { status: 'used', usedAt: now } });
    await ExamSession.updateOne({ _id: session._id, status: { $in: ['scheduled', 'active', 'completed'] } }, { $set: { status: 'in_progress' } });
    await audit(req, 'exam_attempt.enter', 'exam_attempt', attempt.id);
    res.status(201).json({ success: true, data: safeAttempt(attempt) });
  } catch (e) { next(e); }
});
router.get('/exam-attempts/:attemptId', requireRoles('student'), async (req, res, next) => { try { const attempt = await ExamAttempt.findById(req.params.attemptId); if (!attempt || String(attempt.student) !== req.user.id) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found'); await finalizeAttemptIfDue(attempt); const session = await ExamSession.findById(attempt.examSession).select('oralExam'); res.json({ success: true, data: { ...safeAttempt(attempt), ...(session?.oralExam ? { oralExam: session.oralExam } : {}) } }); } catch (e) { next(e); } });
router.post('/exam-attempts/:attemptId/reconnect', requireRoles('student'), async (req, res, next) => { try { const attempt = await ExamAttempt.findById(req.params.attemptId); if (!attempt || String(attempt.student) !== req.user.id) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found'); await finalizeAttemptIfDue(attempt); if (attempt.expiresAt <= new Date()) throw new HttpError(410, 'ATTEMPT_EXPIRED', 'Examination attempt has expired'); res.json({ success: true, data: safeAttempt(attempt) }); } catch (e) { next(e); } });
router.post('/exam-attempts/:attemptId/subjects/:subject/open', requireRoles('student'), async (req, res, next) => {
  try {
    const attempt = await ExamAttempt.findById(req.params.attemptId);
    if (!attempt || String(attempt.student) !== req.user.id) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found');
    await finalizeAttemptIfDue(attempt);
    if (attempt.expiresAt <= new Date()) throw new HttpError(410, 'ATTEMPT_EXPIRED', 'Examination attempt has expired');
    const subject = attempt.subjects.find(value => value.code === req.params.subject);
    if (!subject) throw new HttpError(404, 'NOT_FOUND', 'Subject is not part of this examination');
    const paper = attempt.paperSnapshots.find(value => value.subject === subject.code);
    if (!paper) throw new HttpError(404, 'NOT_FOUND', 'Question paper snapshot not found');
    if (subject.status === 'not_started') {
      subject.status = 'in_progress';
      subject.startedAt = new Date();
      subject.expiresAt = new Date(Math.min(subject.startedAt.getTime() + paper.durationMinutes * 60_000, attempt.expiresAt.getTime()));
      await attempt.save();
    }
    if (subject.status !== 'in_progress' || subject.expiresAt <= new Date()) throw new HttpError(409, 'SUBJECT_LOCKED', 'This subject is submitted, expired, or incomplete and cannot be reopened');
    const sourcePaper = await QuestionPaper.findById(paper._id);
    if (sourcePaper) {
      for (const resource of paper.resources ?? []) {
        const sourceResource = sourcePaper.resources.id(resource._id);
        if (sourceResource?.source === 'upload') resource.storageKey = sourceResource.storageKey;
      }
      for (const exercise of paper.exercises ?? []) {
        const sourceExercise = sourcePaper.exercises.find(value => value.exerciseNumber === exercise.exerciseNumber);
        for (const question of exercise.questions ?? []) {
          const sourceQuestion = sourceExercise?.questions.find(value => value.questionNumber === question.questionNumber);
          if (question.audioResourceId == null && sourceQuestion?.audioResourceId) question.audioResourceId = sourceQuestion.audioResourceId;
        }
      }
    }
    res.json({ success: true, data: { subject, paper: await questionPaperResponse(paper, { student: true, playbackExpiresAt: new Date(Math.min(subject.expiresAt.getTime(), attempt.expiresAt.getTime())) }) } });
  } catch (e) { next(e); }
});router.patch('/exam-attempts/:attemptId/answers', requireRoles('student'), async (req, res, next) => {
  try {
    const body = z.object({
      subjectCode,
      questionId: z.string().optional(),
      exerciseNumber: z.number().int().positive().optional(),
      questionNumber: z.number().int().positive().optional(),
      response: z.unknown()
    }).strict().parse(req.body);
    const attempt = await ExamAttempt.findById(req.params.attemptId);
    if (!attempt || String(attempt.student) !== req.user.id) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found');
    await finalizeAttemptIfDue(attempt);
    const subject = attempt.subjects.find(value => value.code === body.subjectCode);
    const paper = attempt.paperSnapshots.find(value => value.subject === body.subjectCode);
    const now = new Date();
    if (!subject) throw new HttpError(404, 'NOT_FOUND', 'Subject is not part of this examination');
    const matchingExercise = paper?.exercises?.find(exercise => exercise.exerciseNumber === body.exerciseNumber);
    const question = (body.questionId && /^[a-f\d]{24}$/i.test(body.questionId)
      ? paper?.exercises?.flatMap(exercise => exercise.questions ?? []).find(item => String(item._id) === body.questionId)
      : null) ?? matchingExercise?.questions?.find(item => item.questionNumber === body.questionNumber);
    if (!question) throw new HttpError(422, 'QUESTION_NOT_FOUND', 'Question is not part of this subject');
    const questionId = String(question._id);
    if (subject.status !== 'in_progress' || (subject.expiresAt && subject.expiresAt <= now) || (attempt.expiresAt && attempt.expiresAt <= now)) {
      throw new HttpError(409, 'SUBJECT_LOCKED', 'Answers cannot be changed for this subject');
    }

    const existing = subject.answers.find(value => String(value.questionId) === questionId);
    if (existing) { existing.response = body.response; existing.savedAt = now; }
    else subject.answers.push({ questionId, response: body.response, savedAt: now });
    await attempt.save();
    res.json({ success: true, data: { saved: true, savedAt: now } });
  } catch (e) { next(e); }
});
router.post('/exam-attempts/:attemptId/subjects/:subject/submit', requireRoles('student'), async (req, res, next) => { try { const attempt = await ExamAttempt.findById(req.params.attemptId); if (!attempt || String(attempt.student) !== req.user.id) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found'); await finalizeAttemptIfDue(attempt); const subject = attempt.subjects.find(value => value.code === req.params.subject); if (!subject) throw new HttpError(404, 'NOT_FOUND', 'Subject is not part of this examination'); if (subject.status === 'submitted') return res.json({ success: true, data: { code: subject.code, status: subject.status, score: ['CE', 'CO'].includes(subject.code) ? undefined : subject.score } }); if (subject.status !== 'in_progress') throw new HttpError(409, 'SUBJECT_LOCKED', 'Subject is not open for submission'); subject.status = 'submitted'; subject.submissionType = 'student'; subject.submittedAt = new Date(); gradeAutomaticallyIfConfigured(attempt, subject); syncAttemptStatus(attempt); await attempt.save(); const session = await ExamSession.findById(attempt.examSession); await updateResultForAttempt(attempt, session); res.json({ success: true, data: { code: subject.code, status: subject.status, score: ['CE', 'CO'].includes(subject.code) ? undefined : subject.score } }); } catch (e) { next(e); } });
router.post('/exam-attempts/:attemptId/submit', requireRoles('student'), async (req, res, next) => { try { const attempt = await ExamAttempt.findById(req.params.attemptId); if (!attempt || String(attempt.student) !== req.user.id) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found'); await finalizeAttemptIfDue(attempt); if (attempt.status !== 'in_progress') return res.json({ success: true, data: { status: attempt.status, submittedAt: attempt.submittedAt } }); for (const subject of attempt.subjects) if (subject.status === 'in_progress') { subject.status = 'submitted'; subject.submissionType = 'student'; subject.submittedAt = new Date(); gradeAutomaticallyIfConfigured(attempt, subject); } for (const subject of attempt.subjects) if (subject.status === 'not_started') { subject.status = 'incomplete'; gradeAutomaticallyIfConfigured(attempt, subject); } syncAttemptStatus(attempt); await attempt.save(); await updateResultForAttempt(attempt, await ExamSession.findById(attempt.examSession)); res.json({ success: true, data: { status: attempt.status, submittedAt: attempt.submittedAt } }); } catch (e) { next(e); } });

router.get('/admin/exam-attempts', admin, async (req, res, next) => {
  try {
    const pageNumber = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const filter = req.query.status ? { status: req.query.status } : {};
    const [items, total] = await Promise.all([
      ExamAttempt.find(filter).populate('student', 'firstName lastName email').populate('examSession', 'name program testNumber accessOpensAt configurationSnapshot').sort({ updatedAt: -1 }).skip((pageNumber - 1) * limit).limit(limit),
      ExamAttempt.countDocuments(filter)
    ]);
    const data = items.map(item => {
      const session = item.examSession;
      const paperDates = (session?.configurationSnapshot?.papers ?? []).map(paper => paper.createdAt).filter(Boolean).sort((a, b) => new Date(a) - new Date(b));
      const value = safeAttempt(item);
      if (value.examSession && typeof value.examSession === 'object') delete value.examSession.configurationSnapshot;
      return { ...value, testCreatedAt: paperDates[0] };
    });
    res.json({ success: true, data: { items: data, pagination: { page: pageNumber, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (e) { next(e); }
});
router.get('/admin/exam-attempts/:attemptId', admin, async (req, res, next) => { try { const item = await ExamAttempt.findById(req.params.attemptId).populate('student', 'firstName lastName email'); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found'); const value = item.toObject(); value.paperSnapshots = await Promise.all((value.paperSnapshots ?? []).map(paper => questionPaperResponse(paper))); res.json({ success: true, data: value }); } catch (e) { next(e); } });
router.get('/teacher/exam-attempts', teacher, async (req, res, next) => { try { const page = Math.max(1, Number(req.query.page) || 1); const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20)); const batchIds = await Batch.find({ teacher: req.user.id }).distinct('_id'); const studentIds = await User.find({ role: 'student', currentBatch: { $in: batchIds } }).distinct('_id'); const filter = { student: { $in: studentIds } }; const [items, total] = await Promise.all([ExamAttempt.find(filter).populate('student', 'firstName lastName email').populate('examSession', 'name program testNumber accessOpensAt configurationSnapshot').sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit), ExamAttempt.countDocuments(filter)]); const data = items.map(item => { const session = item.examSession; const paperDates = (session?.configurationSnapshot?.papers ?? []).map(paper => paper.createdAt).filter(Boolean).sort((a, b) => new Date(a) - new Date(b)); const value = safeAttempt(item); if (value.examSession && typeof value.examSession === 'object') delete value.examSession.configurationSnapshot; return { ...value, testCreatedAt: paperDates[0] }; }); res.json({ success: true, data: { items: data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } }); } catch (e) { next(e); } });
router.get('/teacher/exam-attempts/:attemptId', teacher, async (req, res, next) => { try { const item = await ExamAttempt.findById(req.params.attemptId).populate('student', 'firstName lastName email'); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found'); const student = await User.findById(item.student?._id ?? item.student).select('currentBatch'); if (!student?.currentBatch || !await Batch.exists({ _id: student.currentBatch, teacher: req.user.id })) throw new HttpError(403, 'FORBIDDEN', 'Student is not in an assigned batch'); const value = item.toObject(); value.paperSnapshots = await Promise.all((value.paperSnapshots ?? []).filter(paper => paper.subject === 'EE').map(paper => questionPaperResponse(paper))); res.json({ success: true, data: value }); } catch (e) { next(e); } });
router.post('/admin/exam-attempts/:attemptId/grade', requireRoles('admin', 'teacher'), async (req, res) => {
  const body = z.object({ subject: subjectCode, score: z.number().min(0).max(200), feedback: z.string().max(4000).optional(), reviewVersion: z.number().int().nonnegative().optional() }).strict().parse(req.body);
  const attempt = await ExamAttempt.findById(req.params.attemptId);
  if (!attempt) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found');
  if (body.reviewVersion !== undefined) {
    if (req.user.role !== 'admin' || body.subject !== 'EE') throw new HttpError(403, 'FORBIDDEN', 'Only administrators can approve writing suggestions');
    if (attempt.__v !== body.reviewVersion) throw new HttpError(409, 'STALE_REVIEW', 'The attempt changed. Refresh before reviewing again.');
    writingContext(attempt);
    await requireOpenResult(attempt);
  }
  if (req.user.role === 'teacher') {
    if (!['EE', 'EO'].includes(body.subject)) throw new HttpError(403, 'FORBIDDEN', 'Teachers can grade only writing and speaking');
    const student = await User.findById(attempt.student).select('currentBatch');
    if (!student?.currentBatch || !await Batch.exists({ _id: student.currentBatch, teacher: req.user.id })) throw new HttpError(403, 'FORBIDDEN', 'Student is not in an assigned batch');
  }
  let subject = attempt.subjects.find(value => value.code === body.subject);
  const session = await ExamSession.findById(attempt.examSession);
  const templateSubject = session?.configurationSnapshot?.template?.tests?.find(test => test.testNumber === session.testNumber)?.subjects?.find(value => value.code === body.subject);
  if (!templateSubject) throw new HttpError(422, 'INVALID_MANUAL_GRADE', 'Subject is not configured for this examination');
  if (!subject && body.subject === 'EO') {
    attempt.subjects.push({ code: 'EO', status: 'submitted', gradingType: 'manual' });
    subject = attempt.subjects.find(value => value.code === body.subject);
  }
  if (!subject || (!['EE', 'EO', 'GRAMMAIRE'].includes(body.subject) && subject.status !== 'incomplete')) throw new HttpError(422, 'INVALID_MANUAL_GRADE', 'Only manual subjects or incomplete subjects can be graded here');
  if (['CE', 'CO'].includes(body.subject) && subject.gradingType === 'automatic' && subject.status !== 'incomplete') throw new HttpError(422, 'INVALID_MANUAL_GRADE', 'Automatically graded answers cannot be manually changed');
  if (body.score > templateSubject.maximumScore) throw new HttpError(422, 'INVALID_SCORE', `Score cannot exceed ${templateSubject.maximumScore}`);
  subject.score = body.score;
  subject.feedback = body.feedback ?? '';
  subject.gradingType = 'manual';
  subject.status = 'graded';
  syncAttemptStatus(attempt);
  await attempt.save();
  await audit(req, body.reviewVersion === undefined ? 'exam_attempt.grade' : 'exam_attempt.approve_writing', 'exam_attempt', attempt.id, { subject: body.subject, score: body.score, ...(body.reviewVersion === undefined ? { feedback: body.feedback } : { reviewVersion: body.reviewVersion }) });
  await updateResultForAttempt(attempt, session);
  res.json({ success: true, data: { subject: body.subject, score: body.score, status: subject.status } });
});
router.get('/student/exam-results', requireRoles('student'), async (req, res, next) => { try { const items = await ExamResult.find({ student: req.user.id }); const visible = items.map(item => { const value = item.toObject(); if (value.status !== 'published') { value.subjects = value.subjects.filter(subject => subject.status === 'released' || subject.status === 'confirmed'); value.totalScore = undefined; } return value; }).filter(item => item.status === 'published' || item.subjects.length > 0); res.json({ success: true, data: visible }); } catch (e) { next(e); } });
router.get('/student/exam-results/:resultId', requireRoles('student'), async (req, res, next) => { try { const item = await ExamResult.findOne({ _id: req.params.resultId, student: req.user.id }); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Released examination result not found'); const value = item.toObject(); if (value.status !== 'published') { value.subjects = value.subjects.filter(subject => subject.status === 'released' || subject.status === 'confirmed'); value.totalScore = undefined; } if (value.status !== 'published' && value.subjects.length === 0) throw new HttpError(404, 'NOT_FOUND', 'Released examination result not found'); addEstimates(value); res.json({ success: true, data: value }); } catch (e) { next(e); } });
router.patch('/admin/exam-results/:resultId', admin, async (req, res, next) => { try { const body = z.object({ subjects: z.array(z.object({ code: subjectCode, score: z.number().min(0).max(200), status: z.enum(['confirmed']) })).optional() }).strict().parse(req.body); const item = await ExamResult.findById(req.params.resultId); if (!item || item.status === 'published') throw new HttpError(404, 'NOT_FOUND', 'Editable examination result not found'); if (body.subjects) for (const patch of body.subjects) { const subject = item.subjects.find(value => value.code === patch.code); if (!subject) continue; if (patch.score > subject.maximumScore) throw new HttpError(422, 'INVALID_SCORE', `Score for ${subject.code} cannot exceed ${subject.maximumScore}`); subject.score = patch.score; subject.status = patch.status; subject.confirmedBy = req.user.id; subject.confirmedAt = new Date(); } item.totalScore = item.subjects.reduce((sum, subject) => sum + (subject.score ?? 0), 0); if (item.subjects.every(subject => subject.score !== undefined) && (!item.releaseAt || item.releaseAt <= new Date())) item.status = 'awaiting_confirmation'; await item.save(); await audit(req, 'exam_result.update', 'exam_result', item.id, { totalScore: item.totalScore }); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.post('/admin/exam-results/:resultId/confirm', admin, async (req, res, next) => { try { const item = await ExamResult.findById(req.params.resultId); if (!item || item.subjects.some(subject => subject.score === undefined)) throw new HttpError(409, 'RESULT_INCOMPLETE', 'All required subject scores must be final before confirmation'); if (item.releaseAt && item.releaseAt > new Date()) throw new HttpError(409, 'RESULT_NOT_READY', 'This result cannot be confirmed before its release time'); item.status = 'confirmed'; item.confirmedBy = req.user.id; item.confirmedAt = new Date(); item.totalScore = item.subjects.reduce((sum, subject) => sum + subject.score, 0); await item.save(); await audit(req, 'exam_result.confirm', 'exam_result', item.id); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.post('/admin/exam-results/:resultId/publish', admin, async (req, res, next) => { try { const item = await ExamResult.findById(req.params.resultId); if (!item || item.status !== 'confirmed') throw new HttpError(409, 'RESULT_NOT_CONFIRMED', 'Confirm the result before publishing'); item.status = 'published'; item.publishedAt = new Date(); await item.save(); await audit(req, 'exam_result.publish', 'exam_result', item.id); res.json({ success: true, data: item }); } catch (e) { next(e); } });


export default router;

