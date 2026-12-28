import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDatabase() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGODB_URI, {
    dbName: 'maboxfrench',
    autoIndex: env.NODE_ENV !== 'production',
    serverSelectionTimeoutMS: 10_000
  });
}

export async function closeDatabase() {
  await mongoose.disconnect();
}
