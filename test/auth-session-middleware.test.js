import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sessionExists: vi.fn(), userSelect: vi.fn() }));
vi.mock('../src/models/refresh-session.js', () => ({ RefreshSession: { exists: mocks.sessionExists } }));
vi.mock('../src/models/user.js', () => ({ User: { findById: () => ({ select: mocks.userSelect }) } }));
const { authenticateRequest } = await import('../src/middleware/authenticate.js');
const { env } = await import('../src/config/env.js');

const accessToken = jti => jwt.sign({ sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', role: 'student', ver: 2, jti }, env.JWT_ACCESS_SECRET, { expiresIn: '15m', issuer: 'maboxfrench-api', audience: 'maboxfrench-client' });

describe('tab-scoped authenticated sessions', () => {
  it('accepts only an access token with a live matching refresh session', async () => {
    mocks.userSelect.mockResolvedValue({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa', role: 'student', status: 'active', tokenVersion: 2, mustChangePassword: false });
    mocks.sessionExists.mockResolvedValue({ _id: 'live-session' });
    const req = { get: name => name === 'authorization' ? `Bearer ${accessToken('tab-session-a')}` : undefined, path: '/student' };
    let failure;
    await authenticateRequest(req, {}, error => { failure = error });
    expect(failure).toBeUndefined();
    expect(req.user).toMatchObject({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa', role: 'student' });
    expect(mocks.sessionExists).toHaveBeenCalledWith(expect.objectContaining({ jti: 'tab-session-a', user: 'aaaaaaaaaaaaaaaaaaaaaaaa' }));
  });

  it('rejects a token after only its own tab session is revoked', async () => {
    mocks.userSelect.mockResolvedValue({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa', role: 'student', status: 'active', tokenVersion: 2, mustChangePassword: false });
    mocks.sessionExists.mockResolvedValue(null);
    const req = { get: name => name === 'authorization' ? `Bearer ${accessToken('tab-session-b')}` : undefined, path: '/student' };
    let failure;
    await authenticateRequest(req, {}, error => { failure = error });
    expect(failure).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(req.user).toBeUndefined();
  });
});
