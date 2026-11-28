#!/bin/bash
# Build the shop's dedicated loopback test database from Peekaa's committed schema.
set -eu
export PGHOST=127.0.0.1 PGPORT=55483 PGUSER=postgres
shop_scripts="$(cd "$(dirname "$0")" && pwd)"
peekaa_repo="${PEEKAA_REPO:-$HOME/Downloads/loyalty-main}"
if pg_isready -q; then
  psql -XqAt -d saqina_peekaa_local -c 'select count(*) from saqina_preview.merchant' | rg -qx '1'
  psql -Xq -v ON_ERROR_STOP=1 -d saqina_peekaa_local -f "$shop_scripts/checkout-drafts.sql"
  exit
fi
scratch="$(mktemp -d -t saqina-fixture)"
mkdir "$scratch/scripts"
cp -R "$peekaa_repo/scripts/db-tests" "$scratch/scripts/"
ln -s "$peekaa_repo/db" "$scratch/db"
ln -s "$peekaa_repo/tests" "$scratch/tests"
# Hosted Supabase provides this role. The scratch bootstrap currently omits it.
echo "do \$\$ begin if not exists(select from pg_roles where rolname='supabase_auth_admin') then create role supabase_auth_admin nologin; end if; end \$\$;" >> "$scratch/scripts/db-tests/bootstrap-extras.sql"
env -u DB_TESTS_WORKDIR DB_TESTS_PORT="$PGPORT" node "$scratch/scripts/db-tests/run.mjs" --migrated-only --filter=saqina_preview --keep
createdb -T peekaa_migrated saqina_peekaa_local
psql -Xq -v ON_ERROR_STOP=1 -d saqina_peekaa_local -f "$shop_scripts/peekaa-local.sql"
psql -Xq -v ON_ERROR_STOP=1 -d saqina_peekaa_local -f "$shop_scripts/checkout-drafts.sql"
