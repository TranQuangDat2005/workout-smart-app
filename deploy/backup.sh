#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .host/backups
file=".host/backups/$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
docker compose exec -T db pg_dump -U postgres -Fc workoutsmart > "$file.partial"
docker compose exec -T db pg_restore --list < "$file.partial" >/dev/null
mv "$file.partial" "$file"
echo "Backup $file"
