import { ExamAttempt, ExamSession } from '../models/exam.js';
import { finalizeExpiredAttempt, generateSessionAccessCodes, updateResultForAttempt, releaseAutomaticResults } from '../services/exam-service.js';

let timer;
let running = false;
export async function runExamJobs(now = new Date()) {
  if (running) return;
  running = true;
  try {
    const sessions = await ExamSession.find({ status: { $in: ['scheduled', 'in_progress'] }, accessOpensAt: { $lte: now } });
    for (const session of sessions) await generateSessionAccessCodes(session);
    const expired = await ExamAttempt.find({ status: 'in_progress', expiresAt: { $lte: now } });
    for (const attempt of expired) {
      await finalizeExpiredAttempt(attempt);
      const session = await ExamSession.findById(attempt.examSession);
      if (session) await updateResultForAttempt(attempt, session);
    }
    const ended = await ExamSession.find({ status: { $in: ['scheduled', 'in_progress'] }, accessClosesAt: { $lt: now } }).select('_id');
    for (const session of ended) {
      if (!await ExamAttempt.exists({ examSession: session._id, status: 'in_progress' })) await ExamSession.updateOne({ _id: session._id, status: { $in: ['scheduled', 'in_progress'] } }, { $set: { status: 'completed' } });
    }
    await releaseAutomaticResults(now);
  } catch (error) {
    console.error('Examination job pass failed', error);
  } finally { running = false; }
}

export function startExamJobs() {
  if (timer) return;
  void runExamJobs();
  timer = setInterval(() => void runExamJobs(), 30_000);
  timer.unref?.();
}
export function stopExamJobs() { if (timer) clearInterval(timer); timer = undefined; }
