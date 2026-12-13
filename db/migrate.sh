#!/bin/sh
# Applies db/migrations/V*.sql that this database hasn't had yet, in order. Run by the `migrate`
# service in docker-compose.yml before the API starts. Uses PGHOST/PGUSER/PGPASSWORD/PGDATABASE.
set -eu
cd "$(dirname "$0")/migrations"
psql -v ON_ERROR_STOP=1 -q -c "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
# Databases created before this script existed were set up by Postgres' initdb with V001 and V002 only.
if [ "$(psql -tAc "SELECT count(*) FROM schema_migrations")" = "0" ] && [ "$(psql -tAc "SELECT to_regclass('public.users') IS NOT NULL")" = "t" ]; then
  psql -q -c "INSERT INTO schema_migrations (version) VALUES ('V001'), ('V002')"
fi
for f in V*.sql; do
  v="${f%%__*}"
  if [ "$(psql -tAc "SELECT 1 FROM schema_migrations WHERE version = '$v'")" != "1" ]; then
    echo "Applying $f"
    psql -v ON_ERROR_STOP=1 -q -1 -f "$f" -c "INSERT INTO schema_migrations (version) VALUES ('$v')"
  fi
done
echo "Database is up to date."
