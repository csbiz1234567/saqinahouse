export PGHOST=127.0.0.1 PGPORT=55483 PGUSER=postgres PGDATABASE=saqina_sync_fixture
set -eo pipefail
{ head -17 tests/peekaa-order-sync.sql | sed -E "s/saqina_sync_local/saqina_sync_fixture/g;14s/_v1279//;14s/,:'pins'.*\)/)/;15s/,true,'join-choice-2026-11-19'//" |sed '/^select actor/r tests/demo-staff.sql'
sed -n '3,5p' scripts/peekaa-test-wallet.sql
sed '1d;$d' scripts/peekaa-demo-voucher.sql
cat tests/demo-wallet.sql; } |psql -Xq
