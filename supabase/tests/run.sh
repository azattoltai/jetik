#!/usr/bin/env bash
# Дерекқор тесттері: бос Postgres-ке миграциялар мен сұрақтарды README-дегі ретпен
# жүктеп, supabase/tests/*.test.sql файлдарын орындайды.
# Қолдану: DATABASE_URL=postgres://postgres@localhost:5432/postgres bash supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DATABASE_URL:?DATABASE_URL орнатылмаған}"
PSQL=(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 --set=client_min_messages=warning)

run() { echo "▶ $1"; PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$1"; }

run tests/00_supabase_stubs.sql
run migrations/0001_schema.sql
run migrations/0002_functions.sql
# 0003_cron.sql: pg_cron керек, тестте өткізіп жібереміз
run seed.sql
run migrations/0004_game.sql
run seed_batch2.sql
# 0005-тен кейінгі барлық миграциялар, содан кейін қосымша сұрақтар
for f in migrations/*.sql; do
  n=$(basename "$f" | cut -c1-4)
  if [ "$((10#$n))" -ge 5 ]; then run "$f"; fi
done
for f in seed_batch*.sql; do
  [ "$f" = seed_batch2.sql ] || run "$f"
done

failed=0
for t in tests/*.test.sql; do
  if run "$t"; then echo "  ✓ $t"; else echo "  ✗ $t"; failed=1; fi
done
exit $failed
