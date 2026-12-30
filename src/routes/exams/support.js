import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { createHash, randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { ExamAccessCode, ExamAttempt, ExamResult, ExamSession, QuestionPaper, TestTemplate } from '../../models/exam.js';
import { User } from '../../models/user.js';
import { Batch } from '../../models/institute.js';
import { AuditLog } from '../../models/audit-log.js';
import { authenticateRequest, requireRoles } from '../../middleware/authenticate.js';
import { HttpError } from '../../utils/http-error.js';
import { objectIdSchema } from '../../utils/validation.js';
import { deletePrivateFile, privateUploadStorage, storageKeyForUpload } from '../../storage/local-files.js';
import { AUDIO_MIME_TYPES, audioResourceResponse, normalizeAudioMimeType, questionPaperResponse, verifyAudioUpload } from '../../services/audio-resource.js';
import { decryptCode, finalizeExpiredAttempt, generateSessionAccessCodes, gradeAutomaticallyIfConfigured, isAutoGradable, loadSessionForStudent, studentExamOutcome, syncAttemptStatus, updateResultForAttempt } from '../../services/exam-service.js';

export const admin = requireRoles('admin');
export const teacher = requireRoles('teacher');
export const levels = ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'];
export const subjects = ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'];
export const program = z.enum(levels); export const subjectCode = z.enum(subjects);
export const audioUpload = multer({
  storage: privateUploadStorage,
  limits: { fileSize: env.QUESTION_PAPER_AUDIO_MAX_BYTES, files: 1 },
  fileFilter: (req, file, callback) => {
    const supported = AUDIO_MIME_TYPES.includes(normalizeAudioMimeType(file.mimetype));
    callback(supported ? null : new Error('Unsupported file type'), supported);
  }
});
export const parseAudioUpload = audioUpload.single('file');
export const audioUploadMiddleware = (req, res, next) => parseAudioUpload(req, res, error => {
  if (error?.code === 'LIMIT_FILE_SIZE') error.limit = env.QUESTION_PAPER_AUDIO_MAX_BYTES;
  next(error);
});
export const audioUrl = z.url().refine(value => {
  const parsed = new URL(value);
  return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
}, 'Audio URL must use HTTP or HTTPS and must not include credentials').refine(value => value.length <= 2048, 'Audio URL must be at most 2048 characters');
export const audioMimeType = z.string().transform(normalizeAudioMimeType).pipe(z.enum(AUDIO_MIME_TYPES));
export const optionalDuration = z.preprocess(value => value === '' || value == null ? undefined : value, z.coerce.number().int().positive().optional());
export const optionalOrder = z.preprocess(value => value === '' || value == null ? undefined : value, z.coerce.number().int().min(0).optional());
export const audioResourceFields = {
  title: z.string().trim().min(1).max(200),
  durationSeconds: optionalDuration,
  license: z.string().trim().min(1).max(100).optional(),
  attribution: z.string().trim().min(1).max(1000).optional(),
  sourcePage: audioUrl.optional(),
  order: optionalOrder
};
export const externalAudioInput = z.object({
  source: z.literal('external_url'),
  ...audioResourceFields,
  url: audioUrl,
  mimeType: audioMimeType
}).strict();
export const audit = (req, action, type, id, changes) => AuditLog.create({ actor: req.user.id, action, resourceType: type, resourceId: String(id), changes, requestId: req.id });
export const page = req => ({ page: Math.max(1, Number(req.query.page) || 1), limit: Math.min(100, Math.max(1, Number(req.query.limit) || 25)) });
export const subjectForPaper = (session, code) => session.papers.find(paper => paper.subject === code);
export const safeAttempt = attempt => { const value = attempt.toObject(); delete value.paperSnapshots; return value; };

export function validateSessionAccessWindow(session, now = new Date()) {
  if (!['scheduled', 'in_progress', 'active', 'completed'].includes(session.status)) {
    throw new HttpError(409, 'EXAM_SESSION_UNAVAILABLE', 'This examination session is not available for access codes');
  }
  if (!session.accessOpensAt || now < session.accessOpensAt) {
    throw new HttpError(409, 'EXAM_NOT_OPEN', 'The examination access window has not opened yet');
  }
  if (!session.accessClosesAt || now >= session.accessClosesAt) {
    throw new HttpError(409, 'EXAM_ACCESS_WINDOW_CLOSED', 'The examination access window has closed');
  }
}

export async function finalizeAttemptIfDue(attempt) {
  return finalizeExpiredAttempt(attempt);
}

export async function loadEditableQuestionPaper(identifier) {
  const id = objectIdSchema.parse(identifier);
  const paper = await QuestionPaper.findById(id);
  if (!paper) throw new HttpError(404, 'NOT_FOUND', 'Question paper not found');
  if (paper.status !== 'draft' || await ExamSession.exists({ papers: paper._id, status: { $in: ['scheduled', 'in_progress', 'completed'] } })) {
    throw new HttpError(409, 'VERSION_IMMUTABLE', 'Only an unassigned draft question paper can be modified');
  }
  return paper;
}

export async function deleteAudioFileIfUnreferenced(storageKey, req) {
  if (!storageKey || await QuestionPaper.exists({ 'resources.storageKey': storageKey })) return;
  try {
    await deletePrivateFile(storageKey);
  } catch (error) {
    console.error({ message: 'Unable to remove an unreferenced question-paper audio file', storageKey, requestId: req.id, error });
    throw new HttpError(503, 'AUDIO_CLEANUP_FAILED', 'The audio resource was updated, but its previous file could not be removed');
  }
}

export async function removeIncompleteAudioUpload(storageKey, req) {
  try {
    await deletePrivateFile(storageKey);
  } catch (error) {
    console.error({ message: 'Failed to remove an incomplete question-paper audio upload', storageKey, requestId: req.id, error });
    throw new HttpError(503, 'AUDIO_UPLOAD_CLEANUP_FAILED', 'The upload failed and its file could not be removed');
  }
}

export async function availablePaperAccess(user) {
  if (user.role === 'admin') return null;
  const now = new Date();
  const filter = { status: { $in: ['scheduled', 'in_progress', 'active'] }, accessOpensAt: { $lte: now }, accessClosesAt: { $gte: now } };
  if (user.role === 'student') { filter.students = user.id; filter.program = { $in: ['A1', 'A2'] }; }
  else {
    const { Batch } = await import('../../models/institute.js');
    const levelsForTeacher = await Batch.find({ teacher: user.id }).distinct('level');
    filter.program = { $in: levelsForTeacher };
    filter.students = { $exists: true, $ne: [] };
  }
  const sessions = await ExamSession.find(filter).select('papers accessClosesAt');
  const access = new Map();
  for (const session of sessions) for (const paperId of session.papers) {
    const id = String(paperId);
    const currentExpiry = access.get(id);
    if (!currentExpiry || session.accessClosesAt > currentExpiry) access.set(id, session.accessClosesAt);
  }
  return access;
}

export function validateSessionForSchedule(session, papers, template) {
  const errors = [];
  const templateTest = template.tests.find(test => test.testNumber === session.testNumber);
  if (!templateTest?.subjects?.length) errors.push({ field: 'template.subjects', message: 'The selected test template must define at least one required subject' });
  const fourSkillProgram = ['B1', 'B2', 'TCF Canada', 'TEF Canada'].includes(session.program);
  if (fourSkillProgram) {
    const configuredCodes = new Set((templateTest?.subjects ?? []).map(subject => subject.code));
    if (configuredCodes.size !== 4) errors.push({ field: 'template.subjects', message: 'Four-skill tests must contain exactly EE, EO, CE, and CO so the total remains 100 points' });
    for (const code of ['EE', 'EO', 'CE', 'CO']) if (!configuredCodes.has(code)) errors.push({ field: `template.subjects.${code}`, message: `${session.program} tests require all four skills: EE, EO, CE, and CO` });
    for (const item of templateTest?.subjects ?? []) if (['EE', 'EO', 'CE', 'CO'].includes(item.code) && item.maximumScore !== 25) errors.push({ field: `template.subjects.${item.code}.maximumScore`, message: 'Each skill maximum score must be 25' });
  }
  if (['A1', 'A2'].includes(session.program) && (templateTest?.maximumScore !== 100 || templateTest?.subjects?.length !== 1 || templateTest.subjects[0]?.code !== 'GRAMMAIRE' || templateTest.subjects[0]?.maximumScore !== 100)) errors.push({ field: 'template.subjects', message: 'A1 and A2 tests must contain one grammar subject scored out of 100' });
  if (new Set(papers.map(paper => paper.subject)).size !== papers.length) errors.push({ field: 'papers', message: 'Only one paper per subject may be assigned to a session' });
  const requiredCodes = new Set((templateTest?.subjects ?? []).filter(subject => subject.code !== 'EO').map(subject => subject.code));
  for (const paper of papers) if (!requiredCodes.has(paper.subject)) errors.push({ field: 'papers', message: `Paper subject ${paper.subject} is not in this test template` });
  if (!session.students.length) errors.push({ field: 'students', message: 'Assign at least one active student before scheduling' });
  for (const item of templateTest?.subjects ?? []) {
    if (['CE', 'CO'].includes(item.code) && item.maximumScore !== 25) errors.push({ field: `template.subjects.${item.code}.maximumScore`, message: 'CE and CO maximum scores must be 25' });
    const paper = papers.find(value => value.subject === item.code);
    if (item.code === 'EO') continue;
    if (!paper || paper.status !== 'published') { errors.push({ field: `papers.${item.code}`, message: `A published ${item.code} paper is required` }); continue; }
    if (!paper.durationMinutes || paper.durationMinutes < 1) errors.push({ field: `papers.${item.code}.durationMinutes`, message: `${item.code} duration is required` });
    if (!paper.exercises.length || paper.exercises.some(exercise => !exercise.questions.length && !exercise.content)) errors.push({ field: `papers.${item.code}.exercises`, message: `${item.code} exercises must contain questions or exercise content` });
    for (const exercise of paper.exercises) for (const question of exercise.questions) {
      if (['single_choice', 'multiple_choice'].includes(question.type) && (!question.options.length || question.correctAnswer === undefined)) errors.push({ field: `papers.${item.code}.questions.${question.questionNumber}`, message: 'Scored choice questions require options and a correct answer' });
      if (['CE', 'CO'].includes(item.code) && question.points > 0 && !['single_choice', 'multiple_choice'].includes(question.type)) errors.push({ field: `papers.${item.code}.questions.${question.questionNumber}`, message: 'Automatically scored CE and CO questions must be choice questions' });
    }
    if (['CE', 'CO'].includes(item.code) && !isAutoGradable(paper)) errors.push({ field: `papers.${item.code}.questions`, message: `${item.code} requires scored choice questions with correct answers` });
  }
  if (!session.timezone || !session.accessOpensAt || !session.accessClosesAt || session.accessOpensAt >= session.accessClosesAt) errors.push({ field: 'accessWindow', message: 'Timezone and a valid opening/closing window are required' });
  const onlineMinutes = papers.filter(paper => paper.subject !== 'EO').reduce((sum, paper) => sum + paper.durationMinutes, 0);
  if (!session.totalDurationMinutes || session.totalDurationMinutes < onlineMinutes + (session.breakMinutes ?? 0)) errors.push({ field: 'totalDurationMinutes', message: `Online attempt duration must be at least ${onlineMinutes + (session.breakMinutes ?? 0)} minutes, including configured breaks` });
  if (fourSkillProgram) {
    if (!templateTest?.subjects?.some(subject => subject.code === 'EO')) errors.push({ field: 'template.subjects.EO', message: 'The template must define a separately graded EO subject' });
    if (!session.oralExam?.meetingLink || !session.oralExam?.scheduledAt || !session.oralExam?.totalDurationMinutes || !session.oralExam?.tasks?.length) errors.push({ field: 'oralExam', message: 'EO requires a separate live meeting link, appointment time, tasks, and total duration' });
  }
  return errors;
}

export function templateErrors(value) {
  const errors = [];
  if (![1, 2].every(number => value.tests.some(test => test.testNumber === number))) errors.push({ field: 'tests', message: 'Both Test 1 and Test 2 must be configured before activation' });
  if (new Set(value.tests.map(test => test.testNumber)).size !== value.tests.length) errors.push({ field: 'tests', message: 'Test numbers must be unique' });
  for (const test of value.tests) {
    const codes = test.subjects.map(subject => subject.code);
    if (new Set(codes).size !== codes.length) errors.push({ field: `tests.${test.testNumber}.subjects`, message: 'Subject codes must be unique within a test' });
    if (!codes.length) errors.push({ field: `tests.${test.testNumber}.subjects`, message: 'Configure at least one subject for this test' });
    if (test.maximumScore !== 100 || test.subjects.reduce((sum, subject) => sum + subject.maximumScore, 0) !== test.maximumScore) errors.push({ field: `tests.${test.testNumber}.maximumScore`, message: 'Subject maximum scores must sum to the 100-point test maximum' });
  }
  return errors;
}

