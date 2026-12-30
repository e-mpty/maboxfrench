import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { authenticate, rotateRefreshToken, revokeRefreshToken, requestAdminPasswordReset, consumeAdminPasswordReset } from '../services/auth-service.js';
import { authenticateRequest } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { User } from '../models/user.js';
import { HttpError } from '../utils/http-error.js';

export const authRouter = Router();
const refreshCookie = 'mabox_refresh';
const cookiePath = '/api/v1/auth';
const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'lax', path: cookiePath };
function tabCookieName(req) {
  const id = req.get('x-auth-tab');
  if (!id || !/^[a-f\d-]{36}$/i.test(id)) throw new HttpError(400, 'INVALID_AUTH_TAB', 'A valid tab session identifier is required');
  return `${refreshCookie}_${id}`;
}
function refreshFromCookie(req, name) {
  const raw = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  if (!raw) return undefined;
  try { return decodeURIComponent(raw.slice(name.length + 1)); } catch { return undefined; }
}
function setRefreshCookie(res, name, token) {
  const decoded = jwt.decode(token);
  res.cookie(name, token, { ...cookieOptions, expires: new Date(decoded.exp * 1000) });
}
function clearRefreshCookie(res, name) { if (name) res.clearCookie(name, cookieOptions); }
const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts' } } });
const loginSchema = z.object({ body: z.object({ email: z.email().max(254), password: z.string().min(1).max(1024) }), params: z.object({}), query: z.object({}) });

authRouter.post('/login', loginLimit, validate(loginSchema), async (req, res, next) => {
  try {
    const cookieName = tabCookieName(req);
    const tokens = await authenticate(req.validated.body.email, req.validated.body.password);
    await revokeRefreshToken(refreshFromCookie(req, cookieName));
    setRefreshCookie(res, cookieName, tokens.refreshToken);
    const { refreshToken, ...session } = tokens;
    res.json({ success: true, data: session });
  } catch (err) { next(err); }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const cookieName = tabCookieName(req);
    const token = refreshFromCookie(req, cookieName);
    if (!token) throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is required');
    const tokens = await rotateRefreshToken(token);
    setRefreshCookie(res, cookieName, tokens.refreshToken);
    const { refreshToken, ...session } = tokens;
    res.json({ success: true, data: session });
  } catch (err) { try { clearRefreshCookie(res, tabCookieName(req)); } catch { /* invalid tab identifiers have no matching cookie */ } next(err); }
});

authRouter.post('/logout', authenticateRequest, async (req, res, next) => {
  try {
    const cookieName = tabCookieName(req);
    await revokeRefreshToken(refreshFromCookie(req, cookieName));
    clearRefreshCookie(res, cookieName);
    res.json({ success: true, data: { loggedOut: true } });
  } catch (err) { next(err); }
});

authRouter.get('/me', authenticateRequest, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('firstName lastName email phone role status currentLevel currentBatch currentEnrollment mustChangePassword registrationDate');
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
});

authRouter.post('/change-password', authenticateRequest, async (req, res, next) => {
  try {
    const body = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(12).max(128) }).parse(req.body);
    const user = await User.findById(req.user.id).select('+passwordHash +tokenVersion');
    if (user.role === 'teacher' || (user.role === 'student' && !user.mustChangePassword)) throw new HttpError(403, 'PASSWORD_CHANGE_NOT_ALLOWED', 'Only administrators and students completing the required initial change may change a password');
    if (!await argon2.verify(user.passwordHash, body.currentPassword)) throw new HttpError(400, 'INVALID_PASSWORD', 'Current password is incorrect');
    user.passwordHash = await argon2.hash(body.newPassword, { type: argon2.argon2id });
    user.mustChangePassword = false;
    user.tokenVersion += 1;
    await user.save();
    const cookieName = tabCookieName(req);
    await revokeRefreshToken(refreshFromCookie(req, cookieName));
    clearRefreshCookie(res, cookieName);
    res.json({ success: true, data: { changed: true } });
  } catch (err) { next(err); }
});

authRouter.post('/forgot-password', loginLimit, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.email().max(254) }).parse(req.body);
    await requestAdminPasswordReset(email);
    res.json({ success: true, data: { accepted: true } });
  } catch (err) { next(err); }
});

authRouter.post('/reset-password', loginLimit, async (req, res, next) => {
  try {
    const body = z.object({ token: z.string().min(32).max(128), newPassword: z.string().min(12).max(128) }).parse(req.body);
    await consumeAdminPasswordReset(body.token, body.newPassword);
    res.json({ success: true, data: { reset: true } });
  } catch (err) { next(err); }
});
