import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { ExamAccessCode, ExamAttempt, ExamResult, ExamSession } from '../models/exam.js';
import { HttpError } from '../utils/http-error.js';

const cipherKey = () => {
  if (!env.ACCESS_CODE_ENCRYPTION_SECRET) throw new HttpError(503, 'EXAM_CODES_UNAVAILABLE', 'Examination code encryption is not configured');
  return createHash('sha256').update(env.ACCESS_CODE_ENCRYPTION_SECRET).digest();
};
const hashCode = code => createHash('sha256').update(code).digest('hex');
function encryptCode(code) {
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', cipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}
export function decryptCode(value) {
  const [iv, tag, encrypted] = value.split('.'); const decipher = createDecipheriv('aes-256-gcm', cipherKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
}

export async function generateSessionAccessCodes(examSession) {
  if (['A1', 'A2'].includes(examSession.program)) return 0;
  if (new Date() < examSession.accessOpensAt) return 0;
  let generated = 0;
  for (const student of examSession.students) {
    if (await ExamAccessCode.exists({ examSession: examSession._id, student })) continue;
    const code = randomBytes(12).toString('base64url');
    try {
      await ExamAccessCode.create({ examSession: examSession._id, student, codeHash: hashCode(code), encryptedCode: encryptCode(code), generatedAt: new Date() });
      generated += 1;
    } catch (error) { if (error.code !== 11000) throw error; }
  }
  return generated;
}

export function sanitizePaper(paper) {
  const value = paper.toObject ? paper.toObject() : structuredClone(paper);
  for (const exercise of value.exercises ?? []) for (const question of exercise.questions ?? []) { delete question.correctAnswer; delete question.points; delete question.resourceKey; }
  return value;
}

function normalizeAnswer(value) {
  if (Array.isArray(value)) return value.map(String).sort();
  return String(value ?? '').trim();
}
export function autoGrade(subject, paper, maximumScore = 25) {
  let total = 0; let correct = 0;
  const answers = new Map(subject.answers.map(answer => [String(answer.questionId), answer.response]));
  for (const exercise of paper.exercises) for (const question of exercise.questions) {
    if (question.points <= 0 || question.correctAnswer === undefined) continue;
    total += 1;
    if (answers.has(String(question._id)) && JSON.stringify(normalizeAnswer(answers.get(String(question._id)))) === JSON.stringify(normalizeAnswer(question.correctAnswer))) correct += 1;
  }
  if (!total) throw new HttpError(422, 'NO_SCORABLE_QUESTIONS', 'This paper has no scored answer keys');
  return Math.floor((correct * maximumScore * 100 / total) + 0.5) / 100;
}

export function isAutoGradable(paper) {
  const questions = (paper.exercises ?? []).flatMap(exercise => exercise.questions ?? []).filter(question => question.points > 0);
  return questions.length > 0 && questions.every(question => ['single_choice', 'multiple_choice'].includes(question.type) && question.correctAnswer !== undefined);
}

export async function finalizeExpiredAttempt(attempt) {
  const now = new Date();
  if (attempt.expiresAt && attempt.expiresAt <= now && attempt.status === 'in_progress') {
    for (const subject of attempt.subjects) {
      if (subject.status === 'in_progress') subject.status = 'incomplete';
      else if (subject.status === 'not_started') subject.status = 'incomplete';
    }
    attempt.status = 'incomplete';
    await attempt.save();
    return true;
  }
  for (const subject of attempt.subjects) {
    if (subject.status === 'in_progress' && subject.expiresAt <= now) subject.status = 'incomplete';
  }
  syncAttemptStatus(attempt);
  if (attempt.isModified()) await attempt.save();
  return false;
}

export function syncAttemptStatus(attempt) {
  const terminal = new Set(['submitted', 'graded', 'incomplete', 'expired']);
  if (!attempt.subjects.length || !attempt.subjects.every(subject => terminal.has(subject.status))) return;
  if (attempt.subjects.some(subject => subject.status === 'incomplete' || subject.status === 'expired')) attempt.status = 'incomplete';
  else if (attempt.subjects.some(subject => subject.gradingType === 'manual' && subject.status !== 'graded')) attempt.status = 'pending_review';
  else if (attempt.subjects.every(subject => subject.status === 'graded')) attempt.status = 'graded';
  else attempt.status = 'submitted';
  attempt.submittedAt ??= new Date();
}

export async function releaseAutomaticResults(now = new Date()) {
  const due = await ExamResult.find({ releaseAt: { $lte: now }, status: { $in: ['pending', 'awaiting_confirmation'] } });
  let changed = 0;
  for (const result of due) {
    for (const subject of result.subjects) if (subject.gradingType === 'automatic' && subject.status === 'awaiting_release') subject.status = 'released';
    result.totalScore = result.subjects.reduce((sum, subject) => sum + (subject.score ?? 0), 0);
    if (result.subjects.every(subject => subject.score !== undefined)) result.status = 'awaiting_confirmation';
    await result.save(); changed += 1;
  }
  return changed;
}

export async function loadSessionForStudent(sessionId, studentId) {
  const session = await ExamSession.findOne({ _id: sessionId, students: studentId }).populate('papers');
  if (!session) throw new HttpError(404, 'NOT_FOUND', 'Examination session not found');
  return session;
}

export async function updateResultForAttempt(attempt, session) {
  const onlineSubjects = attempt.subjects.filter(subject => subject.code !== 'EO');
  if (!onlineSubjects.some(subject => subject.status !== 'not_started')) return;
  const templateTest = session.configurationSnapshot?.template?.tests?.find(test => test.testNumber === session.testNumber);
  const resultSubjects = (templateTest?.subjects ?? onlineSubjects).map(configured => {
    const subject = onlineSubjects.find(value => value.code === configured.code);
    const gradingType = configured.code === 'EO' ? 'manual' : (subject?.gradingType ?? (configured.gradingType === 'automatic' ? 'automatic' : 'manual'));
    const isAuto = gradingType === 'automatic';
    return { code: configured.code, maximumScore: configured.maximumScore ?? 25, score: subject?.score, gradingType: isAuto ? 'automatic' : 'manual', status: isAuto && subject?.score !== undefined ? 'awaiting_release' : 'awaiting_grading' };
  });
  const releaseAt = new Date(session.accessClosesAt.getTime() + 24 * 60 * 60_000);
  let result = await ExamResult.findOne({ student: attempt.student, examSession: session._id });
  if (!result) {
    try { result = await ExamResult.create({ student: attempt.student, examSession: session._id, program: session.program, template: session.template, testNumber: session.testNumber, subjects: resultSubjects, status: 'pending', releaseAt }); }
    catch (error) { if (error.code !== 11000) throw error; result = await ExamResult.findOne({ student: attempt.student, examSession: session._id }); }
  }
  if (result.status === 'published') return;
  resultSubjects.forEach(next => {
    const current = result.subjects.find(subject => subject.code === next.code);
    if (current && ['confirmed', 'released'].includes(current.status)) {
      if (current.status === 'confirmed') next.score = current.score;
      next.status = current.status;
    }
  });
  result.subjects = resultSubjects;
  result.totalScore = resultSubjects.reduce((sum, subject) => sum + (subject.score ?? 0), 0);
  if (resultSubjects.every(subject => subject.score !== undefined)) result.status = 'awaiting_confirmation';
  await result.save();
}
