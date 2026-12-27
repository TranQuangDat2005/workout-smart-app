#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .host
exec 9>.host/update.lock
flock -n 9 || exit 0
release=$(sed -n 's/^RELEASE_IMAGE=//p' .env)
[[ "$release" =~ ^ghcr.io/[a-z0-9._-]+/[a-z0-9._-]+:production$ ]] || { echo "Invalid RELEASE_IMAGE"; exit 1; }
if grep -qx 'COMPOSE_PROFILES=public' .env && ! grep -q '^TUNNEL_TOKEN=.' .env; then
  echo "Missing TUNNEL_TOKEN"; exit 1
fi
dc() { docker compose --env-file .env "$@"; }
dc config -q
docker pull "$release"
next=$(docker image inspect -f '{{.Id}}' "$release")
current=$(dc ps -aq app)
previous=
if [[ -n "$current" ]]; then
  previous=$(docker inspect -f '{{.Image}}' "$current")
fi
export APP_IMAGE="$release"
if [[ "$previous" == "$next" ]]; then
  dc up -d --no-build --wait --wait-timeout 120
  exit 0
fi
if [[ -n "$previous" ]]; then
  if [[ -f .host/failed && "$(cat .host/failed)" == "$next" ]]; then
    echo "Release quarantined after failed health check. See docs/self-host.md"; exit 1
  fi
  docker tag "$previous" workoutsmart:rollback
  bash deploy/backup.sh
fi
if dc up -d --no-build --wait --wait-timeout 120; then
  echo "Active $next"
else
  if [[ -n "$previous" ]]; then
    echo "$next" > .host/failed
    echo "Deployment failed. Restoring previous application image."
    export APP_IMAGE=workoutsmart:rollback
    dc up -d --no-build --wait --wait-timeout 120
  fi
  exit 1
fi
