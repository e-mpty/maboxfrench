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
const paperInput = z.object({ program, testNumber: z.union([z.literal(1), z.literal(2)]), subject: subjectCode, title: z.string().min(1).max(300), instructions: z.string().max(10_000).optional(), durationMinutes: z.number().int().positive(), exercises: z.array(z.object({ exerciseNumber: z.number().int().positive(), name: z.string().max(200).optional(), title: z.string().max(200).optional(), contentHeading: z.string().max(300).optional(), content: z.string().max(50_000).optional(), adminReference: z.string().max(50_000).optional(), instructions: z.string().max(10_000).optional(), durationMinutes: z.number().int().positive().optional(), resourceKeys: z.array(z.string()).default([]), questions: z.array(z.object({ questionNumber: z.number().int().positive(), prompt: z.string().min(1).max(10_000), type: z.enum(['single_choice', 'multiple_choice', 'short_text', 'long_text']), options: z.array(z.object({ optionId: z.string().min(1).max(32), text: z.string().min(1).max(4000) })).default([]), correctAnswer: z.unknown().optional(), points: z.number().min(0).default(1), resourceKey: z.string().optional(), audioResourceId: objectIdSchema.optional() })).default([]) })).default([]) }).strict();
export async function createDraft(req, input, source = {}) {
  const body = paperInput.parse(input);
  const item = await QuestionPaper.create({ ...body, createdBy: req.user.id, status: 'draft', version: 1 });
  await audit(req, 'question_paper.create', 'question_paper', item.id, { program: item.program, subject: item.subject, ...source });
  return questionPaperResponse(item);
}
router.post('/question-papers', admin, async (req, res, next) => {
  try { res.status(201).json({ success: true, data: await createDraft(req, req.body) }); }
  catch (e) { next(e); }
});
router.get('/question-papers', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.program) filter.program = program.parse(req.query.program);
    if (req.query.subject) filter.subject = subjectCode.parse(req.query.subject);
    let access;
    if (req.user.role !== 'admin') {
      filter.status = 'published';
      access = await availablePaperAccess(req.user);
      filter._id = { $in: [...access.keys()] };
    }
    const items = await QuestionPaper.find(filter).sort({ createdAt: -1 });
    const data = await Promise.all(items.map(item => questionPaperResponse(item, {
      student: req.user.role !== 'admin',
      playbackExpiresAt: access?.get(item.id)
    })));
    res.json({ success: true, data });
  } catch (e) { next(e); }
});
router.get('/question-papers/:id', requireRoles('admin', 'student', 'teacher'), async (req, res, next) => {
  try {
    const id = objectIdSchema.parse(req.params.id);
    const item = await QuestionPaper.findById(id);
    const access = req.user.role === 'admin' ? null : await availablePaperAccess(req.user);
    if (!item || (req.user.role !== 'admin' && (item.status !== 'published' || !access?.has(item.id)))) {
      throw new HttpError(404, 'NOT_FOUND', 'Question paper not found');
    }
    res.json({ success: true, data: await questionPaperResponse(item, { student: req.user.role !== 'admin', playbackExpiresAt: access?.get(item.id) }) });
  } catch (e) { next(e); }
});
router.patch('/question-papers/:id', admin, async (req, res, next) => {
  try {
    const item = await loadEditableQuestionPaper(req.params.id);
    const body = z.object({ title: z.string().min(1).max(300).optional(), instructions: z.string().max(10_000).optional(), durationMinutes: z.number().int().positive().optional(), exercises: z.array(z.any()).optional(), status: z.enum(['draft', 'published', 'archived']).optional() }).strict().parse(req.body);
    Object.assign(item, body);
    await item.save();
    await audit(req, 'question_paper.update', 'question_paper', item.id, { status: item.status });
    res.json({ success: true, data: await questionPaperResponse(item) });
  } catch (e) { next(e); }
});
router.delete('/question-papers/:id', admin, async (req, res, next) => {
  try {
    const id = objectIdSchema.parse(req.params.id);
    const item = await QuestionPaper.findById(id);
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Question paper not found');
    if (await ExamSession.exists({ papers: item._id })) throw new HttpError(409, 'PAPER_ASSIGNED', 'A paper assigned to an examination cannot be removed');
    item.status = 'archived';
    await item.save();
    await audit(req, 'question_paper.archive', 'question_paper', item.id);
    res.json({ success: true, data: await questionPaperResponse(item) });
  } catch (e) { next(e); }
});

router.post('/question-papers/:id/audio-resources', admin, audioUploadMiddleware, async (req, res, next) => {
  let uploadedKey;
  let keepUploadedFile = false;
  try {
    if (req.file) uploadedKey = storageKeyForUpload(req.file);
    const paper = await loadEditableQuestionPaper(req.params.id);
    let resource;
    if (req.file) {
      const body = z.object(audioResourceFields).strict().parse(req.body);
      const mimeType = await verifyAudioUpload(req.file);
      const originalFilename = req.file.originalname.split(/[\\/]/).pop().slice(0, 255);
      paper.resources.push({
        type: 'audio',
        title: body.title,
        source: 'upload',
        storageKey: uploadedKey,
        originalFilename,
        mimeType,
        fileSize: req.file.size,
        durationSeconds: body.durationSeconds,
        license: body.license,
        attribution: body.attribution,
        sourcePage: body.sourcePage,
        order: body.order ?? Math.max(-1, ...paper.resources.map(item => item.order ?? -1)) + 1
      });
      resource = paper.resources[paper.resources.length - 1];
    } else {
      const body = externalAudioInput.parse(req.body);
      paper.resources.push({
        ...body,
        type: 'audio',
        order: body.order ?? Math.max(-1, ...paper.resources.map(item => item.order ?? -1)) + 1
      });
      resource = paper.resources[paper.resources.length - 1];
    }
    await paper.save();
    keepUploadedFile = Boolean(uploadedKey);
    await audit(req, 'question_paper.audio.create', 'question_paper', paper.id, { resourceId: resource.id, source: resource.source });
    res.status(201).json({ success: true, data: audioResourceResponse(resource) });
  } catch (e) {
    if (uploadedKey && !keepUploadedFile) {
      try {
        await removeIncompleteAudioUpload(uploadedKey, req);
      } catch (cleanupError) {
        return next(cleanupError);
      }
    }
    next(e);
  }
});
router.patch('/question-papers/:id/audio-resources/order', admin, async (req, res, next) => {
  try {
    const paper = await loadEditableQuestionPaper(req.params.id);
    const { resourceIds } = z.object({ resourceIds: z.array(objectIdSchema) }).strict().parse(req.body);
    const ids = resourceIds.map(String);
    const currentIds = paper.resources.map(resource => String(resource._id));
    if (new Set(ids).size !== ids.length || ids.length !== currentIds.length || ids.some(id => !currentIds.includes(id))) {
      throw new HttpError(422, 'INVALID_AUDIO_ORDER', 'Provide each audio resource associated with this question paper exactly once');
    }
    const resources = new Map(paper.resources.map(resource => [String(resource._id), resource]));
    ids.forEach((id, order) => { resources.get(id).order = order; });
    await paper.save();
    await audit(req, 'question_paper.audio.reorder', 'question_paper', paper.id, { resourceIds: ids });
    res.json({ success: true, data: await questionPaperResponse(paper) });
  } catch (e) { next(e); }
});
router.patch('/question-papers/:id/audio-resources/:resourceId', admin, audioUploadMiddleware, async (req, res, next) => {
  let uploadedKey;
  let keepUploadedFile = false;
  try {
    if (req.file) uploadedKey = storageKeyForUpload(req.file);
    const paper = await loadEditableQuestionPaper(req.params.id);
    const resourceId = objectIdSchema.parse(req.params.resourceId);
    const resource = paper.resources.id(resourceId);
    if (!resource) throw new HttpError(404, 'NOT_FOUND', 'Audio resource not found');
    let oldKey;
    if (req.file) {
      const body = z.object({
        title: audioResourceFields.title.optional(),
        durationSeconds: optionalDuration,
        license: audioResourceFields.license,
        attribution: audioResourceFields.attribution,
        sourcePage: audioResourceFields.sourcePage,
        order: optionalOrder
      }).strict().parse(req.body);
      const mimeType = await verifyAudioUpload(req.file);
      oldKey = resource.source === 'upload' ? resource.storageKey : undefined;
      resource.source = 'upload';
      resource.url = undefined;
      resource.storageKey = uploadedKey;
      resource.originalFilename = req.file.originalname.split(/[\\/]/).pop().slice(0, 255);
      resource.mimeType = mimeType;
      resource.fileSize = req.file.size;
      if (body.title) resource.title = body.title;
      if (body.order !== undefined) resource.order = body.order;
      if (body.durationSeconds !== undefined) resource.durationSeconds = body.durationSeconds;
      else resource.durationSeconds = undefined;
    } else {
      const body = z.object({
        title: audioResourceFields.title.optional(),
        durationSeconds: z.preprocess(value => value === '' ? undefined : value, z.union([z.coerce.number().int().positive(), z.null()]).optional()),
        license: audioResourceFields.license,
        attribution: audioResourceFields.attribution,
        sourcePage: audioResourceFields.sourcePage,
        order: optionalOrder,
        source: z.literal('external_url').optional(),
        url: audioUrl.optional(),
        mimeType: audioMimeType.optional()
      }).strict().parse(req.body);
      const switchingToExternal = body.source === 'external_url' || body.url !== undefined;
      if (switchingToExternal) {
        const url = body.url ?? (resource.source === 'external_url' ? resource.url : undefined);
        const mimeType = body.mimeType ?? (resource.source === 'external_url' ? resource.mimeType : undefined);
        if (!url || !mimeType) throw new HttpError(422, 'INVALID_AUDIO_RESOURCE', 'An external audio resource requires both a URL and MIME type');
        oldKey = resource.source === 'upload' ? resource.storageKey : undefined;
        resource.source = 'external_url';
        resource.url = url;
        resource.mimeType = mimeType;
        resource.storageKey = undefined;
        resource.originalFilename = undefined;
        resource.fileSize = undefined;
      } else if (body.mimeType) {
        throw new HttpError(422, 'INVALID_AUDIO_RESOURCE', 'MIME type can only be changed when setting an external audio URL');
      }
      if (body.title !== undefined) resource.title = body.title;
      if (body.license !== undefined) resource.license = body.license;
      if (body.attribution !== undefined) resource.attribution = body.attribution;
      if (body.sourcePage !== undefined) resource.sourcePage = body.sourcePage;
      if (body.license !== undefined) resource.license = body.license;
      if (body.attribution !== undefined) resource.attribution = body.attribution;
      if (body.sourcePage !== undefined) resource.sourcePage = body.sourcePage;
      if (body.order !== undefined) resource.order = body.order;
      if (body.durationSeconds !== undefined) resource.durationSeconds = body.durationSeconds ?? undefined;
    }
    await paper.save();
    keepUploadedFile = Boolean(uploadedKey);
    await deleteAudioFileIfUnreferenced(oldKey, req);
    await audit(req, 'question_paper.audio.update', 'question_paper', paper.id, { resourceId: resource.id, source: resource.source });
    res.json({ success: true, data: audioResourceResponse(resource) });
  } catch (e) {
    if (uploadedKey && !keepUploadedFile) {
      try {
        await removeIncompleteAudioUpload(uploadedKey, req);
      } catch (cleanupError) {
        return next(cleanupError);
      }
    }
    next(e);
  }
});
router.delete('/question-papers/:id/audio-resources/:resourceId', admin, async (req, res, next) => {
  try {
    const paper = await loadEditableQuestionPaper(req.params.id);
    const resourceId = objectIdSchema.parse(req.params.resourceId);
    const resource = paper.resources.id(resourceId);
    if (!resource) throw new HttpError(404, 'NOT_FOUND', 'Audio resource not found');
    const storageKey = resource.source === 'upload' ? resource.storageKey : undefined;
    resource.deleteOne();
    await paper.save();
    await deleteAudioFileIfUnreferenced(storageKey, req);
    await audit(req, 'question_paper.audio.delete', 'question_paper', paper.id, { resourceId });
    res.json({ success: true, data: { deleted: true } });
  } catch (e) { next(e); }
});
router.post('/question-papers/:id/exercises', admin, async (req, res, next) => { try { const item = await loadEditableQuestionPaper(req.params.id); const exercise = z.object({ exerciseNumber: z.number().int().positive(), name: z.string().max(200).optional(), title: z.string().max(200).optional(), contentHeading: z.string().max(300).optional(), content: z.string().max(50_000).optional(), instructions: z.string().max(10_000).optional(), durationMinutes: z.number().int().positive().optional(), questions: z.array(z.any()).default([]) }).parse(req.body); item.exercises.push(exercise); await item.save(); res.status(201).json({ success: true, data: await questionPaperResponse(item) }); } catch (e) { next(e); } });
router.patch('/question-papers/:id/exercises/:exerciseId', admin, async (req, res, next) => { try { const item = await loadEditableQuestionPaper(req.params.id); const exercise = item.exercises.id(objectIdSchema.parse(req.params.exerciseId)); if (!exercise) throw new HttpError(404, 'NOT_FOUND', 'Exercise not found'); const body = z.object({ title: z.string().max(200).optional(), content: z.string().max(50_000).optional(), instructions: z.string().max(10_000).optional(), durationMinutes: z.number().int().positive().optional(), questions: z.array(z.any()).optional() }).strict().parse(req.body); Object.assign(exercise, body); await item.save(); res.json({ success: true, data: await questionPaperResponse(item) }); } catch (e) { next(e); } });
router.delete('/question-papers/:id/exercises/:exerciseId', admin, async (req, res, next) => { try { const item = await loadEditableQuestionPaper(req.params.id); const exercise = item.exercises.id(objectIdSchema.parse(req.params.exerciseId)); if (!exercise) throw new HttpError(404, 'NOT_FOUND', 'Exercise not found'); exercise.deleteOne(); await item.save(); res.json({ success: true, data: await questionPaperResponse(item) }); } catch (e) { next(e); } });

export default router;

