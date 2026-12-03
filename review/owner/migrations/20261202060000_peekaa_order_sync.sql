alter table saqina.orders add column peekaa_member uuid;
create table saqina.peekaa_events(
 event_key text primary key, order_id uuid not null references saqina.orders(id), refund_id text,
 amount integer not null check(amount>0), occurred_at timestamptz not null, synced_at timestamptz
);
alter table saqina.peekaa_events enable row level security;
grant select,insert,update on saqina.peekaa_events to saqina_runtime;
create policy server_peekaa_events on saqina.peekaa_events to saqina_runtime using(true) with check(true);
