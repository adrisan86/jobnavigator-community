#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
command -v openssl >/dev/null || { echo "Install openssl first (included in Git Bash for Windows)." >&2; exit 1; }
if [[ -f .env || -f .local/settings.key ]]; then
  echo "Setup already exists or is incomplete. Keep .env and .local/settings.key together; do not overwrite either." >&2
  exit 1
fi
mkdir -p .local
[[ ! -L .local ]] || { echo "Refusing a symlinked .local directory." >&2; exit 1; }
chmod 700 .local
( set -o noclobber; openssl rand -base64 32 | tr '+/' '-_' > .local/settings.key )
( set -o noclobber
  printf 'POSTGRES_PASSWORD=%s\nINITIAL_API_KEY=%s\nJN_PORT=8080\nJN_SCHEDULER_DISABLED=1\nJN_SECURE_COOKIES=0\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
)
echo "Local setup created. Run: docker compose up -d --build"
