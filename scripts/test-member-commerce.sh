#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
task_pg_dir=$(mktemp -d /tmp/saqina-member-test.XXXXXX)
cleanup(){ pg_ctl -D "$task_pg_dir/data" -m fast stop >/dev/null 2>&1 || true; }
trap cleanup EXIT
initdb -D "$task_pg_dir/data" --auth-local=trust --auth-host=trust -U saqina_test --no-locale > "$task_pg_dir/init.log"
pg_ctl -D "$task_pg_dir/data" -l "$task_pg_dir/postgres.log" -o "-h 127.0.0.1 -p 45563 -k $task_pg_dir" start
SAQINA_MEMBER_TEST_PORT=45563 node tests/member-commerce.integration.mjs
