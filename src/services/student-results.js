// Preserve the completed Test 1 already on file when admin confirmation was requested.
// Later edits invalidate this exception. A missing timestamp never grants access.
const legacyCutoff = Date.parse('2027-01-01T23:14:33Z');

export function studentResult(result) {
  if (!result?.subjects?.length) return null;
  const approved = ['confirmed', 'published'].includes(result.status);
  const legacy = !result.requiresConfirmation && result.testNumber === 1 &&
    result.createdAt != null && new Date(result.createdAt).getTime() <= legacyCutoff;
  if (!approved && !legacy) return null;

  let earned = 0;
  let possible = 0;
  for (const subject of result.subjects) {
    if (!Number.isFinite(subject.score) || !Number.isFinite(subject.maximumScore) || subject.maximumScore <= 0) return null;
    earned += subject.score;
    possible += subject.maximumScore;
  }
  const { _id, program, testNumber, status, createdAt, updatedAt, publishedAt, confirmedAt, examSession } = result;
  return {
    _id, program, testNumber, status, createdAt, updatedAt, publishedAt, confirmedAt, examSession,
    totalScore: earned, maximumScore: possible, averageOutOfTen: Math.round(earned * 100 / possible) / 10,
    subjects: result.subjects.map(({ code, score, maximumScore, status, feedback }) =>
      ({ code, score, maximumScore, status, feedback })),
  };
}

export const studentResults = results => results.map(studentResult).filter(Boolean);
