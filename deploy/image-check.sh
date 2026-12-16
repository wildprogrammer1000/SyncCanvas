#!/usr/bin/env bash
# Exercise the actual release image on a disposable Compose project.
set -euo pipefail
cd "$(dirname "$0")/.."
export APP_IMAGE="${1:?provide a locally available image}"
docker run --rm --network none --read-only --cap-drop ALL --user node \
  --entrypoint cat "$APP_IMAGE" /etc/synccanvas/nginx.conf | cmp - deploy/nginx.conf
export DB_PASSWORD="$(openssl rand -hex 32)"
export AWS_ACCESS_KEY_ID='' AWS_SECRET_ACCESS_KEY='' AWS_SESSION_TOKEN=''
project="sync-image-$(openssl rand -hex 8)"
compose() { docker compose --env-file /dev/null -p "$project" -f compose.production.yaml "$@"; }
trap 'compose down -v' EXIT
compose up -d --wait --wait-timeout 100 db redis
compose run --rm --no-deps api ./node_modules/.bin/prisma migrate deploy
compose up -d --wait --wait-timeout 100
curl --max-time 10 -fsS http://127.0.0.1:13100/ -o /dev/null
compose exec -T api node -e "fetch('http://127.0.0.1:4100/health/metrics',{signal:AbortSignal.timeout(5000)}).then(async r=>{if(!r.ok)process.exit(1);console.log(await r.text())})" | grep -q '"saveP95Ms"'
curl --max-time 10 -fsS -X POST http://127.0.0.1:14100/demos | grep -Eq '"id":"demo-[A-Za-z0-9_-]{43}"'
echo "Release image: migrations, web, API, Redis trial creation passed."
