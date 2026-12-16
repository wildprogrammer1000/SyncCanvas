#!/usr/bin/env bash
# Run inside the release lock. Only replace this site's regular file, never
# the sites-enabled symlink or global configuration on the shared host.
set -euo pipefail
umask 077
cd /opt/synccanvas
site=/etc/nginx/sites-available/synccanvas
[[ -f $site && ! -L $site && $(readlink -f /etc/nginx/sites-enabled/synccanvas) == "$site" ]]
candidate=${1:?missing site config}
[[ -s $candidate && $(wc -c < "$candidate") -le 65536 ]]
backup=/opt/synccanvas/backups/nginx.previous
replace_site() {
  sudo -n install -o root -g root -m 0644 "$1" "$site.new" &&
    sudo -n mv -T "$site.new" "$site"
}
reload_site() {
  sudo -n nginx -t && sudo -n systemctl reload nginx
}
verify_site() {
  # Graceful reload may briefly serve requests from the old workers.
  for delay in 0 1 2; do
    sleep "$delay"
    if python3 ./smoke.py; then return 0; fi
  done
  return 1
}
rollback_site() {
  local result=$?
  trap - EXIT HUP INT TERM
  echo "SyncCanvas Nginx check failed; restoring previous configuration" >&2
  if ! replace_site "$backup" || ! reload_site; then
    echo "Nginx rollback failed: inspect $backup" >&2
  fi
  exit "$result"
}
if cmp -s "$candidate" "$site"; then
  verify_site
  exit 0
fi
mkdir -p backups
cp "$site" "$backup.tmp"
mv "$backup.tmp" "$backup"
trap rollback_site EXIT
trap 'exit 1' HUP INT TERM
replace_site "$candidate"
reload_site
verify_site
trap - EXIT HUP INT TERM
echo "SyncCanvas Nginx configuration verified."
