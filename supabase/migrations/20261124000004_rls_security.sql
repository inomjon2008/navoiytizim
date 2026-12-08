-- =====================================================================
-- Smart Oylik — 4/5: Row Level Security va huquqlar
--  • Super admin — hammasi
--  • Admin       — xodimlar, vazifalar, bonuslar, to'lovlar, hisobotlar
--  • Xodim       — faqat o'z profili va o'z moliyaviy yozuvlari
-- Moliyaviy jadvallarga (ledger, tasdiqlar, to'lovlar) mijoz to'g'ridan-to'g'ri
-- yoza olmaydi — faqat SECURITY DEFINER funksiyalar orqali.
-- =====================================================================

alter table public.app_settings        enable row level security;
alter table public.profiles            enable row level security;
alter table public.departments         enable row level security;
alter table public.employees           enable row level security;
alter table public.task_categories     enable row level security;
alter table public.tasks               enable row level security;
alter table public.task_assignments    enable row level security;
alter table public.task_completions    enable row level security;
alter table public.bonuses             enable row level security;
alter table public.salary_transactions enable row level security;
alter table public.salary_payments     enable row level security;
alter table public.activity_logs       enable row level security;

-- ---------------------------------------------------------------------
-- app_settings
-- ---------------------------------------------------------------------
create policy app_settings_select on public.app_settings
  for select to authenticated using (true);
create policy app_settings_update on public.app_settings
  for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
create policy profiles_update_super on public.profiles
  for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- ---------------------------------------------------------------------
-- departments, task_categories — hamma o'qiydi, admin yozadi
-- ---------------------------------------------------------------------
create policy departments_select on public.departments
  for select to authenticated using (true);
create policy departments_insert on public.departments
  for insert to authenticated with check ((select public.is_admin()));
create policy departments_update on public.departments
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy departments_delete on public.departments
  for delete to authenticated using ((select public.is_admin()));

create policy task_categories_select on public.task_categories
  for select to authenticated using (true);
create policy task_categories_insert on public.task_categories
  for insert to authenticated with check ((select public.is_admin()));
create policy task_categories_update on public.task_categories
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy task_categories_delete on public.task_categories
  for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- employees
-- ---------------------------------------------------------------------
create policy employees_select on public.employees
  for select to authenticated
  using ((select public.is_admin()) or profile_id = (select auth.uid()));
create policy employees_insert on public.employees
  for insert to authenticated with check ((select public.is_admin()));
create policy employees_update on public.employees
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy employees_delete on public.employees
  for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- tasks — admin boshqaradi; xodim o'zinikini ko'radi
-- (xodim holatni faqat employee_set_task_status() orqali o'zgartiradi)
-- ---------------------------------------------------------------------
create policy tasks_select on public.tasks
  for select to authenticated
  using ((select public.is_admin()) or employee_id = (select public.current_employee_id()));
create policy tasks_insert on public.tasks
  for insert to authenticated with check ((select public.is_admin()));
create policy tasks_update on public.tasks
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy tasks_delete on public.tasks
  for delete to authenticated using ((select public.is_admin()));

create policy task_assignments_select on public.task_assignments
  for select to authenticated
  using ((select public.is_admin()) or employee_id = (select public.current_employee_id()));

create policy task_completions_select on public.task_completions
  for select to authenticated
  using ((select public.is_admin()) or employee_id = (select public.current_employee_id()));

-- ---------------------------------------------------------------------
-- bonuses — admin qo'shadi/tahrirlaydi (o'chirish yo'q), xodim o'zinikini ko'radi
-- ---------------------------------------------------------------------
create policy bonuses_select on public.bonuses
  for select to authenticated
  using ((select public.is_admin()) or employee_id = (select public.current_employee_id()));
create policy bonuses_insert on public.bonuses
  for insert to authenticated with check ((select public.is_admin()));
create policy bonuses_update on public.bonuses
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- salary_transactions, salary_payments — faqat o'qish (yozish RPC orqali)
-- ---------------------------------------------------------------------
create policy salary_transactions_select on public.salary_transactions
  for select to authenticated
  using ((select public.is_admin()) or employee_id = (select public.current_employee_id()));

create policy salary_payments_select on public.salary_payments
  for select to authenticated
  using ((select public.is_admin()) or employee_id = (select public.current_employee_id()));

-- ---------------------------------------------------------------------
-- activity_logs — admin hammasini, xodim o'ziga tegishlisini ko'radi
-- ---------------------------------------------------------------------
create policy activity_logs_select on public.activity_logs
  for select to authenticated
  using (
    (select public.is_admin())
    or (employee_id is not null
        and employee_id = (select public.current_employee_id())
        and entity_type in ('task', 'bonus', 'payment'))
  );

-- =====================================================================
-- Jadval huquqlari
-- =====================================================================
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.departments, public.task_categories, public.employees, public.tasks
  to authenticated;
grant insert, update on public.bonuses to authenticated;
grant update on public.profiles, public.app_settings to authenticated;
grant all on all tables in schema public to service_role;

-- =====================================================================
-- Funksiya huquqlari
-- =====================================================================
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.handle_new_user() from authenticated;

revoke all on all functions in schema private from public;
grant usage on schema private to service_role;
