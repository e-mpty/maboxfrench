import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import argon2 from 'argon2';
import { expect, it, vi } from 'vitest';
import { User } from '../src/models/user.js';
import { sendAdminPasswordResetEmail } from '../src/services/email-service.js';
import { requestAdminPasswordReset, consumeAdminPasswordReset } from '../src/services/auth-service.js';

vi.mock('../src/services/email-service.js', () => ({ sendAdminPasswordResetEmail: vi.fn() }));
vi.mock('../src/config/env.js', () => ({
  env: { RESEND_API_KEY: 'test', RESEND_FROM_EMAIL: 'test@example.org', ADMIN_RESET_URL: 'https://example.org/reset-password' }
}));

it.runIf(process.env.TEST_MONGO_URI)('allows one successful reset across concurrent links on standalone MongoDB', async () => {
  const dbName = 'reset_test_' + randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  try {
    const user = await User.create({
      firstName: 'Test', lastName: 'Admin', email: 'admin@example.org', role: 'admin',
      passwordHash: 'old', tokenVersion: 3, mustChangePassword: true
    });
    await requestAdminPasswordReset(user.email);
    await requestAdminPasswordReset(user.email);
    const tokens = sendAdminPasswordResetEmail.mock.calls.map(([, url]) => new URL(url).searchParams.get('token'));
    expect(tokens).toHaveLength(2);
    const password = 'new-test-password';
    const results = await Promise.allSettled(tokens.map(token => consumeAdminPasswordReset(token, password)));
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    for (const token of tokens) {
      await expect(consumeAdminPasswordReset(token, password)).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });
    }
    const updated = await User.findById(user._id).select('+tokenVersion +passwordHash');
    expect(updated.tokenVersion).toBe(4);
    expect(updated.mustChangePassword).toBe(false);
    expect(await argon2.verify(updated.passwordHash, password)).toBe(true);
  } finally {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
