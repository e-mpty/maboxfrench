import { describe, expect, it } from 'vitest';
import { normalizeAudioMimeType, questionPaperResponse, verifyAudioFile } from '../src/services/audio-resource.js';

describe('question-paper audio file validation', () => {
  it.each([
    ['audio/mpeg', Buffer.from('ID3\x04\x00\x00')],
    ['audio/wav', Buffer.from('RIFF0000WAVE')],
    ['audio/mp4', Buffer.from('0000ftypM4A ')],
    ['audio/aac', Buffer.from([0xff, 0xf1, 0x50, 0x80])],
    ['audio/ogg', Buffer.from('OggS0000')],
    ['audio/webm', Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00])]
  ])('accepts a supported %s signature', (mimeType, buffer) => {
    expect(verifyAudioFile({ mimetype: mimeType, buffer })).toBe(mimeType);
  });

  it('normalizes browser WAV and M4A MIME aliases', () => {
    expect(normalizeAudioMimeType('audio/x-wav')).toBe('audio/wav');
    expect(normalizeAudioMimeType('audio/x-m4a')).toBe('audio/mp4');
  });

  it('rejects unsupported types and mismatched signatures', () => {
    expect(() => verifyAudioFile({ mimetype: 'video/mp4', buffer: Buffer.from('0000ftypM4A ') })).toThrow(/Supported audio types/);
    expect(() => verifyAudioFile({ mimetype: 'audio/ogg', buffer: Buffer.from('not audio') })).toThrow(/does not match/);
  });

  it('normalizes question IDs in mixed paper snapshots before returning them to the student UI', async () => {
    const response = await questionPaperResponse({
      exercises: [{ questions: [{ _id: { i0: 74565, i1: 6785451, i2: 13496065, i3: 2311527 }, prompt: 'Question' }] }]
    }, { student: true });

    expect(response.exercises[0].questions[0]._id).toBe('0123456789abcdef01234567');
  });
});
