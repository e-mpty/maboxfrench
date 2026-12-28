import 'dotenv/config';
import { z } from 'zod';

const emptyToUndefined = schema => z.preprocess(value => value === '' ? undefined : value, schema.optional());
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/maboxfrench'),
  JWT_ACCESS_SECRET: z.string().min(32).default('development-only-access-secret-change-me'),
  JWT_REFRESH_SECRET: z.string().min(32).default('development-only-refresh-secret-change-me'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  S3_ENDPOINT: z.string().optional(), S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(), S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().default('true'),
  RESEND_API_KEY: emptyToUndefined(z.string()), RESEND_FROM_EMAIL: emptyToUndefined(z.email()), ADMIN_RESET_URL: emptyToUndefined(z.url()),
  ACCESS_CODE_ENCRYPTION_SECRET: emptyToUndefined(z.string().min(32)),
  LOG_LEVEL: z.string().default('info')
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) throw new Error(`Invalid environment: ${parsed.error.message}`);
if (parsed.data.NODE_ENV === 'production' && (parsed.data.JWT_ACCESS_SECRET.startsWith('development-only') || parsed.data.JWT_REFRESH_SECRET.startsWith('development-only'))) {
  throw new Error('JWT secrets must be explicitly configured in production');
}
if (parsed.data.NODE_ENV === 'production') {
  const required = ['MONGODB_URI', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'ADMIN_RESET_URL', 'ACCESS_CODE_ENCRYPTION_SECRET'];
  const missing = required.filter(name => !process.env[name]);
  if (missing.length) throw new Error(`Missing required production environment values: ${missing.join(', ')}`);
}
export const env = Object.freeze(parsed.data);
