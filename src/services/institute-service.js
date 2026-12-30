import mongoose from 'mongoose';
import { Batch } from '../models/institute.js';
import { HttpError } from '../utils/http-error.js';

export async function resolveBatchIdentifier(identifier, { level, session } = {}) {
  const value = typeof identifier === 'string' ? identifier.trim() : '';
  if (!value) return null;

  if (mongoose.isObjectIdOrHexString(value)) {
    let query = Batch.findById(value);
    if (session) query = query.session(session);
    const batch = await query;
    if (batch) return batch;
  }

  const escapedName = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let query = Batch.find({
    name: { $regex: `^${escapedName}$`, $options: 'i' },
    status: { $ne: 'archived' },
    ...(level ? { level } : {})
  });
  if (session) query = query.session(session);
  const matches = await query.limit(2);
  if (matches.length > 1) throw new HttpError(422, 'AMBIGUOUS_BATCH', 'More than one available batch matches this name; use a unique batch name');
  return matches[0] ?? null;
}
