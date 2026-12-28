import mongoose from 'mongoose';

const academicHistorySchema = new mongoose.Schema({
  level: { type: String, enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'], required: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  enrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment', required: true },
  startDate: { type: Date, required: true }, endDate: Date,
  status: { type: String, enum: ['in_progress', 'completed', 'withdrawn'], required: true }
}, { _id: false });

const userSchema = new mongoose.Schema({
  firstName: { type: String, trim: true, required: true, maxlength: 100 },
  lastName: { type: String, trim: true, required: true, maxlength: 100 },
  email: { type: String, lowercase: true, trim: true, required: true, unique: true, index: true },
  phone: { type: String, trim: true, maxlength: 32 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'student', 'teacher'], required: true, index: true },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active', index: true },
  registrationDate: { type: Date, default: Date.now },
  currentLevel: { type: String, enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] },
  currentBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  currentEnrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment' },
  academicHistory: { type: [academicHistorySchema], default: [] },
  mustChangePassword: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0, select: false },
  archivedAt: Date
}, { timestamps: true, versionKey: false, strict: 'throw' });

userSchema.index({ role: 1, status: 1, lastName: 1, firstName: 1 });
export const User = mongoose.model('User', userSchema);
