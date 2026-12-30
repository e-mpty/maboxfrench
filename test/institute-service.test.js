import { afterEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { Batch } from '../src/models/institute.js';
import { resolveBatchIdentifier } from '../src/services/institute-service.js';

describe('batch identifier resolution', () => {
  afterEach(() => vi.restoreAllMocks());

  it('resolves an exact batch name without casting it as an ObjectId', async () => {
    const batch = { _id: 'batch-id', name: 'Spring (A1)', level: 'A1', status: 'active' };
    const limit = vi.fn().mockResolvedValue([batch]);
    const findById = vi.spyOn(Batch, 'findById');
    const find = vi.spyOn(Batch, 'find').mockReturnValue({ limit });

    await expect(resolveBatchIdentifier(' Spring (A1) ', { level: 'A1' })).resolves.toBe(batch);
    expect(findById).not.toHaveBeenCalled();
    expect(find).toHaveBeenCalledWith({
      name: { $regex: '^Spring \\(A1\\)$', $options: 'i' },
      status: { $ne: 'archived' },
      level: 'A1'
    });
  });

  it('resolves a valid batch ObjectId directly', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const batch = { _id: id };
    const findById = vi.spyOn(Batch, 'findById').mockResolvedValue(batch);
    const find = vi.spyOn(Batch, 'find');

    await expect(resolveBatchIdentifier(id)).resolves.toBe(batch);
    expect(findById).toHaveBeenCalledWith(id);
    expect(find).not.toHaveBeenCalled();
  });

  it('rejects duplicate batch names rather than selecting one arbitrarily', async () => {
    const limit = vi.fn().mockResolvedValue([{ _id: 'first' }, { _id: 'second' }]);
    vi.spyOn(Batch, 'find').mockReturnValue({ limit });

    await expect(resolveBatchIdentifier('Spring')).rejects.toMatchObject({ code: 'AMBIGUOUS_BATCH', status: 422 });
  });
});
