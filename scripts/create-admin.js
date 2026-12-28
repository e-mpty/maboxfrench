import argon2 from 'argon2';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { User } from '../src/models/user.js';

const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
const password = process.env.ADMIN_PASSWORD;
const firstName = process.env.ADMIN_FIRST_NAME?.trim();
const lastName = process.env.ADMIN_LAST_NAME?.trim();
if (!email || !password || !firstName || !lastName) {
  console.error('Set ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRST_NAME and ADMIN_LAST_NAME for this one-time command.');
  process.exitCode = 2;
} else if (password.length < 12) {
  console.error('ADMIN_PASSWORD must contain at least 12 characters.');
  process.exitCode = 2;
} else {
  try {
    await mongoose.connect(env.MONGODB_URI, { dbName: 'maboxfrench', autoIndex: false });
    if (await User.exists({ role: 'admin' })) throw new Error('An administrator already exists; bootstrap is disabled.');
    const user = await User.create({ firstName, lastName, email, passwordHash: await argon2.hash(password, { type: argon2.argon2id }), role: 'admin', status: 'active' });
    console.info(`Administrator account created: ${user.email}`);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    delete process.env.ADMIN_PASSWORD;
  }
}
