insert into public.business_programmes(business_id,kind,active,sort) values(:'business','tiers',true,2) on conflict(business_id,kind) do update set active=true;
insert into public.loyalty_tiers(business_id,name,threshold) values(:'business','Fixture',0) returning id as tier \gset
insert into public.tier_benefits_v365(id,business_id,tier_id,label,limit_count,limit_period,benefit_kind,discount_percent,discount_scope)
values('d3a740f9-51e2-4a78-ba30-834e986ba25b',:'business',:'tier','Demo',1,'month','discount_pct',15,'bill') returning id as benefit \gset
insert into app.saqina_test_redemptions values('c094a5e1-8b35-4663-b32c-b1afdd25add9', :'member','42bcc220-9986-4e21-a29e-bf93be4d07d8','prior',now());
select ((date_trunc('month',now() at time zone 'Asia/Singapore')+interval '1 month') at time zone 'Asia/Singapore') as expiry \gset
set local role authenticated;
select public.saqina_demo_redeem(:'orderid',:'member',:'benefit',:'expiry') as stamp \gset
select 1/(public.saqina_demo_redeem(:'orderid',:'member',:'benefit',:'expiry')=:'stamp')::int as replay;
reset role;
do $$ declare r record; begin
 select * into strict r from app.saqina_test_redemptions where period <> 'prior';
 begin perform public.saqina_demo_redeem(gen_random_uuid(),r.member_id,r.voucher::uuid,r.period);
 raise exception 'reuse accepted'; exception when unique_violation then null; end;
 begin perform public.saqina_demo_redeem(gen_random_uuid(),gen_random_uuid(),r.voucher::uuid,r.period);
 raise exception 'wrong customer accepted'; exception when insufficient_privilege then null; end;
 if (select count(*) from public.tier_benefit_issues_v365 where benefit_id=r.voucher::uuid and reversed_at is null)<>1 then raise exception 'wrong count'; end if;
end $$;
select set_config('request.jwt.claim.sub',:'member',true),set_config('request.jwt.claims',json_build_object('sub',:'member','role','authenticated')::text,true) \g /dev/null
set local role authenticated;
select 1/coalesce((public.customer_get_tier_benefits_v501('saqina-house')->'benefits' @>
 jsonb_build_array(jsonb_build_object('benefit_id',:'benefit'::text,'used',1,'remaining',0,'claimable_now',false,'blocked_reason','used_up')))::int,0) as wallet_used;
rollback;
