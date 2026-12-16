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
# Read the site from the same digest that passed image-check, not SSH input.
docker run --rm --network none --read-only --cap-drop ALL --user node \
  --entrypoint cat "$APP_IMAGE" /etc/synccanvas/nginx.conf > "$DOCKER_CONFIG/site.conf"
compose() { docker compose -f compose.production.yaml "$@"; }
compose up -d --wait db redis
mkdir -p backups
backup="backups/pre-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -rf "$DOCKER_CONFIG"; rm -f "$backup.tmp"' EXIT
compose exec -T db pg_dump -U synccanvas -Fc --no-owner synccanvas > "$backup.tmp"
compose exec -T db pg_restore --list < "$backup.tmp" > /dev/null
mv "$backup.tmp" "$backup"
compose run --rm --no-deps api ./node_modules/.bin/prisma migrate deploy
smoke() {
  compose exec -T api node -e "fetch('http://127.0.0.1:4100/health/metrics',{signal:AbortSignal.timeout(5000)}).then(async r=>{if(!r.ok)process.exit(1);console.log(await r.text())})" >/dev/null &&
    curl --max-time 10 -fsS http://127.0.0.1:13100/ >/dev/null &&
    bash ./nginx-rollout.sh "$DOCKER_CONFIG/site.conf"
}
source ./rollout.sh
rollout
# Keep the last three pre-migration dumps on this small host.
dumps=(backups/pre-*.dump)
while (( ${#dumps[@]} > 3 )); do
  rm -f "${dumps[0]}"
  dumps=("${dumps[@]:1}")
done
