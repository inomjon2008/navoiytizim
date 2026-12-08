\set ON_ERROR_STOP 1
set role authenticated;
-- admin: Aziz uchun yangi vazifa, Bobur uchun tasdiqlangan vazifa
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', false);
insert into public.tasks (id, title, employee_id, unit_price, deadline) values ('00000000-0000-0000-0000-00000000aa10', 'Stories', '00000000-0000-0000-0000-0000000000f1', 10000, '2026-11-20');
select public.approve_task('00000000-0000-0000-0000-00000000aa04', '2026-11-24') is not null as bobur_ok;

-- XODIM: Aziz (profil e3)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', false);
select test.eq(public.is_admin(), false, 'xodim admin emas');
select test.eq((select count(*) from public.v_employees)::int, 1, 'xodim faqat o''zini ko''radi');
select test.eq((select count(*) from public.v_tasks where employee_id <> '00000000-0000-0000-0000-0000000000f1')::int, 0, 'begona vazifalar ko''rinmaydi');
select test.eq((select count(*) from public.salary_transactions where employee_id <> '00000000-0000-0000-0000-0000000000f1')::int, 0, 'begona ledger ko''rinmaydi');
select test.eq((select count(*) from public.v_daily_earnings where employee_id <> '00000000-0000-0000-0000-0000000000f1')::int, 0, 'begona kunlik daromad ko''rinmaydi');
select test.eq((select count(*) from public.profiles)::int, 1, 'boshqa profillar ko''rinmaydi');
select test.eq((select remaining from public.v_employee_balances)::bigint, 40000::bigint, 'o''z qoldig''i');
select test.eq((select is_overdue from public.v_tasks where id='00000000-0000-0000-0000-00000000aa10'), true, 'muddati o''tgan belgisi');
do $$ begin
  perform public.approve_task('00000000-0000-0000-0000-00000000aa10');
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [xodim tasdiqlay olmaydi]: %', sqlerrm; end $$;
do $$ begin
  insert into public.bonuses (employee_id, amount, reason) values ('00000000-0000-0000-0000-0000000000f1', 999999, 'o''zimga');
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [xodim bonus qo''sha olmaydi]: %', sqlerrm; end $$;
do $$ begin
  perform public.record_salary_payment('00000000-0000-0000-0000-0000000000f1', 1, gen_random_uuid());
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [xodim to''lov yoza olmaydi]: %', sqlerrm; end $$;
do $$ declare n int; begin
  update public.tasks set unit_price = 99999999 where id = '00000000-0000-0000-0000-00000000aa10';
  get diagnostics n = row_count;
  if n > 0 then raise exception 'FAIL: xodim narxni o''zgartirdi'; end if;
  raise notice 'PASS [xodim narxni o''zgartira olmaydi (0 qator)]';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [xodim narxni o''zgartira olmaydi]: %', sqlerrm; end $$;
-- Xodim o'z vazifasini boshlaydi va topshiradi
select (public.employee_set_task_status('00000000-0000-0000-0000-00000000aa10', 'in_progress')).status;
select (public.employee_set_task_status('00000000-0000-0000-0000-00000000aa10', 'completed')).status;
select test.eq((select awaiting_approval from public.v_tasks where id='00000000-0000-0000-0000-00000000aa10'), true, 'tasdiq kutilmoqda');
select test.eq((select remaining from public.v_employee_balances)::bigint, 40000::bigint, 'tasdiqsiz bajarilgan vazifa hisoblanmaydi');
do $$ begin
  perform public.employee_set_task_status('00000000-0000-0000-0000-00000000aa04', 'in_progress');
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [begona vazifaga tegib bo''lmaydi]: %', sqlerrm; end $$;
do $$ begin
  update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000e3';
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [xodim rol ololmaydi]: %', sqlerrm; end $$;
select (public.update_my_profile('Aziz Karimov', '+998901112233', 'https://example.com/a.jpg')).phone;
select test.eq((select photo_url from public.employees), 'https://example.com/a.jpg', 'rasm xodim kartasiga o''tdi');
select test.eq((select count(*) from public.activity_logs where employee_id <> '00000000-0000-0000-0000-0000000000f1')::int, 0, 'begona jurnal ko''rinmaydi');
select (public.get_dashboard_stats() ->> 'total_employees') as xodim_dashboard_xodimlar;

-- ADMIN: tasdiqlaydi (ish sanasi bugun)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', false);
select test.eq((public.get_dashboard_stats() ->> 'pending_approvals')::int, 1, 'dashboard: tasdiq kutayotganlar');
select public.approve_task('00000000-0000-0000-0000-00000000aa10') is not null;
select test.eq((select remaining from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1')::bigint, 50000::bigint, 'tasdiqdan so''ng +10 000');
select test.eq((select late_count from public.report_employee_performance('2026-11-01','2026-11-30') where employee_id='00000000-0000-0000-0000-0000000000f1'), 1::bigint, 'kechikkan vazifa hisoblandi');
do $$ begin
  perform public.approve_task('00000000-0000-0000-0000-00000000aa04', '2026-12-31');
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [kelajak sanasi/takror]: %', sqlerrm; end $$;

-- SUPER ADMIN: rol boshqaruvi
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', false);
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000e2';
select test.eq((select role::text from public.profiles where id='00000000-0000-0000-0000-0000000000e2'), 'admin', 'super admin rol berdi');
update public.profiles set role = 'employee' where id = '00000000-0000-0000-0000-0000000000e2';
do $$ begin
  update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [o''zini pasaytira olmaydi]: %', sqlerrm; end $$;
update public.app_settings set company_name = 'navtech', allow_overpayment = false;
do $$ begin
  update public.app_settings set timezone = 'Mars/Olympus';
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [noto''g''ri vaqt zonasi]: %', sqlerrm; end $$;

-- Yaxlitlik: har bir vazifa bo'yicha ledger summasi = faol tasdiq summasi
reset role;
