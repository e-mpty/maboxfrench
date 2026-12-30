import { getPrivatePlaybackUrl, readFileHeader } from '../storage/local-files.js';
import { HttpError } from '../utils/http-error.js';

export const AUDIO_MIME_TYPES = ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'];

const mimeAliases = new Map([
  ['audio/x-wav', 'audio/wav'],
  ['audio/x-m4a', 'audio/mp4']
]);

export function normalizeAudioMimeType(value) {
  const mimeType = String(value ?? '').toLowerCase().split(';', 1)[0].trim();
  return mimeAliases.get(mimeType) ?? mimeType;
}

export function verifyAudioFile(file) {
  const mimeType = normalizeAudioMimeType(file.mimetype);
  if (!AUDIO_MIME_TYPES.includes(mimeType)) throw new HttpError(415, 'UNSUPPORTED_AUDIO_TYPE', 'Supported audio types are MP3, WAV, M4A, AAC, OGG, and WebM');

  const bytes = file.buffer;
  const valid = mimeType === 'audio/mpeg'
    ? bytes.subarray(0, 3).toString() === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
    : mimeType === 'audio/wav'
      ? bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WAVE'
      : mimeType === 'audio/mp4'
        ? bytes.subarray(4, 8).toString() === 'ftyp'
        : mimeType === 'audio/aac'
          ? bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0
          : mimeType === 'audio/ogg'
            ? bytes.subarray(0, 4).toString() === 'OggS'
            : bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (!valid) throw new HttpError(415, 'INVALID_AUDIO_CONTENT', 'Audio file content does not match its declared type');
  return mimeType;
}

export async function verifyAudioUpload(file) {
  const buffer = file.buffer ?? await readFileHeader(file.path);
  return verifyAudioFile({ ...file, buffer });
}

export function audioResourceResponse(resource) {
  const value = resource.toObject ? resource.toObject() : structuredClone(resource);
  delete value.storageKey;
  return value;
}

export async function questionPaperResponse(paper, { student = false, playbackExpiresAt } = {}) {
  const value = paper.toObject ? paper.toObject() : structuredClone(paper);
  for (const exercise of value.exercises ?? []) {
    for (const question of exercise.questions ?? []) question._id = normalizeDocumentId(question._id);
    if (student) delete exercise.adminReference;
  }
  for (const resource of value.resources ?? []) {
    if (student && resource.source === 'upload') {
      if (!resource.storageKey) throw new HttpError(503, 'AUDIO_RESOURCE_UNAVAILABLE', 'An uploaded audio resource is not available');
      const maxExpirySeconds = 6 * 60 * 60;
      const requestedSeconds = playbackExpiresAt ? Math.floor((new Date(playbackExpiresAt).getTime() - Date.now()) / 1000) : maxExpirySeconds;
      if (requestedSeconds < 1) throw new HttpError(404, 'NOT_AVAILABLE', 'Audio is not available outside its examination window');
      resource.url = await getPrivatePlaybackUrl(resource.storageKey, resource.originalFilename || `${resource.title}.audio`, resource.mimeType, Math.min(requestedSeconds, maxExpirySeconds));
    }
    delete resource.storageKey;
  }
  if (student) {
    for (const exercise of value.exercises ?? []) for (const question of exercise.questions ?? []) {
      delete question.correctAnswer;
      delete question.points;
      delete question.resourceKey;
    }
  }
  return value;
}

function normalizeDocumentId(value) {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  if (typeof value.toHexString === 'function') return value.toHexString();
  if (typeof value === 'object') {
    if ([value.i0, value.i1, value.i2, value.i3].every(Number.isInteger)) {
      return [value.i0, value.i1, value.i2, value.i3].map(part => (part >>> 0).toString(16).padStart(6, '0')).join('');
    }
    if (ArrayBuffer.isView(value)) {
      const bytes = Array.from(value);
      if (bytes.length === 12) return bytes.map(byte => Number(byte).toString(16).padStart(2, '0')).join('');
    }
    for (const key of ['$oid', '_id', 'id']) {
      if (value[key] != null && value[key] !== value) return normalizeDocumentId(value[key]);
    }
    const bytes = value.buffer ?? (value.type === 'Buffer' ? value.data : null);
    const array = Array.isArray(bytes) ? bytes : bytes && typeof bytes === 'object'
      ? Object.keys(bytes).filter(key => /^\d+$/.test(key)).sort((a, b) => Number(a) - Number(b)).map(key => bytes[key])
      : null;
    if (array?.length === 12) return array.map(byte => Number(byte).toString(16).padStart(2, '0')).join('');
  }
  const stringValue = String(value);
  return stringValue === '[object Object]' ? '' : stringValue;
}
