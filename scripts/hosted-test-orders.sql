-- Private test orders and voucher reservations. Live orders and inventory use separate tables.
create table if not exists saqina.test_orders (
 id uuid primary key, member uuid not null, voucher text not null, period text not null,
 label text not null, percent integer not null check(percent between 1 and 100),
 qty integer not null check(qty between 1 and 99), subtotal integer not null,
 total integer not null check(total between 0 and subtotal), session_id text unique,
 state text not null default 'pending' check(state in ('pending','paid','expired')),
 created_at timestamptz not null default now(), paid_at timestamptz
);
create unique index if not exists test_voucher_reservation on saqina.test_orders(member,voucher,period) where state in ('pending','paid');
grant select,insert,update on saqina.test_orders to saqina_runtime;
