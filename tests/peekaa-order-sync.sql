-- Run in the isolated saqina_sync_local fixture after scripts/peekaa-sales.sql.
\set ON_ERROR_STOP on
begin;
do $$ begin if current_database() <> 'saqina_sync_local' then raise exception 'Local fixture required'; end if; end $$;
select actor as staff_actor,business,branch,token from saqina_preview.merchant \gset
update public.businesses set enabled_modules=enabled_modules || array['reports','customerintel'] where id=:'business';
select gen_random_uuid() as orderid, now()-interval '3 seconds' as paidtime, now() as refundtime \gset
select gen_random_uuid() as member \gset
insert into auth.users(instance_id,id,aud,role,email,phone,phone_confirmed_at,created_at,updated_at)
values('00000000-0000-0000-0000-000000000000',:'member','authenticated','authenticated','fixture@example.test','6581230000',now(),now(),now());
select set_config('request.jwt.claim.sub',:'member',true),set_config('request.jwt.claims',json_build_object('sub',:'member','role','authenticated')::text,true) \g /dev/null
select jsonb_object_agg(document_key,jsonb_build_object('version',document_version,'hash',document_sha256)) as pins from app.customer_legal_documents where active \gset
set local role authenticated;
select public.customer_register_verified_phone_v1279('Fixture Member',date '1995-05-05','female','en',true,true,false,gen_random_uuid()::text,:'pins'::jsonb#>>'{terms,version}',:'pins'::jsonb#>>'{terms,hash}',:'pins'::jsonb#>>'{privacy,version}',:'pins'::jsonb#>>'{privacy,hash}') \g /dev/null
select public.customer_join_business_from_qr_v89(:'token',gen_random_uuid(),true,'join-choice-2026-11-19') \g /dev/null
reset role;
select set_config('request.jwt.claim.sub',:'staff_actor',true),set_config('request.jwt.claims',json_build_object('sub',:'staff_actor','role','authenticated')::text,true) \g /dev/null
set local role authenticated;
select public.sync_saqina_order(:'orderid',null,3200,:'paidtime',:'member') as sale \gset
select public.sync_saqina_order(:'orderid',null,3200,:'paidtime',:'member') = :'sale' as duplicate_ok \gset
select public.sync_saqina_order(:'orderid','re_test123',800,:'refundtime',:'member');
select public.sync_saqina_order(:'orderid','re_test123',800,:'refundtime',:'member');
select public.get_revenue_truth_v106(:'business',current_date-1,current_date+2,:'branch') as report \gset
select 1/(case when (:'report'::jsonb#>>'{totals,known_revenue_minor}')::int=2400 then 1 else 0 end) as net_revenue_verified;
reset role;
select 1/(case when count(*)=1 then 1 else 0 end) as verified_member_sale from public.sales s join public.customer_links l on l.business_id=s.business_id and l.client_id=s.client_id join public.customer_identities i on i.id=l.identity_id where i.auth_user_id=:'member' and s.id=:'sale';
select 1/(case when count(*)=1 and min(amount_cents)=3200 then 1 else 0 end) as native_sale_verified from public.sales where id=:'sale';
select 1/(case when count(*)=1 and sum(amount_minor)=800 then 1 else 0 end) as refund_verified from public.commerce_refund_allocations_v106 where sale_id=:'sale';
-- Website buyers without a verified member link remain separate from loyalty accounts.
select gen_random_uuid() as buyer,gen_random_uuid() as first_order,gen_random_uuid() as next_order \gset
set local role authenticated;
select public.sync_saqina_order(:'first_order',null,1200,:'paidtime',null,:'buyer','buyer@example.test') as first_sale \gset
select public.sync_saqina_order(:'first_order',null,1200,:'paidtime',null,:'buyer','buyer@example.test') as retry_sale \gset
select public.sync_saqina_order(:'next_order',null,1500,:'paidtime',null,:'buyer','buyer@example.test') as next_sale \gset
reset role;
select 1/(case when :'first_sale'=:'retry_sale' and count(*)=2 and count(distinct s.client_id)=1
and bool_and(c.marketing_consent=false) then 1 else 0 end) as repeat_customer_verified
from public.sales s join public.clients c on c.id=s.client_id and c.business_id=s.business_id
where s.id in (:'first_sale',:'next_sale') and c.email='buyer@example.test';
rollback;
