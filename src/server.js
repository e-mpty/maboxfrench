import mongoose from 'mongoose';
import { app } from './app.js';
import { connectDatabase, closeDatabase } from './config/database.js';
import { env } from './config/env.js';
import { startExamJobs, stopExamJobs } from './jobs/exam-jobs.js';

mongoose.connection.on('connected', () => { globalThis.__maboxMongoState = 'connected'; });
mongoose.connection.on('disconnected', () => { globalThis.__maboxMongoState = 'disconnected'; });
mongoose.connection.on('error', err => console.error('MongoDB connection error', err));

await connectDatabase();
const server = app.listen(env.PORT, () => console.info(`Mabox API listening on port ${env.PORT}`));
startExamJobs();
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`Received ${signal}; shutting down`);
  stopExamJobs();
  const timeout = setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async error => {
    try { await closeDatabase(); clearTimeout(timeout); process.exit(error ? 1 : 0); }
    catch (err) { console.error('Shutdown error', err); process.exit(1); }
  });
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
