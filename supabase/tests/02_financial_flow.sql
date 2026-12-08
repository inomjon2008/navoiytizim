\set ON_ERROR_STOP 1
-- Admin sifatida (authenticator -> authenticated, ishonchli chaqiruvchi EMAS)
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', false);
select test.eq(public.is_admin(), true, 'admin rol');

-- Spetsifikatsiyadagi misol: Aziz
insert into public.tasks (id, title, category_id, employee_id, quantity, unit_price) values
 ('00000000-0000-0000-0000-00000000aa01', 'Instagram postlar', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1', 2, 20000),
 ('00000000-0000-0000-0000-00000000aa02', 'Video montaj',      '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000f1', 1, 50000),
 ('00000000-0000-0000-0000-00000000aa03', 'Instagram postlar', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1', 3, 20000),
 ('00000000-0000-0000-0000-00000000aa04', 'Bobur video',       '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000f2', 1, 150000);
select test.eq((select count(*) from public.task_assignments)::int, 4, 'biriktirish tarixi yozildi');

select public.approve_task('00000000-0000-0000-0000-00000000aa01', '2026-11-23');
select public.approve_task('00000000-0000-0000-0000-00000000aa02', '2026-11-23');
insert into public.bonuses (employee_id, type, amount, reason, bonus_date)
  values ('00000000-0000-0000-0000-0000000000f1', 'performance', 30000, 'Qo''shimcha bonus', '2026-11-23');
select public.approve_task('00000000-0000-0000-0000-00000000aa03', '2026-11-24');
insert into public.bonuses (id, employee_id, type, amount, reason, bonus_date)
  values ('00000000-0000-0000-0000-00000000bb02', '00000000-0000-0000-0000-0000000000f1', 'extra_work', 20000, 'Qo''shimcha to''lov', '2026-11-24');

select test.eq((select total_amount from public.v_daily_earnings where employee_id='00000000-0000-0000-0000-0000000000f1' and work_date='2026-11-23'), 120000::bigint, '23-noyabr kunlik = 120 000');
select test.eq((select total_amount from public.v_daily_earnings where employee_id='00000000-0000-0000-0000-0000000000f1' and work_date='2026-11-24'), 80000::bigint, '24-noyabr kunlik = 80 000');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 200000::bigint, 'jami = 200 000');
select test.eq((select task_count from public.v_daily_earnings where employee_id='00000000-0000-0000-0000-0000000000f1' and work_date='2026-11-23'), 2::bigint, '23-noyabr vazifalar soni');

-- Ikki marta tasdiqlash taqiqlangan
do $$ begin
  perform public.approve_task('00000000-0000-0000-0000-00000000aa01');
  raise exception 'FAIL: ikkinchi tasdiq o''tib ketdi';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS [takroriy tasdiq rad etildi]: %', sqlerrm;
end $$;

-- Tasdiqlangan vazifani tahrirlash: 2 -> 3 dona (+20 000)
update public.tasks set quantity = 3 where id = '00000000-0000-0000-0000-00000000aa01';
select test.eq((select total_amount from public.v_daily_earnings where employee_id='00000000-0000-0000-0000-0000000000f1' and work_date='2026-11-23'), 140000::bigint, 'tahrirdan so''ng 23-noyabr = 140 000');
select test.eq((select amount from public.task_completions where task_id='00000000-0000-0000-0000-00000000aa01' and revoked_at is null), 60000::bigint, 'tasdiq surati yangilandi');

-- Sanani ko'chirish: 23 -> 22 noyabr
update public.tasks set work_date = '2026-11-22' where id = '00000000-0000-0000-0000-00000000aa01';
select test.eq((select total_amount from public.v_daily_earnings where employee_id='00000000-0000-0000-0000-0000000000f1' and work_date='2026-11-23'), 80000::bigint, 'ko''chirishdan so''ng 23-noyabr = 80 000');
select test.eq((select total_amount from public.v_daily_earnings where employee_id='00000000-0000-0000-0000-0000000000f1' and work_date='2026-11-22'), 60000::bigint, '22-noyabr = 60 000');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 220000::bigint, 'jami = 220 000');

-- Boshqa xodimga o'tkazish (tasdiqlangan)
update public.tasks set employee_id = '00000000-0000-0000-0000-0000000000f2' where id = '00000000-0000-0000-0000-00000000aa02';
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 170000::bigint, 'Aziz o''tkazishdan so''ng = 170 000');
update public.tasks set employee_id = '00000000-0000-0000-0000-0000000000f1' where id = '00000000-0000-0000-0000-00000000aa02';
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f2'), 0::bigint, 'Bobur qaytgandan so''ng = 0');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 220000::bigint, 'Aziz qaytgandan so''ng = 220 000');

-- Bekor qilish -> hisobdan chiqadi
update public.tasks set status = 'cancelled' where id = '00000000-0000-0000-0000-00000000aa03';
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 160000::bigint, 'bekor qilingan vazifa hisobdan chiqdi');
select test.eq((select count(*) from public.task_completions where task_id='00000000-0000-0000-0000-00000000aa03' and revoked_at is null)::int, 0, 'tasdiq avtomatik bekor');
do $$ begin
  perform public.approve_task('00000000-0000-0000-0000-00000000aa03');
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [bekor qilinganni tasdiqlab bo''lmaydi]: %', sqlerrm; end $$;

-- RPC orqali tasdiqni bekor qilish va qayta tasdiqlash
select public.revoke_task_approval('00000000-0000-0000-0000-00000000aa02', 'Sifat yetarli emas');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 110000::bigint, 'revoke -> 110 000');
select public.approve_task('00000000-0000-0000-0000-00000000aa02', '2026-11-23');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 160000::bigint, 'qayta tasdiq -> 160 000');

-- Bonusni bekor qilish
update public.bonuses set status = 'cancelled', cancel_reason = 'Xato' where id = '00000000-0000-0000-0000-00000000bb02';
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 140000::bigint, 'bonus bekor -> 140 000');
do $$ begin
  update public.bonuses set amount = 1 where id = '00000000-0000-0000-0000-00000000bb02';
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [bekor bonus o''zgarmaydi]: %', sqlerrm; end $$;
do $$ begin
  delete from public.bonuses where id = '00000000-0000-0000-0000-00000000bb02';
  if found then raise exception 'FAIL: bonus o''chdi'; end if;
  raise notice 'PASS [bonusni o''chirish huquqi yo''q (RLS)]';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [bonus o''chmaydi]: %', sqlerrm; end $$;

-- TO'LOVLAR
select test.eq((select remaining from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 140000::bigint, 'qoldiq 140 000');
select (public.record_salary_payment('00000000-0000-0000-0000-0000000000f1', 100000, '11111111-0000-0000-0000-000000000001', null, 'cash', '2026-11-01', 'Avans')).amount;
select test.eq((select remaining from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 40000::bigint, 'to''lovdan so''ng qoldiq 40 000');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 140000::bigint, 'to''lov ishlab topilganni kamaytirmaydi');
-- idempotent takror
select public.record_salary_payment('00000000-0000-0000-0000-0000000000f1', 100000, '11111111-0000-0000-0000-000000000001');
select test.eq((select count(*) from public.salary_payments)::int, 1, 'idempotent: takroriy so''rov yangi to''lov yaratmadi');
do $$ begin
  perform public.record_salary_payment('00000000-0000-0000-0000-0000000000f1', 50000, gen_random_uuid());
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [qoldiqdan ortiq to''lov rad etildi]: %', sqlerrm; end $$;
do $$ begin
  perform public.record_salary_payment('00000000-0000-0000-0000-0000000000f1', 100000, gen_random_uuid());
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [30s ichida takroriy summa]: %', sqlerrm; end $$;
select public.record_salary_payment('00000000-0000-0000-0000-0000000000f1', 40000, gen_random_uuid(), null, 'card');
select test.eq((select remaining from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 0::bigint, 'to''liq to''landi -> 0');
select public.void_salary_payment((select id from public.salary_payments where amount = 40000), 'Noto''g''ri kiritildi');
select test.eq((select remaining from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f1'), 40000::bigint, 'void -> qoldiq 40 000');
do $$ begin
  update public.salary_payments set amount = 1;
  raise notice 'PASS [to''lovni to''g''ridan-to''g''ri o''zgartirish: RLS hech narsa yangilamadi]';
exception when others then raise notice 'PASS [to''lov o''zgarmaydi]: %', sqlerrm; end $$;
select test.eq((select sum(amount) from public.salary_payments)::bigint, 140000::bigint, 'to''lov summalari o''zgarmadi');

-- Ledger o'zgarmas
do $$ begin
  insert into public.salary_transactions (employee_id, kind, amount, work_date, task_id) values ('00000000-0000-0000-0000-0000000000f1','task',999,'2026-11-24','00000000-0000-0000-0000-00000000aa01');
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [ledgerga mijoz yoza olmaydi]: %', sqlerrm; end $$;

-- Fiks oylik: Dilnoza, 10-noyabrdan, 3 000 000 -> 21/30
select * from public.accrue_base_salaries('2026-11-01');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f3'), 2100000::bigint, 'fiks oylik proporsional 2 100 000');
select count(*) from public.accrue_base_salaries('2026-11-01');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f3'), 2100000::bigint, 'qayta ishga tushirish takrorlamadi');
update public.employees set base_salary = 3300000 where id = '00000000-0000-0000-0000-0000000000f3';
select count(*) from public.accrue_base_salaries('2026-11-01');
select test.eq((select total_earned from public.v_employee_balances where employee_id='00000000-0000-0000-0000-0000000000f3'), 2310000::bigint, 'oklad o''zgarishi tuzatish bilan 2 310 000');

-- O'chirish qoidalari
insert into public.tasks (id, title, employee_id, unit_price) values ('00000000-0000-0000-0000-00000000aa09', 'Vaqtinchalik', '00000000-0000-0000-0000-0000000000f2', 1000);
delete from public.tasks where id = '00000000-0000-0000-0000-00000000aa09';
select test.eq((select count(*) from public.tasks where id='00000000-0000-0000-0000-00000000aa09')::int, 0, 'tarixsiz vazifa o''chdi');
do $$ begin
  delete from public.tasks where id = '00000000-0000-0000-0000-00000000aa01';
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [moliyaviy tarixli vazifa o''chmaydi]: %', sqlerrm; end $$;

-- Hisobotlar
select test.eq((select sum(total_amount) from public.report_earnings_by_period('2026-11-01','2026-11-30','day'))::bigint, 2450000::bigint, 'hisobot kunlik jami');
select test.eq((select count(*) from public.report_earnings_by_period('2026-11-01','2026-11-30','day'))::int, 30, 'hisobot 30 kun');
select test.eq((select sum(total_amount) from public.report_earnings_by_period('2026-11-01','2026-11-30','week'))::bigint, 2450000::bigint, 'hisobot haftalik jami');
select period_start, total_amount, paid_amount from public.report_earnings_by_period('2026-10-01','2026-11-30','month');
select full_name, task_count, total_amount, paid_amount, avg_per_day from public.report_employee_performance('2026-11-01','2026-11-30');
select * from public.report_department_summary('2026-11-01','2026-11-30');
select * from public.report_category_summary('2026-11-01','2026-11-30');
select public.get_dashboard_stats();
select employee_name, month, total_amount, paid_amount, month_remaining from public.v_monthly_earnings;
select count(*) as jurnal_yozuvlari from public.activity_logs;
-- Admin rolni o'zgartira olmaydi
do $$ begin
  update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a2';
  raise exception 'FAIL';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS [admin o''z rolini oshira olmaydi]: %', sqlerrm; end $$;
