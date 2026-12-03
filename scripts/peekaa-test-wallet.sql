-- Run only on Peekaa. The installer substitutes a SHA256 digest, never the credential.
begin;
create table app.saqina_test_redemptions(
 order_id uuid primary key, member_id uuid not null, voucher text not null, period text not null,
 used_at timestamptz not null default now(), unique(member_id,voucher,period));
create table app.saqina_test_writer(singleton boolean primary key check(singleton), digest text not null);
insert into app.saqina_test_writer values(true,'__DIGEST__');
alter table app.saqina_test_writer enable row level security;
alter table app.saqina_test_redemptions enable row level security;
revoke all on app.saqina_test_redemptions,app.saqina_test_writer from public,anon,authenticated;
create function public.saqina_test_redeem(p_order uuid,p_member uuid,p_voucher text,p_period text)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare stamp timestamptz;
begin
 if not exists(select 1 from app.saqina_test_writer where digest=encode(sha256(convert_to(current_setting('request.headers',true)::jsonb->>'x-saqina-test-writer','UTF8')),'hex')) then
 raise insufficient_privilege; end if;
 if p_order is null then return null; end if;
 insert into app.saqina_test_redemptions(order_id,member_id,voucher,period)
 values(p_order,p_member,p_voucher,p_period) on conflict do nothing;
 select used_at into strict stamp from app.saqina_test_redemptions
 where order_id=p_order and member_id=p_member and voucher=p_voucher and period=p_period;
 return stamp;
end $$;
revoke all on function public.saqina_test_redeem(uuid,uuid,text,text) from public;
grant execute on function public.saqina_test_redeem(uuid,uuid,text,text) to anon;
create function public.saqina_test_wallet() returns table(order_id uuid,voucher text,period text,used_at timestamptz)
language sql stable security definer set search_path='' as $$
 select order_id,voucher,period,used_at from app.saqina_test_redemptions where member_id=auth.uid()
$$;
revoke all on function public.saqina_test_wallet() from public,anon;
grant execute on function public.saqina_test_wallet() to authenticated;
commit;
