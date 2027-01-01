# Teaching Resources · Implementation and release report

## Workflow

Open Learning → Teaching Resources at /admin/teaching. Create a lesson with one PDF, choose a level and enter or select a category. Add up to 15 audio or video attachments. Order them with the arrows. Select teachers or explicitly opt in to all teachers. No selection gives no teacher access. Save to create a draft. The list polls during processing. Publish when every file is ready. Use Edit for replacement, removal, original downloads or assignments. Apply access only discards unrelated edits. Replacing a file returns the lesson to draft. Existing downloadable student materials remain separate.

Teachers use /teacher/teaching to search, filter and view published assignments. The viewer keeps the page when switching tracks. It supports page entry with Enter, arrow and Page Up/Down keys, zoom, fit, fullscreen, privacy mode and custom playback. The interface uses the existing theme, English/French localization, responsive dashboard and infinity loader. The player loads only when selected. Activity supports user, resource, UTC date and event filters. Plus and minus indicate assignment changes. ∀ denotes all teachers. Session durations are elapsed seconds at each recorded event, including heartbeats. The last heartbeat approximates duration after an abrupt close.

## Implementation inventory

- src/models/teaching.js defines TeachingResource, TeachingSession and TeachingEvent. Embedded file metadata includes ordering by array position, media descriptions, sizes, hashes, generated asset keys, status and duration or page count. MongoDB leases coordinate conversion and cleanup. The worker creates publication, assignment, work queue, event and expiry indexes. No existing lesson migration or Redis service is required.
- src/routes/teaching.js and src/app.js implement the authenticated API. src/services/auth-service.js maintains a login ID across refresh token rotation. src/middleware/authenticate.js supplies the login and display identity from verified claims and the active user.
- src/jobs/render-pdf.js, src/jobs/teaching.js and src/teaching-worker.js handle conversion, retry, orphan collection and cleanup. package.json and package-lock.json include pdfjs-dist and @napi-rs/canvas. ecosystem.config.cjs adds a separate PM2 worker. deploy/nginx/maboxfrench.conf includes the upload exception and framing restrictions.
- frontend/src/Dashboard.tsx, frontend/src/localization.ts and frontend/src/api.ts provide navigation, translations and authenticated binary responses. frontend/src/dashboard/Teaching.tsx and TeachingViewer.tsx implement the library, editor, activity and viewer. frontend/package.json and pnpm-lock.yaml add hls.js.
- test/teaching.test.js and scripts/test-teaching-ui.js cover API and browser flows.

## API

All paths below are relative to /api/v1/teaching. Every request requires the existing access token. A view identifier alone conveys no authority.

| Method | Path | Purpose |
|---|---|---|
| GET | / | Scoped listing with q, level, category, kind, sort and page |
| GET | /teachers, /activity | Admin selection and audit filters |
| POST | /upload, /:id/upload | Admin multipart create or update with metadata and fileN fields |
| PATCH | /:id | Admin publish, unpublish, retry or access, with revision |
| DELETE | /:id | Admin removal and queued file cleanup |
| GET | /:id/original/:index | Admin original download of ready file |
| POST | /:id/view | Open one current session per account |
| POST | /:id/view/:token/pulse | Renew an active session |
| DELETE | /:id/view/:token | Close the view |
| GET | /:id/view/:token/page/:page | Watermarked JPEG |
| GET | /:id/view/:token/stream/:index/:part | Protected HLS manifests and TS segments |

## Protection and operational limits

Private storage uses FILE_STORAGE_DIR/teaching/<random UUID>/original and output/. No public file mapping or permanent links. Restrict the service account and use encrypted storage and encrypted backups. The application does not itself encrypt these files at rest. Keep storage outside served directories and never symlink it into a public tree. Deleted lessons disappear immediately from queries. A worker removes unreferenced files, with a daily age threshold for abandoned uploads. Backups need a separate retention policy.

The API checks role, active login, current account, publication, assignment and resource revision. Every page, playlist and segment additionally requires the same login and a live session. A new view replaces the previous one. Heartbeats run every 45 seconds while visible. Idle expiration is two minutes. Revocation blocks future requests. Already buffered content and screenshots cannot be recalled. Activity expires after 90 days. Unauthenticated requests are rejected by the shared authentication layer before user-level auditing. Twenty distinct full pages within 30 seconds triggers a rapid-navigation event, not a finding of misuse. Per-user limits are 65 page requests and 90 media requests per minute, alongside the shared IP limit. Counters are process-local on the single API instance.

The worker renders pages at 3,200 pixels on the long edge and embeds one translucent brand icon at the bottom left before JPEG encoding. Video uses one removable overlay in the same corner. The icon does not identify individual viewers. Run node scripts/refresh-teaching-pages.js --force before activating the new viewer on installations with older page files. HLS uses authenticated transport over HTTPS in production. It is not DRM. A determined viewer can capture pages or reconstruct delivered media. Browser print hiding, context menu and shortcut restrictions and tab hiding are deterrents. Screen recording and external cameras cannot be prevented. Consider forensic encoding and licensed Widevine, FairPlay or PlayReady delivery if stronger video protection warrants a separate license service and device testing. Managed native applications may provide additional platform-specific capture controls.

## Deployment checklist

The read-only VPS check found Ubuntu 24.04, Node 22.24, 2 CPUs, 6 GiB RAM, about 57 GB available storage, and a live 60 MB Nginx limit. FFmpeg, FFprobe and Bubblewrap were absent from PATH. No server changes were made.

1. Install FFmpeg with FFprobe, libx264 and AAC, Bubblewrap, util-linux, coreutils and a font package such as fonts-dejavu-core. Use Node 22.13 or later in the 22 series or a supported Node 24 release. Run npm ci --omit=dev on Linux to obtain matching native canvas binaries. Use the existing pnpm frozen lockfile workflow for the frontend.
2. Keep NODE_ENV=production for both API and worker. Use existing MONGODB_URI, FILE_STORAGE_DIR, WEB_ORIGIN, JWT and application settings. No new API keys. Ensure TLS, correct proxy headers, private disk encryption, restricted log access and backups. Exclude viewing paths from proxy analytics and caching. Merge the teaching upload location and framing headers into the active TLS Nginx site. Existing deployment scripts preserve an existing site file. Check nginx -t before reloading.
3. Run the worker under the existing service identity with npm run teaching or the included PM2 configuration. Verify Bubblewrap namespaces work as that user under the VPS container and AppArmor rules. Conversion fails closed in production. Keep the sandbox enabled. If the host disallows namespaces, provision an isolated worker host with private storage access. Set host-level CPU, memory and storage quotas for conversion. Development runs child processes directly and should only handle trusted test documents.
4. Verify a sample PDF, audio and video can complete conversion in staging. Test publish, playback, revoke, deletion, teacher network traffic and backups. Confirm monitoring and capacity before inviting teachers. A single lower-priority worker is the default. Conversion has a ten-minute timeout per command, which may reject long, complex inputs on this host. Allow up to roughly 2.3 GB of processed storage per 90-minute video at the configured bitrates, plus the original. Each high rendition can use about 2.8 Mbps. Measure concurrency before scaling.
5. Limits are 50 MiB or 150 pages per PDF, 256 MiB of selected uploads per save, 90 minutes per media file and a 400 MiB rendered PDF output budget. Supported formats are PDF, MP3, WAV, M4A, OGG, MP4 and WebM. Video above 360 pixels high generates 360p and 720p streams. Playback requires a compatible Media Source Extensions browser. Native HLS URLs are deliberately unavailable.

## Verification

Local Windows tests passed with a temporary MongoDB database, real generated PDF, silent WAV and solid-color MP4. The full Vitest run passed 85 tests in 20 files. TypeScript and the production build passed. Vite reported a large lazily imported HLS chunk of about 580 kB before compression. Chrome tested admin creation form and activity, teacher visibility, page changes, zoom icons, fit width, print hiding, privacy, actual audio/video playback, quality selector, page continuity, 375 px layout, requests for originals and revocation. Backend tests include direct requests, role isolation, CORS, expired views, rate limits, invalid content, replacement, retry, revocation, suspension and cleanup.

To repeat, set TEST_MONGO_URI to a disposable local MongoDB server and TEST_TEACHING_MEDIA to a directory containing test.wav and test.mp4. Use FFmpeg to generate two seconds of silence and four seconds of 854×480 blue frames. Run npm test, build frontend/dist and run node scripts/test-teaching-ui.js from the project root. Set CHROME_BIN if Chrome is outside the standard Windows installation. Without TEST_MONGO_URI database cases are skipped. The browser harness supplies synthetic login responses and uses the real teaching API.

Outstanding verification includes the production Linux sandbox, disk encryption, concurrent load, long live sessions, fullscreen across devices and Safari/Firefox playback. No commercial DRM or universal capture blocking is included.
