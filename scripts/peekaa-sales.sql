-- Install in Peekaa. Provision one verified staff integration account for the business.
begin;
create table app.saqina_sales_connection(
 actor uuid primary key references auth.users(id),
 business_id uuid not null references public.businesses(id),
 branch_id uuid not null,
 foreign key(branch_id,business_id) references public.branches(id,business_id)
);
create table app.saqina_buyers(
 business_id uuid not null references public.businesses(id),
 buyer uuid not null, client_id uuid not null references public.clients(id),
 primary key(business_id,buyer)
);
alter table app.saqina_buyers enable row level security;
revoke all on app.saqina_buyers from public,anon,authenticated;
create table app.saqina_sales_receipts(
 business_id uuid not null, event_key text not null, payload jsonb not null, sale_id uuid not null references public.sales(id),
 primary key(business_id,event_key)
);
alter table app.saqina_sales_connection enable row level security;
alter table app.saqina_sales_receipts enable row level security;
revoke all on app.saqina_sales_connection,app.saqina_sales_receipts from public,anon,authenticated;
create function public.sync_saqina_order(p_order uuid,p_refund text,p_amount integer,p_time timestamptz,p_member uuid,p_buyer uuid default null,p_email text default null)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,app,pg_temp as $$
declare
 c app.saqina_sales_connection; prior app.saqina_sales_receipts; client uuid; sale uuid; event jsonb; kind text;
 k text := case when p_refund is null then 'sale:'||p_order else 'refund:'||p_refund end;
 envelope jsonb := jsonb_build_array(p_order,p_refund,p_amount,p_time,p_member,p_buyer);
begin
 select x.* into strict c from app.saqina_sales_connection x join public.businesses b on b.id=x.business_id where x.actor=auth.uid() and b.slug='saqina-house';
 if p_order is null or p_amount is null or p_amount<=0 or p_time is null or (p_refund is not null and p_refund !~ '^re_[A-Za-z0-9]+$') then raise exception 'Invalid Saqina event'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_order::text,0));
 select * into prior from app.saqina_sales_receipts where business_id=c.business_id and event_key=k;
 if found then
   if prior.payload<>envelope then raise exception 'Conflicting Saqina event'; end if;
   return prior.sale_id;
 end if;
 if p_refund is null then
   if p_member is not null then
     select l.client_id into client from public.customer_links l join public.customer_identities i on i.id=l.identity_id
       where i.auth_user_id=p_member and l.business_id=c.business_id and l.state='verified';
   end if;
   -- Never identify a loyalty member by email or grant marketing consent.
   if p_buyer is not null then
     perform pg_advisory_xact_lock(hashtextextended(p_buyer::text,1));
     if client is null then
       select m.client_id into client from app.saqina_buyers m join public.clients x
        on x.id=m.client_id and x.business_id=m.business_id
        where m.business_id=c.business_id and m.buyer=p_buyer;
       if client is null then
         insert into public.clients(business_id,full_name,email,marketing_consent)
         values(c.business_id,'Website customer '||left(p_buyer::text,8),nullif(trim(p_email),''),false)
         returning id into client;
         insert into app.saqina_buyers values(c.business_id,p_buyer,client);
       end if;
     end if;
   end if;
   sale := (public.record_quick_sale(c.business_id,p_amount,'card',client,null,c.branch_id,'Saqina website order '||p_order,'saqina:'||k,true,p_time)#>>'{sale,id}')::uuid;
   kind := 'transaction_completed';
 else
   select sale_id into strict sale from app.saqina_sales_receipts where business_id=c.business_id and event_key='sale:'||p_order;
   kind := 'refund_completed';
 end if;
 event := public.ingest_external_commerce_event_v106(c.business_id,c.branch_id,kind,'saqina_house',k,k,p_time,'SGD',
   case when p_refund is null then p_amount else -p_amount end,jsonb_build_object('order',p_order),'integration',null,null,p_order::text);
 perform public.reconcile_external_commerce_event_v106((event->>'event_id')::uuid,sale,'saqina:'||k,
   case when p_refund is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('amount_minor',p_amount)) end);
 insert into app.saqina_sales_receipts values(c.business_id,k,envelope,sale);
 return sale;
end $$;
revoke all on function public.sync_saqina_order(uuid,text,integer,timestamptz,uuid,uuid,text) from public,anon;
grant execute on function public.sync_saqina_order(uuid,text,integer,timestamptz,uuid,uuid,text) to authenticated;
create function public.saqina_sync_ready() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.saqina_sales_connection c
 join public.businesses b on b.id=c.business_id and b.slug='saqina-house'
 join public.branches br on br.business_id=b.id and br.id=c.branch_id and br.active
 where c.actor=auth.uid() and app.has_perm(b.id,'create_sales') and app.has_perm(b.id,'refund_sales')
 and app.can_see_branch(b.id,br.id));
$$;
revoke all on function public.saqina_sync_ready() from public,anon;
grant execute on function public.saqina_sync_ready() to authenticated;
commit;
