# Sourced by release.sh under the deployment lock and by rollback-drill.sh.
rollout() {
  local previous obsolete
  previous=$(cat current 2>/dev/null || true)
  obsolete=$(cat previous 2>/dev/null || true)
  if ! compose up -d --wait --wait-timeout 100 || ! smoke; then
    if [[ -n $previous && $previous != "$APP_IMAGE" ]]; then
      echo "Release failed; restoring previous image" >&2
      APP_IMAGE="$previous" compose up -d --wait --wait-timeout 100 || return 2
    fi
    return 1
  fi
  if [[ -n $previous && $previous != "$APP_IMAGE" ]]; then
    printf '%s\n' "$previous" > previous.new
    mv previous.new previous
  fi
  printf '%s\n' "$APP_IMAGE" > current.new
  mv current.new current
  if [[ $obsolete == ghcr.io/wildprogrammer1000/synccanvas@sha256:* &&
        $obsolete != "$previous" && $obsolete != "$APP_IMAGE" ]]; then
    docker image rm "$obsolete" || true
  fi
}
