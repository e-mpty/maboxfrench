import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action: { type: String, required: true, maxlength: 120 },
  resourceType: { type: String, required: true, maxlength: 80 },
  resourceId: { type: String, required: true, maxlength: 64 },
  changes: { type: mongoose.Schema.Types.Mixed },
  requestId: { type: String, maxlength: 128 },
  occurredAt: { type: Date, default: Date.now, required: true, index: true }
}, { versionKey: false, strict: 'throw' });
schema.index({ resourceType: 1, resourceId: 1, occurredAt: -1 });
export const AuditLog = mongoose.model('AuditLog', schema, 'audit_logs');
