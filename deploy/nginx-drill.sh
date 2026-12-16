#!/usr/bin/env bash
# Exercise the real file swap and rollback in an isolated Linux filesystem.
set -euo pipefail
cd "$(dirname "$0")/.."
docker run --rm -i --network none -v "$PWD/deploy:/source:ro" \
  --entrypoint bash nginx:stable-bookworm -seu <<'DRILL'
mkdir -p /opt/synccanvas /etc/nginx/sites-{available,enabled}
cd /opt/synccanvas
site=/etc/nginx/sites-available/synccanvas
ln -s "$site" /etc/nginx/sites-enabled/synccanvas
cert=/etc/letsencrypt/live/synccanvas.seungjuh.com
mkdir -p "$cert"
touch /etc/letsencrypt/options-ssl-nginx.conf
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=synccanvas.seungjuh.com" \
  -keyout "$cert/privkey.pem" -out "$cert/fullchain.pem" 2>/dev/null
ln -sf "$site" /etc/nginx/conf.d/default.conf
echo '# original' > "$site"
cp /source/nginx.conf next
echo 'invalid_directive;' > invalid
sudo() { shift; "$@"; }
systemctl() { echo reload >> calls; }
python3() { [[ ! -e unhealthy ]]; }
export -f sudo systemctl python3
for candidate in invalid next; do
  if [[ $candidate == next ]]; then touch unhealthy; fi
  if bash /source/nginx-rollout.sh "$candidate"; then exit 1; fi
  grep -qx '# original' "$site"
  rm -f unhealthy
done
bash /source/nginx-rollout.sh next
cmp next "$site"
grep -qx '# original' backups/nginx.previous
cp calls prior
bash /source/nginx-rollout.sh next
cmp calls prior
test -L /etc/nginx/sites-enabled/synccanvas
echo "Nginx rollback, successful swap and unchanged configuration verified."
DRILL
