import { Router } from 'express';
import { z } from 'zod';
import { ExamAttempt, TestTemplate } from '../../models/exam.js';
import { usageSummary } from '../../services/gemini-exams.js';
import { previewInput, previewPaper, generatePaper, generationInput, writingContext, reviewWriting, requireOpenResult } from '../../services/exam-assistance.js';
import { objectIdSchema } from '../../utils/validation.js';
import { HttpError } from '../../utils/http-error.js';
import { admin, audit } from './support.js';
import { createDraft } from './papers.js';

const router = Router();
const pending = new Set();
async function once(key, operation) {
  if (pending.has(key)) throw new HttpError(409, 'EXAM_BUSY', 'A request is already in progress.');
  pending.add(key);
  try { return await operation(); } finally { pending.delete(key); }
}

router.get('/admin/exam-assistance/usage', admin, async (req, res) => {
  res.json({ success: true, data: await usageSummary() });
});

router.post('/admin/exam-assistance/preview', admin, async (req, res) => {
  const input = previewInput.parse(req.body);
  const data = await once('paper:' + req.user.id, async () => {
    const usage = await usageSummary();
    if (usage.enabled && usage.limit - usage.requests < (input.subject === 'CE' ? 4 : 1)) {
      throw new HttpError(429, 'EXAM_API_LIMIT', 'Insufficient requests remaining for this paper.');
    }
    return previewPaper(input);
  });
  res.json({ success: true, data });
});

router.post('/admin/exam-assistance/papers', admin, async (req, res) => {
  const input = generationInput.parse(req.body);
  const data = await once('paper:' + req.user.id, async () => {
    const template = await TestTemplate.findById(input.template);
    const { paper, model } = await generatePaper(template, input);
    return createDraft(req, paper, { model, template: input.template });
  });
  res.status(201).json({ success: true, data });
});

router.post('/admin/exam-attempts/:attemptId/writing-review', admin, async (req, res) => {
  z.strictObject({ subject: z.literal('EE') }).parse(req.body);
  const id = objectIdSchema.parse(req.params.attemptId);
  const data = await once('review:' + id, async () => {
    const attempt = await ExamAttempt.findById(id);
    if (!attempt) throw new HttpError(404, 'NOT_FOUND', 'Examination attempt not found');
    const context = writingContext(attempt);
    await requireOpenResult(attempt);
    const { model, ...suggestion } = await reviewWriting(context);
    await audit(req, 'exam_attempt.suggest', 'exam_attempt', id, { model, subject: 'EE' });
    return { ...suggestion, reviewVersion: attempt.__v };
  });
  res.set('Cache-Control', 'no-store').json({ success: true, data });
});

export default router;
