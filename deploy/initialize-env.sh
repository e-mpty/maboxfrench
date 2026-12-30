#!/usr/bin/env bash
set -Eeuo pipefail

file=/var/www/maboxfrench/shared/.env
if [[ -e "$file" ]]; then
  echo 'Production environment already exists; leaving it unchanged.'
  exit 0
fi

umask 077
{
  printf 'NODE_ENV=production\nPORT=3000\nWEB_ORIGIN=https://maboxfrench.in\nTRUST_PROXY=1\n'
  printf 'FILE_STORAGE_DIR=/var/www/maboxfrench/shared/private-uploads\nLOG_LEVEL=info\n'
  printf 'RESEND_FROM_EMAIL=info@maboxfrench.in\nADMIN_RESET_URL=https://maboxfrench.in/reset-password\n'
  printf 'JWT_ACCESS_SECRET=%s\n' "$(openssl rand -hex 48)"
  printf 'JWT_REFRESH_SECRET=%s\n' "$(openssl rand -hex 48)"
  printf 'ACCESS_CODE_ENCRYPTION_SECRET=%s\n' "$(openssl rand -hex 48)"
  printf 'MONGODB_URI=\nRESEND_API_KEY=\n'
} > "$file"
chown root:mabox "$file"
chmod 0640 "$file"
echo 'Created the protected production environment template. MongoDB URI and Resend API key still need to be entered on the VPS.'
