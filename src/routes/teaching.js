import { Router } from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { Lesson, View, Activity } from '../models/teaching.js';
import { User } from '../models/user.js';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { HttpError } from '../utils/http-error.js';
import { env } from '../config/env.js';
import { root, folder } from '../jobs/teaching.js';

export const teachingRouter = Router();
const r = teachingRouter;
const admin = requireRoles('admin');
const oid = z.string().regex(/^[0-9a-f]{24}$/);
const ok = (res, data) => res.json({ success: true, data });
function check(value, message = 'Resource unavailable', status = 403) {
  if (!value) throw new HttpError(status, 'TEACHING_RESOURCE', message);
}
function audit(req, action, allowed = true) {
  const { lesson, view, user } = req;
  return Activity.create({
    action,
    allowed,
    changes: req.accessChanges,
    user: user.id,
    name: req.person,
    resource: lesson?._id ?? (oid.safeParse(req.params?.id).success ? req.params.id : undefined),
    title: lesson?.title,
    session: view?.token.slice(0, 8),
    seconds: view ? Math.round((Date.now() - view.started) / 1000) : undefined,
  });
}
r.use(
  (req, res, next) => {
    res.set({
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    });
    next();
  },
  authenticateRequest,
  async (req, res, next) => {
    const origin = req.get('origin');
    check(
      !origin ||
        env.WEB_ORIGIN.split(',')
          .map((s) => s.trim())
          .includes(origin) ||
        origin === req.protocol + '://' + req.get('host'),
    );
    const user = req.identity;
    check(user);
    req.person = user.firstName + ' ' + user.lastName;
    next();
  },
  requireRoles('teacher', 'admin'),
);
function scope(req) {
  return req.user.role === 'admin'
    ? { deleted: false }
    : { deleted: false, published: true, $or: [{ everyone: true }, { teachers: req.user.id }] };
}
function summary(item, isAdmin) {
  const { _id, title, description, category, level, updatedAt, files, published, teachers, everyone, revision } =
    item;
  return {
    _id,
    title,
    description,
    category,
    level,
    updatedAt,
    files: files.map(({ title, description, kind, pages, duration, name, status, size, format }) => ({
      title,
      description,
      kind,
      pages,
      duration,
      ...(isAdmin && { name, status, size, format }),
    })),
    ...(isAdmin && { published, teachers, everyone, revision }),
  };
}
const page = (q) =>
  z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .parse(q.page ?? 1);
const label = z.string().trim().min(1).max(120);
const levels = z.enum(['A1', 'A2', 'B1', 'B2', 'TCF', 'TEF']);
r.get('/', async (req, res) => {
  const filter = scope(req),
    q = req.query;
  const categories = await Lesson.distinct('category', filter);
  if (typeof q.q === 'string' && q.q.trim())
    filter.title = { $regex: label.parse(q.q).replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), $options: 'i' };
  if (q.level) filter.level = levels.parse(q.level);
  if (q.category) filter.category = label.parse(q.category);
  if (q.kind) filter['files.kind'] = z.enum(['audio', 'video', 'pdf']).parse(q.kind);
  const items = await Lesson.find(filter)
    .sort(q.sort === 'title' ? { title: 1, _id: 1 } : { updatedAt: -1, _id: 1 })
    .skip((page(q) - 1) * 15)
    .limit(16)
    .lean();
  ok(res, {
    categories,
    more: items.length > 15,
    items: items.slice(0, 15).map((i) => summary(i, req.user.role === 'admin')),
  });
});
r.get('/teachers', admin, async (req, res) =>
  ok(
    res,
    await User.find({ role: 'teacher', status: 'active' })
      .select('firstName lastName email')
      .sort({ lastName: 1 })
      .lean(),
  ),
);
r.get('/activity', admin, async (req, res) => {
  const q = req.query,
    filter = {};
  if (q.user) filter.user = oid.parse(q.user);
  if (q.resource) filter.resource = oid.parse(q.resource);
  if (q.action) filter.action = label.parse(q.action);
  if (q.date) {
    const date = new Date(z.iso.date().parse(q.date));
    filter.at = { $gte: date, $lt: new Date(+date + 86400000) };
  }
  const items = await Activity.find(filter)
    .sort({ at: -1 })
    .skip((page(q) - 1) * 30)
    .limit(31);
  ok(res, {
    items: items.slice(0, 30),
    more: items.length > 30,
    actions: await Activity.distinct('action'),
    resources: await Activity.aggregate([
      { $match: { title: { $exists: true } } },
      { $group: { _id: '$resource', title: { $last: '$title' } } },
    ]),
  });
});
r.param('id', async (req, res, next, id) => {
  req.lesson = await Lesson.findOne({ ...scope(req), _id: oid.parse(id) });
  check(req.lesson);
  req.previousAccess = { everyone: req.lesson.everyone, teachers: req.lesson.teachers.map(String) };
  next();
});
const access = z.object({ everyone: z.boolean(), teachers: z.array(oid).max(1000) });
const metadata = access.extend({
  title: label,
  description: z.string().max(3000),
  level: levels,
  category: label,
  revision: z.number().int(),
  files: z
    .array(
      z.object({
        title: label,
        description: z.string().max(500),
        index: z.number().int().nonnegative().optional(),
        kind: z.enum(['pdf', 'audio', 'video']),
      }),
    )
    .min(1)
    .max(16),
});
const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) {
      mkdir(root, { recursive: true, mode: 0o700 }).then(() => cb(null, root), cb);
    },
    filename(req, file, cb) {
      cb(null, randomUUID() + '.part');
    },
  }),
  limits: { fileSize: 256 * 1024 ** 2, fields: 1, files: 16, parts: 18, fieldSize: 100000 },
});
const formats = {
  pdf: { pdf: 'application/pdf' },
  audio: { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4' },
  video: { mp4: 'video/mp4', webm: 'video/webm' },
};
async function validateAccess(data) {
  if (data.everyone) data.teachers = [];
  check(
    (await User.countDocuments({ _id: { $in: data.teachers }, role: 'teacher', status: 'active' })) ===
      data.teachers.length,
    'Invalid teacher selection',
    422,
  );
}
async function accessChanges(req, item) {
  const old = req.previousAccess ?? { teachers: [], everyone: false };
  const ids = item.teachers.map(String);
  const added = ids.filter((id) => !old.teachers.includes(id)),
    removed = old.teachers.filter((id) => !ids.includes(id));
  const parts = [];
  if (old.everyone !== item.everyone) parts.push(item.everyone ? '+ ∀' : '− ∀');
  if (added.length || removed.length) {
    for (const u of await User.find({ _id: { $in: [...added, ...removed] } }).select('firstName lastName')) {
      parts.push((added.includes(u.id) ? '+ ' : '− ') + u.firstName + ' ' + u.lastName);
    }
  }
  req.accessChanges = parts.join(', ');
}
async function save(req, res) {
  check(Array.isArray(req.files), 'Multipart upload required', 400);
  const created = [];
  let saved = false;
  try {
    let body;
    try {
      body = JSON.parse(req.body.metadata);
    } catch {
      check(false, 'Invalid metadata', 400);
    }
    const data = metadata.parse(body);
    const item = req.lesson ?? new Lesson({ createdBy: req.user.id, revision: 0, deleted: false });
    check(
      !item.lease && item.revision === data.revision,
      'Resource changed or processing. Reload and retry.',
      409,
    );
    await validateAccess(data);
    const files = [];
    const used = new Set();
    for (const [i, f] of data.files.entries()) {
      check((i === 0) === (f.kind === 'pdf'), 'One primary PDF required', 422);
      let entry = item.files[f.index]?.toObject();
      if (f.index === undefined) {
        const file = req.files.find((a) => a.fieldname === 'file' + i);
        check(file?.size, 'Missing file', 422);
        const format = path.extname(file.originalname).slice(1).toLowerCase();
        const expected = formats[f.kind][format];
        check(
          typeof expected === 'string' &&
            (expected === file.mimetype ||
              (format === 'wav' && ['audio/wave', 'audio/x-wav'].includes(file.mimetype)) ||
              (format === 'm4a' && file.mimetype === 'audio/x-m4a')) &&
            (f.kind !== 'pdf' || file.size <= 50 * 1024 ** 2),
          'Unsupported file format or size',
          415,
        );
        const key = randomUUID(),
          dir = folder(key);
        await mkdir(dir, { mode: 0o700 });
        created.push(dir);
        await rename(file.path, path.join(dir, 'original'));
        entry = {
          key,
          kind: f.kind,
          size: file.size,
          format,
          name: path.basename(file.originalname).slice(-200),
          status: 'processing',
          uploadedAt: new Date(),
        };
      }
      check(entry && entry.kind === f.kind && !used.has(entry.key), 'Invalid attachment', 422);
      used.add(entry.key);
      files.push({ ...entry, title: f.title, description: f.description });
    }
    item.retired.push(...item.files.filter((f) => !used.has(f.key)).map((f) => f.key));
    Object.assign(item, {
      ...data,
      files,
      updatedBy: req.user.id,
      revision: item.revision + 1,
      published: !!item.published && files.every((f) => f.status === 'ready'),
    });
    await item.save();
    saved = true;
    req.lesson = item;
    await accessChanges(req, item);
    await audit(req, req.params.id ? 'updated' : 'created');
    ok(res, summary(item, true));
  } finally {
    await Promise.all(
      [...req.files.map((f) => f.path), ...(saved ? [] : created)].map((p) =>
        rm(p, { force: true, recursive: true }),
      ),
    );
  }
}
r.post(
  ['/upload', '/:id/upload'],
  admin,
  (req, res, next) => {
    check(req.is('multipart/form-data'), 'Multipart upload required', 400);
    check(Number(req.headers['content-length']) <= 257 * 1024 ** 2, 'Upload must be below 257 MB', 413);
    next();
  },
  upload.any(),
  save,
);
r.patch('/:id', admin, async (req, res) => {
  const item = req.lesson;
  const { action, revision } = z
    .object({ action: z.enum(['publish', 'unpublish', 'retry', 'access']), revision: z.number().int() })
    .parse(req.body);
  check(item.revision === revision, 'Reload and retry', 409);
  if (action === 'publish')
    check(
      item.files.every((f) => f.status === 'ready'),
      'Files must finish processing',
      409,
    );
  if (action === 'retry') {
    check(!item.lease, 'Processing', 409);
    for (const f of item.files) if (f.status === 'failed') f.status = 'processing';
  } else if (action === 'access') {
    const data = access.parse(req.body);
    await validateAccess(data);
    Object.assign(item, data);
  } else item.published = action === 'publish';
  item.updatedBy = req.user.id;
  item.revision++;
  await item.save();
  if (action === 'access') await accessChanges(req, item);
  await audit(req, action);
  ok(res, summary(item, true));
});
r.delete('/:id', admin, async (req, res) => {
  const item = req.lesson;
  item.deleted = true;
  item.published = false;
  item.retired.push(...item.files.map((f) => f.key));
  item.files = [];
  item.revision++;
  await item.save();
  await audit(req, 'deleted');
  ok(res, true);
});
r.get('/:id/original/:index', admin, async (req, res) => {
  const f = req.lesson.files[z.coerce.number().int().nonnegative().parse(req.params.index)];
  check(f && f.status === 'ready');
  await audit(req, 'download');
  res.download(path.join(folder(f.key), 'original'), f.name);
});

const expiry = () => new Date(Date.now() + 120000);
r.post('/:id/view', async (req, res) => {
  const lesson = req.lesson;
  check(lesson.files.every((f) => f.status === 'ready'));
  req.view = await View.findOneAndUpdate(
    { user: req.user.id },
    {
      login: req.loginSession,
      resource: lesson.id,
      revision: lesson.revision,
      started: new Date(),
      last: new Date(),
      expires: expiry(),
      token: randomUUID(),
    },
    { upsert: true, returnDocument: 'after' },
  );
  await audit(req, 'opened');
  ok(res, {
    token: req.view.token,
    lesson: summary(lesson, req.user.role === 'admin'),
  });
});
r.use('/:id/view/:token', async (req, res, next) => {
  req.view = await View.findOne({
    login: req.loginSession,
    user: req.user.id,
    resource: req.lesson.id,
    token: req.params.token,
    revision: req.lesson.revision,
    expires: { $gt: new Date() },
  });
  check(req.view, 'Session expired', 403);
  next();
});
r.post('/:id/view/:token/pulse', async (req, res) => {
  const result = await View.updateOne(
    { _id: req.view.id, token: req.view.token },
    { $set: { last: new Date(), expires: expiry() } },
  );
  check(result.matchedCount);
  await audit(req, 'active');
  ok(res, true);
});
r.delete('/:id/view/:token', async (req, res) => {
  await View.deleteOne({ _id: req.view.id, token: req.view.token });
  await audit(req, 'closed');
  ok(res, true);
});
function limit(count) {
  return rateLimit({
    limit: count,
    windowMs: 60000,
    keyGenerator: (req) => req.user.id,
    handler: async (req, res) => {
      await audit(req, 'rate limit', false);
      res.sendStatus(429);
    },
  });
}
const bursts = new Map();
function monitor(req, n) {
  const id = req.user.id;
  let sample = bursts.get(id);
  if (!sample) {
    sample = new Set();
    bursts.set(id, sample);
    setTimeout(() => bursts.delete(id), 30000).unref();
  }
  const count = sample.size;
  sample.add(req.lesson.id + '/' + n);
  if (count === 19 && sample.size === 20) return audit(req, 'rapid navigation');
}
r.get('/:id/view/:token/page/:page', limit(65), async (req, res) => {
  const f = req.lesson.files[0];
  const n = z.coerce.number().int().min(1).max(f.pages).parse(req.params.page);
  await monitor(req, n);
  res.sendFile(path.join(folder(f.key), 'output', n + '.branded.jpg'), {
    cacheControl: false,
    lastModified: false,
  });
});
r.get('/:id/view/:token/stream/:index/:part', limit(90), async (req, res) => {
  const f = req.lesson.files[z.coerce.number().int().positive().parse(req.params.index)];
  const part = req.params.part;
  check(f && f.kind !== 'pdf' && /^((?:index|main|low)\.m3u8|(?:low)?\d{1,5}\.ts)$/.test(part));
  if (part === 'index.m3u8') await audit(req, 'play ' + f.kind);
  res.type(part.endsWith('.ts') ? 'video/mp2t' : 'application/vnd.apple.mpegurl');
  res.sendFile(path.join(folder(f.key), 'output', part), { cacheControl: false, lastModified: false });
});
r.use(async (err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') err.limit = 256 * 1024 ** 2;
  if (req.user && [401, 403].includes(err.status))
    await audit(req, err.message === 'Session expired' ? 'expired' : 'denied', false);
  next(err);
});
