-- Applied only to the disposable Saqina / Peekaa preview database.
create table if not exists saqina_preview.checkout_drafts (
  device uuid primary key,
  revision bigint not null,
  contents jsonb not null
);
alter table saqina_preview.checkout_drafts add column if not exists writer uuid;
create table if not exists saqina_preview.login_codes (
 hash text primary key, actor uuid not null references auth.users(id), challenge text not null,
 expires_at timestamptz not null default now()+interval '1 minute'
);
-- The published customer application checks verified relationship claims during login.
update app.platform_feature_flags set enabled=true where feature_key='customer_claims';
