import { ExamAttempt, ExamSession } from '../models/exam.js';
import { finalizeExpiredAttempt, releaseAutomaticResults } from '../services/exam-service.js';

let timer;
let running = false;
export async function runExamJobs(now = new Date()) {
  if (running) return;
  running = true;
  try {
    const ended = await ExamSession.find({ status: { $in: ['scheduled', 'in_progress', 'active'] }, accessClosesAt: { $lte: now } }).select('_id accessClosesAt');
    const due = [{ expiresAt: { $lte: now } }, { subjects: { $elemMatch: { status: 'in_progress', expiresAt: { $lte: now } } } }];
    const expired = await ExamAttempt.find({ status: 'in_progress', $or: due });
    for (const attempt of expired) {
      await finalizeExpiredAttempt(attempt, now);
    }
    for (const session of ended) {
      if (!await ExamAttempt.exists({ examSession: session._id, status: 'in_progress' })) await ExamSession.updateOne({ _id: session._id, status: { $in: ['scheduled', 'in_progress', 'active'] } }, { $set: { status: 'completed' } });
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
