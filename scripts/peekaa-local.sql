-- Fixture for the disposable local Peekaa schema only.
begin;
do $$ begin
 if current_database() <> 'saqina_peekaa_local' then raise exception 'Use the isolated fixture database'; end if;
end $$;
create schema saqina_preview;
insert into vault.secrets(name,secret) values ('v197_join_qr_secret',gen_random_uuid()::text || gen_random_uuid()::text);
create table saqina_preview.merchant (business uuid primary key, branch uuid, staff uuid, actor uuid, token text);
create table saqina_preview.orders (id uuid primary key, device uuid not null, actor uuid not null, client uuid not null, sale uuid not null, merchandise integer not null, delivery integer not null);
create table saqina_preview.operations (id uuid primary key, order_id uuid not null references saqina_preview.orders, merchandise integer, delivery integer);
create table saqina_preview.sessions (device uuid primary key, actor uuid not null, client uuid not null);
create sequence saqina_preview.phone start 1;
update app.platform_feature_flags set enabled=true where feature_key in ('customer_phone_registration','customer_phone_otp','customer_wallet');
do $fixture$
declare
 v_owner uuid:=gen_random_uuid(); v_business uuid:=gen_random_uuid(); v_branch uuid:=gen_random_uuid();
 v_staff uuid; v_config uuid:=gen_random_uuid(); v_points_programme uuid;
begin
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,
                         email_confirmed_at,created_at,updated_at)
  values('00000000-0000-0000-0000-000000000000',v_owner,'authenticated','authenticated',
         'p0-refund-'||substr(v_owner::text,1,8)||'@example.test','',now(),now(),now());

  insert into public.businesses(id,name,slug,industry,is_synthetic,enabled_modules)
  values(v_business,'Saqina House','saqina-local','test',true,
         array['dashboard','clients','sales','till','loyalty','retention']);
  insert into public.staff(business_id,user_id,role,full_name,active)
  values(v_business,v_owner,'owner','P0 owner',true) returning id into v_staff;
  insert into public.branches(id,business_id,name,is_default,active)
  values(v_branch,v_business,'P0 main',true,true);
  update public.business_workspace_controls_v94
     set approval_status='approved',version=version+1,decided_by=v_owner,
         decided_at=clock_timestamp(),decision_reason='P0 rollback proof',updated_at=clock_timestamp()
   where business_id=v_business;
  insert into public.business_subscription_lifecycle_v94(business_id,workspace_paused)
  values(v_business,false)
  on conflict(business_id) do update set workspace_paused=false;
  -- v620: business_operational_v620 additionally requires a paid (or trialing) subscriptions
  -- row on top of the approved+unpaused workspace above.
  insert into public.subscriptions(business_id,status,payment_status,current_period_end)
  values(v_business,'active','paid',now() + interval '30 days')
  on conflict(business_id) do update
    set status='active', payment_status='paid', current_period_end=now() + interval '30 days';

  perform set_config('request.jwt.claim.sub',v_owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',v_owner,'role','authenticated')::text,true);

  insert into public.firm_config_versions(id,business_id,version_no,status,source,snapshot_hash,created_by)
  values(v_config,v_business,1,'draft','manual',md5('p0-refund-proof'),v_owner);
  insert into public.loyalty_program_versions(
    config_version_id,business_id,kind,loyalty_model,active,
    earn_points_per_dollar,redeem_points,reward_credit_cents,tier_basis,expiry_mode)
  values(v_config,v_business,'points','points_tiers',true,1,800,0,'points_earned','none');
  update public.firm_config_versions set status='published',published_at=clock_timestamp()
   where id=v_config;
  insert into public.loyalty_programs(
    business_id,kind,active,loyalty_model,configuration_status,current_config_version_id)
  values(v_business,'points',true,'points_tiers','published',v_config);
  perform set_config('app.v79_system_transition','on',true);
  update public.businesses set active_config_version_id=v_config where id=v_business;
  perform set_config('app.v79_system_transition','',true);
  select id into v_points_programme from public.business_programmes
   where business_id=v_business and kind='points';
  update public.business_programmes set active=true where id=v_points_programme;


 update public.businesses set join_enabled=true where id=v_business;
 insert into saqina_preview.merchant values(v_business,v_branch,v_staff,v_owner,
 public.business_create_customer_join_qr_v89(v_business,null)->>'join_token');
end $fixture$;
commit;
