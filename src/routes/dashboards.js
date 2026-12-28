import { Router } from 'express';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { User } from '../models/user.js';
import { Batch, Enrollment, AdmissionRequest, FinancialRecord } from '../models/institute.js';
import { ExamAccessCode, ExamAttempt, ExamResult, ExamSession } from '../models/exam.js';
import { Resource, Syllabus } from '../models/learning.js';
import { AuditLog } from '../models/audit-log.js';
import { decryptCode, generateSessionAccessCodes } from '../services/exam-service.js';
import { HttpError } from '../utils/http-error.js';

export const dashboardsRouter = Router();
dashboardsRouter.use(authenticateRequest);

function combinePublishedTests(results) {
  const groups = new Map();
  for (const result of results.filter(value => value.status === 'published')) {
    const key = `${result.program}:${result.template}`;
    const group = groups.get(key) ?? { program: result.program, template: result.template, tests: {} };
    const prior = group.tests[result.testNumber];
    if (!prior || new Date(result.publishedAt) > new Date(prior.publishedAt)) group.tests[result.testNumber] = result;
    groups.set(key, group);
  }
  return [...groups.values()].filter(group => group.tests[1] && group.tests[2]).map(group => {
    const combinedScore = group.tests[1].totalScore + group.tests[2].totalScore;
    return { program: group.program, template: group.template, test1: group.tests[1].totalScore, test2: group.tests[2].totalScore, combinedScore, maximumScore: 200, outcome: combinedScore >= 140 ? 'passed' : 'not_passed' };
  });
}

dashboardsRouter.get('/student/dashboard', requireRoles('student'), async (req, res, next) => {
  try {
    const now = new Date();
    const student = await User.findById(req.user.id).select('firstName lastName email phone registrationDate currentLevel currentBatch currentEnrollment academicHistory').populate('currentBatch').lean();
    const [enrollment, sessions, results, records, spendingTotals, syllabi, resources] = await Promise.all([
      Enrollment.findOne({ student: req.user.id, status: 'active' }).populate('batch').lean(),
      ExamSession.find({ students: req.user.id, status: { $in: ['scheduled', 'in_progress'] }, accessClosesAt: { $gte: now } }).select('name program testNumber timezone accessOpensAt accessClosesAt oralExam status').sort({ accessOpensAt: 1 }).lean(),
      ExamResult.find({ student: req.user.id }).lean(),
      FinancialRecord.find({ student: req.user.id, type: 'revenue' }).sort({ date: -1 }).limit(100).lean(),
      FinancialRecord.aggregate([{ $match: { student: student._id, type: 'revenue' } }, { $group: { _id: '$currency', totalAmount: { $sum: '$amount' } } }]),
      Syllabus.find({ status: 'published', level: student.currentLevel }).lean(),
      Resource.find({ status: 'active', visibility: { $in: ['students', 'students_and_teachers'] }, $or: [{ levels: { $size: 0 } }, { levels: student.currentLevel }] }).select('-file.storageKey').lean()
    ]);
    const spending = Object.fromEntries(spendingTotals.map(row => [row._id, row.totalAmount]));
    const codes = [];
    for (const session of sessions) {
      if (session.accessOpensAt <= now) await generateSessionAccessCodes(session);
      const access = await ExamAccessCode.findOne({ examSession: session._id, student: req.user.id }).select('+encryptedCode');
      if (access) codes.push({ examSession: session._id, code: decryptCode(access.encryptedCode), status: access.status, generatedAt: access.generatedAt });
    }
    const visibleResults = results.map(result => { if (result.status !== 'published') { result.subjects = result.subjects.filter(subject => ['released', 'confirmed'].includes(subject.status)); result.totalScore = undefined; } return result; }).filter(result => result.status === 'published' || result.subjects.length);
    res.json({ success: true, data: { profile: student, enrollment, academicProgression: student?.academicHistory ?? [], financialSummary: { studentSpendingByCurrency: spending, records }, examinations: sessions, accessCodes: codes, results: visibleResults, levelResults: combinePublishedTests(results), syllabus: syllabi, resources } });
  } catch (e) { next(e); }
});
dashboardsRouter.get('/student/profile', requireRoles('student'), async (req, res, next) => { try { const user = await User.findById(req.user.id).select('firstName lastName email phone registrationDate currentLevel currentBatch currentEnrollment').populate('currentBatch'); res.json({ success: true, data: user }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/academic-history', requireRoles('student'), async (req, res, next) => { try { const user = await User.findById(req.user.id).select('academicHistory'); const items = await Enrollment.find({ student: req.user.id }).populate('batch').sort({ startDate: -1 }); res.json({ success: true, data: items.length ? items : user.academicHistory }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/enrollments', requireRoles('student'), async (req, res, next) => { try { const items = await Enrollment.find({ student: req.user.id }).populate('batch').sort({ startDate: -1 }); res.json({ success: true, data: items }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/financial-records', requireRoles('student'), async (req, res, next) => { try { const items = await FinancialRecord.find({ student: req.user.id, type: 'revenue' }).sort({ date: -1 }); res.json({ success: true, data: items }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/tests', requireRoles('student'), async (req, res, next) => { try { const results = await ExamResult.find({ student: req.user.id }); res.json({ success: true, data: results.map(result => ({ testNumber: result.testNumber, status: result.status, totalScore: result.status === 'published' ? result.totalScore : undefined, subjects: result.status === 'published' ? result.subjects : result.subjects.filter(subject => ['released', 'confirmed'].includes(subject.status)) })) }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/level-result', requireRoles('student'), async (req, res, next) => { try { const results = await ExamResult.find({ student: req.user.id, status: 'published' }); res.json({ success: true, data: combinePublishedTests(results) }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/examinations', requireRoles('student'), async (req, res, next) => { try { const items = await ExamSession.find({ students: req.user.id }).select('name program testNumber timezone accessOpensAt accessClosesAt oralExam status').sort({ accessOpensAt: 1 }); res.json({ success: true, data: items }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/resources', requireRoles('student'), async (req, res, next) => { try { const student = await User.findById(req.user.id).select('currentLevel'); const items = await Resource.find({ status: 'active', visibility: { $in: ['students', 'students_and_teachers'] }, $or: [{ levels: { $size: 0 } }, { levels: student.currentLevel }] }).select('-file.storageKey'); res.json({ success: true, data: items }); } catch (e) { next(e); } });
dashboardsRouter.get('/student/syllabus', requireRoles('student'), async (req, res, next) => { try { const student = await User.findById(req.user.id).select('currentLevel'); res.json({ success: true, data: await Syllabus.find({ status: 'published', level: student.currentLevel }) }); } catch (e) { next(e); } });

dashboardsRouter.get('/teacher/dashboard', requireRoles('teacher'), async (req, res, next) => {
  try {
    const batchIds = await Batch.find({ teacher: req.user.id }).distinct('_id');
    const [students, syllabi, resources] = await Promise.all([
      User.find({ role: 'student', currentBatch: { $in: batchIds }, status: 'active' }).select('firstName lastName email currentLevel currentBatch academicHistory').populate('currentBatch', 'name level timezone').lean(),
      Syllabus.find({ status: 'published' }).sort({ level: 1 }).lean(),
      Resource.find({ status: 'active', visibility: { $in: ['teachers', 'students_and_teachers'] } }).select('-file.storageKey').lean()
    ]);
    res.json({ success: true, data: { students, syllabus: syllabi, resources } });
  } catch (e) { next(e); }
});
dashboardsRouter.get('/teacher/students', requireRoles('teacher'), async (req, res, next) => { try { const pageNumber = Math.max(1, Number(req.query.page) || 1); const pageSize = Math.min(100, Math.max(1, Number(req.query.limit) || 25)); const batchIds = await Batch.find({ teacher: req.user.id }).distinct('_id'); const filter = { role: 'student', currentBatch: { $in: batchIds }, status: 'active' }; const [items, total] = await Promise.all([User.find(filter).select('firstName lastName email currentLevel currentBatch').populate('currentBatch', 'name level').sort({ lastName: 1 }).skip((pageNumber - 1) * pageSize).limit(pageSize), User.countDocuments(filter)]); res.json({ success: true, data: { items, pagination: { page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) } } }); } catch (e) { next(e); } });
dashboardsRouter.get('/teacher/students/:id/progression', requireRoles('teacher'), async (req, res, next) => { try { const item = await User.findOne({ _id: req.params.id, role: 'student' }).select('firstName lastName currentLevel currentBatch academicHistory').populate('currentBatch', 'name level'); if (!item) throw new HttpError(404, 'NOT_FOUND', 'Student not found'); if (!item.currentBatch || !await Batch.exists({ _id: item.currentBatch._id, teacher: req.user.id })) throw new HttpError(403, 'FORBIDDEN', 'Student is not in an assigned batch'); const enrollments = await Enrollment.find({ student: item._id }).populate('batch').sort({ startDate: -1 }); res.json({ success: true, data: { student: item, enrollments, academicHistory: item.academicHistory } }); } catch (e) { next(e); } });
dashboardsRouter.get('/teacher/syllabus', requireRoles('teacher'), async (req, res, next) => { try { res.json({ success: true, data: await Syllabus.find({ status: 'published' }).sort({ level: 1 }) }); } catch (e) { next(e); } });
dashboardsRouter.get('/teacher/resources', requireRoles('teacher'), async (req, res, next) => { try { res.json({ success: true, data: await Resource.find({ status: 'active', visibility: { $in: ['teachers', 'students_and_teachers'] } }).select('-file.storageKey') }); } catch (e) { next(e); } });

dashboardsRouter.get('/admin/dashboard', requireRoles('admin'), async (req, res, next) => {
  try {
    const now = new Date();
    const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const previousMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const [students, newStudentsThisMonth, newStudentsLastMonth, teachers, batches, pendingAdmissions, upcomingExaminations, inProgressExaminations, attemptsAwaitingReview, pendingManualGrading, publishedResults, financialSummary, studentSpending] = await Promise.all([
      User.countDocuments({ role: 'student', status: 'active' }),
      User.countDocuments({ role: 'student', status: 'active', createdAt: { $gte: currentMonthStart, $lt: now } }),
      User.countDocuments({ role: 'student', status: 'active', createdAt: { $gte: previousMonthStart, $lt: currentMonthStart } }),
      User.countDocuments({ role: 'teacher', status: 'active' }), Batch.countDocuments({ status: 'active' }), AdmissionRequest.countDocuments({ status: 'pending' }), ExamSession.countDocuments({ status: 'scheduled', accessOpensAt: { $gte: now } }), ExamSession.countDocuments({ status: 'in_progress' }), ExamAttempt.countDocuments({ status: { $in: ['incomplete', 'pending_review'] } }), ExamResult.countDocuments({ 'subjects.status': 'awaiting_grading' }), ExamResult.countDocuments({ status: 'published' }), FinancialRecord.aggregate([{ $group: { _id: { type: '$type', currency: '$currency' }, totalAmount: { $sum: '$amount' }, recordCount: { $sum: 1 } } }]), FinancialRecord.aggregate([{ $match: { type: 'revenue', student: { $exists: true } } }, { $group: { _id: { student: '$student', currency: '$currency' }, totalAmount: { $sum: '$amount' } } }])
    ]);
    res.json({ success: true, data: { students, newStudentsThisMonth, newStudentsLastMonth, teachers, batches, pendingAdmissions, upcomingExaminations, inProgressExaminations, attemptsAwaitingReview, pendingManualGrading, publishedResults, financialSummary, studentSpending } });
  } catch (e) { next(e); }
});
dashboardsRouter.get('/admin/audit-logs', requireRoles('admin'), async (req, res, next) => { try { const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50)); const items = await AuditLog.find().populate('actor', 'firstName lastName email role').sort({ occurredAt: -1 }).limit(limit); res.json({ success: true, data: items }); } catch (e) { next(e); } });
