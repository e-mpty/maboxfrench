import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  rotateRefreshToken: vi.fn(),
  revokeRefreshToken: vi.fn(),
  updateOne: vi.fn(),
}));

vi.mock('../src/services/auth-service.js', () => ({
  authenticate: mocks.authenticate,
  rotateRefreshToken: mocks.rotateRefreshToken,
  revokeRefreshToken: mocks.revokeRefreshToken,
  requestAdminPasswordReset: vi.fn(),
  consumeAdminPasswordReset: vi.fn(),
}));
vi.mock('../src/middleware/authenticate.js', () => ({
  authenticateRequest(req, res, next) { req.user = { id: 'user-id', role: 'admin' }; next(); },
}));
vi.mock('../src/models/user.js', () => ({ User: { updateOne: mocks.updateOne } }));

const { authRouter } = await import('../src/routes/auth.js');
const { errorHandler } = await import('../src/middleware/error-handler.js');
const app = express();
app.use(express.json());
app.use('/api/v1/auth', authRouter);
app.use(errorHandler);

const refreshToken = (label) => jwt.sign({ label, exp: Math.floor(Date.now() / 1000) + 60 * 60 }, 'test-secret');
const tabId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const cookieName = `mabox_refresh_${tabId}`;
const tokens = (refresh = refreshToken('refresh-token')) => ({
  accessToken: 'access-token', refreshToken: refresh, tokenType: 'Bearer', expiresIn: '15m',
  role: 'admin', mustChangePassword: false, firstName: 'Ada', lastName: 'Admin',
});

describe('authentication refresh cookie', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authenticate.mockResolvedValue(tokens());
    mocks.rotateRefreshToken.mockResolvedValue(tokens(refreshToken('rotated-token')));
    mocks.revokeRefreshToken.mockResolvedValue(undefined);
    mocks.updateOne.mockResolvedValue({ acknowledged: true });
  });

  it('sets the refresh credential as HttpOnly and omits it from the login response', async () => {
    const response = await request(app).post('/api/v1/auth/login').set('X-Auth-Tab', tabId).send({ email: 'ada@example.test', password: 'password' });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ accessToken: 'access-token', role: 'admin', firstName: 'Ada' });
    expect(response.body.data.refreshToken).toBeUndefined();
    expect(response.headers['set-cookie'][0]).toMatch(new RegExp(`${cookieName}=.*Path=/api/v1/auth.*HttpOnly`, 'i'));
  });

  it('rotates the refresh cookie without accepting a refresh token in JSON', async () => {
    const response = await request(app).post('/api/v1/auth/refresh').set('X-Auth-Tab', tabId).set('Cookie', `${cookieName}=old-cookie-token`);
    expect(response.status).toBe(200);
    expect(mocks.rotateRefreshToken).toHaveBeenCalledWith('old-cookie-token');
    expect(response.body.data.refreshToken).toBeUndefined();
    expect(response.headers['set-cookie'][0]).toMatch(new RegExp(`${cookieName}=.*Path=/api/v1/auth.*HttpOnly`, 'i'));
  });

  it('revokes the cookie session and clears it on logout', async () => {
    const response = await request(app).post('/api/v1/auth/logout')
      .set('Authorization', 'Bearer access-token')
      .set('X-Auth-Tab', tabId)
      .set('Cookie', `${cookieName}=refresh-to-revoke`);
    expect(response.status).toBe(200);
    expect(mocks.revokeRefreshToken).toHaveBeenCalledWith('refresh-to-revoke');
    expect(mocks.updateOne).not.toHaveBeenCalled();
    expect(response.headers['set-cookie'][0]).toMatch(new RegExp(`${cookieName}=;.*Path=/api/v1/auth.*Expires=`, 'i'));
  });

  it('keeps refresh cookies for two account tabs separate', async () => {
    const otherTab = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const first = await request(app).post('/api/v1/auth/login').set('X-Auth-Tab', tabId).send({ email: 'ada@example.test', password: 'password' });
    const second = await request(app).post('/api/v1/auth/login').set('X-Auth-Tab', otherTab).send({ email: 'student@example.test', password: 'password' });
    expect(first.headers['set-cookie'][0]).toMatch(new RegExp(`mabox_refresh_${tabId}=`));
    expect(second.headers['set-cookie'][0]).toMatch(new RegExp(`mabox_refresh_${otherTab}=`));
    expect(second.headers['set-cookie'][0]).not.toContain(`mabox_refresh_${tabId}=`);
  });
});
