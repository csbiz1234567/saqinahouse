-- Apply on Peekaa only. Provision a SHA-256 digest separately in this transaction.
create table app.saqina_report_access(singleton boolean primary key check(singleton), digest bytea not null);
revoke all on app.saqina_report_access from public, anon, authenticated;
alter table app.saqina_report_access enable row level security;
create function public.saqina_sales_report() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 merchant constant uuid := '73c06cf5-1cfa-4977-b7ad-50df172b3757';
 token text := current_setting('request.headers',true)::jsonb->>'x-saqina-report';
begin
 if not exists(select 1 from app.saqina_report_access where digest=sha256(convert_to(token,'UTF8'))) then
   raise insufficient_privilege;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
 'id',s.id,'created',s.occurred_at,'total',s.amount_cents,
 'payment',case when exists(select 1 from public.sales r where r.business_id=merchant and r.reversal_of=s.id) then 'Reversed'
 when p.received>=s.amount_cents and s.amount_cents>0 then 'Paid'
 when p.received>0 then 'Partial' else 'Unconfirmed' end,
 'items',(select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(i.description,i.item_type),'qty',i.qty,'type',i.item_type)),'[]'::jsonb)
 from public.sale_items i where i.business_id=merchant and i.sale_id=s.id)
 ) order by s.occurred_at desc),'[]'::jsonb)
 from public.sales s cross join lateral (
 select sum(amount_cents) filter(where kind='payment') received from public.payments where business_id=merchant and sale_id=s.id
 ) p where s.business_id=merchant and s.counts_as_revenue and s.reversal_of is null
 and coalesce(s.idem_key,'') not like 'saqina:%' and coalesce(s.note,'') not like 'Saqina website order %');
end $$;
revoke all on function public.saqina_sales_report() from public,authenticated;
grant execute on function public.saqina_sales_report() to anon;
