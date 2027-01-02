import { describe, expect, it, vi } from 'vitest';

const accessCodeStore = vi.hoisted(() => ({ items: [] }));
const examState = vi.hoisted(() => ({ session: null, result: null }));

vi.mock('../src/config/env.js', () => ({ env: { ACCESS_CODE_ENCRYPTION_SECRET: 'test-secret-that-is-at-least-32-characters' } }));
vi.mock('../src/models/exam.js', () => ({
  ExamAccessCode: {
    exists: vi.fn(async query => accessCodeStore.items.some(item => String(item.examSession) === String(query.examSession) && String(item.student) === String(query.student)) ? { _id: 'existing' } : null),
    create: vi.fn(async value => {
      accessCodeStore.items.push(value);
      return value;
    })
  },
  ExamAttempt: {},
  ExamResult: {
    findOne: vi.fn(async () => examState.result),
    create: vi.fn(async value => {
      examState.result = { ...value, save: vi.fn(async () => {}) };
      return examState.result;
    })
  },
  ExamSession: { findById: vi.fn(async () => examState.session) }
}));

const { autoGrade, decryptCode, finalizeExpiredAttempt, generateSessionAccessCodes, sanitizePaper } = await import('../src/services/exam-service.js');

describe('examination scoring and student paper projection', () => {
  it.each(['CE', 'CO'])('counts every %s question equally and rounds down to half marks', code => {
    function score(right, count) {
      const questions = Array.from({ length: count }, (_, i) => ({
        _id: String(i), type: 'single_choice', correctAnswer: 'A', points: i === 0 ? 0 : i + 1
      }));
      const answers = questions.slice(0, right).map(q => ({ questionId: q._id, response: 'A' }));
      const paper = { subject: code, exercises: [{ questions: questions.slice(0, 2) }, { questions: questions.slice(2) }] };
      return autoGrade({ code, answers }, paper);
    }
    expect(score(30, 40)).toBe(18.5);
    expect(score(1, 3)).toBe(8);
    expect(score(2, 3)).toBe(16.5);
    expect(score(1, 2)).toBe(12.5);
    expect(score(0, 40)).toBe(0);
    expect(score(39, 39)).toBe(25);
  });

  it('uses proportional /25 scoring with two decimal places', () => {
    const paper = { exercises: [{ questions: Array.from({ length: 40 }, (_, index) => ({ _id: `q${index}`, points: 1, correctAnswer: 'yes' })) }] };
    const subject = { answers: Array.from({ length: 32 }, (_, index) => ({ questionId: `q${index}`, response: 'yes' })) };
    expect(autoGrade(subject, paper)).toBe(20);
  });

  it('rounds repeating proportional scores to two decimal places', () => {
    const paper = { exercises: [{ questions: ['a', 'b', 'c'].map((key, index) => ({ _id: key, points: 1, correctAnswer: 'yes' })) }] };
    expect(autoGrade({ answers: [{ questionId: 'a', response: 'yes' }] }, paper)).toBe(8.33);
  });

  it('accepts unanswered automatic questions as blank and scores them as incorrect', () => {
    const paper = { exercises: [{ questions: [{ _id: 'q1', points: 1, correctAnswer: 'A' }] }] };
    expect(autoGrade({ answers: [] }, paper)).toBe(0);
  });

  it('never exposes answer keys, points, or private resource keys to students', () => {
    const paper = { exercises: [{ questions: [{ correctAnswer: 'B', points: 1, resourceKey: 'private', prompt: 'Question' }] }] };
    expect(sanitizePaper(paper).exercises[0].questions[0]).toEqual({ prompt: 'Question' });
  });

  it('generates codes idempotently before the opening time for admin distribution', async () => {
    accessCodeStore.items.length = 0;
    const session = {
      _id: 'session-id',
      program: 'B1',
      testNumber: 1,
      students: ['student-id'],
      accessOpensAt: new Date(Date.now() + 60_000),
      accessClosesAt: new Date(Date.now() + 120_000)
    };

    const first = await generateSessionAccessCodes(session);
    const repeated = await generateSessionAccessCodes(session);

    expect(first).toBe(1);
    expect(repeated).toBe(0);
    expect(decryptCode(accessCodeStore.items[0].encryptedCode)).toMatch(/^B1T1-[A-Z0-9]{6}$/);
    expect(accessCodeStore.items).toHaveLength(1);
  });

  it('does not generate online access codes for A1/A2 sessions', async () => {
    await expect(generateSessionAccessCodes({
      _id: 'session-id',
      program: 'A1',
      students: ['student-id']
    })).resolves.toBe(0);
  });

  it('submits active subjects at the exam deadline and leaves untouched subjects incomplete', async () => {
    const now = new Date();
    const close = new Date(now.getTime() - 1_000);
    const template = { tests: [{ testNumber: 1, subjects: [
      { code: 'CE', maximumScore: 25, gradingType: 'automatic' },
      { code: 'EE', maximumScore: 25, gradingType: 'manual' }
    ] }] };
    examState.session = {
      _id: 'session-id', template: 'template-id', program: 'B1', testNumber: 1, accessClosesAt: close,
      configurationSnapshot: { template }
    };
    examState.result = null;
    const attempt = {
      _id: 'attempt-id', student: 'student-id', examSession: 'session-id', testNumber: 1,
      expiresAt: close, status: 'in_progress', templateSnapshot: template,
      subjects: [
        { code: 'CE', status: 'in_progress', expiresAt: new Date(now.getTime() + 60_000), answers: [] },
        { code: 'EE', status: 'not_started', answers: [] }
      ],
      paperSnapshots: [{ subject: 'CE', exercises: [{ questions: [{ _id: 'q1', type: 'single_choice', correctAnswer: 'A', points: 1 }] }] }],
      save: vi.fn(async () => {})
    };

    await expect(finalizeExpiredAttempt(attempt, now)).resolves.toBe(true);

    expect(attempt.subjects[0]).toMatchObject({ status: 'submitted', submissionType: 'deadline', score: 0, gradingType: 'automatic' });
    expect(attempt.subjects[1].status).toBe('incomplete');
    expect(attempt.status).toBe('incomplete');
    expect(attempt.save).toHaveBeenCalledOnce();
    expect(examState.result).toBeTruthy();
  });

  it('automatically submits a subject when its own timer ends before the full attempt', async () => {
    const now = new Date();
    const template = { tests: [{ testNumber: 1, subjects: [{ code: 'CE', maximumScore: 25, gradingType: 'automatic' }] }] };
    examState.session = {
      _id: 'session-id', template: 'template-id', program: 'B1', testNumber: 1,
      accessClosesAt: new Date(now.getTime() + 60_000), configurationSnapshot: { template }
    };
    examState.result = null;
    const attempt = {
      _id: 'attempt-id', student: 'student-id', examSession: 'session-id', testNumber: 1,
      expiresAt: new Date(now.getTime() + 60_000), status: 'in_progress', templateSnapshot: template,
      subjects: [{ code: 'CE', status: 'in_progress', expiresAt: new Date(now.getTime() - 1_000), answers: [] }],
      paperSnapshots: [{ subject: 'CE', exercises: [{ questions: [{ _id: 'q1', type: 'single_choice', correctAnswer: 'A', points: 1 }] }] }],
      save: vi.fn(async () => {})
    };

    await expect(finalizeExpiredAttempt(attempt, now)).resolves.toBe(true);

    expect(attempt.subjects[0]).toMatchObject({ status: 'submitted', submissionType: 'deadline', score: 0 });
    expect(attempt.status).toBe('submitted');
    expect(attempt.save).toHaveBeenCalledOnce();
  });
});
