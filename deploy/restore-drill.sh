#!/usr/bin/env bash
# Only the development Compose database; never replace the source database.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose -f compose.yaml exec -T db sh -eu <<'DRILL'
[ "$POSTGRES_DB" = app ] && [ "$POSTGRES_USER" = app ] || exit 2
export PGUSER=app
umask 077
dir=$(mktemp -d)
target="drill_$(date +%s)_$$"
trap 'rm -rf "$dir"' EXIT
createdb -T template0 "$target"
trap 'dropdb "$target"; rm -rf "$dir"' EXIT
pg_dump -Fc --no-owner app > "$dir/db.dump"
pg_restore --exit-on-error --no-owner -d "$target" "$dir/db.dump"
# Compare every public table, independent of heap order. Run without concurrent writes.
for db in app "$target"; do
  psql -XAtq -v ON_ERROR_STOP=1 -d "$db" > "$dir/$db" <<'SQL'
SELECT format('SELECT %L, count(*), md5(string_agg(h, '''' ORDER BY h)) FROM (SELECT md5(row_to_json(t)::text) h FROM public.%I t) hashes', tablename, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
done
test -s "$dir/app"
cmp "$dir/app" "$dir/$target"
cut -d'|' -f1,2 "$dir/app"
echo 'Restore verified: row counts and content hashes match.'
DRILL
