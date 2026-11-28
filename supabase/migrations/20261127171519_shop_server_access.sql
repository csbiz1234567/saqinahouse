-- Credentials are provisioned separately in the production environment.
create role saqina_runtime login nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
grant usage on schema saqina to saqina_runtime;
grant select, update on saqina.settings to saqina_runtime;
grant select, insert, update on saqina.products, saqina.orders, saqina.subscriptions to saqina_runtime;
grant delete on saqina.subscriptions to saqina_runtime;
grant select, insert on saqina.events to saqina_runtime;
grant usage on sequence saqina.events_id_seq to saqina_runtime;

-- The Vercel API authenticates and authorizes each operation before performing database I/O.
create policy server_settings on saqina.settings to saqina_runtime using (true) with check (true);
create policy server_products on saqina.products to saqina_runtime using (true) with check (true);
create policy server_orders on saqina.orders to saqina_runtime using (true) with check (true);
create policy server_events on saqina.events to saqina_runtime using (true) with check (true);
create policy server_subscriptions on saqina.subscriptions to saqina_runtime using (true) with check (true);

create table saqina.managers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table saqina.managers enable row level security;
grant select on saqina.managers to saqina_runtime;
create policy server_check_managers on saqina.managers for select to saqina_runtime using (true);
