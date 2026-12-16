#!/usr/bin/env bash
# Installed on the host as the only command permitted for the Actions SSH key.
set -euo pipefail
cd /opt/synccanvas
umask 077
exec 9>.lock
flock -w 300 9
[[ ${SSH_ORIGINAL_COMMAND:-} =~ ^sha256:[a-f0-9]{64}$ ]] || exit 2
export APP_IMAGE="ghcr.io/wildprogrammer1000/synccanvas@$SSH_ORIGINAL_COMMAND"
export DOCKER_CONFIG
DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
docker login ghcr.io -u wildprogrammer1000 --password-stdin
docker pull "$APP_IMAGE"
compose() { docker compose -f compose.production.yaml "$@"; }
compose up -d --wait db redis
compose run --rm --no-deps api ./node_modules/.bin/prisma migrate deploy
previous=$(cat current 2>/dev/null || true)
if ! compose up -d --wait --wait-timeout 100; then
  if [[ -n $previous ]]; then
    APP_IMAGE="$previous" compose up -d --wait
  fi
  exit 1
fi
printf '%s\n' "$APP_IMAGE" > current.new
mv current.new current
if [[ -n $previous && $previous != "$APP_IMAGE" ]]; then
  docker image rm "$previous" || true
fi
