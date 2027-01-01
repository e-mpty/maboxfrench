import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { User } from '../models/user.js';
import { RefreshSession } from '../models/refresh-session.js';
import { PasswordReset } from '../models/password-reset.js';
import { sendAdminPasswordResetEmail } from './email-service.js';
import { HttpError } from '../utils/http-error.js';

export async function authenticate(email, password) {
  const user = await User.findOne({ email: email.toLowerCase(), archivedAt: null }).select('+passwordHash +tokenVersion');
  if (!user || user.status !== 'active' || !(await argon2.verify(user.passwordHash, password))) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  return issueTokens(user);
}

export async function issueTokens(user, sid = randomUUID()) {
  const claims = { sid, sub: user.id, role: user.role, ver: user.tokenVersion };
  const jti = randomUUID();
  const refreshToken = jwt.sign({ ...claims, typ: 'refresh', jti }, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_TTL, issuer: 'maboxfrench-api', audience: 'maboxfrench-client' });
  await RefreshSession.create({ user: user._id, jti, expiresAt: new Date(jwt.decode(refreshToken).exp * 1000) });
  const accessToken = jwt.sign({ ...claims, jti }, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_TTL, issuer: 'maboxfrench-api', audience: 'maboxfrench-client' });
  return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: env.JWT_ACCESS_TTL, role: user.role, mustChangePassword: user.mustChangePassword, firstName: user.firstName, lastName: user.lastName };
}

export async function revokeRefreshToken(token) {
  if (typeof token !== 'string') return;
  try {
    const claims = jwt.verify(token, env.JWT_REFRESH_SECRET, { issuer: 'maboxfrench-api', audience: 'maboxfrench-client' });
    if (claims.typ === 'refresh' && claims.jti) await RefreshSession.updateOne({ jti: claims.jti, revokedAt: null }, { $set: { revokedAt: new Date() } });
  } catch { /* Clearing an expired or invalid cookie is still safe. */ }
}

export async function rotateRefreshToken(token) {
  let claims;
  try { claims = jwt.verify(token, env.JWT_REFRESH_SECRET, { issuer: 'maboxfrench-api', audience: 'maboxfrench-client' }); }
  catch { throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired'); }
  if (claims.typ !== 'refresh') throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
  const user = await User.findById(claims.sub).select('+tokenVersion');
  if (!user || user.status !== 'active' || user.tokenVersion !== claims.ver) throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
  const session = await RefreshSession.findOneAndUpdate({ jti: claims.jti, user: user._id, revokedAt: null, expiresAt: { $gt: new Date() } }, { $set: { revokedAt: new Date() } }, { new: true });
  if (!session) throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
  return issueTokens(user, claims.sid ?? claims.jti);
}

export async function requestAdminPasswordReset(email) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL || !env.ADMIN_RESET_URL) throw new HttpError(503, 'PASSWORD_RECOVERY_UNAVAILABLE', 'Administrator password recovery is not configured');
  const user = await User.findOne({ email: email.toLowerCase(), role: 'admin', status: 'active', archivedAt: null }).select('+tokenVersion');
  if (!user) return;
  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60_000);
  const reset = await PasswordReset.create({ user: user._id, tokenVersion: user.tokenVersion, tokenHash, expiresAt });
  const resetUrl = new URL(env.ADMIN_RESET_URL);
  resetUrl.searchParams.set('token', rawToken);
  try {
    await sendAdminPasswordResetEmail(user.email, resetUrl.toString());
  } catch (error) {
    await PasswordReset.deleteOne({ _id: reset._id });
    console.error('Administrator password recovery email could not be delivered', { code: error.code });
  }
}

export async function consumeAdminPasswordReset(rawToken, newPassword) {
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  const invalid = new HttpError(400, 'INVALID_RESET_TOKEN', 'Reset token is invalid or expired. Request a new link.');
  const reset = await PasswordReset.findOne({ tokenHash, expiresAt: { $gt: new Date() }, consumedAt: null });
  if (!reset || !Number.isInteger(reset.tokenVersion)) throw invalid;

  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
  if (reset.expiresAt <= new Date()) throw invalid;

  // Advancing the version atomically invalidates all outstanding links and sessions.
  // Legacy accounts may have no stored version until their first password change.
  const result = await User.updateOne({
    _id: reset.user, role: 'admin', status: 'active', archivedAt: null,
    tokenVersion: reset.tokenVersion === 0 ? { $in: [0, null] } : reset.tokenVersion
  }, {
    $set: { passwordHash, mustChangePassword: false },
    $inc: { tokenVersion: 1 }
  });
  if (!result.modifiedCount) throw invalid;
}
