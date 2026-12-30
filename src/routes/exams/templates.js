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
router.post('/test-templates', admin, async (req, res, next) => {
  try {
    const body = z.object({ program, tests: z.array(z.object({ testNumber: z.union([z.literal(1), z.literal(2)]), maximumScore: z.number().positive().default(100), durationMinutes: z.number().int().positive().optional(), subjects: z.array(z.object({ code: subjectCode, name: z.string().min(1).max(200), maximumScore: z.number().positive().default(25), gradingType: z.enum(['automatic', 'manual', 'automatic_or_manual']), durationMinutes: z.number().int().positive().optional() })).min(1) })).min(1) }).strict().parse(req.body);
    const latest = await TestTemplate.findOne({ program: body.program }).sort({ version: -1 });
    const item = await TestTemplate.create({ ...body, version: (latest?.version ?? 0) + 1, createdBy: req.user.id, status: 'draft' });
    await audit(req, 'test_template.create', 'test_template', item.id, { program: item.program, version: item.version });
    res.status(201).json({ success: true, data: item });
  } catch (e) { next(e); }
});
router.get('/test-templates', admin, async (req, res, next) => { try { const items = await TestTemplate.find(req.query.program ? { program: program.parse(req.query.program) } : {}).sort({ program: 1, version: -1 }); res.json({ success: true, data: items }); } catch (e) { next(e); } });
router.get('/test-templates/:id', admin, async (req, res, next) => { try { const item = await TestTemplate.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Test template not found'); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.patch('/test-templates/:id', admin, async (req, res, next) => { try { const item = await TestTemplate.findById(req.params.id); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Test template not found'); if (item.status !== 'draft') throw new HttpError(409, 'VERSION_IMMUTABLE', 'Create a new template version instead of changing an active or archived version'); const body = z.object({ tests: z.array(z.any()).optional(), status: z.enum(['draft', 'active', 'archived']).optional() }).strict().parse(req.body); Object.assign(item, body); if (item.status === 'active') { const errors = templateErrors(item); if (errors.length) throw new HttpError(422, 'TEMPLATE_INVALID', 'Template cannot be activated until errors are fixed', errors); } await item.save(); await audit(req, 'test_template.update', 'test_template', item.id, { status: item.status }); res.json({ success: true, data: item }); } catch (e) { next(e); } });
router.post('/test-templates/:id/new-version', admin, async (req, res, next) => { try { const old = await TestTemplate.findById(req.params.id); if (!old) throw new HttpError(404, 'NOT_FOUND', 'Test template not found'); const body = z.object({ tests: z.array(z.any()).optional() }).strict().parse(req.body); const item = await TestTemplate.create({ program: old.program, tests: body.tests ?? old.tests, version: (await TestTemplate.countDocuments({ program: old.program })) + 1, status: 'draft', createdBy: req.user.id, supersedes: old._id }); await audit(req, 'test_template.new_version', 'test_template', item.id, { supersedes: old.id }); res.status(201).json({ success: true, data: item }); } catch (e) { next(e); } });

export default router;

