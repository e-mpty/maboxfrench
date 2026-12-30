# Production deployment

The VPS directory layout is `/var/www/maboxfrench/releases/<commit-sha>` with
`/var/www/maboxfrench/current` pointing to the active release. Persistent files
and the production environment live under `/var/www/maboxfrench/shared/`.
The `mabox` system user runs the API through PM2. Nginx serves the frontend and
proxies `/api/` and health endpoints to `127.0.0.1:3000`.

## GitHub Actions setup

The `deploy` job runs after CI on pushes to `master`, or when manually started
from GitHub Actions, after the repository variable `VPS_DEPLOY_ENABLED` is set
to `true`. Add these repository Actions
secrets without putting their values in source control:

- `VPS_SSH_KEY`: a deployment private key authorized for the VPS. Keep it in
  GitHub Actions secrets; do not add it to the repository or VPS filesystem.
- `VPS_KNOWN_HOSTS`: the verified public SSH host-key line for
  `[51.161.13.230]:20047`.
- `MONGODB_URI`: a production MongoDB connection string. Use a managed or
  otherwise backed-up production deployment; the VPS currently has no MongoDB.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: independent random secrets of
  at least 32 characters.
- `ACCESS_CODE_ENCRYPTION_SECRET`: a random secret of at least 32 characters.
- `RESEND_API_KEY`: the API key for the verified Mabox sender domain.

The workflow writes `.env` over SSH to the protected shared directory with mode
`0640`, builds the frontend in CI, uploads a release, installs backend
dependencies, atomically switches `current`, and checks MongoDB readiness and
HTTP routing. It does not overwrite an existing Nginx site definition.

## HTTPS and DNS

The initial Nginx site listens on port 80 so it can be checked before the DNS
cutover. The current A record for `maboxfrench.in` points to `37.187.140.45`,
not this VPS (`51.161.13.230`). After the staged site is verified, update the
domain A record to `51.161.13.230`, then issue the certificate:

```sh
sudo certbot --nginx -d maboxfrench.in --redirect
```

Do not change DNS until the new server passes the staging health checks.

## Manual future deployment

After CI and the repository secrets are configured, push to `master` or run the
`CI` workflow manually on `master` to deploy.
For a manual server-side restart after an environment-only change:

```sh
sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 restart maboxfrench-api --update-env
sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 save
sudo nginx -t && sudo systemctl reload nginx
```

Inspect service state with `sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2
pm2 status`, `journalctl -u pm2-mabox`, and the rotated logs under
`/var/www/maboxfrench/shared/logs/`.
