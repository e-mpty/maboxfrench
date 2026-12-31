# Production deployment

## Server layout and services

- `/var/www/maboxfrench/releases/<commit-sha>` contains each deployed release.
- `/var/www/maboxfrench/current` points to the active release.
- Backend source is under `current/src`; frontend build output is under
  `current/frontend/dist`.
- `/var/www/maboxfrench/shared/.env` is root-owned, group `mabox`, mode `0640`.
- Persistent private uploads and logs live under `shared/`.
- MongoDB Community 8.0 listens only on `127.0.0.1:27017` with authentication.
  The app user has `readWrite` on `maboxfrench` only.
- PM2 runs as the `mabox` account under `pm2-mabox.service`; Nginx serves the
  frontend and proxies API and health routes to `127.0.0.1:3000`.
- `mabox-deploy-poll.timer` checks for the latest successful master CI run
  every five minutes and deploys its exact commit.

## Production environment

Edit values on the VPS with `sudoedit /var/www/maboxfrench/shared/.env`.
Never paste production values into chat or source control. The MongoDB URI is
generated on the VPS and percent-encodes its password. The Resend sender is
`info@maboxfrench.in`; its API key must be permitted to send email.

## MongoDB backups

Nightly encrypted dumps are written to
`/var/www/maboxfrench/shared/backups/mongodb/` and retained for 14 days.
The backup uses `mongodump --config` so the URI is not passed on the process
command line. Files use age encryption. The private identity is root-only at
`/root/.config/maboxfrench/mongodb-backup-identity.txt`.

Check the most recent run and timer:

```sh
sudo systemctl status mabox-mongodb-backup.timer mabox-mongodb-backup.service
sudo journalctl -u mabox-mongodb-backup.service -n 50 --no-pager
sudo ls -lh /var/www/maboxfrench/shared/backups/mongodb/
```

For an off-server copy, securely copy both the encrypted archive and the age
identity to separate protected storage. Run these from the trusted workstation
or backup host, replacing the destination with a private directory:

```sh
scp -P 20047 root@51.161.13.230:/var/www/maboxfrench/shared/backups/mongodb/*.age <secure-off-server-directory>/
scp -P 20047 root@51.161.13.230:/root/.config/maboxfrench/mongodb-backup-identity.txt <secure-off-server-directory>/
```

Keep the identity offline and separate from the encrypted archives. No remote
backup provider credentials are configured, so off-server copying is currently
manual. A restore must be planned against an isolated database first; do not
use `mongorestore --drop` against production without an approved recovery plan.

## DNS and HTTPS

The production Nginx site accepts `maboxfrench.in` and `www.maboxfrench.in`.
The apex A record currently points to `37.187.140.45`; it should point to
`51.161.13.230` after the owner completes the approved DNS cutover. Once public
DNS resolves to this VPS, issue certificates for both hostnames:

```sh
sudo certbot --nginx -d maboxfrench.in -d www.maboxfrench.in --redirect
sudo certbot renew --dry-run
```

Do not run Certbot before the public DNS cutover has propagated.

## Future deployments and rollback

Push to `master`; CI runs backend tests and the frontend typecheck/build. The
VPS deploys only a successful commit. To poll immediately:

```sh
sudo systemctl start mabox-deploy-poll.service
sudo journalctl -u mabox-deploy-poll.service -n 100 --no-pager
```

Inspect services and application logs:

```sh
sudo systemctl status nginx pm2-mabox mongod mabox-deploy-poll.timer
sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 status
sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 logs maboxfrench-api
sudo nginx -t
```

Activation keeps previous releases. To roll back, point `current` to the
previous release, reload its PM2 config, and validate API readiness before
reloading Nginx. The active `current` and `shared/deployed-sha` paths identify
the live commit.
