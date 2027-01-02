import { attribution } from './marketing/attribution.js';
import { marketingRouter } from './marketing/router.js';
import {teachingRouter} from './routes/teaching.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { env } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { usersRouter } from './routes/users.js';
import { instituteRouter } from './routes/institute.js';
import { learningRouter } from './routes/learning.js';
import { examsRouter } from './routes/exams.js';
import { dashboardsRouter } from './routes/dashboards.js';
import { adminResultsRouter } from './routes/admin-results.js';
import { websiteRouter } from './routes/website.js';
import { privateFilesRouter } from './routes/private-files.js';
import { openapi } from './docs/openapi.js';
import { errorHandler, notFound } from './middleware/error-handler.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY);
app.use((req, res, next) => { req.id = req.get('x-request-id')?.slice(0, 128) || randomUUID(); res.set('X-Request-Id', req.id); next(); });
app.use(helmet({ contentSecurityPolicy: { directives: { mediaSrc: ["'self'", 'https:', 'http:', 'blob:'] } } }));
app.use(cors({ origin: env.WEB_ORIGIN.split(',').map(value => value.trim()), credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id', 'X-Auth-Tab'] }));
app.use(express.json({ limit: '1mb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }));

app.get('/health/live', (req, res) => res.json({ success: true, data: { status: 'ok', requestId: req.id } }));
app.get('/health/ready', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ success: ready, data: { status: ready ? 'ready' : 'not_ready' } });
});
app.get('/api/v1', (req, res) => res.json({ success: true, data: { name: 'Mabox French Institute API', version: '1.0.0' } }));
app.get('/api/openapi.json', (req, res) => res.json(openapi));

app.use('/api/v1/teaching', teachingRouter);
app.use('/api/v1/private-files', privateFilesRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1', marketingRouter);
app.use('/api/v1', attribution);
app.use('/api/v1', websiteRouter);
app.use('/api/v1', instituteRouter);
app.use('/api/v1/users', usersRouter);
app.use('/api/v1', learningRouter);
app.use('/api/v1', examsRouter);
app.use('/api/v1', dashboardsRouter);
app.use('/api/v1', adminResultsRouter);
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));

app.use(notFound);
app.use(errorHandler);
