import mongoose from 'mongoose';

const websiteContentSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'main' },
  sections: { type: mongoose.Schema.Types.Mixed, default: () => ({}) }
}, { timestamps: true, versionKey: false, strict: 'throw' });

export const WebsiteContent = mongoose.model('WebsiteContent', websiteContentSchema, 'website_content');
