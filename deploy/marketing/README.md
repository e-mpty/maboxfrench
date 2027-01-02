# Marketing automation on a private n8n Community Edition instance

These files prepare the deployment. They do not change an existing VPS. The application release process does not start n8n. No account, secret, execution data, live media, or webhook URL is included in the exports.

## What runs where

| Export in workflows.json | Schedule in UTC | Responsibility |
| --- | --- | --- |
| MaboxFacebook001 | Every 15 seconds | Request one due Facebook job, check approval and target, submit only its IDs for execution |
| MaboxInstagram01 | Every 15 seconds | Same for Instagram |
| MaboxAccounts001 | Every 6 hours | Check enabled accounts and update connection health |
| MaboxInsights001 | Every 12 hours | Ask the backend for supported metrics when analytics is enabled |

Immediate requests become due at authorization. Scheduled and retry requests become due at the UTC time in MongoDB. The two platform workflows use the same path for all three cases. Allow one polling interval plus queue and provider latency. Each poll can start at most one job per platform. Polling automatically resumes after outages. The backend records the heartbeat, verifies the current revision and account, claims the job with optimistic concurrency, calls Meta, records the attempt and updates the post. n8n receives the actual result. The backend keeps Meta tokens, media links and provider payloads out of n8n. Publication activity and account problems are displayed inside Mabox. No email or Telegram delivery is configured.

A signed poll can return a job only when the approved revision matches. The n8n IF node checks the success flag, strict authorization boolean, revision, platform and identifiers. The false branch stops. A new signature is required for the execute call. The backend repeats the approval, date and state checks. A simultaneous claim may receive a conflict. n8n never retries an execute request. Inspect the application before taking action after timeouts. Rate limits use the application's bounded backoff. Never copy or retry an uncertain publication until an administrator has reconciled it with the official account. Recovery examines interrupted work after one hour. The source of truth is the application's MongoDB database.

## Deployment prerequisites

The inspected VPS had two CPUs, 6 GiB RAM, about 4.6 GiB available and 55 GiB free disk. Swap was in use. Docker was absent and the automation hostname was unresolved. These are point-in-time observations. Measure network throughput, egress quotas, memory and swap pressure during normal exam peaks before enabling this service. The container is capped at 0.65 CPU and 1 GiB RAM. Check that the hosting provider allows nested Docker, cgroups and firewall management if this is a virtual container. Use a separate host if they do not. No paid service is required. A separate host, bandwidth or storage may have costs.

The editor listens on loopback only. Access it privately over SSH. No public DNS record, new public firewall rule, Nginx editor location or additional certificate is needed. Only the existing HTTPS API receives worker traffic. If your installation uses a different origin, update **every** HTTP Request URL in the exported JSON and the URL assertion in verify.mjs before importing. Never enable redirects or disable TLS verification. For an optional dedicated hostname use private DNS and an authenticated VPN or identity-aware proxy with TLS and MFA in front of loopback. Set N8N_HOST, N8N_PROTOCOL, N8N_EDITOR_BASE_URL and N8N_PROXY_HOPS to match the protected proxy. Keep port 5678 blocked externally.

1. Run `node --test deploy/marketing/verify.mjs` in the checkout after `npm ci`. This is an offline contract test of the exported expressions, guard branches and signatures against the backend verifier. It does not run n8n, Docker, Meta or production jobs.
2. On the VPS, check `cat /etc/os-release`, `systemd-detect-virt`, `free -h`, `df -h`, `timedatectl` and `ss -lnt`. Confirm synchronized clocks, a free loopback port 5678 and working TLS to the app. Keep the existing VPS backup and a copy of its firewall policy. Use a maintenance window.
3. Follow the official [Ubuntu](https://docs.docker.com/engine/install/ubuntu/) or [Debian](https://docs.docker.com/engine/install/debian/) instructions for Docker Engine and the Compose plugin. Require current security patches, including Docker 28 or later for loopback isolation. Review Docker's firewall changes. Check `docker version`, `docker compose version`, `docker info` and verify existing website, SSH and database connectivity. Never mount the Docker socket into n8n.
4. Deploy the backend with its production indexes, including the nonce TTL index. Leave `MARKETING_PUBLISH_ENABLED=false` during setup. Verify a POST with no signature gets HTTP 401 from `https://maboxfrench.in/api/v1/marketing/worker`. A 404 means the new backend is unavailable. The worker expects HMAC-SHA256 hex over the exact message header `action:timestampMillis:executionId[:postId:jobId]`. The time allowance is 90 seconds. Each signed message can be accepted once.
5. Run the following on the server as root in Bash. Never use shell tracing, paste secrets into chat or print the generated environment. Provision `MARKETING_WORKER_SECRET` once as 32 random bytes encoded in lowercase hex. If the application environment already has a blank placeholder, replace it in the protected editor instead of creating a duplicate. Reload the API with its normal deployment procedure after changing its environment.

```bash
set -euo pipefail
umask 077
base=/var/www/maboxfrench
src="$base/current/deploy/marketing"
api_env="$base/shared/.env"
if ! grep -q '^MARKETING_WORKER_SECRET=' "$api_env"; then
  printf '\nMARKETING_WORKER_SECRET=%s\n' "$(openssl rand -hex 32)" >> "$api_env"
fi
install -d -m 0700 /etc/mabox-marketing
cd /etc/mabox-marketing
install -m 600 "$src/compose.yaml" "$src/import.sh" .
install -m 644 "$src/workflows.json" .
test ! -e .env
docker pull n8nio/n8n:latest
digest=$(docker image inspect n8nio/n8n:latest --format '{{index .RepoDigests 0}}')
[[ "$digest" == *@sha256:* ]]
printf 'N8N_IMAGE=%s\nN8N_ENCRYPTION_KEY=%s\n' "$digest" "$(openssl rand -hex 32)" > .env
docker compose config -q
docker compose up -d --wait
docker compose ps
curl -fsS http://127.0.0.1:5678/healthz/readiness
```

Test the pinned image and workflows on a staging host first. Use that digest in the production .env. Keep the encryption key unchanged and store a separate encrypted backup. Restrict access to the Docker group as carefully as root access. Avoid running plain `docker compose config` or sharing inspect output, which can expose keys.

## First import and verification

1. From the trusted workstation, open `ssh -N -L 127.0.0.1:5678:127.0.0.1:5678 <your-configured-ssh-alias>`, using the same configured SSH alias as your normal server login. Visit `http://localhost:5678` in a browser supporting secure cookies on localhost. Create the sole instance owner with a unique password and enable MFA. Store recovery codes separately.
2. As root in `/etc/mabox-marketing`, run `bash import.sh`. Node 22 on the host reads the worker key from the existing protected environment. A pipe delivers just the Crypto credential into a temporary private file on container tmpfs. The CLI encrypts it in the n8n store and the temporary file is removed on exit. The exports use its fixed identifier `MaboxWorkerKey01`. Use a dedicated instance because imports with matching IDs can overwrite existing definitions. The exports use Crypto v2, Set 3.4 and HTTP Request 4.2. Confirm the selected n8n build supports these nodes.
3. Verify the four workflow IDs with `docker compose exec -T n8n n8n list:workflow`. Inspect the nodes in the private editor. Confirm each Crypto node selects the Mabox worker credential, each HTTPS URL points only to the intended API, no retries are enabled, and both platform workflows stop on an empty queue. Never pin node output. For a staging smoke test keep publishing disabled, no real accounts enabled and no scheduled work. Run a platform workflow manually. Expect `data.authorized=false` and a fresh application heartbeat. Do not test publication on public accounts.
4. Enable periodic checks only after reviewing connected accounts, pending jobs and privacy settings. With publishing disabled and an empty queue, publish the **workflow definitions** using the [n8n CLI](https://docs.n8n.io/hosting/cli-commands/). This operation enables timers. Use the private editor's Publish action instead if the CLI is unavailable.

```bash
cd /etc/mabox-marketing
for id in MaboxFacebook001 MaboxInstagram01 MaboxAccounts001 MaboxInsights001; do
  docker compose exec -T n8n n8n publish:workflow --id="$id"
done
docker compose restart n8n
docker compose up -d --wait
docker compose ps
docker stats --no-stream
```

5. Verify the heartbeat advances, the API remains ready and the editor port cannot be accessed from the internet. A 401 suggests mismatched keys or clocks. A 409 indicates replay or concurrent edits. A 503 during an execution can indicate that live publishing is disabled. Verify approval state before proceeding. Keep publishing disabled until the administrator expressly authorizes it. Review queued content again before enabling, since due jobs resume automatically. Use the Mabox dashboard for everyday operations.
6. To pause, run `docker compose stop n8n` in the protected directory and disable live dispatch in the backend. Allow already submitted requests to settle. Upgrade by backing up, testing a new image digest off production, changing only N8N_IMAGE, and recreating with `docker compose up -d --wait`. Keep workflows version-controlled. Reimport only during a maintenance window with live dispatch disabled. For secret rotation, disable dispatch, rotate the backend secret, reload the API, repeat the import and review workflow activation.

## Backup, restore and rollback

The existing MongoDB backup covers marketing records. Back up private media and the protected app environment, including the Meta encryption key, separately. For n8n, use the existing age backup recipient to capture the stopped SQLite volume. Store the protected Compose .env in a separate password vault. Use the following as root in Bash when no work is running. Keep recent encrypted copies off the VPS and test restoration regularly.

```bash
set -euo pipefail
umask 077
cd /etc/mabox-marketing
recipient=$(age-keygen -y /root/.config/maboxfrench/mongodb-backup-identity.txt)
out=/var/www/maboxfrench/shared/backups/n8n
install -d -m 0700 "$out"
volume=$(docker volume inspect mabox-marketing-state --format '{{.Mountpoint}}')
test -f "$volume/database.sqlite"
docker compose stop n8n
trap 'docker compose start n8n' EXIT
tar -C "$volume" -czf - . | age -r "$recipient" -o "$out/state-$(date -u +%Y%m%dT%H%M%SZ).tgz.age"
docker compose start n8n
trap - EXIT
```

Restore on an isolated host with outbound access to production blocked. Copy the same Compose files and the matching protected .env, including the original digest and encryption key. Use a fresh, empty volume and verify the archive before extracting. Never restore an old queue over a live one.

```bash
set -euo pipefail
cd /etc/mabox-marketing
archive=/secure/path/to/state.tgz.age
identity=/secure/path/to/backup-identity.txt
age -d -i "$identity" "$archive" | tar -tzf - >/dev/null
docker volume create mabox-marketing-state
volume=$(docker volume inspect mabox-marketing-state --format '{{.Mountpoint}}')
test -z "$(ls -A "$volume")"
age -d -i "$identity" "$archive" | tar -xzf - -C "$volume"
docker compose up -d --wait
```

Check readiness, owner access and credential decryption. Before restoring connectivity ensure there is exactly one scheduler, live publishing remains disabled and every due or ambiguous attempt is reconciled. For a failed upgrade, restore the matching pre-upgrade volume and image together. Do not run an older binary on a newer database schema. See [n8n hosting guidance](https://docs.n8n.io/hosting/installation/docker/) for persistent storage and supported images.
