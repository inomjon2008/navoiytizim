-- postgres (superuser) sifatida: foydalanuvchilar, rollar, bo'limlar, xodimlar
create schema if not exists test;
grant usage on schema test to authenticated;
create or replace function test.eq(actual anyelement, expected anyelement, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'FAIL [%]: kutilgan %, olindi %', label, expected, actual; end if;
  raise notice 'PASS [%] = %', label, actual;
end $$;
grant execute on all functions in schema test to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'super@demo.uz', '{"full_name":"Sardor Super"}'),
 ('00000000-0000-0000-0000-0000000000a2', 'admin@demo.uz', '{"full_name":"Akmal Admin"}'),
 ('00000000-0000-0000-0000-0000000000e1', 'aziz@demo.uz',  '{"full_name":"Aziz Karimov"}'),
 ('00000000-0000-0000-0000-0000000000e2', 'bobur@demo.uz', '{"full_name":"Bobur Aliyev"}');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a2';
select test.eq((select count(*) from public.profiles)::int, 4, 'profillar trigger orqali yaratildi');

insert into public.departments (id, name) values ('00000000-0000-0000-0000-0000000000d1', 'SMM');
insert into public.task_categories (id, name, default_price) values
 ('00000000-0000-0000-0000-0000000000c1', 'Instagram post', 20000),
 ('00000000-0000-0000-0000-0000000000c2', 'Video montaj', 50000);
-- Aziz: email bo'yicha avtomatik bog'lanishni sinash uchun avval xodim, keyin user
insert into public.employees (id, full_name, position, department_id, email, hired_at)
values ('00000000-0000-0000-0000-0000000000f1', 'Aziz Karimov', 'SMM mutaxassis', '00000000-0000-0000-0000-0000000000d1', 'AZIZ2@demo.uz', '2026-01-10'),
       ('00000000-0000-0000-0000-0000000000f2', 'Bobur Aliyev', 'Mobilograf', '00000000-0000-0000-0000-0000000000d1', null, '2026-02-01'),
       ('00000000-0000-0000-0000-0000000000f3', 'Dilnoza Rahimova', 'Menejer', null, null, '2026-11-10');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e3', 'aziz2@demo.uz');
select test.eq((select profile_id from public.employees where id='00000000-0000-0000-0000-0000000000f1'),
               '00000000-0000-0000-0000-0000000000e3'::uuid, 'email bo''yicha avtomatik bog''lash');
update public.employees set profile_id = '00000000-0000-0000-0000-0000000000e2' where id = '00000000-0000-0000-0000-0000000000f2';
update public.employees set salary_type = 'fixed', base_salary = 3000000 where id = '00000000-0000-0000-0000-0000000000f3';
select public.app_today() as bugun;
