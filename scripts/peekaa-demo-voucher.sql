begin;
create or replace function public.saqina_demo_redeem(p_order uuid,p_member uuid,p_voucher uuid,p_period text)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare
 c app.saqina_sales_connection%rowtype;
 customer uuid;
 stamp timestamptz;
begin
 select sc.* into strict c from app.saqina_sales_connection sc
 join public.businesses b on b.id=sc.business_id
 where sc.actor=auth.uid() and b.slug='saqina-house';
 -- Pin the demo to the member on the original paid receipt.
 if not exists(select 1 from app.saqina_test_redemptions
 where order_id='c094a5e1-8b35-4663-b32c-b1afdd25add9' and member_id=p_member )
 then raise insufficient_privilege; end if;
 select l.client_id into strict customer from public.customer_links l
 join public.customer_identities i on i.id=l.identity_id
 where i.auth_user_id=p_member and l.state='verified' and l.business_id=c.business_id;
 perform pg_advisory_xact_lock(hashtextextended(p_order::text,0));
 select used_at into stamp from app.saqina_test_redemptions where order_id=p_order
 and member_id=p_member and voucher=p_voucher::text and period=p_period;
 if found and exists(select 1 from public.tier_benefit_issues_v365 where idem_key=p_order
 and client_id=customer and benefit_id=p_voucher and reversed_at is null) then return stamp; end if;
 if p_period::timestamptz is distinct from
 ((date_trunc('month',now() at time zone 'Asia/Singapore')+interval '1 month') at time zone 'Asia/Singapore')
 or not exists(select 1 from public.tier_benefits_v365 where id=p_voucher and business_id=c.business_id
 and benefit_kind='discount_pct' and max_discount_cents is null and discount_percent=case p_voucher
 when 'd3a740f9-51e2-4a78-ba30-834e986ba25b' then 15
 when '42bcc220-9986-4e21-a29e-bf93be4d07d8' then 20
 when '2ec93424-ae6b-47e8-a816-591e4a6ab6d7' then 10 end and discount_scope='bill'
 and limit_period='month' and limit_count=1 and active and deleted_at is null)
 then raise exception 'Invalid demo voucher or period'; end if;
 insert into app.saqina_test_redemptions(order_id,member_id,voucher,period)
 values(p_order,p_member,p_voucher::text,p_period) returning used_at into stamp;
 perform public.staff_issue_tier_benefit_v365(c.business_id,customer,p_voucher,c.branch_id,p_order);
 if not exists(select 1 from public.tier_benefit_issues_v365 where idem_key=p_order and client_id=customer
 and benefit_id=p_voucher and reversed_at is null) then raise exception 'Missing wallet issue'; end if;
 return stamp;
end $$;
revoke all on function public.saqina_demo_redeem(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.saqina_demo_redeem(uuid,uuid,uuid,text) to authenticated;
create or replace function public.saqina_demo_check()
returns boolean language plpgsql security definer set search_path='' as $$
declare r app.saqina_test_redemptions%rowtype;
begin
 select * into strict r from app.saqina_test_redemptions where order_id='c094a5e1-8b35-4663-b32c-b1afdd25add9';
 if not exists(select 1 from public.tier_benefit_issues_v365 where idem_key=r.order_id and reversed_at is null) then return false; end if;
 return public.saqina_demo_redeem(r.order_id,r.member_id,r.voucher::uuid,r.period)=r.used_at;
end $$;
revoke all on function public.saqina_demo_check() from public,anon;
grant execute on function public.saqina_demo_check() to authenticated;
notify pgrst,'reload schema';
commit;
