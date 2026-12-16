#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/rollout.sh"
work=$(mktemp -d)
cd "$work"
compose() { docker compose -p "sync-drill-$$" -f compose.yaml "$@"; }
export APP_IMAGE=redis:7-alpine
trap 'compose down -v; rm -rf "$work"' EXIT
cat > compose.yaml <<'YAML'
services:
  probe:
    image: ${APP_IMAGE}
    network_mode: none
    command: ["sh","-c","sleep 180"]
YAML
# Two existing local images as stand-ins, no actual services or ports.
smoke() { compose exec -T probe test -x /usr/local/bin/redis-server; }
rollout
export APP_IMAGE=postgres:16-alpine
result=0
rollout || result=$?
[[ $result == 1 && $(cat current) == redis:7-alpine ]]
smoke
echo "Rollback verified: original container and current pointer restored."
