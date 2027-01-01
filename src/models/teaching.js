import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const oid = Schema.Types.ObjectId;
const file = new Schema(
  {
    key: String,
    kind: String,
    title: String,
    description: String,
    name: String,
    size: Number,
    checksum: String,
    format: String,
    pages: Number,
    duration: Number,
    status: String,
    uploadedAt: Date,
  },
  { _id: false },
);
const resource = new Schema(
  {
    title: String,
    description: String,
    level: String,
    category: String,
    published: Boolean,
    everyone: Boolean,
    teachers: [oid],
    files: [file],
    createdBy: oid,
    updatedBy: oid,
    revision: Number,
    processingUntil: Date,
    lease: String,
    retired: [String],
    deleted: Boolean,
  },
  { timestamps: true, optimisticConcurrency: true },
);
resource.index({ published: 1, teachers: 1, updatedAt: -1 });
resource.index({ published: 1, everyone: 1, updatedAt: -1 });
resource.index({ 'files.status': 1, processingUntil: 1 });
export const Lesson = model('TeachingResource', resource);
const view = new Schema({
  login: String,
  user: { type: oid, unique: true },
  resource: oid,
  revision: Number,
  token: String,
  started: Date,
  expires: Date,
  last: Date,
});
view.index({ expires: 1 }, { expireAfterSeconds: 0 });
export const View = model('TeachingSession', view);
const event = new Schema({
  user: oid,
  name: String,
  resource: oid,
  title: String,
  changes: String,
  action: String,
  session: String,
  at: { type: Date, default: Date.now },
  seconds: Number,
  allowed: Boolean,
});
event.index({ at: 1 }, { expireAfterSeconds: 90 * 86400 });
event.index({ resource: 1, at: -1 });
event.index({ user: 1, at: -1 });
export const Activity = model('TeachingEvent', event);
