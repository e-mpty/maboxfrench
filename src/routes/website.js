import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { User } from '../models/user.js';
import { objectIdSchema } from '../utils/validation.js';
import { Testimonial, WebsiteContent, studentTestimonialLimit } from '../models/website.js';
import { AuditLog } from '../models/audit-log.js';
import { authenticateRequest, requireRoles } from '../middleware/authenticate.js';
import { privateUploadStorage, storageKeyForUpload, deletePrivateFile, getPrivatePlaybackUrl, getPrivateDownloadUrl } from '../storage/local-files.js';
import { HttpError } from '../utils/http-error.js';

export const websiteRouter = Router();
const admin = requireRoles('admin');
const sectionNames = ['pricing', 'social', 'contacts', 'testimonials', 'videos', 'announcements', 'resources'];
const categories = ['tests', 'notes', 'videos', 'audio', 'websites', 'books'];
const absoluteUrl = z.string().trim().max(2048).refine(value => {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}, 'A valid HTTP or HTTPS URL is required');
const optionalUrl = z.union([z.literal(''), absoluteUrl]).optional().default('');
const optionalLink = z.union([z.literal(''), absoluteUrl, z.string().trim().regex(/^\/(?!\/)[^\s]*$/)]).optional().default('');
const order = z.coerce.number().int().min(0).max(100_000).default(0);
const booleanValue = z.preprocess(value => value === 'true' ? true : value === 'false' ? false : value, z.boolean());
const stringList = z.preprocess(value => typeof value === 'string' ? value.split(/\r?\n/).map(item => item.trim()).filter(Boolean) : value, z.array(z.string().trim().min(1).max(300)).max(30));
const visible = booleanValue.default(true);
const fields = {
  pricing: z.object({ nameEn: z.string().trim().min(1).max(120), nameFr: z.string().trim().min(1).max(120), audienceEn: z.string().trim().max(160).default(''), audienceFr: z.string().trim().max(160).default(''), descriptionEn: z.string().max(4000).default(''), descriptionFr: z.string().max(4000).default(''), level: z.string().trim().min(1).max(40), price: z.coerce.number().min(0).max(1_000_000), currency: z.string().trim().length(3).transform(value => value.toUpperCase()), billingEn: z.string().max(160).default('Billed per month'), billingFr: z.string().max(160).default('Facturé par mois'), featuresEn: stringList.default([]), featuresFr: stringList.default([]), buttonEn: z.string().trim().min(1).max(100), buttonFr: z.string().trim().min(1).max(100), destination: z.string().trim().min(1).max(500), highlighted: booleanValue.default(false), visible, order }).strict(),
  social: z.object({ platform: z.string().trim().min(1).max(60), icon: z.string().trim().min(1).max(80), url: absoluteUrl, visible, order }).strict(),
  contacts: z.object({ type: z.enum(['phone', 'email']), value: z.string().trim().min(3).max(254), labelEn: z.string().max(120).default(''), labelFr: z.string().max(120).default(''), visible, order }).strict(),
  testimonials: z.object({ name: z.string().trim().min(1).max(120), roleEn: z.string().max(160).default(''), roleFr: z.string().max(160).default(''), textEn: z.string().trim().min(1).max(4000), textFr: z.string().trim().min(1).max(4000), imageUrl: optionalUrl, destinationUrl: optionalUrl, visible, order }).strict(),
  videos: z.object({ titleEn: z.string().trim().min(1).max(200), titleFr: z.string().trim().min(1).max(200), descriptionEn: z.string().max(2000).default(''), descriptionFr: z.string().max(2000).default(''), source: z.enum(['youtube', 'upload']), url: optionalUrl, homepageSlot: z.enum(['none', 'tcf_speaking', 'student_view', 'teacher_view']).default('none'), visible, order }).strict(),
  announcements: z.object({ titleEn: z.string().trim().min(1).max(180), titleFr: z.string().trim().min(1).max(180), messageEn: z.string().trim().min(1).max(1200), messageFr: z.string().trim().min(1).max(1200), link: optionalLink, linkTextEn: z.string().max(100).default(''), linkTextFr: z.string().max(100).default(''), published: booleanValue.default(false), visible, startsAt: z.union([z.literal(''), z.coerce.date()]).optional().default(''), expiresAt: z.union([z.literal(''), z.coerce.date()]).optional().default(''), durationMinutes: z.coerce.number().int().min(0).max(525_600).default(0), order }).strict(),
  resources: z.object({ category: z.enum(categories), type: z.enum(['pdf', 'document', 'audio', 'video', 'website', 'book', 'other']), titleEn: z.string().trim().min(1).max(200), titleFr: z.string().trim().min(1).max(200), descriptionEn: z.string().max(2000).default(''), descriptionFr: z.string().max(2000).default(''), source: z.enum(['upload', 'external_url']), url: optionalUrl, thumbnailUrl: optionalUrl, visible, order }).strict()
};
const upload = multer({
  storage: privateUploadStorage,
  limits: { fileSize: 100 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = /^(application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|presentationml\.presentation)|application\/msword|image\/(png|jpeg|webp)|audio\/(mpeg|ogg|wav|mp4|webm)|video\/(mp4|webm))$/i.test(file.mimetype);
    callback(allowed ? null : new Error('This file type is not supported for public website content'), allowed);
  }
}).single('file');

async function getContent() {
  let content = await WebsiteContent.findOne({ key: 'main' });
  if (!content) {
    const pricing = [
      { nameEn: 'VIP', nameFr: 'VIP', audienceEn: 'TCF/TEF', audienceFr: 'TCF/TEF', level: 'TCF Canada', price: 172.45, currency: 'USD', billingEn: 'Billed per month', billingFr: 'Facturé par mois', featuresEn: ['One to one class', '1/2 Saturday include', 'Syllabus', 'Self studies materials'], featuresFr: ['Cours individuel', 'Un samedi sur deux inclus', 'Programme de cours', 'Supports de travail personnel'], buttonEn: 'Subscribe', buttonFr: 'S’inscrire', destination: '/contact?plan=VIP&level=TCF%20Canada', highlighted: true, visible: true, order: 0 },
      { nameEn: 'Premium', nameFr: 'Premium', audienceEn: 'B1/B2', audienceFr: 'B1/B2', level: 'B1', price: 129.97, currency: 'USD', billingEn: 'Billed per month', billingFr: 'Facturé par mois', featuresEn: ['Up to 3 students in the class', 'Basic components library', 'Community support', '1GB storage space'], featuresFr: ['Jusqu’à 3 élèves par classe', 'Bibliothèque de contenus de base', 'Assistance de la communauté', '1 Go de stockage'], buttonEn: 'Purchase', buttonFr: 'Choisir', destination: '/contact?plan=Premium&level=B1', highlighted: false, visible: true, order: 1 },
      { nameEn: 'Standard', nameFr: 'Standard', audienceEn: 'A1/A2', audienceFr: 'A1/A2', level: 'A1', price: 97, currency: 'USD', billingEn: 'Billed per month', billingFr: 'Facturé par mois', featuresEn: ['Up to 5 students in the class', 'Basic components library', 'Community support', '1GB storage space'], featuresFr: ['Jusqu’à 5 élèves par classe', 'Bibliothèque de contenus de base', 'Assistance de la communauté', '1 Go de stockage'], buttonEn: 'Purchase', buttonFr: 'Choisir', destination: '/contact?plan=Standard&level=A1', highlighted: false, visible: true, order: 2 }
    ].map(item => ({ ...item, _id: randomUUID() }));
    const contacts = [
      { _id: randomUUID(), type: 'email', value: 'info@maboxfrench.in', labelEn: 'Email', labelFr: 'E-mail', visible: true, order: 0 },
      { _id: randomUUID(), type: 'phone', value: '+91 99147 37750', labelEn: 'Phone', labelFr: 'Téléphone', visible: true, order: 1 }
    ];
    const social = [{ _id: randomUUID(), platform: 'WhatsApp', icon: 'whatsapp', url: 'https://wa.me/919914737750', visible: true, order: 0 }];
    content = await WebsiteContent.create({ key: 'main', sections: { pricing, contacts, social, testimonials: [], videos: [], announcements: [], resources: [] } });
  }
  for (const name of sectionNames) if (!Array.isArray(content.sections?.[name])) content.sections[name] = [];
  return content;
}
function safeItem(item, { publicView = false } = {}) {
  const value = { ...item };
  delete value.storageKey;
  delete value.originalFilename;
  delete value.mimeType;
  delete value.fileSize;
  if (publicView && item.storageKey) value.url = getPrivatePlaybackUrl(item.storageKey, item.originalFilename || item.titleEn || 'website-resource', item.mimeType || 'application/octet-stream', 6 * 60 * 60);
  return value;
}
function validateYoutube(value) {
  try {
    const url = new URL(value);
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'].includes(url.hostname)) return false;
    const id = url.hostname.includes('youtu.be') ? url.pathname.slice(1) : url.searchParams.get('v') ?? url.pathname.split('/').filter(Boolean).at(-1);
    return /^[A-Za-z0-9_-]{11}$/.test(id ?? '');
  } catch { return false; }
}
function normalizeInput(section, input, file, existing) {
  const { _id, storageKey: _storageKey, originalFilename: _originalFilename, mimeType: _mimeType, fileSize: _fileSize, ...editableFields } = input;
  const value = fields[section].parse(editableFields);
  if (section === 'videos' && value.source === 'youtube' && !validateYoutube(value.url)) throw new HttpError(422, 'INVALID_YOUTUBE_URL', 'Enter a valid YouTube video link');
  if (section === 'videos' && value.source === 'upload' && !file && !existing?.storageKey) throw new HttpError(422, 'VIDEO_FILE_REQUIRED', 'Upload a video file or choose YouTube');
  if (section === 'resources' && value.source === 'external_url' && !value.url) throw new HttpError(422, 'RESOURCE_URL_REQUIRED', 'Enter a resource URL');
  if (section === 'resources' && value.source === 'upload' && !file && !existing?.storageKey) throw new HttpError(422, 'RESOURCE_FILE_REQUIRED', 'Upload a resource file or choose an external URL');
  if (section === 'announcements' && value.published) {
    const now = new Date();
    const expired = existing?.expiresAt && new Date(existing.expiresAt) <= now;
    if (expired) {
      value.startsAt = now;
      value.expiresAt = value.durationMinutes > 0 ? new Date(now.getTime() + value.durationMinutes * 60_000) : '';
    } else if (value.durationMinutes > 0) {
      value.startsAt ||= now;
      if (!value.expiresAt) value.expiresAt = new Date(new Date(value.startsAt).getTime() + value.durationMinutes * 60_000);
    }
  }
  return {
    ...value,
    ...(existing?._id ? { _id: existing._id } : { _id: randomUUID() }),
    ...(file ? { storageKey: storageKeyForUpload(file), originalFilename: file.originalname.slice(0, 255), mimeType: file.mimetype, fileSize: file.size } : existing?.storageKey ? { storageKey: existing.storageKey, originalFilename: existing.originalFilename, mimeType: existing.mimeType, fileSize: existing.fileSize } : {})
  };
}
function audit(req, action, id, details = {}) {
  return AuditLog.create({ actor: req.user.id, action, resourceType: 'website_content', resourceId: String(id), changes: details, requestId: req.id });
}
function withUpload(handler) {
  return (req, res, next) => upload(req, res, error => error ? next(error) : handler(req, res, next));
}

websiteRouter.get('/website-content/public', async (req, res, next) => {
  try {
    const now = new Date();
    const content = await getContent();
    const sections = {};
    for (const name of sectionNames) {
      if (name === 'resources') continue;
      let items = [...content.sections[name]].filter(item => item.visible !== false).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
      if (name === 'announcements') items = items.filter(item => item.published && (!item.startsAt || new Date(item.startsAt) <= now) && (!item.expiresAt || new Date(item.expiresAt) > now)).slice(0, 1);
      sections[name] = items.map(item => safeItem(item, { publicView: true }));
    }
    const approved = await Testimonial.find({ status: 'approved' }).select('name content').sort({ approvedAt: -1 }).lean();
    sections.testimonials.push(...approved.map(({ _id, name, content }) => ({ _id, name, textEn: content, textFr: content })));
    res.set('Cache-Control', 'no-store').json({ success: true, data: sections });
  } catch (error) { next(error); }
});
websiteRouter.get('/website-content/resources', authenticateRequest, async (req, res) => {
  const content = await getContent();
  const data = content.sections.resources.filter(item => item.visible !== false)
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    .map(item => safeItem(item));
  res.set('Cache-Control', 'private, no-store').json({ success: true, data });
});

websiteRouter.get('/website-content/resources/:id/download', authenticateRequest, async (req, res) => {
  const content = await getContent();
  const item = content.sections.resources.find(row => String(row._id) === req.params.id && row.visible !== false);
  if (!item?.storageKey || item.source !== 'upload') throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource not found');
  const url = getPrivateDownloadUrl(item.storageKey, item.originalFilename || item.titleEn, item.mimeType, req.user.id);
  res.set('Cache-Control', 'private, no-store').json({ success: true, data: { url } });
});

websiteRouter.get('/testimonials/remaining', authenticateRequest, requireRoles('student'), async (req, res) => {
  const count = await Testimonial.countDocuments({ author: req.user.id });
  res.set('Cache-Control', 'private, no-store').json({ success: true, data: { remaining: Math.max(0, studentTestimonialLimit - count) } });
});

let slotIndex;
async function submitStudentTestimonial(data) {
  // Production disables autoIndex. Ensure concurrent submissions cannot claim the same slot.
  slotIndex ??= Testimonial.createIndexes().catch(error => { slotIndex = undefined; throw error; });
  await slotIndex;
  const existing = await Testimonial.find({ author: data.author }).select('studentSlot').limit(studentTestimonialLimit).lean();
  const legacyCount = existing.filter(item => !item.studentSlot).length;
  for (let slot = 1; slot <= studentTestimonialLimit - legacyCount; slot++) {
    if (existing.some(item => item.studentSlot === slot)) continue;
    try {
      return await Testimonial.create({ ...data, studentSlot: slot });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.studentSlot) throw error;
    }
  }
  throw new HttpError(409, 'TESTIMONIAL_LIMIT', 'You have reached the limit of three testimonials.');
}

websiteRouter.post('/testimonials', authenticateRequest, async (req, res) => {
  const { content } = z.strictObject({ content: z.string().trim().min(1).max(4000) }).parse(req.body);
  const user = await User.findById(req.user.id).select('firstName lastName').lean();
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required');
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
  const data = { author: req.user.id, name, content };
  const item = req.user.role === 'student' ? await submitStudentTestimonial(data) : await Testimonial.create(data);
  res.status(201).json({ success: true, data: { status: item.status } });
});

websiteRouter.get('/admin/testimonials', authenticateRequest, admin, async (req, res) => {
  const data = await Testimonial.find().sort({ createdAt: -1 }).lean();
  res.set('Cache-Control', 'private, no-store').json({ success: true, data });
});

websiteRouter.patch('/admin/testimonials/:id/approve', authenticateRequest, admin, async (req, res) => {
  const item = await Testimonial.findOneAndUpdate({ _id: objectIdSchema.parse(req.params.id), status: 'pending' },
    { status: 'approved', approvedAt: new Date() }, { returnDocument: 'after' });
  if (!item) throw new HttpError(404, 'TESTIMONIAL_NOT_FOUND', 'Pending testimonial not found');
  res.json({ success: true, data: item });
});

websiteRouter.delete('/admin/testimonials/:id', authenticateRequest, admin, async (req, res) => {
  const item = await Testimonial.findByIdAndDelete(objectIdSchema.parse(req.params.id));
  if (!item) throw new HttpError(404, 'TESTIMONIAL_NOT_FOUND', 'Testimonial not found');
  res.json({ success: true, data: { deleted: true } });
});

websiteRouter.use('/admin/website-content', authenticateRequest);
websiteRouter.get('/admin/website-content/:section', admin, async (req, res, next) => {
  try {
    const section = z.enum(sectionNames).parse(req.params.section);
    const content = await getContent();
    res.json({ success: true, data: [...content.sections[section]].map(item => safeItem(item)).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0)) });
  } catch (error) { next(error); }
});
websiteRouter.post('/admin/website-content/:section', admin, withUpload(async (req, res, next) => {
  let storageKey;
  let keepFile = false;
  try {
    const section = z.enum(sectionNames).parse(req.params.section);
    const item = normalizeInput(section, req.body, req.file, null);
    storageKey = item.storageKey;
    const content = await getContent();
    if (section === 'videos' && item.homepageSlot !== 'none') {
      content.sections.videos = content.sections.videos.map(value => value.homepageSlot === item.homepageSlot ? { ...value, homepageSlot: 'none' } : value);
    }
    content.sections[section] = [...content.sections[section], item];
    content.markModified('sections');
    await content.save();
    keepFile = Boolean(storageKey);
    await audit(req, `website.${section}.create`, item._id);
    res.status(201).json({ success: true, data: safeItem(item) });
  } catch (error) {
    if (storageKey && !keepFile) await deletePrivateFile(storageKey).catch(() => {});
    next(error);
  }
}));
websiteRouter.patch('/admin/website-content/:section/:id', admin, withUpload(async (req, res, next) => {
  let uploadedKey;
  let keepUploadedFile = false;
  try {
    const section = z.enum(sectionNames).parse(req.params.section);
    const content = await getContent();
    const current = content.sections[section].find(item => item._id === req.params.id);
    if (!current) throw new HttpError(404, 'NOT_FOUND', 'Website content was not found');
    const item = normalizeInput(section, { ...current, ...req.body }, req.file, current);
    if (section === 'videos' && item.homepageSlot !== 'none') {
      content.sections.videos = content.sections.videos.map(value => value._id !== item._id && value.homepageSlot === item.homepageSlot ? { ...value, homepageSlot: 'none' } : value);
    }
    if (req.file) uploadedKey = item.storageKey;
    content.sections[section] = content.sections[section].map(value => value._id === item._id ? item : value);
    content.markModified('sections');
    await content.save();
    keepUploadedFile = Boolean(uploadedKey);
    if (req.file && current.storageKey) await deletePrivateFile(current.storageKey).catch(error => console.error({ message: 'Unable to remove the previous website media file', resourceId: item._id, error }));
    await audit(req, `website.${section}.update`, item._id);
    res.json({ success: true, data: safeItem(item) });
  } catch (error) {
    if (uploadedKey && !keepUploadedFile) await deletePrivateFile(uploadedKey).catch(() => {});
    next(error);
  }
}));
websiteRouter.delete('/admin/website-content/:section/:id', admin, async (req, res, next) => {
  try {
    const section = z.enum(sectionNames).parse(req.params.section);
    const content = await getContent();
    const current = content.sections[section].find(item => item._id === req.params.id);
    if (!current) throw new HttpError(404, 'NOT_FOUND', 'Website content was not found');
    content.sections[section] = content.sections[section].filter(item => item._id !== req.params.id);
    content.markModified('sections');
    await content.save();
    if (current.storageKey) await deletePrivateFile(current.storageKey);
    await audit(req, `website.${section}.delete`, req.params.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (error) { next(error); }
});
