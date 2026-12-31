import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const level = ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'];
const batchSchema = new Schema({
  description: { type: String, trim: true, maxlength: 2000 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  level: { type: String, enum: level, required: true },
  timezone: { type: String, required: true },
  startDate: { type: Date, required: true }, endDate: { type: Date, required: true },
  teacher: { type: Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['planned', 'active', 'completed', 'archived'], default: 'planned', index: true },
  archivedAt: Date
}, { timestamps: true, versionKey: false, strict: 'throw' });
batchSchema.index({ level: 1, status: 1, startDate: 1 });

const enrollmentSchema = new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  batch: { type: Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
  level: { type: String, enum: level, required: true },
  startDate: { type: Date, required: true }, endDate: Date,
  status: { type: String, enum: ['active', 'completed', 'withdrawn'], default: 'active', index: true }
}, { timestamps: true, versionKey: false, strict: 'throw' });
enrollmentSchema.index({ student: 1, status: 1 });

const paymentBillSchema = new Schema({
  storageKey: { type: String, required: true }, originalName: { type: String, required: true, maxlength: 255 },
  contentType: { type: String, enum: ['application/pdf'], default: 'application/pdf', required: true },
  size: { type: Number, required: true, min: 1 }, checksumSha256: { type: String, required: true }, uploadedAt: { type: Date, required: true }
}, { _id: false, strict: 'throw' });
const financialRecordSchema = new Schema({
  amount: { type: Number, required: true, min: 0.01 }, currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  date: { type: Date, required: true, index: true }, description: { type: String, required: true, trim: true, maxlength: 2000 },
  type: { type: String, enum: ['revenue', 'expense'], required: true, index: true },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  student: { type: Schema.Types.ObjectId, ref: 'User', index: true }, bill: { type: paymentBillSchema },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true, versionKey: false, strict: 'throw' });
financialRecordSchema.index({ type: 1, date: -1, currency: 1 });
financialRecordSchema.index({ student: 1, date: -1 });

const admissionSchema = new Schema({
  firstName: { type: String, trim: true, required: true, maxlength: 100 },
  lastName: { type: String, trim: true, required: true, maxlength: 100 },
  email: { type: String, lowercase: true, trim: true, required: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 32 },
  requestedLevel: { type: String, enum: level, required: true },
  message: { type: String, maxlength: 4000 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending', index: true },
  adminNotes: { type: String, maxlength: 4000 }, reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' }, reviewedAt: Date,
  createdStudent: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, versionKey: false, strict: 'throw' });
admissionSchema.index({ status: 1, createdAt: -1 });

export const Batch = model('Batch', batchSchema, 'batches');
export const Enrollment = model('Enrollment', enrollmentSchema, 'enrollments');
export const FinancialRecord = model('FinancialRecord', financialRecordSchema, 'financial_records');
export const AdmissionRequest = model('AdmissionRequest', admissionSchema, 'admission_requests');
