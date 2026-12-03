-- Review opening balances before applying. Run in a single transaction with writes paused.
alter table saqina.products
 add physical integer not null default 0 check(physical>=0),
 add reserved integer not null default 0 check(reserved>=0),
 add incoming integer not null default 0 check(incoming>=0),
 add preorder boolean not null default true,
 add visible boolean not null default true,
 add threshold integer not null default 5 check(threshold>=0),
 add description text not null default '', add size text, add variant text,
 add min_days int, add max_days int, add business boolean not null default false,
 add revision integer not null default 0,
 add check((min_days is null and max_days is null) or (min_days is not null and max_days is not null and min_days between 0 and max_days and max_days<=365));
alter table saqina.orders add payment text not null default 'Pending', add fulfilment text not null default 'Awaiting stock', add parcels jsonb not null default '[]';
update saqina.orders set payment=case stage when 'Awaiting payment' then 'Pending' when 'Payment expired' then 'Expired' else 'Paid' end,
 fulfilment=case stage when 'Completed' then 'Delivered' when 'Payment expired' then 'Cancelled' else 'Awaiting stock' end;
-- Existing shop sold overseas allocations. Reconcile in-flight legacy parcels before enabling.
update saqina.products p set reserved=coalesce((select sum((i->>'qty')::int) from saqina.orders o cross join lateral jsonb_array_elements(o.items) i where i->>'id'=p.id::text and o.fulfilment='Awaiting stock'),0);
update saqina.products set incoming=available+reserved;
create table saqina.activity(id bigint generated always as identity primary key, at timestamptz default now(), actor text not null, action text not null, details jsonb not null);
create table saqina.photos(id uuid primary key default gen_random_uuid(), image bytea not null check(octet_length(image)<=160000));
alter table saqina.activity enable row level security;
alter table saqina.photos enable row level security;
grant select,insert on saqina.activity,saqina.photos to saqina_runtime;
grant usage on sequence saqina.activity_id_seq to saqina_runtime;
create policy runtime_only on saqina.activity to saqina_runtime using(true) with check(true);
create policy runtime_only on saqina.photos to saqina_runtime using(true) with check(true);
create function saqina.balance() returns trigger language plpgsql as $$
begin
 new.available:=new.physical+case when new.preorder then new.incoming else 0 end-new.reserved;
 if new.available<0 then raise exception 'Insufficient inventory' using errcode='23514'; end if;
 if new.min_days is not null then new.eta:=new.min_days||'–'||new.max_days||case when new.business then ' business days' else ' calendar days' end; end if;
 new.revision:=new.revision+1;
 insert into saqina.activity(actor,action,details) values(coalesce(nullif(current_setting('shop.actor',true),''),'Checkout'),coalesce(nullif(current_setting('shop.reason',true),''),'Reservation'),jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new)));
 return new;
end $$;
create trigger product_balance before insert or update on saqina.products for each row execute function saqina.balance();
