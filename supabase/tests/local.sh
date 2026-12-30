#!/bin/sh
# Base descartable con TODAS las migraciones y los tests indicados. Nunca toca la base real.
# Uso: sh supabase/tests/local.sh supabase/tests/<test>.sql …
set -e
B=${PGBIN:-/opt/homebrew/opt/postgresql@16/bin}; D=$(mktemp -d /tmp/pgl.XXXXXX)
trap '"$B"/pg_ctl -D "$D/data" stop >/dev/null 2>&1; rm -rf "$D"' EXIT
"$B"/initdb -D "$D/data" -A trust -U postgres >/dev/null
"$B"/pg_ctl -D "$D/data" -o "-k $D -c listen_addresses='' -c timezone=UTC" -l "$D/log" start >/dev/null
q() { "$B"/psql -q -h "$D" -U postgres -v ON_ERROR_STOP=1 "$@" </dev/null; }
# Cada test migra su propia base: copiar una plantilla perdería los ajustes de base (como la zona horaria).
i=0
for t in "$@"; do
  i=$((i+1)); db="prueba$i"; "$B"/createdb -h "$D" -U postgres "$db"
  q -d "$db" -f supabase/tests/stubs_locales.sql >/dev/null
  for f in supabase/migrations/*.sql; do q -d "$db" -f "$f" >/dev/null 2>"$D/err" || { echo "FALLA $f"; cat "$D/err"; exit 1; }; done
  q -d "$db" -tA -f "$t" 2>&1
done
