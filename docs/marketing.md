# Marketing operations

The dashboard is available at `/admin/marketing-overview` to active administrators. This implementation is in the local workspace. There has been no production deployment, n8n installation, provider authorization or live publication.

## Start locally

Use the project's Node 22 environment, MongoDB, root dependencies and frontend pnpm workspace. Run `npm ci` in the root and `pnpm install --frozen-lockfile` in `frontend` on a fresh checkout. Keep the production URI and social credentials out of local testing. The existing app uses the database name `maboxfrench` on the MongoDB host in `MONGODB_URI`. Use a separate database server for development. Set `WEB_ORIGIN=http://localhost:5173` for this example. Install FFmpeg with ffprobe on PATH or set `FFPROBE_PATH` to the absolute executable. Video inspection fails closed when unavailable.

1. Run `npm start` from the repository root and `pnpm exec vite --host 127.0.0.1 --port 5173` from `frontend`. If Vite cannot bundle native Tailwind dependencies on Windows, run the following in PowerShell inside `frontend`.

   ```powershell
   node --input-type=module -e "globalThis.__dirname=process.cwd();const s=await (await import('vite')).createServer({configLoader:'native',server:{host:'127.0.0.1',port:5173}});await s.listen()"
   ```

2. Sign in using an existing local administrator. Use the project's admin bootstrap instructions only for a new installation. Open [Marketing](http://localhost:5173/admin/marketing-overview).
3. Manual drafts, local graphic generation and private media work independently of Gemini, Docker and Meta. Account authorization requires the configured HTTPS redirect. Scheduling and immediate delivery require the publishing switch and valid destinations. A queued job remains in MongoDB until an authorized worker executes it.

## Operating the dashboard

- **Overview** displays real counts, account connections, activity, service heartbeat and upcoming jobs. A dash means no measurement was available. Alerts are in the dashboard. There are no outgoing notification emails or Telegram messages.
- **Create Post** starts a manual draft. Set the internal title, public text and caption, hashtags, call to action, link and format. The title stays internal. Add and reorder attachments, then select destinations. Overrides are per account. Check the preview before saving. A manual publish or schedule action is the administrator's authorization.
- **AI Studio** can propose a complete draft or individual fields, platform captions or slides. The selected output language is independent of the UI. Apply only the suggestions you want, verify every claim and save. AI assistance is recorded on the server. Review in All Posts, explicitly approve the saved revision, then schedule or publish. An edit or new generation clears authorization. Duplicate posts start as drafts. Never place credentials, identifiable student details or private exam material in prompts. Enter consented success stories and testimonials manually. Keep the evidence of consent outside the post.
- **All Posts** includes search, filters, previews, editing, duplication, review, rejection, cancellation, destination status, retries and archival. The editor can restore previous copy from retained revisions or generated suggestions. Published records can be archived. No operation deletes content from an external platform.
- **Content Calendar** offers month, week, day and list views. The create button opens a draft. Click an event to see its post and scheduling controls. Enter one local time per account in the configured IANA zone. Ambiguous or nonexistent times around daylight-saving changes are rejected. Times are stored in UTC. Cancel before changing a scheduled draft. A job already claimed for publication cannot be canceled.
- **Media Library** supports PNG, JPEG and H.264 MP4, with AAC for audio tracks. Uploads use the existing private file volume and are limited to 100 MiB and 20 megapixels. Images are decoded and checked against their headers. Video is inspected with ffprobe. A linked asset cannot be deleted while referenced by current post content or a saved template. Deletion hides unused files. The monitor removes up to 50 unreferenced files per run after 30 days. Historical drafts may then require replacement files.
- **Templates** includes 14 starter designs. Duplicate a preset or create a custom design. Configure approved fonts, colors, layout, logo, background and sizes. Place `{headline}` and `{body}` in their respective placeholders. Save a previewed design, choose it in the post editor, and generate one image or a slide set. Graphics use the existing logo, local canvas fonts, server-side text fitting and contrast checks. The browser never submits executable template code. When text cannot fit, shorten it. Review images, including line breaks and brand assets, before posting.
- **Social Accounts** uses the [Meta onboarding guide](marketing-meta.md). The supported subset is Facebook Page text, HTTPS links, photos, multiple photos and permission-gated video, plus Instagram professional JPEG images, image carousels and vertical Reels. A Facebook multi-photo post is not an advertising carousel. Instagram requires media. Mixed-media carousels, Stories publishing, personal accounts, LinkedIn, X, Threads, TikTok and YouTube are unavailable. The server applies conservative limits, including two to ten carousel images, images up to 8 MiB and 320–1440 pixels wide, and 3–90 second MP4 videos. Instagram images must have a width-to-height ratio from 0.8 through 1.91. A vertical graphic is a design asset, not a video Reel. Meta can apply more restrictions.
- **Analytics** summarizes confirmed destinations, period counts, reactions, engagement and category/post rankings. n8n requests supported metrics for the latest 30 published posts per enabled account per sync. Facebook reactions, comments and shares and Instagram likes, comments, reach, saves and views depend on granted access. Follower growth, private platform clicks and unsupported impression metrics are not inferred. Missing data differs from zero. Authorizing insights does not guarantee all metrics will be available.
- **Settings** provides brand and publication defaults, destination defaults, time zone, AI request limits, notifications, analytics and retry limits. Server secrets are never edited in the browser.

## Server setup

Use the existing [deployment process](../deploy/README.md). Provision a staging environment first. Keep live publication disabled while validating the application and infrastructure. Do not put a full production environment into a frontend build.

1. Back up the database, private file volume, protected environment and Nginx configuration. Check free disk, CPU, permissions, fonts and `ffprobe -version`. Ensure the release includes the original logo at `frontend/public/assets/mabox/5577fc69cd033790.svg`.
2. Install the release dependencies with `npm ci --omit=dev`. Build the frontend using the existing CI workflow. Use the example variable names in [the environment example](../.env.example) and set values only in the protected backend environment. MongoDB indexes are explicit in production. From a release directory with its environment linked, run the following before enabling the module.

   ```bash
   cd /var/www/maboxfrench/current
   sudo -u mabox node scripts/marketing-indexes.js
   sudo nginx -t
   ```

   The migration creates missing indexes only. Inspect the installed site config for the worker timeout, media size, callback and delivery access-log exclusions. Preserve existing TLS settings, CSP, proxy headers and public routes. Apply equivalent access-log redaction at any upstream proxy. Never log the delivery URL, OAuth code, authorization headers or worker signatures.

3. Use [Meta setup](marketing-meta.md) to create the protected keys and configure authorization. Leave `MARKETING_PUBLISH_ENABLED=false`. A new installation also starts with AI generation, attribution and analytics disabled. After a server environment change reload the existing API in an agreed maintenance window.

   ```bash
   cd /var/www/maboxfrench/current
   sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 startOrReload /var/www/maboxfrench/current/ecosystem.config.cjs --env production --update-env
   curl -fsS https://maboxfrench.in/health/ready
   ```

4. Verify an unauthenticated GET to `/api/v1/admin/marketing` and an unsigned POST to `/api/v1/marketing/worker` both return 401. Confirm an administrator can save a draft, inspect it and cancel a test schedule in isolated staging with mocked accounts. Never seed mock accounts into production.
5. Follow [private n8n operations](../deploy/marketing/README.md) for Docker, credentials, workflow import, verification and restore. The VPS is Ubuntu in LXC. Docker was absent. Confirm nested container support, firewall management, resource isolation and bandwidth with the provider before installing. If unavailable, use a suitable private host. Do not expose the editor publicly. No public DNS changes are required for the loopback design.
6. After administrator authorization and provider review, inspect every pending or overdue job, verify account ownership and verify worker heartbeat. Enable actual posting only with explicit permission by setting `MARKETING_PUBLISH_ENABLED=true` and reloading the API. This can release overdue work immediately. The switch blocks new execution but cannot recall a request that has already reached Meta.

### Gemini

The adapter uses the existing @google/genai dependency and server-only `GEMINI_API_KEY`. The same key may already be used by exam services. Do not replace it without checking that dependency. Verify project billing, model availability and quotas in [Google AI Studio](https://aistudio.google.com/) before opting in. No paid model or plan is required by the code. Do not enable paid usage without owner approval. Set `MARKETING_AI_ENABLED=true` only on the server, reload, then choose a verified model and a small nonzero daily request limit in Marketing Settings. The suggested model is configurable and may not be available in every project. The global daily UTC counter includes retries. It does not enforce a monetary cap or the separate exam quota. Review the provider's data terms. No raw student record or exam database data is queried. The adapter includes visible pricing, marketing copy and instructions, so administrators must remove private material. Generated facts require human review.

### Optional attribution

For Mabox HTTPS links, enable UTM tagging in the editor. The delivery identifier replaces the preview campaign placeholder. To count successful tagged landing content requests and admission submissions set `MARKETING_ATTRIBUTION_ENABLED=true` only after the institute has reviewed its privacy disclosure. Same-origin referrer parameters must still be present. No browser identifiers, cookies, applicant fields or IP addresses are added to the attribution record. The counters ignore DNT and GPC opt-outs by skipping those requests. Counts indicate tagged requests, not unique people or verified enrollments. Refreshes, referrer suppression and navigation affect coverage.

## Storage and API map

All human actions require administrator authentication under `/api/v1/admin/marketing`. Responses use the existing API envelope except for binary previews and media.

| Method and suffix | Responsibility |
| --- | --- |
| GET / | Dashboard state, accounts without credentials, settings, assets, posts and recent AI history. Add edit query for revision history |
| POST /posts and PATCH /posts/:id | Create a draft and update with optimistic version checks |
| POST /posts/:id/generate | Generate a field or complete suggestion, validate structure, mark AI assistance |
| POST /posts/:id/action | Review, approve, reject, draft, publish, schedule, reschedule, cancel, retry, verify uncertain remote ID, duplicate, archive or delete |
| POST /settings | Validate and store defaults |
| POST /media, GET/PATCH/DELETE /media/:id | Upload, preview, rename, organize or retire private assets |
| POST /graphics | Generate a binary preview or persist a selected rendering |
| POST /templates, DELETE /templates/:id | Create, update, duplicate or delete a design |
| POST /connect and /callback, POST /accounts/:id | Admin-bound OAuth state, authorization code exchange, enable, disable, test or remove access |

The signed `POST /api/v1/marketing/worker` accepts fixed worker actions. Only the backend creates publication records. The workflow receives eligible IDs, checks approval and asks the backend to execute. A worker cannot supply arbitrary post text, credentials or external URLs. The read-only `GET /api/v1/marketing/delivery/:key` serves one approved asset through an unguessable 30-minute capability so Meta can fetch it. Anyone who obtains this temporary URL can read that file until expiry. All media management and ordinary previews require an admin. Delivery grants and worker replay records use TTL indexes and expiry checks.

| Model | Data |
| --- | --- |
| MarketingPost | Owner, current content, ten historical revisions, decisions, AI flag, authorization and embedded jobs by destination |
| SocialAccount | External ID, platform, status, expiration and encrypted credential |
| MarketingMedia and GraphicTemplate | Private storage references, dimensions, ownership, generated or uploaded source, reusable designs |
| AIGeneration and MarketingQuota | Validated suggestions and errors retained for 90 days, plus usage counters |
| MarketingSettings | Defaults and worker heartbeat |
| PublicationAttempt | Unique execution ID, account, result and external reference |
| MarketingAnalytics | Supported metric snapshots |
| MarketingNonce and MarketingDelivery | Expiring state, replay prevention and temporary media grants |
| Existing AuditLog | Administrator action attempts with request ID, without form data or tokens |

### Recovery and limits

Publishing uses optimistic document versions for the exclusive claim and persists the attempt before the external request. The dashboard queues immediate and scheduled work. n8n polls every 15 seconds. Only rate-limit responses cause bounded automatic exponential retries. After a timeout, ambiguous transport result or an hour-old interrupted claim, inspect the external account. If a confirmed remote ID was durably recorded, recovery restores it. Otherwise the job stays uncertain. Confirm the exact post and enter its ID for account ownership verification. Do not duplicate or retry an ambiguous request. If absence is conclusively verified, a new draft requires an explicit administrator decision. An authenticated remote ID verifies ownership, not textual identity. Never assume exactly-once transport across providers.

Use the existing MongoDB backup and a matching snapshot of the private upload directory. Back up the API key material, token encryption key and n8n encryption key separately in protected storage. Application files alone do not contain the media or secrets. To recover, disable execution, restore MongoDB and files to an isolated host, restore the same protected keys, create indexes, test permissions, reconcile pending and uncertain jobs, and restore exactly one scheduler. Follow the n8n guide for its encrypted volume. Never bring a restored staging copy online with live credentials or enabled workflows. Roll back the application using the existing release procedure while workers are stopped.

The state endpoint supplies lists for a single institute. It has not been load-tested at large volumes. Review storage growth, provider rate limits, API latency, failed jobs and memory before increasing throughput. No hosting, API or paid services were purchased. Potential costs include storage, egress, a separate automation host and optional provider usage.

## Verification

Run `npm test` for the standard suite. For the marketing integrations set `TEST_MONGO_URI` to a **disposable local test server** and run `npm test -- test/marketing.test.js test/marketing-media.test.js test/marketing-worker.test.js`. Tests create and remove their own uniquely named databases. Run `node --test deploy/marketing/verify.mjs` for offline signing and workflow contract checks. Run the frontend typecheck and production build, then set `CHROME_BIN` to Chrome or Edge and run `node scripts/marketing-smoke.js` against the built frontend. Browser fixture responses never authorize real actions.

The tests use actual local MongoDB, canvas and API middleware with simulated external services. They do not verify the Meta application, Gemini project, provider permissions, video publication, live analytics, n8n runtime or production installation. No real post is required for these tests.

## Implementation inventory and local results

| Area | Files |
| --- | --- |
| Application integration | Modified src/app.js, frontend/src/Dashboard.tsx, frontend/src/Home.tsx, frontend/src/api.ts and frontend/src/localization.ts |
| Backend | Added src/marketing/models.js, router.js, media.js, ai.js, meta.js, worker.js and attribution.js |
| Dashboard | Added frontend/src/marketing/Marketing.tsx, navigation.ts, types.ts, time.ts, Publications.tsx, Editor.tsx, Assets.tsx and Analytics.tsx |
| Deployment | Updated .env.example and deploy/nginx/maboxfrench.conf. Added scripts/marketing-indexes.js and deploy/marketing/compose.yaml, workflows.json, import.sh, verify.mjs, .gitattributes and README.md |
| Documentation | Updated README.md. Added docs/marketing.md and docs/marketing-meta.md |
| Tests | Added scripts/marketing-smoke.js and test/marketing.test.js, test/marketing-worker.test.js and test/marketing-media.test.js |

Local verification on January 2, 2027 included 90 passing standard tests with 22 conditional skips. A separate Mongo-enabled run passed all 23 marketing tests, including the tests skipped by the default environment. The two runs overlap. Five offline workflow checks passed. TypeScript and Vite production compilation passed. Edge loaded all ten sections at 480, 800 and 1440 requested pixels using fixture responses. The frontend checks included French light and English dark themes. An unsigned request to the restarted local API was rejected. Live provider requests and external publication were excluded. Video uploads still need a real ffprobe and MP4 integration check on staging.
