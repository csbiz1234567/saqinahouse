-- Disposable local database only. Never run on the merchant database.
begin;
do $$begin
 if current_database() not like 'shreview%' then raise exception 'Requires disposable shreview database'; end if;
end$$;
insert into saqina.products(catalog_key,name,price,physical,available,preorder,visible,min_days,max_days,eta)
values('sqn-test-oil','SQN face oil · sandbox item',2000,10,10,false,false,3,5,'');
create function saqina.test_fulfilment() returns trigger language plpgsql as $$
declare p saqina.products;
begin
 if tg_op='INSERT' then
 update saqina.products set reserved=reserved+new.qty where catalog_key='sqn-test-oil' and available>=new.qty returning * into strict p;
 insert into saqina.orders(id,buyer,peekaa_member,items,total,method,destination,terms)
 values(new.id,new.member,new.member,jsonb_build_array(jsonb_build_object('id',p.id,'name',p.name,'qty',new.qty,'price',p.price,'eta',p.eta,'due',now()+interval '5 days')),new.total,'Delivery','Test only',jsonb_build_object('voucher',new.label));
 elsif old.state='pending' and new.state in ('paid','expired') then
 if new.state='expired' then update saqina.products set reserved=reserved-new.qty where catalog_key='sqn-test-oil'; end if;
 update saqina.orders set payment=initcap(new.state),stage=case when new.state='paid' then 'Pre-order confirmed' else 'Payment expired' end,fulfilment=case when new.state='paid' then 'Awaiting stock' else 'Cancelled' end where id=new.id;
 end if;
 return new;
end $$;
create trigger test_fulfilment after insert or update on saqina.test_orders for each row execute function saqina.test_fulfilment();
commit;
