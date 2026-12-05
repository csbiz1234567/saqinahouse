select gen_random_uuid() as staff_actor, gen_random_uuid() as sync_staff \gset
insert into auth.users(id,email,created_at,updated_at) values(:'staff_actor','integration@example.test',now(),now());
insert into public.staff(id,business_id,user_id,role,full_name,active,modules,customer_bookable)
values(:'sync_staff',:'business',:'staff_actor','manager','Website sales sync',true,array['sales','till'],false);
insert into public.staff_branches(business_id,staff_id,branch_id) values(:'business',:'sync_staff',:'branch') on conflict do nothing;
update app.saqina_sales_connection set actor=:'staff_actor';
