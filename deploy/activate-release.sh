#!/usr/bin/env bash
set -Eeuo pipefail

base=/var/www/maboxfrench
release=${1:?release path required}
expected_prefix="$base/releases/"
[[ "$release" == "$expected_prefix"* ]] || { echo 'Release is outside the Mabox deployment directory' >&2; exit 2; }
[[ -f "$release/ecosystem.config.cjs" && -f "$release/deploy/nginx/maboxfrench.conf" && -f "$release/frontend/dist/index.html" ]] || {
  echo 'Release is missing the PM2 config, Nginx config, or built frontend' >&2
  exit 2
}
[[ -s "$base/shared/.env" ]] || { echo 'Protected production environment is missing' >&2; exit 2; }

previous=$(readlink "$base/current" 2>/dev/null || true)
rollback() {
  status=$?
  trap - ERR
  if [[ -n "$previous" ]]; then
    ln -sfn "$previous" "$base/current.rollback"
    mv -Tf "$base/current.rollback" "$base/current"
    runuser -u mabox -- env PATH=/usr/local/bin:/usr/bin:/bin PM2_HOME=/var/lib/mabox/.pm2 pm2 startOrReload "$base/current/ecosystem.config.cjs" --env production --update-env || true
    nginx -t && systemctl reload nginx || true
  fi
  exit "$status"
}
trap rollback ERR

if [[ ! -e /etc/nginx/sites-available/maboxfrench ]]; then
  install -o root -g root -m 0644 "$release/deploy/nginx/maboxfrench.conf" /etc/nginx/sites-available/maboxfrench
  ln -s /etc/nginx/sites-available/maboxfrench /etc/nginx/sites-enabled/maboxfrench
elif ! grep -q 'server_name maboxfrench.in www.maboxfrench.in;' /etc/nginx/sites-available/maboxfrench; then
  echo 'Existing Mabox Nginx config differs; refusing to overwrite it' >&2
  exit 42
fi

chown -R mabox:www-data "$release"
setfacl -m u:mabox:--x "$base" "$base/releases"
runuser -u mabox -- env PATH=/usr/local/bin:/usr/bin:/bin sh -c 'cd "$1" && npm ci --omit=dev' sh "$release"
ln -sfn "$base/shared/.env" "$release/.env"
ln -sfn "$release" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"

if [[ ! -f /etc/systemd/system/pm2-mabox.service ]]; then
  env PATH=/usr/local/bin:/usr/bin:/bin pm2 startup systemd -u mabox --hp /var/lib/mabox --service-name pm2-mabox >/dev/null
fi
systemctl enable nginx pm2-mabox
systemctl start pm2-mabox
runuser -u mabox -- env PATH=/usr/local/bin:/usr/bin:/bin PM2_HOME=/var/lib/mabox/.pm2 pm2 startOrReload "$base/current/ecosystem.config.cjs" --env production --update-env
runuser -u mabox -- env PATH=/usr/local/bin:/usr/bin:/bin PM2_HOME=/var/lib/mabox/.pm2 pm2 save
nginx -t
systemctl reload nginx
if [[ ! -e /etc/logrotate.d/maboxfrench ]]; then
  cat > /etc/logrotate.d/maboxfrench <<'LOGROTATE'
/var/www/maboxfrench/shared/logs/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    copytruncate
}
LOGROTATE
  chmod 0644 /etc/logrotate.d/maboxfrench
fi

ready=0
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3000/health/ready >/dev/null; then ready=1; break; fi
  sleep 2
done
[[ "$ready" == 1 ]] || { echo 'API/database readiness check failed' >&2; exit 1; }
curl -fsS -H 'Host: maboxfrench.in' http://127.0.0.1/ >/dev/null
curl -fsS -H 'Host: maboxfrench.in' http://127.0.0.1/api/v1 >/dev/null
trap - ERR
echo 'API, database readiness, frontend, and Nginx checks passed.'
