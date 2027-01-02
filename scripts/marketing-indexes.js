import mongoose from 'mongoose'
import { connectDatabase, closeDatabase } from '../src/config/database.js'
import '../src/marketing/models.js'
import '../src/marketing/media.js'
import '../src/marketing/meta.js'

// Explicit add-only migration. Never sync or drop existing indexes.
try {
  await connectDatabase()
  for (const name of [
    'MarketingSettings',
    'MarketingPost',
    'SocialAccount',
    'AIGeneration',
    'PublicationAttempt',
    'MarketingAnalytics',
    'MarketingNonce',
    'MarketingQuota',
    'MarketingMedia',
    'GraphicTemplate',
    'MarketingDelivery',
  ]) {
    await mongoose.model(name).createIndexes()
    console.info('Verified', name)
  }
} finally {
  await closeDatabase()
}
