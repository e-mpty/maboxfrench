import mongoose from 'mongoose';

const websiteContentSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'main' },
  sections: { type: mongoose.Schema.Types.Mixed, default: () => ({}) }
}, { timestamps: true, versionKey: false, strict: 'throw' });

export const WebsiteContent = mongoose.model('WebsiteContent', websiteContentSchema, 'website_content');

export const studentTestimonialLimit = 3;
const testimonialSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  content: { type: String, required: true, trim: true, maxlength: 4000 },
  status: { type: String, enum: ['pending', 'approved'], default: 'pending', required: true },
  studentSlot: { type: Number, min: 1, max: studentTestimonialLimit },
  approvedAt: Date
}, { timestamps: true, versionKey: false, strict: 'throw' });
testimonialSchema.index({ status: 1, createdAt: -1 });
testimonialSchema.index({ author: 1, studentSlot: 1 }, {
  unique: true, partialFilterExpression: { studentSlot: { $exists: true } }
});
export const Testimonial = mongoose.model('Testimonial', testimonialSchema, 'testimonials');
