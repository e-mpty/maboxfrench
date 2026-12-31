import { z } from 'zod';
import { objectIdSchema } from '../utils/validation.js';

// Only institution-validated, session-specific calibration may produce an estimate.
const calibration = z.array(z.strictObject({
  session: objectIdSchema, program: z.enum(['TCF Canada', 'TEF Canada', 'B1', 'B2']),
  subject: z.enum(['EE', 'CE']), maximumScore: z.number().positive(), source: z.string().trim().min(1),
  bands: z.array(z.strictObject({ min: z.number().nonnegative(), max: z.number().nonnegative(),
    level: z.number().int().min(1).max(12) })).min(1)
}));

export function addEstimates(result, raw = process.env.NCLC_CALIBRATION_JSON) {
  if (!raw || result.status !== 'published') return;
  let rules;
  try { rules = calibration.parse(JSON.parse(raw)); } catch { return; }
  for (const subject of result.subjects) {
    if (typeof subject.score !== 'number') continue;
    const matches = rules.filter(r => r.session === String(result.examSession) && r.program === result.program &&
      r.subject === subject.code && r.maximumScore === subject.maximumScore);
    if (matches.length !== 1) continue;
    const { bands, maximumScore } = matches[0];
    if (bands.some((b, i) => b.min > b.max || b.max > maximumScore ||
      (i > 0 && (b.min <= bands[i - 1].max || b.level <= bands[i - 1].level)))) continue;
    const band = bands.find(b => b.min <= subject.score && b.max >= subject.score);
    if (band) subject.estimatedNclc = band.level;
  }
}
