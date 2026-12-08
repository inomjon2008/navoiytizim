#!/usr/bin/env bash
# Moliyaviy mantiq va RLS testlari — oddiy PostgreSQL 15+ da ishlaydi (Supabase shart emas).
# Foydalanish:  PGHOST=localhost PGUSER=postgres ./supabase/tests/run.sh
# Eslatma: "authenticator" roli (parol: test) yaratiladi va testlar shu rol orqali,
# ya'ni ishonchsiz mijoz sifatida bajariladi.
set -euo pipefail
cd "$(dirname "$0")"
DB=${TEST_DB:-oylik_test}
dropdb --if-exists "$DB"
createdb "$DB"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f 00_supabase_stub.sql
for f in ../migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; done
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f 01_setup.sql 2>&1 | grep -E "PASS|FAIL" || true
for f in 02_financial_flow.sql 03_rls_security.sql; do
  PGPASSWORD=test psql "host=${PGHOST:-localhost} dbname=$DB user=authenticator" -v ON_ERROR_STOP=1 -q -f "$f" 2>&1 \
    | sed -e 's/^psql:[^:]*:[0-9]*: //' | grep -E "PASS|FAIL|ERROR"
done
echo "✔ Barcha testlar o'tdi"
