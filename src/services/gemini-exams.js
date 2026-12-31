import { GoogleGenAI } from '@google/genai';
import mongoose from 'mongoose';
import { z } from 'zod';
import { HttpError } from '../utils/http-error.js';

// One document per UTC month. Atomic reservations also cover parallel API workers.
const usageSchema = new mongoose.Schema({
  _id: String, calls: Number, microUsd: Number, inputTokens: Number, outputTokens: Number, failures: Number
}, { versionKey: false });
export const ExamUsage = mongoose.model('ExamUsage', usageSchema, 'exam_api_usage');
const month = () => new Date().toISOString().slice(0, 7);
const settings = z.object({
  GEMINI_API_KEY: z.string().trim().min(1),
  GEMINI_GENERATION_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  GEMINI_EVALUATION_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  GEMINI_MONTHLY_REQUESTS: z.coerce.number().int().positive().max(1000000).default(100),
  GEMINI_MONTHLY_USD: z.coerce.number().positive().max(100000).default(5),
  GEMINI_INPUT_USD_PER_MILLION: z.coerce.number().positive().max(10000).optional(),
  GEMINI_OUTPUT_USD_PER_MILLION: z.coerce.number().positive().max(10000).optional(),
});
function config() {
  const parsed = settings.safeParse(process.env);
  if (!parsed.success) return null;
  const c = parsed.data;
  const standard = [c.GEMINI_GENERATION_MODEL, c.GEMINI_EVALUATION_MODEL].every(m => m === 'gemini-3.5-flash-lite');
  if (!standard && (!c.GEMINI_INPUT_USD_PER_MILLION || !c.GEMINI_OUTPUT_USD_PER_MILLION)) return null;
  return c;
}

export async function usageSummary() {
  const c = config();
  const period = month();
  if (!c) return { enabled: false };
  const row = await ExamUsage.findById('gemini:' + period).lean();
  return { enabled: true, period, requests: row?.calls ?? 0, limit: c.GEMINI_MONTHLY_REQUESTS,
    estimatedUsd: (row?.microUsd ?? 0) / 1e6, budget: c.GEMINI_MONTHLY_USD,
    inputTokens: row?.inputTokens ?? 0, outputTokens: row?.outputTokens ?? 0, failures: row?.failures ?? 0 };
}

export async function requestExamOutput({ operation, instructions, payload, schema, maxTokens, validate }) {
  const c = config();
  if (!c) throw new HttpError(503, 'EXAM_API_DISABLED', 'Exam assistance is not configured. Manual tools remain available.');
  const model = operation === 'writing_review' ? c.GEMINI_EVALUATION_MODEL : c.GEMINI_GENERATION_MODEL;
  const input = JSON.stringify(payload);
  // Keep the complete Zod checks locally, including constraints outside Gemini's schema subset.
  const format = z.toJSONSchema(schema, { override({ jsonSchema }) {
    delete jsonSchema.minLength;
    delete jsonSchema.maxLength;
  } });
  delete format.$schema;
  const client = new GoogleGenAI({
    apiKey: c.GEMINI_API_KEY, vertexai: false,
    httpOptions: { timeout: 100000, retryOptions: { attempts: 1 } }
  });
  // Conservative input estimate including the schema and framing. No tools or conversation history.
  const bytes = Buffer.byteLength(JSON.stringify({ instructions, input, format }));
  if (bytes > 64000) throw new HttpError(422, 'EXAM_INPUT_LIMIT', 'Content is too long. Use manual review.');
  const cost = (i, o) => Math.ceil(i * (c.GEMINI_INPUT_USD_PER_MILLION ?? 0.30) + o * (c.GEMINI_OUTPUT_USD_PER_MILLION ?? 2.50));
  const reserve = cost(bytes + 4096, maxTokens);
  const period = 'gemini:' + month();
  await ExamUsage.updateOne({ _id: period }, { $setOnInsert: { calls: 0, microUsd: 0 } }, { upsert: true });
  const claimed = await ExamUsage.updateOne({
    _id: period, calls: { $lt: c.GEMINI_MONTHLY_REQUESTS },
    microUsd: { $lte: Math.floor(c.GEMINI_MONTHLY_USD * 1e6) - reserve }
  }, { $inc: { calls: 1, microUsd: reserve } });
  if (!claimed.modifiedCount) throw new HttpError(429, 'EXAM_API_LIMIT', 'Monthly request or estimated spending limit reached.');
  let response;
  try {
    response = await client.models.generateContent({
      model, contents: input,
      config: {
        systemInstruction: instructions, maxOutputTokens: maxTokens,
        responseMimeType: 'application/json', responseJsonSchema: format
      }
    });
    if (response.candidates?.[0]?.finishReason !== 'STOP' || !response.text) throw new Error();
    const output = schema.parse(JSON.parse(response.text));
    if (!validate(output)) throw new HttpError(502, 'EXAM_OUTPUT', 'The suggestion failed academic validation. Please review manually or try again.');
    return { output, model };
  } catch (error) {
    await ExamUsage.updateOne({ _id: period }, { $inc: { failures: 1 } });
    if (error instanceof HttpError) throw error;
    if (error.status === 401 || error.status === 403) throw new HttpError(503, 'EXAM_API_ACCESS', 'Check the server API key and model permissions.');
    if (error.status === 429) throw new HttpError(429, 'EXAM_PROVIDER_LIMIT', 'Provider quota or rate limit reached. Please review manually or try later.');
    throw new HttpError(502, 'EXAM_API_FAILURE', 'No valid response received. Please try later or continue manually.');
  } finally {
    // On ambiguous timeouts retain the full reservation instead of retrying a charge.
    const usage = response?.usageMetadata;
    if (Number.isInteger(usage?.promptTokenCount) && Number.isInteger(usage?.totalTokenCount)) {
      const inputTokens = usage.promptTokenCount;
      const outputTokens = Math.max(usage.totalTokenCount - inputTokens, (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0));
      await ExamUsage.updateOne({ _id: period }, { $inc: { inputTokens, outputTokens, microUsd: cost(inputTokens, outputTokens) - reserve } });
    }
  }
}
