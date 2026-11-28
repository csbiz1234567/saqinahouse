#!/bin/bash
# Starts the real Peekaa web app and identity services in a local-only fixture.
set -euo pipefail
umask 077
scripts_dir="$(cd "$(dirname "$0")" && pwd)"
bash "$scripts_dir/start-peekaa-fixture.sh"
if curl -fsS http://127.0.0.1:4330/runtime-config.js >/dev/null 2>&1 && curl -fsS http://127.0.0.1:4331/health >/dev/null 2>&1 && curl -fsS -I http://127.0.0.1:4332/ >/dev/null 2>&1; then exit 0; fi
[[ "$(uname -sm)" == 'Darwin arm64' ]] || { echo 'This fixture launcher targets Apple Silicon macOS.' >&2; exit 1; }
runtime="${TMPDIR:-/tmp}/saqina-peekaa-identity"
mkdir -p "$runtime"
cd "$runtime"
fetch_archive(){
  local url="$1" digest="$2" archive="$3"
  curl -fsSL "$url" -o "$archive"
  echo "$digest  $archive" | shasum -a 256 -c -
  tar -xf "$archive"
}
if [[ ! -x auth ]]; then fetch_archive https://github.com/supabase/auth/releases/download/v2.199.0/auth-v2.199.0-darwin-arm64.tar.gz e7badf9d61a3d666a814b3da8923cf19a6581707bdbee39f35988c05724b67b0 auth.tar.gz; fi
if [[ ! -x postgrest ]]; then fetch_archive https://github.com/PostgREST/postgrest/releases/download/v16.6/postgrest-v16.6-macos-aarch64.tar.xz 8cde0b4272939cf2f7c8e081068a41e9da4335bfd1d7c94716772a4ee4b324d4 rest.tar.xz; fi
export PGHOST=127.0.0.1 PGPORT=55483 PGUSER=postgres
if [[ "$(psql -XAt -d postgres -c "select count(*) from pg_database where datname='saqina_identity_local'")" == 0 ]]; then createdb saqina_identity_local; fi
psql -Xq -v ON_ERROR_STOP=1 -d saqina_identity_local -c 'create schema if not exists auth'
psql -Xq -v ON_ERROR_STOP=1 -d saqina_peekaa_local <<'SQL'
do $$ begin if not exists(select from pg_roles where rolname='saqina_local_gateway') then create role saqina_local_gateway login noinherit; end if; end $$;
grant anon,authenticated to saqina_local_gateway;
SQL
[[ -s signing-key ]] || openssl rand -hex 32 >signing-key
export GOTRUE_JWT_SECRET="$(cat signing-key)" GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated
export GOTRUE_API_HOST=127.0.0.1 GOTRUE_API_PORT=4331 API_EXTERNAL_URL=http://127.0.0.1:4330/auth/v1 GOTRUE_SITE_URL=http://127.0.0.1:4330
export GOTRUE_DB_DRIVER=postgres GOTRUE_DB_DATABASE_URL='postgresql://postgres@127.0.0.1:55483/saqina_identity_local?search_path=auth' GOTRUE_DB_NAMESPACE=auth
export GOTRUE_EXTERNAL_PHONE_ENABLED=true GOTRUE_EXTERNAL_EMAIL_ENABLED=false GOTRUE_SMS_AUTOCONFIRM=false GOTRUE_SMS_PROVIDER=twilio GOTRUE_SMS_TWILIO_ACCOUNT_SID=local GOTRUE_SMS_TWILIO_AUTH_TOKEN=local GOTRUE_SMS_TWILIO_MESSAGE_SERVICE_SID=local GOTRUE_RATE_LIMIT_SMS_SENT=300
export GOTRUE_SMS_TEST_OTP="$(python3 -c "print(','.join(f'658700{i:04}:719483' for i in range(100)))")"
./auth >auth.log 2>&1 & auth_pid=$!
DYLD_LIBRARY_PATH="$(pg_config --libdir)" PGRST_DB_URI=postgresql://saqina_local_gateway@127.0.0.1:55483/saqina_peekaa_local PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=4332 PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$GOTRUE_JWT_SECRET" ./postgrest >rest.log 2>&1 & rest_pid=$!
trap 'kill "$auth_pid" "$rest_pid" 2>/dev/null || true' EXIT
node "$scripts_dir/peekaa-frame.mjs"
