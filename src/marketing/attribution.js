import { Post } from './models.js'

// Count only successful, same-page requests. Never retain the URL or applicant data.
export function attribution(req, res, next) {
  if (process.env.MARKETING_ATTRIBUTION_ENABLED !== 'true' || req.get('DNT') === '1' || req.get('Sec-GPC') === '1') return next()
  const event =
    req.method === 'GET' && req.path === '/website-content/public'
      ? 'landings'
      : req.method === 'POST' && req.path === '/admission-requests'
        ? 'inquiries'
        : null
  if (!event) return next()
  try {
    const { origin, searchParams: q } = new URL(req.get('referer'))
    const job = q.get('utm_campaign'),
      platform = q.get('utm_source')
    if (
      origin === process.env.MARKETING_ORIGIN &&
      q.get('utm_medium') === 'social' &&
      /^[a-f0-9]{24}$/.test(job) &&
      ['facebook', 'instagram'].includes(platform)
    ) {
      res.once('finish', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return
        void Post.updateOne(
          { 'content.utm': true, jobs: { $elemMatch: { _id: job, platform, state: 'published' } } },
          { $inc: { ['jobs.$.' + event]: 1 } },
          { timestamps: false }
        ).catch(() => {})
      })
    }
  } catch {
    /* Missing or malformed referrers are ignored. */
  }
  next()
}
