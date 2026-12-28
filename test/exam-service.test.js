import { describe, expect, it } from 'vitest';
import { autoGrade, sanitizePaper } from '../src/services/exam-service.js';

describe('examination scoring and student paper projection', () => {
  it('uses proportional /25 scoring with two decimal places', () => {
    const paper = { exercises: [{ questions: Array.from({ length: 40 }, (_, index) => ({ _id: `q${index}`, points: 1, correctAnswer: 'yes' })) }] };
    const subject = { answers: Array.from({ length: 32 }, (_, index) => ({ questionId: `q${index}`, response: 'yes' })) };
    expect(autoGrade(subject, paper)).toBe(20);
  });

  it('rounds repeating proportional scores to two decimal places', () => {
    const paper = { exercises: [{ questions: ['a', 'b', 'c'].map((key, index) => ({ _id: key, points: 1, correctAnswer: 'yes' })) }] };
    expect(autoGrade({ answers: [{ questionId: 'a', response: 'yes' }] }, paper)).toBe(8.33);
  });

  it('never exposes answer keys, points, or private resource keys to students', () => {
    const paper = { exercises: [{ questions: [{ correctAnswer: 'B', points: 1, resourceKey: 'private', prompt: 'Question' }] }] };
    expect(sanitizePaper(paper).exercises[0].questions[0]).toEqual({ prompt: 'Question' });
  });
});
