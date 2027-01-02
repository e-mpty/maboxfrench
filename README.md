# Mabox French

React/Vite web application and Node.js/Express API for the Mabox French institute. MongoDB is always selected as database `maboxfrench`; `MONGODB_URI` selects the server/replica set and credentials.

## Optional exam assistance

Only administrators can request EE writing suggestions or generate EE and CE practice papers. Manual creation, grading and publishing remain available without a key. See [exam assistance setup and review](docs/exam-assistance.md) for configuration, spending controls, approval and validation.

## Development

1. Use Node.js 22 or newer and preferably a MongoDB replica set. Admission review and password recovery require transaction support; enrollment creation also supports standalone MongoDB with guarded writes and compensating rollback.
2. Copy `.env.example` to `.env` and configure strong distinct JWT secrets and your database URI.
3. Configure `FILE_STORAGE_DIR` for uploaded files. The default is `./private-uploads`; in production, point it at a persistent private volume.
4. Run `npm ci`, then `npm run dev`; nodemon watches `src/` and restarts the API when backend files change.
5. Bootstrap the first administrator once by setting `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, and `ADMIN_LAST_NAME` in the process environment and running `npm run bootstrap:admin`. The command refuses if an administrator already exists.

### Frontend
### Frontend

The React/Vite frontend is in `frontend/`. Use Node.js 22 or newer and pnpm 10+:

```sh
cd frontend
corepack pnpm install --frozen-lockfile
corepack pnpm exec tsc --noEmit
corepack pnpm build
```

`GET /health/live` checks process liveness and `GET /health/ready` checks MongoDB readiness. OpenAPI UI is served at `/api/docs`.

## Security and operations

- Never commit `.env`, credentials, or database URIs.
- Use HTTPS at the production ingress, a private persistent file volume, MongoDB backups, and a tested restore procedure.
- Configure `TRUST_PROXY` to the exact trusted proxy hop count; do not enable it indiscriminately.
- Admin-created student accounts require an initial password change. Passwords are Argon2id-hashed.
- Access tokens are short-lived. Refresh tokens are rotated and individually revocable. Logout and account access changes invalidate existing token versions.
- Student/teacher reads are role-checked in the API; institutional writes are admin-only.
- Uploaded learning resources and question-paper audio are stored in the private server directory configured by `FILE_STORAGE_DIR`; Multer enforces upload limits and the directory is never served as static content. Mount a persistent volume at that path, back it up, and share it across API instances. Audio uploads are limited by `QUESTION_PAPER_AUDIO_MAX_BYTES` (default 50 MiB). External audio URLs are never fetched by the API; they must be reachable by the intended students. Uploaded playback and downloads use short-lived signed API URLs; exam audio links expire at the end of the authorized exam window.
- When migrating existing object-storage files, copy each object into `FILE_STORAGE_DIR` at the relative path recorded by its `storageKey` before deploying this local-storage version.
- MongoDB production indexes should be deployed through an explicit migration/index procedure (`autoIndex` is disabled in production).

## Production configuration still required

Admin password recovery uses Resend. The configured sender is `info@maboxfrench.in`; reset links target `https://maboxfrench.in/reset-password` (the API adds the single-use token as a query parameter). Configure `RESEND_API_KEY` and `ACCESS_CODE_ENCRYPTION_SECRET` in the deployment secret store. The supplied CSV was inspected without exposing or copying its token; provide a valid key through the secret store, not source control. The sender domain must be verified in your Resend account. The full API surface is documented in `project.md` and `/api/docs`; production operation still requires live MongoDB replica-set and persistent server file storage configuration plus integration testing against those services.

## Marketing and social publishing

Sign in as an administrator and open Marketing. Manual drafts, previews, the media library and branded graphics work independently of AI or social accounts. Generation and external publishing are disabled by default. Read the [marketing operations guide](docs/marketing.md), [Meta account setup](docs/marketing-meta.md) and [private n8n setup](deploy/marketing/README.md) before connecting services. Never commit credentials or publish real test content without explicit authorization.
