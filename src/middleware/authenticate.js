import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.js';
import { RefreshSession } from '../models/refresh-session.js';
import { HttpError } from '../utils/http-error.js';

export async function authenticateRequest(req, res, next) {
  if (req.user) return next();
  try {
    const token = req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required');
    const claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'maboxfrench-api', audience: 'maboxfrench-client' });
    if (typeof claims.jti !== 'string' || !await RefreshSession.exists({ jti: claims.jti, user: claims.sub, revokedAt: null, expiresAt: { $gt: new Date() } })) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication session is no longer valid');
    const user = await User.findById(claims.sub).select('+tokenVersion');
    if (!user || user.status !== 'active' || user.tokenVersion !== claims.ver) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is no longer valid');
    if (user.mustChangePassword && !req.path.endsWith('/change-password') && !req.path.endsWith('/logout')) throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Change the initial password before using the API');
    req.loginSession = claims.sid ?? claims.jti;
    req.identity = { firstName: user.firstName, lastName: user.lastName, email: user.email };
    req.user = { id: user.id, role: user.role, mustChangePassword: user.mustChangePassword };
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') return next(new HttpError(401, 'UNAUTHENTICATED', 'Access token is invalid or expired'));
    next(err);
  }
}

export const requireRoles = (...roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action'));
  next();
};
