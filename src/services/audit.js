import { AuditLog } from '../models/audit-log.js';

export function audit(req, action, resourceType, resourceId, changes) {
  return AuditLog.create({ actor: req.user.id, action, resourceType, resourceId: String(resourceId), changes, requestId: req.id });
}
