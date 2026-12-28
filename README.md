# Mabox French Institute API

Node.js/Express API for the French institute management system. MongoDB is always selected as database `maboxfrench`; `MONGODB_URI` selects the server/replica set and credentials.

## Development

1. Use Node.js 22 or newer and a MongoDB replica set (transactions are used for admission and enrollment workflows).
2. Copy `.env.example` to `.env` and configure strong distinct JWT secrets and your database URI.
3. Configure private S3-compatible storage before using resource upload/download routes.
4. Run `npm ci`, then `npm run dev`.
5. Bootstrap the first administrator once by setting `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, and `ADMIN_LAST_NAME` in the process environment and running `npm run bootstrap:admin`. The command refuses if an administrator already exists.

### Frontend

This repository contains the Mabox API only. The frontend is maintained separately and is not included in this repository.

`GET /health/live` checks process liveness and `GET /health/ready` checks MongoDB readiness. OpenAPI UI is served at `/api/docs`.

## Security and operations

- Never commit `.env`, credentials, database URIs, or object-storage secrets.
- Use HTTPS at the production ingress, a private bucket, MongoDB backups, and a tested restore procedure.
- Configure `TRUST_PROXY` to the exact trusted proxy hop count; do not enable it indiscriminately.
- Admin-created student accounts require an initial password change. Passwords are Argon2id-hashed.
- Access tokens are short-lived. Refresh tokens are rotated and individually revocable. Logout and account access changes invalidate existing token versions.
- Student/teacher reads are role-checked in the API; institutional writes are admin-only.
- MongoDB production indexes should be deployed through an explicit migration/index procedure (`autoIndex` is disabled in production).

## Production configuration still required

Admin password recovery uses Resend. The configured sender is `info@maboxfrench.in`; reset links target `https://maboxfrench.in/reset-password` (the API adds the single-use token as a query parameter). Configure `RESEND_API_KEY` and `ACCESS_CODE_ENCRYPTION_SECRET` in the deployment secret store. The supplied CSV was inspected without exposing or copying its token; provide a valid key through the secret store, not source control. The sender domain must be verified in your Resend account. The full API surface is documented in `project.md` and `/api/docs`; production operation still requires live MongoDB replica-set and S3-compatible storage configuration plus integration testing against those services.
