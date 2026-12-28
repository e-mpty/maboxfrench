import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const syllabusSchema = new Schema({
  level: { type: String, enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'], required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, maxlength: 10_000 },
  modules: [{ title: { type: String, required: true, maxlength: 200 }, description: { type: String, maxlength: 4000 }, order: { type: Number, min: 0, required: true } }],
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
  publishedAt: Date, createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true, versionKey: false, strict: 'throw' });
syllabusSchema.index({ level: 1, status: 1, updatedAt: -1 });

const resourceSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, maxlength: 4000 },
  type: { type: String, enum: ['document', 'practical', 'audio', 'video', 'other'], required: true },
  levels: [{ type: String, enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }],
  visibility: { type: String, enum: ['students', 'teachers', 'students_and_teachers'], default: 'students_and_teachers' },
  file: { storageKey: { type: String, required: true }, originalName: { type: String, required: true }, contentType: { type: String, required: true }, size: { type: Number, required: true, min: 1 }, checksumSha256: { type: String, required: true } },
  status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true, versionKey: false, strict: 'throw' });
resourceSchema.index({ status: 1, levels: 1, type: 1 });

export const Syllabus = model('Syllabus', syllabusSchema, 'syllabus');
export const Resource = model('Resource', resourceSchema, 'resources');
