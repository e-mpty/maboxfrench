#!/usr/bin/env bash
set -Eeuo pipefail

base=/var/www/maboxfrench
api='https://api.github.com/repos/e-mpty/maboxfrench/actions/workflows/ci.yml/runs?branch=master&event=push&per_page=1'
exec 9>/run/lock/mabox-deploy.lock
flock -n 9 || exit 0

run=$(curl -fsS --max-time 15 -H 'Accept: application/vnd.github+json' -H 'User-Agent: maboxfrench-deploy' "$api")
state=$(jq -r '.workflow_runs[0].status // empty' <<<"$run")
result=$(jq -r '.workflow_runs[0].conclusion // empty' <<<"$run")
sha=$(jq -r '.workflow_runs[0].head_sha // empty' <<<"$run")
if [[ "$state" != completed || "$result" != success || ! "$sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo 'No successful completed master CI run is ready to deploy.'
  exit 0
fi

current=$(readlink -f "$base/current" 2>/dev/null || true)
if [[ "$current" == "$base/releases/$sha" ]]; then
  exit 0
fi

env_file="$base/shared/.env"
if [[ ! -s "$env_file" ]]; then
  echo 'Protected production environment is missing.' >&2
  exit 1
fi
missing=0
for name in MONGODB_URI JWT_ACCESS_SECRET JWT_REFRESH_SECRET RESEND_API_KEY ACCESS_CODE_ENCRYPTION_SECRET; do
  if ! grep -Eq "^${name}=.+$" "$env_file"; then
    echo "Production environment is missing $name." >&2
    missing=1
  fi
done
[[ "$missing" == 0 ]] || exit 1

staging="$base/releases/.staging-$sha"
release="$base/releases/$sha"
if [[ -e "$release" ]]; then
  echo "Release directory already exists but is not active: $sha" >&2
  exit 1
fi
install -o root -g www-data -m 0750 -d "$staging"
trap 'rm -rf -- "$staging"' EXIT
archive=$(mktemp /tmp/maboxfrench-XXXXXX.tar.gz)
trap 'rm -f -- "$archive"; rm -rf -- "$staging"' EXIT
curl -fsSL --max-time 120 "https://codeload.github.com/e-mpty/maboxfrench/tar.gz/$sha" -o "$archive"
tar -xzf "$archive" --strip-components=1 -C "$staging"
rm -f -- "$archive"

pnpm --dir "$staging/frontend" install --frozen-lockfile
pnpm --dir "$staging/frontend" build
mv "$staging" "$release"
trap - EXIT
bash "$release/deploy/activate-release.sh" "$release"

printf '%s\n' "$sha" > "$base/shared/deployed-sha.next"
chown root:mabox "$base/shared/deployed-sha.next"
chmod 0640 "$base/shared/deployed-sha.next"
mv -f "$base/shared/deployed-sha.next" "$base/shared/deployed-sha"
echo "Deployed successful CI commit $sha."
