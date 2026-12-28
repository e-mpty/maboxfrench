import { Router } from 'express';
import { z } from 'zod';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { ExamResult } from '../models/exam.js';
import { HttpError } from '../utils/http-error.js';

export const adminResultsRouter = Router();
adminResultsRouter.use(authenticateRequest, requireRoles('admin'));

adminResultsRouter.get('/admin/exam-results', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = z.enum(['pending', 'awaiting_confirmation', 'confirmed', 'published']).parse(req.query.status);
    if (req.query.student) filter.student = req.query.student;
    if (req.query.examSession) filter.examSession = req.query.examSession;
    const items = await ExamResult.find(filter)
      .populate('student', 'firstName lastName email')
      .populate('examSession', 'name program testNumber')
      .sort({ updatedAt: -1 })
      .limit(200);
    res.json({ success: true, data: items });
  } catch (error) { next(error); }
});

adminResultsRouter.get('/admin/exam-results/:resultId', async (req, res, next) => {
  try {
    const item = await ExamResult.findById(req.params.resultId)
      .populate('student', 'firstName lastName email')
      .populate('examSession', 'name program testNumber');
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Examination result not found');
    res.json({ success: true, data: item });
  } catch (error) { next(error); }
});
