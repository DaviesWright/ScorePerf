#!/usr/bin/env bash
# Apply hr-platform database migrations to a Postgres database (for example a Neon branch).
#
#   DATABASE_URL=postgres://... hr-platform/db/migrate.sh
#
# Applied files are recorded in public.schema_migrations, so each migration runs once.
# - Empty database: applies db/schema.sql, then every file in db/migrations in filename order.
# - Database that already has the schema but no schema_migrations table (for example a branch
#   set up by hand): set MIGRATE_BASELINE_LIST to a file listing the migration filenames that are
#   already applied (one per line). They are recorded without running, then the rest are applied.
# - Seeds in db/seeds are never applied by this script. Set MIGRATE_SEED=1 to also apply
#   db/seeds/0025_comprehensive_enterprise_seed.sql (demo data) on an empty database.
# Never prints DATABASE_URL.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set}"
DB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q)
# Run one statement with :'name' bound to $2. psql only substitutes variables in script input, not -c.
sql_name() { "${PSQL[@]}" -tA -v name="$2" <<< "$1"; }

has_tracking=$("${PSQL[@]}" -tAc "SELECT to_regclass('public.schema_migrations') IS NOT NULL")
has_schema=$("${PSQL[@]}" -tAc "SELECT to_regclass('public.companies') IS NOT NULL")

if [[ "$has_tracking" != "t" && "$has_schema" == "t" ]]; then
  if [[ -z "${MIGRATE_BASELINE_LIST:-}" || ! -f "${MIGRATE_BASELINE_LIST}" ]]; then
    echo "The database already has the schema but no schema_migrations table." >&2
    echo "Set MIGRATE_BASELINE_LIST to a file of migration filenames that are already applied." >&2
    exit 1
  fi
  "${PSQL[@]}" -c "CREATE TABLE IF NOT EXISTS public.schema_migrations (
    filename TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )"
  echo "Baselining from ${MIGRATE_BASELINE_LIST}"
  while IFS= read -r name; do
    name="$(basename "$name")"
    [[ "$name" == *.sql ]] || continue
    sql_name "INSERT INTO public.schema_migrations (filename) VALUES (:'name') ON CONFLICT DO NOTHING" "$name" >/dev/null
  done < "$MIGRATE_BASELINE_LIST"
fi

"${PSQL[@]}" -c "SET client_min_messages = warning; CREATE TABLE IF NOT EXISTS public.schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"

fresh=0
if [[ "$has_schema" != "t" ]]; then
  echo "Applying schema.sql"
  "${PSQL[@]}" -f "$DB_DIR/schema.sql"
  fresh=1
fi

applied=0
for file in "$DB_DIR"/migrations/*.sql; do
  name="$(basename "$file")"
  done_already=$(sql_name "SELECT 1 FROM public.schema_migrations WHERE filename = :'name'" "$name")
  [[ "$done_already" == "1" ]] && continue
  echo "Applying $name"
  "${PSQL[@]}" -1 -f "$file"
  sql_name "INSERT INTO public.schema_migrations (filename) VALUES (:'name')" "$name" >/dev/null
  applied=$((applied + 1))
done

if [[ "$fresh" == "1" && "${MIGRATE_SEED:-}" == "1" ]]; then
  echo "Applying demo seed 0025"
  "${PSQL[@]}" -f "$DB_DIR/seeds/0025_comprehensive_enterprise_seed.sql"
fi

echo "Migrations applied: $applied"
