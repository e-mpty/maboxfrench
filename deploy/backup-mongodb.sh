#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

base=/var/www/maboxfrench/shared/backups/mongodb
identity=/root/.config/maboxfrench/mongodb-backup-identity.txt
env_file=/var/www/maboxfrench/shared/.env
[[ -s "$identity" && -s "$env_file" ]] || { echo 'Backup identity or production environment is missing.' >&2; exit 2; }
install -d -o root -g root -m 0700 "$base"

config=$(mktemp /run/mabox-mongodump-XXXXXX.yml)
archive=$(mktemp "$base/.maboxfrench-XXXXXX.age")
rm -f -- "$archive"
cleanup() { rm -f -- "$config" "$archive"; }
trap cleanup EXIT
chmod 0600 "$config" "$archive"
python3 - "$config" <<'PY'
import json, sys
from pathlib import Path
values = [line.partition('=')[2].strip() for line in Path('/var/www/maboxfrench/shared/.env').read_text().splitlines() if line.startswith('MONGODB_URI=')]
if len(values) != 1 or not values[0].startswith('mongodb://mabox-app:') or '@127.0.0.1:27017/maboxfrench?' not in values[0]:
    raise SystemExit('MongoDB URI is not the expected protected local application URI.')
Path(sys.argv[1]).write_text('uri: ' + json.dumps(values[0]) + '\n')
PY

recipient=$(age-keygen -y "$identity")
stamp=$(date -u +%Y%m%dT%H%M%SZ)
final="$base/maboxfrench-$stamp.archive.age"
mongodump --quiet --config="$config" --db=maboxfrench --archive | age -r "$recipient" -o "$archive"
chmod 0600 "$archive"
mv -- "$archive" "$final"
find "$base" -maxdepth 1 -type f -name 'maboxfrench-*.archive.age' -mtime +14 -delete
trap - EXIT
rm -f -- "$config"
printf 'Encrypted MongoDB backup created: %s\n' "$final"
