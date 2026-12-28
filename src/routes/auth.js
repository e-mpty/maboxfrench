import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import argon2 from 'argon2';
import { authenticate, rotateRefreshToken, requestAdminPasswordReset, consumeAdminPasswordReset } from '../services/auth-service.js';
import { authenticateRequest } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { User } from '../models/user.js';
import { HttpError } from '../utils/http-error.js';

export const authRouter = Router();
const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts' } } });
const loginSchema = z.object({ body: z.object({ email: z.email().max(254), password: z.string().min(1).max(1024) }), params: z.object({}), query: z.object({}) });

authRouter.post('/login', loginLimit, validate(loginSchema), async (req, res, next) => {
  try {
    const tokens = await authenticate(req.validated.body.email, req.validated.body.password);
    res.json({ success: true, data: tokens });
  } catch (err) { next(err); }
});

authRouter.post('/refresh', loginLimit, async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken !== 'string') throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is required');
    res.json({ success: true, data: await rotateRefreshToken(req.body.refreshToken) });
  } catch (err) { next(err); }
});

authRouter.post('/logout', authenticateRequest, async (req, res, next) => {
  try {
    await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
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
