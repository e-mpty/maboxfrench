# Production deployment

The deployment uses GitHub Actions for CI and a five-minute systemd timer on
the VPS for CD. The VPS polls the public repository's latest successful
`master` CI run, downloads that exact commit over HTTPS, builds the frontend,
and activates it. This keeps the SSH key and production secrets off GitHub
Actions and out of source control.

## Server layout

- `/var/www/maboxfrench/releases/<commit-sha>`: immutable release source and
  frontend build.
- `/var/www/maboxfrench/current`: symlink to the active release.
- `/var/www/maboxfrench/shared/.env`: root-owned `0640`, group `mabox`.
- `/var/www/maboxfrench/shared/private-uploads`: persistent private uploads.
- `/var/www/maboxfrench/shared/logs`: PM2 logs, rotated daily and retained for
  14 days.
- The `mabox` system account runs the API through PM2. Nginx serves the
  frontend and proxies `/api/` and health endpoints to `127.0.0.1:3000`.

## Production environment

`deploy/initialize-env.sh` creates the production `.env` once, generates
independent JWT and access-code secrets directly on the VPS, and sets owner
`root:mabox` with mode `0640`. It never prints the generated values and leaves
an existing environment untouched. Fill in `MONGODB_URI` and `RESEND_API_KEY`
on the VPS using `sudoedit /var/www/maboxfrench/shared/.env`; do not send these
values in chat or commit them. The app requires all five values below before
the deployment poller will activate a release:

- `MONGODB_URI`: production MongoDB URI for a backed-up deployment.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: generated on the VPS.
- `ACCESS_CODE_ENCRYPTION_SECRET`: generated on the VPS.
- `RESEND_API_KEY`: valid key for the verified Mabox sender domain.

The VPS currently has no MongoDB service or listener. Use the existing managed
MongoDB deployment and allow the VPS public egress address if its access list
requires it. The poller checks for non-empty required values without printing
them.

## HTTPS and DNS

The Nginx site listens on port 80 for staged verification. Current DNS for
`maboxfrench.in` resolves to `37.187.140.45`; this VPS is `51.161.13.230`.
After the application and database checks pass, point the domain A record to
`51.161.13.230`, then issue and configure HTTPS:

```sh
sudo certbot --nginx -d maboxfrench.in --redirect
```

The deploy script preserves an existing site definition and does not modify
DNS. Keep the previous DNS target available for rollback until HTTPS checks
pass.

## Future deployments and operations

Push a commit to `master`. GitHub Actions runs backend tests and the frontend
typecheck/build. Within five minutes after both checks succeed, the VPS poller
activates that exact commit. To run one poll immediately:

```sh
sudo systemctl start mabox-deploy-poll.service
sudo journalctl -u mabox-deploy-poll.service -n 100 --no-pager
```

Inspect services and app logs:

```sh
sudo systemctl status mabox-deploy-poll.timer pm2-mabox nginx
sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 status
sudo -u mabox env PM2_HOME=/var/lib/mabox/.pm2 pm2 logs maboxfrench-api
sudo nginx -t && sudo systemctl reload nginx
```

The PM2 process list is saved for reboot recovery. Uploads persist outside
release directories, and release activation rolls back to the previous release
if its API/database or HTTP health checks fail.
