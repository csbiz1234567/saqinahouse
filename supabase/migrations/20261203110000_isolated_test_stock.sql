-- Test orders only. No foreign keys or writes to live products or orders.
alter table saqina.test_orders add fulfilment text not null default 'Awaiting stock', add parcels jsonb not null default '[]',add timeline jsonb not null default '[]';
create table saqina.test_stock(singleton boolean primary key check(singleton),physical int not null,reserved int not null check(reserved>=0 and reserved<=physical));
insert into saqina.test_stock values(true,99,0);
alter table saqina.test_stock enable row level security;
grant select,update on saqina.test_stock to saqina_runtime;
create policy runtime_test_stock on saqina.test_stock to saqina_runtime using(true) with check(true);
create function saqina.reserve_test_stock() returns trigger language plpgsql as $$
begin
 if tg_op='INSERT' then
 update saqina.test_stock set reserved=reserved+new.qty where singleton;
 elsif old.state='pending' and new.state='expired' then
 update saqina.test_stock set reserved=reserved-new.qty where singleton;
 end if;
 return new;
end $$;
create trigger reserve_test_stock after insert or update of state on saqina.test_orders for each row execute function saqina.reserve_test_stock();
