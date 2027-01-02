#!/usr/bin/env bash
# Run as root in the protected Compose directory after creating the n8n owner.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
test "$(id -u)" = 0
test -f ./workflows.json
# The secret travels through stdin, never through CLI arguments or workflow JSON.
node --input-type=module - /var/www/maboxfrench/shared/.env <<'NODE' | docker compose exec -T n8n sh -ec '
  umask 077
  file=$(mktemp /tmp/mabox-credential-XXXXXX)
  trap "rm -f -- $file" EXIT
  cat > "$file"
  test -s "$file"
  n8n import:credentials --input="$file"
'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
const { MARKETING_WORKER_SECRET: key } = parseEnv(readFileSync(process.argv[2], 'utf8'))
if (!/^[a-f0-9]{64}$/.test(key || '')) throw Error('Expected 32 random bytes as lowercase hexadecimal')
process.stdout.write(JSON.stringify([{id:'MaboxWorkerKey01',name:'Mabox worker HMAC',type:'crypto',data:{hmacSecret:key}}]))
NODE
docker compose exec -T n8n n8n import:workflow --input=/opt/mabox/workflows.json
docker compose exec -T n8n n8n list:workflow
