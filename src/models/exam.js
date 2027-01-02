import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const programValues = ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'];
const subjectValues = ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'];
const optionSchema = new Schema({ optionId: { type: String, required: true, maxlength: 32 }, text: { type: String, required: true, maxlength: 4000 } }, { _id: false, strict: 'throw' });
const questionSchema = new Schema({
  questionNumber: { type: Number, required: true, min: 1 },
  prompt: { type: String, required: true, maxlength: 10_000 },
  type: { type: String, enum: ['single_choice', 'multiple_choice', 'short_text', 'long_text'], required: true },
  options: { type: [optionSchema], default: [] },
  correctAnswer: { type: Schema.Types.Mixed },
  points: { type: Number, min: 0, default: 1 },
  resourceKey: String,
  audioResourceId: { type: Schema.Types.ObjectId }
}, { _id: true, strict: 'throw' });
const audioResourceSchema = new Schema({
  type: { type: String, enum: ['audio'], default: 'audio', required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  source: { type: String, enum: ['upload', 'external_url'], required: true },
  url: { type: String, maxlength: 2048 },
  storageKey: { type: String },
  originalFilename: { type: String, maxlength: 255 },
  mimeType: { type: String, required: true, maxlength: 100 },
  fileSize: { type: Number, min: 1 },
  durationSeconds: { type: Number, min: 1 },
  license: { type: String, maxlength: 100 },
  attribution: { type: String, maxlength: 1000 },
  sourcePage: { type: String, maxlength: 2048 },
  order: { type: Number, min: 0, default: 0 }
}, { _id: true, timestamps: true, strict: 'throw' });
const exerciseSchema = new Schema({
  exerciseNumber: { type: Number, required: true, min: 1 },
  name: { type: String, maxlength: 200 }, title: { type: String, maxlength: 200 },
  contentHeading: { type: String, maxlength: 300 }, content: { type: String, maxlength: 50_000 },
  adminReference: { type: String, maxlength: 50_000 },
  instructions: { type: String, maxlength: 10_000 }, durationMinutes: { type: Number, min: 1 },
  questions: { type: [questionSchema], default: [] }, resourceKeys: { type: [String], default: [] }
}, { _id: true, strict: 'throw' });

const templateSchema = new Schema({
  program: { type: String, enum: programValues, required: true, index: true },
  version: { type: Number, required: true, min: 1 },
  tests: [{ testNumber: { type: Number, enum: [1, 2], required: true }, maximumScore: { type: Number, default: 100 }, durationMinutes: { type: Number, min: 1 }, subjects: [{ code: { type: String, enum: subjectValues, required: true }, name: { type: String, required: true }, maximumScore: { type: Number, default: 25 }, gradingType: { type: String, enum: ['automatic', 'manual', 'automatic_or_manual'], required: true }, durationMinutes: { type: Number, min: 1 } }] }],
  status: { type: String, enum: ['draft', 'active', 'archived'], default: 'draft', index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  supersedes: { type: Schema.Types.ObjectId, ref: 'TestTemplate' }
}, { timestamps: true, versionKey: false, strict: 'throw' });
templateSchema.index({ program: 1, version: 1 }, { unique: true });

const paperSchema = new Schema({
  program: { type: String, enum: programValues, required: true, index: true },
  testNumber: { type: Number, enum: [1, 2], required: true },
  subject: { type: String, enum: subjectValues, required: true, index: true },
  title: { type: String, required: true, maxlength: 300 },
  instructions: { type: String, maxlength: 10_000 },
  durationMinutes: { type: Number, required: true, min: 1 },
  resources: { type: [audioResourceSchema], default: [] },
  exercises: { type: [exerciseSchema], default: [] },
  version: { type: Number, default: 1, min: 1 },
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true, versionKey: false, strict: 'throw' });
paperSchema.pre('validate', function () {
  if (['CE', 'CO'].includes(this.subject)) {
    for (const exercise of this.exercises) for (const question of exercise.questions) question.points = 1;
  }
});
paperSchema.index({ program: 1, testNumber: 1, subject: 1, version: 1 });

const sessionSchema = new Schema({
  name: { type: String, required: true, maxlength: 200 },
  program: { type: String, enum: programValues, required: true, index: true },
  testNumber: { type: Number, enum: [1, 2], required: true },
  template: { type: Schema.Types.ObjectId, ref: 'TestTemplate', required: true },
  papers: [{ type: Schema.Types.ObjectId, ref: 'QuestionPaper', required: true }],
  students: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
  timezone: { type: String, required: true },
  accessOpensAt: Date, accessClosesAt: Date,
  totalDurationMinutes: { type: Number, min: 1 },
  breakMinutes: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ['draft', 'scheduled', 'in_progress', 'active', 'completed', 'cancelled'], default: 'draft', index: true },
  oralExam: { meetingLink: String, scheduledAt: Date, tasks: [{ instructions: String, durationMinutes: { type: Number, min: 1 } }], totalDurationMinutes: { type: Number, min: 1 } },
  configurationSnapshot: Schema.Types.Mixed,
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true, versionKey: false, strict: 'throw' });
sessionSchema.index({ status: 1, accessOpensAt: 1 });

const accessCodeSchema = new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  examSession: { type: Schema.Types.ObjectId, ref: 'ExamSession', required: true },
  codeHash: { type: String, required: true },
  encryptedCode: { type: String, required: true, select: false },
  status: { type: String, enum: ['active', 'used', 'revoked'], default: 'active', index: true },
  generatedAt: { type: Date, required: true }, usedAt: Date
}, { timestamps: true, versionKey: false, strict: 'throw' });
accessCodeSchema.index({ student: 1, examSession: 1 }, { unique: true });

const subjectAttemptSchema = new Schema({
  code: { type: String, enum: subjectValues, required: true },
  paper: { type: Schema.Types.ObjectId, ref: 'QuestionPaper' },
  status: { type: String, enum: ['not_started', 'in_progress', 'submitted', 'expired', 'incomplete', 'pending_review', 'graded'], default: 'not_started' },
  startedAt: Date, expiresAt: Date, submittedAt: Date,
  submissionType: { type: String, enum: ['student', 'deadline'] },
  answers: [{ questionId: { type: Schema.Types.ObjectId, required: true }, response: Schema.Types.Mixed, isCorrect: Boolean, savedAt: { type: Date, default: Date.now } }],
  score: Number, gradingType: { type: String, enum: ['automatic', 'manual'] }, feedback: { type: String, maxlength: 4000 }
}, { _id: false, strict: 'throw' });

const attemptSchema = new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  examSession: { type: Schema.Types.ObjectId, ref: 'ExamSession', required: true, index: true },
  testNumber: { type: Number, enum: [1, 2], required: true },
  accessCode: { type: Schema.Types.ObjectId, ref: 'ExamAccessCode', required: true },
  status: { type: String, enum: ['not_started', 'in_progress', 'submitted', 'expired', 'incomplete', 'pending_review', 'graded'], default: 'not_started', index: true },
  startedAt: Date, expiresAt: Date, submittedAt: Date,
  subjects: { type: [subjectAttemptSchema], default: [] },
  templateSnapshot: Schema.Types.Mixed,
  paperSnapshots: [Schema.Types.Mixed]
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
attemptSchema.index({ examSession: 1, student: 1 }, { unique: true });

const resultSchema = new Schema({
  requiresConfirmation: Boolean,
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  examSession: { type: Schema.Types.ObjectId, ref: 'ExamSession', required: true },
  program: { type: String, enum: programValues, required: true, index: true },
  template: { type: Schema.Types.ObjectId, ref: 'TestTemplate', required: true },
  testNumber: { type: Number, enum: [1, 2], required: true },
  subjects: [{ code: { type: String, enum: subjectValues, required: true }, maximumScore: { type: Number, default: 25 }, score: Number, feedback: { type: String, maxlength: 4000 }, gradingType: { type: String, enum: ['automatic', 'manual'], required: true }, status: { type: String, enum: ['awaiting_release', 'awaiting_grading', 'confirmed', 'released'] }, confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' }, confirmedAt: Date }],
  totalScore: Number, maximumScore: { type: Number, default: 100 }, status: { type: String, enum: ['pending', 'awaiting_confirmation', 'confirmed', 'published'], default: 'pending', index: true },
  releaseAt: Date, publishedAt: Date, confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' }, confirmedAt: Date
}, { timestamps: true, versionKey: false, strict: 'throw' });
resultSchema.index({ student: 1, examSession: 1 }, { unique: true });

export const TestTemplate = model('TestTemplate', templateSchema, 'test_templates');
export const QuestionPaper = model('QuestionPaper', paperSchema, 'question_papers');
export const ExamSession = model('ExamSession', sessionSchema, 'exam_sessions');
export const ExamAccessCode = model('ExamAccessCode', accessCodeSchema, 'exam_access_codes');
export const ExamAttempt = model('ExamAttempt', attemptSchema, 'exam_attempts');
export const ExamResult = model('ExamResult', resultSchema, 'exam_results');
