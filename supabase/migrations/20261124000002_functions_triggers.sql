-- =====================================================================
-- Smart Oylik — 2/5: Funksiyalar va triggerlar
-- Barcha moliyaviy hisob-kitoblar shu yerda, serverda bajariladi.
-- Mijoz (brauzer) hisob-kitobiga hech qachon ishonilmaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Rol yordamchilari
-- ---------------------------------------------------------------------
create or replace function public.auth_role()
returns public.app_role
language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.auth_role() in ('admin', 'super_admin'), false)
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.auth_role() = 'super_admin', false)
$$;

create or replace function public.current_employee_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select id from public.employees where profile_id = auth.uid()
$$;

-- Ishonchli chaqiruvchi: service_role kaliti yoki to'g'ridan-to'g'ri SQL (postgres)
create or replace function private.is_trusted_caller()
returns boolean
language sql stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin')
$$;

create or replace function private.require_admin()
returns void
language plpgsql stable
as $$
begin
  if not (public.is_admin() or private.is_trusted_caller()) then
    raise exception 'Bu amal uchun administrator huquqi kerak' using errcode = '42501';
  end if;
end;
$$;

-- 1250000 -> '1 250 000 so''m' (bo'linmaydigan bo'shliq bilan — matnda summa uzilmaydi)
create or replace function private.money(p_value bigint)
returns text
language sql immutable
as $$
  select replace(to_char(coalesce(p_value, 0), 'FM999,999,999,999,990'), ',', chr(160)) || chr(160) || 'so''m'
$$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Faoliyat jurnaliga yozish
-- ---------------------------------------------------------------------
create or replace function private.log_activity(
  p_action      text,
  p_entity_type text,
  p_entity_id   uuid,
  p_employee_id uuid,
  p_summary     text,
  p_details     jsonb default '{}'::jsonb
)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.activity_logs (actor_id, actor_name, action, entity_type, entity_id, employee_id, summary, details)
  values (
    auth.uid(),
    coalesce((select full_name from public.profiles where id = auth.uid()), 'Tizim'),
    p_action, p_entity_type, p_entity_id, p_employee_id, p_summary, coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

create or replace function private.prevent_change()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Bu yozuv o''zgarmas (audit). O''zgartirish yoki o''chirish taqiqlangan.' using errcode = '42501';
end;
$$;

-- =====================================================================
-- LEDGER SINXRONIZATSIYASI
-- Har bir manba (vazifa / bonus / fiks oylik) uchun "bo'lishi kerak" bo'lgan
-- summa hisoblanadi va daftardagi mavjud qoldiq bilan solishtiriladi.
-- Farq bo'lsa — faqat yangi tuzatish yozuvi qo'shiladi (eski yozuv o'zgarmaydi).
-- Natija: har bir vazifa daftarda aniq BIR MARTA hisoblanadi.
-- =====================================================================
create or replace function private.sync_task_ledger(p_task_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  t         public.tasks%rowtype;
  c         public.task_completions%rowtype;
  v_has     boolean := false;
  v_emp     uuid;
  v_date    date;
  v_amount  bigint := 0;
  v_matched boolean := false;
  v_net     bigint;
  r         record;
begin
  -- Qatorni qulflash: parallel chaqiruvlar ikki marta yozolmaydi
  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    return;
  end if;

  select * into c from public.task_completions where task_id = p_task_id and revoked_at is null;
  v_has := found;

  if v_has and t.status = 'completed' and t.employee_id is not null then
    v_emp    := t.employee_id;
    v_date   := coalesce(t.work_date, c.work_date);
    v_amount := t.amount;

    -- Tasdiq "suratini" joriy qiymatlarga moslash
    if (c.amount, c.work_date, c.employee_id) is distinct from (v_amount, v_date, v_emp) then
      update public.task_completions
         set amount = v_amount, work_date = v_date, employee_id = v_emp
       where id = c.id;
    end if;
  end if;

  for r in
    select employee_id, work_date, sum(amount)::bigint as net
      from public.salary_transactions
     where task_id = p_task_id
     group by employee_id, work_date
    having sum(amount) <> 0
  loop
    if v_amount > 0 and not v_matched and r.employee_id = v_emp and r.work_date = v_date then
      v_matched := true;
      if r.net <> v_amount then
        insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, task_id, description, created_by)
        values (v_emp, 'task', 'adjustment', v_amount - r.net, v_date, p_task_id,
                format('Tuzatish: «%s» %s → %s', t.title, private.money(r.net), private.money(v_amount)), auth.uid());
      end if;
    else
      insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, task_id, description, created_by)
      values (r.employee_id, 'task', 'reversal', -r.net, r.work_date, p_task_id,
              format('Bekor qilish: «%s»', t.title), auth.uid());
    end if;
  end loop;

  if v_amount > 0 and not v_matched then
    insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, task_id, description, created_by)
    values (v_emp, 'task', 'accrual', v_amount, v_date, p_task_id, format('Vazifa: «%s»', t.title), auth.uid());
  end if;

  -- Yaxlitlik nazorati
  select coalesce(sum(amount), 0) into v_net from public.salary_transactions where task_id = p_task_id;
  if v_net <> v_amount then
    raise exception 'Ledger yaxlitligi buzildi (vazifa %): % <> %', p_task_id, v_net, v_amount;
  end if;
end;
$$;

create or replace function private.sync_bonus_ledger(p_bonus_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  b         public.bonuses%rowtype;
  v_amount  bigint := 0;
  v_matched boolean := false;
  v_net     bigint;
  r         record;
begin
  select * into b from public.bonuses where id = p_bonus_id for update;
  if not found then
    return;
  end if;

  if b.status = 'active' then
    v_amount := b.amount;
  end if;

  for r in
    select employee_id, work_date, sum(amount)::bigint as net
      from public.salary_transactions
     where bonus_id = p_bonus_id
     group by employee_id, work_date
    having sum(amount) <> 0
  loop
    if v_amount > 0 and not v_matched and r.employee_id = b.employee_id and r.work_date = b.bonus_date then
      v_matched := true;
      if r.net <> v_amount then
        insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, bonus_id, description, created_by)
        values (b.employee_id, 'bonus', 'adjustment', v_amount - r.net, b.bonus_date, p_bonus_id,
                format('Tuzatish: bonus «%s» %s → %s', b.reason, private.money(r.net), private.money(v_amount)), auth.uid());
      end if;
    else
      insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, bonus_id, description, created_by)
      values (r.employee_id, 'bonus', 'reversal', -r.net, r.work_date, p_bonus_id,
              format('Bekor qilish: bonus «%s»', b.reason), auth.uid());
    end if;
  end loop;

  if v_amount > 0 and not v_matched then
    insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, bonus_id, description, created_by)
    values (b.employee_id, 'bonus', 'accrual', v_amount, b.bonus_date, p_bonus_id,
            format('Bonus: «%s»', b.reason), auth.uid());
  end if;

  select coalesce(sum(amount), 0) into v_net from public.salary_transactions where bonus_id = p_bonus_id;
  if v_net <> v_amount then
    raise exception 'Ledger yaxlitligi buzildi (bonus %): % <> %', p_bonus_id, v_net, v_amount;
  end if;
end;
$$;

-- Fiks / aralash oylik: oy oxirgi kuniga yoziladi, ishga kirgan kundan proporsional
create or replace function private.sync_base_salary(p_employee_id uuid, p_month date)
returns bigint
language plpgsql security definer
set search_path = public
as $$
declare
  e           public.employees%rowtype;
  v_start     date := date_trunc('month', p_month)::date;
  v_end       date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_days      integer;
  v_worked    integer;
  v_amount    bigint := 0;
  v_matched   boolean := false;
  v_net       bigint;
  r           record;
begin
  select * into e from public.employees where id = p_employee_id for update;
  if not found then
    return 0;
  end if;

  if e.salary_type in ('fixed', 'mixed') and e.base_salary > 0 and e.status <> 'inactive' and e.hired_at <= v_end then
    v_days   := v_end - v_start + 1;
    v_worked := v_end - greatest(e.hired_at, v_start) + 1;
    v_amount := round(e.base_salary::numeric * v_worked / v_days)::bigint;
  end if;

  for r in
    select employee_id, work_date, sum(amount)::bigint as net
      from public.salary_transactions
     where kind = 'base_salary' and employee_id = p_employee_id and period_month = v_start
     group by employee_id, work_date
    having sum(amount) <> 0
  loop
    if v_amount > 0 and not v_matched and r.work_date = v_end then
      v_matched := true;
      if r.net <> v_amount then
        insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, period_month, description, created_by)
        values (p_employee_id, 'base_salary', 'adjustment', v_amount - r.net, v_end, v_start,
                format('Tuzatish: fiks oylik %s → %s', private.money(r.net), private.money(v_amount)), auth.uid());
      end if;
    else
      insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, period_month, description, created_by)
      values (p_employee_id, 'base_salary', 'reversal', -r.net, r.work_date, v_start, 'Bekor qilish: fiks oylik', auth.uid());
    end if;
  end loop;

  if v_amount > 0 and not v_matched then
    insert into public.salary_transactions (employee_id, kind, entry_type, amount, work_date, period_month, description, created_by)
    values (p_employee_id, 'base_salary', 'accrual', v_amount, v_end, v_start,
            format('Fiks oylik: %s', to_char(v_start, 'MM.YYYY')), auth.uid());
  end if;

  select coalesce(sum(amount), 0) into v_net
    from public.salary_transactions
   where kind = 'base_salary' and employee_id = p_employee_id and period_month = v_start;
  if v_net <> v_amount then
    raise exception 'Ledger yaxlitligi buzildi (fiks oylik %): % <> %', p_employee_id, v_net, v_amount;
  end if;
  return v_amount;
end;
$$;

create or replace function private.employee_balance(p_employee_id uuid)
returns bigint
language sql stable security definer
set search_path = public
as $$
  select coalesce((select sum(amount) from public.salary_transactions where employee_id = p_employee_id), 0)::bigint
       - coalesce((select sum(amount) from public.salary_payments where employee_id = p_employee_id and status = 'completed'), 0)::bigint
$$;

-- =====================================================================
-- AUTH: yangi foydalanuvchi -> profil (rol har doim 'employee';
-- adminlik faqat super admin tomonidan beriladi)
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    'employee'
  )
  on conflict (id) do nothing;

  -- Email bo'yicha xodim kartasiga avtomatik bog'lash
  update public.employees
     set profile_id = new.id
   where profile_id is null
     and email is not null
     and lower(email) = lower(new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Profil himoyasi: rol va faollikni faqat super admin / server o'zgartiradi
-- (SECURITY INVOKER — chaqiruvchining haqiqiy roli tekshiriladi)
-- ---------------------------------------------------------------------
create or replace function private.profiles_guard()
returns trigger
language plpgsql
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and current_user in ('authenticated', 'anon')
     and not public.is_super_admin() then
    raise exception 'Rol yoki faollikni faqat super admin o''zgartira oladi' using errcode = '42501';
  end if;
  if new.id = auth.uid() and old.role = 'super_admin' and new.role <> 'super_admin' then
    raise exception 'O''zingizning super admin rolingizni olib tashlay olmaysiz' using errcode = '42501';
  end if;
  new.email := old.email;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function private.profiles_guard();

create or replace function private.profiles_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    perform private.log_activity('profile.role_changed', 'profile', new.id, null,
      format('%s roli o''zgardi: %s → %s', new.full_name, old.role, new.role),
      jsonb_build_object('old_role', old.role, 'new_role', new.role));
  end if;
  if new.is_active is distinct from old.is_active then
    perform private.log_activity(case when new.is_active then 'profile.activated' else 'profile.deactivated' end, 'profile', new.id, null,
      format('%s hisobi %s', new.full_name, case when new.is_active then 'faollashtirildi' else 'bloklandi' end), '{}'::jsonb);
  end if;
  return new;
end;
$$;

create trigger profiles_log
  after update on public.profiles
  for each row execute function private.profiles_log();

-- =====================================================================
-- updated_at triggerlari
-- =====================================================================
create trigger departments_updated_at before update on public.departments
  for each row execute function private.set_updated_at();
create trigger employees_updated_at before update on public.employees
  for each row execute function private.set_updated_at();
create trigger task_categories_updated_at before update on public.task_categories
  for each row execute function private.set_updated_at();

-- =====================================================================
-- Sozlamalar
-- =====================================================================
create or replace function private.app_settings_guard()
returns trigger
language plpgsql
as $$
begin
  perform now() at time zone new.timezone;  -- noto'g'ri zona bo'lsa xato beradi
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger app_settings_guard before update on public.app_settings
  for each row execute function private.app_settings_guard();
create trigger app_settings_no_delete before delete on public.app_settings
  for each row execute function private.prevent_change();

-- =====================================================================
-- BO'LIMLAR — jurnal
-- =====================================================================
create or replace function private.departments_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity('department.created', 'department', new.id, null, format('Bo''lim yaratildi: %s', new.name));
  elsif tg_op = 'UPDATE' then
    perform private.log_activity('department.updated', 'department', new.id, null, format('Bo''lim yangilandi: %s', new.name));
  else
    perform private.log_activity('department.deleted', 'department', old.id, null, format('Bo''lim o''chirildi: %s', old.name));
    return old;
  end if;
  return new;
end;
$$;

create trigger departments_log after insert or update or delete on public.departments
  for each row execute function private.departments_log();

-- =====================================================================
-- XODIMLAR
-- =====================================================================
create or replace function private.employees_before()
returns trigger
language plpgsql
as $$
begin
  new.full_name := trim(new.full_name);
  new.position  := trim(new.position);
  new.email     := nullif(lower(trim(new.email)), '');
  new.phone     := nullif(trim(new.phone), '');
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  if new.salary_type = 'task_based' then
    new.base_salary := 0;
  end if;
  return new;
end;
$$;

create trigger employees_before before insert or update on public.employees
  for each row execute function private.employees_before();

create or replace function private.employees_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity('employee.created', 'employee', new.id, new.id,
      format('Yangi xodim qo''shildi: %s (%s)', new.full_name, new.position));
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      perform private.log_activity('employee.status_changed', 'employee', new.id, new.id,
        format('%s holati: %s → %s', new.full_name, old.status, new.status),
        jsonb_build_object('old', old.status, 'new', new.status));
    elsif (new.salary_type, new.base_salary) is distinct from (old.salary_type, old.base_salary) then
      perform private.log_activity('employee.salary_changed', 'employee', new.id, new.id,
        format('%s ish haqi turi yangilandi: %s, %s', new.full_name, new.salary_type, private.money(new.base_salary)),
        jsonb_build_object('old', jsonb_build_object('salary_type', old.salary_type, 'base_salary', old.base_salary),
                           'new', jsonb_build_object('salary_type', new.salary_type, 'base_salary', new.base_salary)));
    elsif (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      perform private.log_activity('employee.updated', 'employee', new.id, new.id,
        format('Xodim ma''lumotlari yangilandi: %s', new.full_name));
    end if;
  else
    perform private.log_activity('employee.deleted', 'employee', old.id, old.id,
      format('Xodim o''chirildi: %s', old.full_name));
    return old;
  end if;
  return new;
end;
$$;

create trigger employees_log after insert or update or delete on public.employees
  for each row execute function private.employees_log();

-- =====================================================================
-- VAZIFALAR
-- =====================================================================
create or replace function private.tasks_before()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  new.title := trim(new.title);

  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    if new.status = 'in_progress' then
      new.started_at := coalesce(new.started_at, now());
    elsif new.status = 'completed' then
      new.started_at   := coalesce(new.started_at, now());
      new.completed_at := coalesce(new.completed_at, now());
      new.work_date    := coalesce(new.work_date, public.app_today());
    end if;
    return new;
  end if;

  -- UPDATE
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();

  if exists (select 1 from public.task_completions where task_id = old.id and revoked_at is null) then
    if new.employee_id is null then
      raise exception 'Tasdiqlangan vazifani xodimsiz qoldirib bo''lmaydi' using errcode = '23514';
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'in_progress' then
      new.started_at := coalesce(new.started_at, now());
      new.completed_at := null;
    elsif new.status = 'completed' then
      new.started_at   := coalesce(new.started_at, now());
      new.completed_at := coalesce(new.completed_at, now());
      new.work_date    := coalesce(new.work_date, public.app_today());
    elsif new.status = 'pending' then
      new.completed_at := null;
    end if;
    if new.status <> 'completed' then
      new.work_date := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger tasks_before before insert or update on public.tasks
  for each row execute function private.tasks_before();

create or replace function private.tasks_after()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_status_label text;
begin
  -- Biriktirish tarixi
  if tg_op = 'INSERT' then
    if new.employee_id is not null then
      insert into public.task_assignments (task_id, employee_id, assigned_by) values (new.id, new.employee_id, auth.uid());
    end if;
    perform private.log_activity('task.created', 'task', new.id, new.employee_id,
      format('Vazifa yaratildi: «%s» — %s', new.title, private.money(new.amount)),
      jsonb_build_object('amount', new.amount, 'status', new.status));
    return new;
  end if;

  if new.employee_id is distinct from old.employee_id then
    update public.task_assignments set unassigned_at = now() where task_id = new.id and unassigned_at is null;
    if new.employee_id is not null then
      insert into public.task_assignments (task_id, employee_id, assigned_by) values (new.id, new.employee_id, auth.uid());
    end if;
  end if;

  -- Holat "bajarildi"dan chiqsa yoki bekor qilinsa — tasdiq avtomatik bekor qilinadi
  if new.status <> 'completed' then
    update public.task_completions
       set revoked_at = now(),
           revoked_by = auth.uid(),
           revoke_reason = coalesce(revoke_reason,
             case when new.status = 'cancelled' then 'Vazifa bekor qilindi' else 'Vazifa holati o''zgartirildi' end)
     where task_id = new.id and revoked_at is null;
  end if;

  -- Summa, xodim, sana yoki holat o'zgarsa — daftar qayta hisoblanadi
  if (new.amount, new.employee_id, new.work_date, new.status)
     is distinct from (old.amount, old.employee_id, old.work_date, old.status) then
    perform private.sync_task_ledger(new.id);
  end if;

  -- Jurnal
  if new.status is distinct from old.status then
    v_status_label := case new.status
      when 'pending' then 'Kutilmoqda' when 'in_progress' then 'Jarayonda'
      when 'completed' then 'Bajarildi' else 'Bekor qilindi' end;
    perform private.log_activity('task.status_changed', 'task', new.id, new.employee_id,
      format('«%s» holati: %s', new.title, v_status_label),
      jsonb_build_object('old', old.status, 'new', new.status));
  elsif (new.amount, new.employee_id, new.work_date) is distinct from (old.amount, old.employee_id, old.work_date) then
    perform private.log_activity('task.financial_update', 'task', new.id, new.employee_id,
      format('«%s» tahrirlandi: %s → %s', new.title, private.money(old.amount), private.money(new.amount)),
      jsonb_build_object(
        'old', jsonb_build_object('amount', old.amount, 'employee_id', old.employee_id, 'work_date', old.work_date),
        'new', jsonb_build_object('amount', new.amount, 'employee_id', new.employee_id, 'work_date', new.work_date)));
  elsif (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    perform private.log_activity('task.updated', 'task', new.id, new.employee_id, format('Vazifa tahrirlandi: «%s»', new.title));
  end if;
  return new;
end;
$$;

create trigger tasks_after after insert or update on public.tasks
  for each row execute function private.tasks_after();

create or replace function private.tasks_before_delete()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.task_completions where task_id = old.id)
     or exists (select 1 from public.salary_transactions where task_id = old.id) then
    raise exception 'Moliyaviy tarixga ega vazifani o''chirib bo''lmaydi. Uni bekor qiling.' using errcode = '23503';
  end if;
  perform private.log_activity('task.deleted', 'task', old.id, old.employee_id, format('Vazifa o''chirildi: «%s»', old.title));
  return old;
end;
$$;

create trigger tasks_before_delete before delete on public.tasks
  for each row execute function private.tasks_before_delete();

-- Tasdiqlar: o'chirib bo'lmaydi, jurnalga yoziladi
create trigger task_completions_no_delete before delete on public.task_completions
  for each row execute function private.prevent_change();

create or replace function private.task_completions_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_title text;
begin
  select title into v_title from public.tasks where id = new.task_id;
  if tg_op = 'INSERT' then
    perform private.log_activity('task.approved', 'task', new.task_id, new.employee_id,
      format('Vazifa tasdiqlandi: «%s» (+%s)', v_title, private.money(new.amount)),
      jsonb_build_object('amount', new.amount, 'work_date', new.work_date));
  elsif new.revoked_at is not null and old.revoked_at is null then
    perform private.log_activity('task.approval_revoked', 'task', new.task_id, new.employee_id,
      format('Tasdiq bekor qilindi: «%s» (−%s)', v_title, private.money(new.amount)),
      jsonb_build_object('amount', new.amount, 'reason', new.revoke_reason));
  end if;
  return new;
end;
$$;

create trigger task_completions_log after insert or update on public.task_completions
  for each row execute function private.task_completions_log();

-- =====================================================================
-- BONUSLAR
-- =====================================================================
create or replace function private.bonuses_before()
returns trigger
language plpgsql
as $$
begin
  new.reason := trim(new.reason);
  if tg_op = 'INSERT' then
    new.created_by    := coalesce(auth.uid(), new.created_by);
    new.status        := 'active';
    new.cancelled_at  := null;
    new.cancelled_by  := null;
    new.cancel_reason := null;
    return new;
  end if;

  if old.status = 'cancelled' then
    raise exception 'Bekor qilingan bonusni o''zgartirib bo''lmaydi' using errcode = '42501';
  end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  if new.status = 'cancelled' then
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger bonuses_before before insert or update on public.bonuses
  for each row execute function private.bonuses_before();
create trigger bonuses_no_delete before delete on public.bonuses
  for each row execute function private.prevent_change();

create or replace function private.bonuses_after()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  perform private.sync_bonus_ledger(new.id);

  if tg_op = 'INSERT' then
    perform private.log_activity('bonus.created', 'bonus', new.id, new.employee_id,
      format('Bonus qo''shildi: +%s — %s', private.money(new.amount), new.reason),
      jsonb_build_object('amount', new.amount, 'type', new.type, 'date', new.bonus_date));
  elsif new.status = 'cancelled' and old.status = 'active' then
    perform private.log_activity('bonus.cancelled', 'bonus', new.id, new.employee_id,
      format('Bonus bekor qilindi: −%s — %s', private.money(new.amount), new.reason),
      jsonb_build_object('amount', new.amount, 'reason', new.cancel_reason));
  else
    perform private.log_activity('bonus.updated', 'bonus', new.id, new.employee_id,
      format('Bonus tahrirlandi: %s → %s', private.money(old.amount), private.money(new.amount)),
      jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)));
  end if;
  return new;
end;
$$;

create trigger bonuses_after after insert or update on public.bonuses
  for each row execute function private.bonuses_after();

-- =====================================================================
-- LEDGER va JURNAL — o'zgarmas
-- =====================================================================
create trigger salary_transactions_immutable before update or delete on public.salary_transactions
  for each row execute function private.prevent_change();
create trigger activity_logs_immutable before update or delete on public.activity_logs
  for each row execute function private.prevent_change();

-- =====================================================================
-- TO'LOVLAR — faqat "bekor qilish" (void) ruxsat etiladi
-- =====================================================================
create or replace function private.salary_payments_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'To''lovni o''chirib bo''lmaydi. Uni bekor qiling (void).' using errcode = '42501';
  end if;
  if old.status = 'voided'
     or new.status <> 'voided'
     or (new.employee_id, new.amount, new.payment_date, new.method, new.period_month, new.note,
         new.idempotency_key, new.created_by, new.created_at)
        is distinct from
        (old.employee_id, old.amount, old.payment_date, old.method, old.period_month, old.note,
         old.idempotency_key, old.created_by, old.created_at) then
    raise exception 'To''lov yozuvini o''zgartirib bo''lmaydi. Faqat bekor qilish mumkin.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger salary_payments_guard before update or delete on public.salary_payments
  for each row execute function private.salary_payments_guard();

create or replace function private.salary_payments_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity('payment.created', 'payment', new.id, new.employee_id,
      format('Oylik to''landi: %s', private.money(new.amount)),
      jsonb_build_object('amount', new.amount, 'method', new.method, 'date', new.payment_date));
  elsif new.status = 'voided' and old.status = 'completed' then
    perform private.log_activity('payment.voided', 'payment', new.id, new.employee_id,
      format('To''lov bekor qilindi: %s — %s', private.money(new.amount), new.void_reason),
      jsonb_build_object('amount', new.amount, 'reason', new.void_reason));
  end if;
  return new;
end;
$$;

create trigger salary_payments_log after insert or update on public.salary_payments
  for each row execute function private.salary_payments_log();

-- =====================================================================
-- RPC: MIJOZ CHAQIRADIGAN XAVFSIZ FUNKSIYALAR
-- =====================================================================

-- Vazifani tasdiqlash (bajarildi + tasdiq). Bir vazifa faqat bir marta.
create or replace function public.approve_task(
  p_task_id   uuid,
  p_work_date date default null,
  p_note      text default null
)
returns public.task_completions
language plpgsql security definer
set search_path = public
as $$
declare
  t      public.tasks%rowtype;
  v_row  public.task_completions%rowtype;
  v_date date;
begin
  perform private.require_admin();

  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Vazifa topilmadi' using errcode = 'P0002';
  end if;
  if t.status = 'cancelled' then
    raise exception 'Bekor qilingan vazifani tasdiqlab bo''lmaydi' using errcode = '22023';
  end if;
  if t.employee_id is null then
    raise exception 'Vazifaga xodim biriktirilmagan' using errcode = '22023';
  end if;
  if exists (select 1 from public.task_completions where task_id = p_task_id and revoked_at is null) then
    raise exception 'Bu vazifa allaqachon tasdiqlangan — ikki marta hisoblanmaydi' using errcode = '22023';
  end if;

  v_date := coalesce(p_work_date, t.work_date, public.app_today());
  if v_date > public.app_today() then
    raise exception 'Ish sanasi kelajakda bo''lishi mumkin emas' using errcode = '22023';
  end if;

  insert into public.task_completions (task_id, employee_id, amount, work_date, approved_by, note)
  values (t.id, t.employee_id, t.amount, v_date, auth.uid(), nullif(trim(p_note), ''))
  returning * into v_row;

  update public.tasks
     set status = 'completed',
         work_date = v_date,
         completed_at = coalesce(completed_at, now())
   where id = t.id;

  perform private.sync_task_ledger(t.id);

  select * into v_row from public.task_completions where id = v_row.id;
  return v_row;
end;
$$;

-- Tasdiqni bekor qilish (vazifa "bajarilmagan" holatga qaytadi)
create or replace function public.revoke_task_approval(
  p_task_id    uuid,
  p_reason     text,
  p_new_status public.task_status default 'in_progress'
)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_completion_id uuid;
begin
  perform private.require_admin();
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Bekor qilish sababini kiriting' using errcode = '22023';
  end if;
  if p_new_status not in ('pending', 'in_progress', 'cancelled') then
    raise exception 'Noto''g''ri holat' using errcode = '22023';
  end if;

  perform 1 from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Vazifa topilmadi' using errcode = 'P0002';
  end if;

  select id into v_completion_id from public.task_completions where task_id = p_task_id and revoked_at is null;
  if v_completion_id is null then
    raise exception 'Vazifa tasdiqlanmagan' using errcode = '22023';
  end if;

  update public.task_completions
     set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = trim(p_reason)
   where id = v_completion_id;

  update public.tasks set status = p_new_status where id = p_task_id;
  perform private.sync_task_ledger(p_task_id);
end;
$$;

-- Xodim topshirgan (bajarildi deb belgilagan) vazifani rad etish
create or replace function public.reject_task_submission(p_task_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  t public.tasks%rowtype;
begin
  perform private.require_admin();
  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Vazifa topilmadi' using errcode = 'P0002';
  end if;
  if t.status <> 'completed' or exists (select 1 from public.task_completions where task_id = p_task_id and revoked_at is null) then
    raise exception 'Faqat tasdiq kutayotgan vazifani rad etish mumkin' using errcode = '22023';
  end if;
  update public.tasks set status = 'in_progress' where id = p_task_id;
  perform private.log_activity('task.rejected', 'task', t.id, t.employee_id,
    format('Vazifa qaytarildi: «%s» — %s', t.title, coalesce(nullif(trim(p_reason), ''), 'sabab ko''rsatilmagan')),
    jsonb_build_object('reason', p_reason));
end;
$$;

-- Xodim o'z vazifasi holatini o'zgartiradi (boshlash / topshirish / qaytarib olish)
create or replace function public.employee_set_task_status(p_task_id uuid, p_status public.task_status)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare
  v_emp uuid := public.current_employee_id();
  t     public.tasks%rowtype;
begin
  if v_emp is null then
    raise exception 'Xodim profili topilmadi' using errcode = '42501';
  end if;
  select * into t from public.tasks where id = p_task_id for update;
  if not found or t.employee_id is distinct from v_emp then
    raise exception 'Vazifa topilmadi' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.task_completions where task_id = p_task_id and revoked_at is null) then
    raise exception 'Tasdiqlangan vazifani o''zgartirib bo''lmaydi' using errcode = '42501';
  end if;
  if t.status = 'cancelled' or p_status = 'cancelled' then
    raise exception 'Bu amal mumkin emas' using errcode = '42501';
  end if;
  if p_status = 'completed' and not coalesce((select employees_can_submit from public.app_settings), true) then
    raise exception 'Vazifani faqat administrator yakunlaydi' using errcode = '42501';
  end if;
  if not (
       (t.status = 'pending'     and p_status in ('in_progress', 'completed'))
    or (t.status = 'in_progress' and p_status in ('completed', 'pending'))
    or (t.status = 'completed'   and p_status = 'in_progress')
  ) then
    raise exception 'Holatni bu tarzda o''zgartirib bo''lmaydi' using errcode = '22023';
  end if;

  update public.tasks set status = p_status where id = p_task_id returning * into t;
  return t;
end;
$$;

-- Oylik to'lovini yozish (to'liq yoki qisman). Takror to'lovlardan himoyalangan.
create or replace function public.record_salary_payment(
  p_employee_id     uuid,
  p_amount          bigint,
  p_idempotency_key uuid,
  p_payment_date    date default null,
  p_method          public.payment_method default 'cash',
  p_period_month    date default null,
  p_note            text default null
)
returns public.salary_payments
language plpgsql security definer
set search_path = public
as $$
declare
  v_existing public.salary_payments%rowtype;
  v_payment  public.salary_payments%rowtype;
  v_balance  bigint;
  v_allow    boolean;
begin
  perform private.require_admin();

  if p_amount is null or p_amount <= 0 then
    raise exception 'To''lov summasi musbat bo''lishi kerak' using errcode = '22023';
  end if;
  if p_idempotency_key is null then
    raise exception 'idempotency_key majburiy' using errcode = '22023';
  end if;
  if p_payment_date is not null and p_payment_date > public.app_today() then
    raise exception 'To''lov sanasi kelajakda bo''lishi mumkin emas' using errcode = '22023';
  end if;

  -- Xodim bo'yicha qulf: bir vaqtdagi to'lovlar navbat bilan bajariladi
  perform 1 from public.employees where id = p_employee_id for update;
  if not found then
    raise exception 'Xodim topilmadi' using errcode = 'P0002';
  end if;

  -- Takroriy so'rov (masalan, tugma ikki marta bosilgan) — mavjud to'lov qaytariladi
  select * into v_existing from public.salary_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.employee_id <> p_employee_id or v_existing.amount <> p_amount then
      raise exception 'Bu so''rov kaliti boshqa to''lov uchun ishlatilgan' using errcode = '22023';
    end if;
    return v_existing;
  end if;

  if exists (
    select 1 from public.salary_payments
     where employee_id = p_employee_id and amount = p_amount and status = 'completed'
       and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'Xuddi shu summa hozirgina kiritilgan. Takroriy to''lovning oldi olindi — 30 soniyadan so''ng qayta urinib ko''ring.'
      using errcode = '22023';
  end if;

  v_balance := private.employee_balance(p_employee_id);
  select allow_overpayment into v_allow from public.app_settings;
  if p_amount > v_balance and not coalesce(v_allow, false) then
    raise exception 'To''lov summasi (%) qoldiqdan (%) oshib ketdi', private.money(p_amount), private.money(greatest(v_balance, 0))
      using errcode = '22023';
  end if;

  insert into public.salary_payments (employee_id, amount, payment_date, method, period_month, note, idempotency_key, created_by)
  values (
    p_employee_id, p_amount,
    coalesce(p_payment_date, public.app_today()),
    coalesce(p_method, 'cash'),
    date_trunc('month', p_period_month)::date,
    nullif(trim(p_note), ''),
    p_idempotency_key,
    auth.uid()
  )
  returning * into v_payment;

  return v_payment;
end;
$$;

-- To'lovni bekor qilish (o'chirilmaydi, tarixda qoladi)
create or replace function public.void_salary_payment(p_payment_id uuid, p_reason text)
returns public.salary_payments
language plpgsql security definer
set search_path = public
as $$
declare
  v_payment public.salary_payments%rowtype;
begin
  perform private.require_admin();
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Bekor qilish sababini kiriting' using errcode = '22023';
  end if;
  select * into v_payment from public.salary_payments where id = p_payment_id for update;
  if not found then
    raise exception 'To''lov topilmadi' using errcode = 'P0002';
  end if;
  if v_payment.status = 'voided' then
    raise exception 'To''lov allaqachon bekor qilingan' using errcode = '22023';
  end if;
  update public.salary_payments
     set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_reason)
   where id = p_payment_id
  returning * into v_payment;
  return v_payment;
end;
$$;

-- Fiks / aralash oyliklarni oy uchun hisoblash (takror ishga tushirish xavfsiz)
create or replace function public.accrue_base_salaries(p_month date)
returns table (employee_id uuid, full_name text, amount bigint)
language plpgsql security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  r       record;
  v_total bigint := 0;
  v_count integer := 0;
  v_amt   bigint;
begin
  perform private.require_admin();
  if v_month > date_trunc('month', public.app_today())::date then
    raise exception 'Kelajakdagi oy uchun hisoblab bo''lmaydi' using errcode = '22023';
  end if;

  for r in
    select e.id, e.full_name
      from public.employees e
     where e.salary_type in ('fixed', 'mixed')
        or exists (select 1 from public.salary_transactions st
                    where st.employee_id = e.id and st.kind = 'base_salary' and st.period_month = v_month)
     order by e.full_name
  loop
    v_amt := private.sync_base_salary(r.id, v_month);
    employee_id := r.id; full_name := r.full_name; amount := v_amt;
    v_total := v_total + v_amt;
    if v_amt > 0 then v_count := v_count + 1; end if;
    return next;
  end loop;

  perform private.log_activity('salary.base_accrued', 'salary', null, null,
    format('Fiks oyliklar hisoblandi (%s): %s xodim, jami %s', to_char(v_month, 'MM.YYYY'), v_count, private.money(v_total)),
    jsonb_build_object('month', v_month, 'count', v_count, 'total', v_total));
end;
$$;

-- Foydalanuvchi o'z profilini yangilaydi (rasm va telefon xodim kartasiga ham o'tadi)
create or replace function public.update_my_profile(p_full_name text, p_phone text, p_avatar_url text)
returns public.profiles
language plpgsql security definer
set search_path = public
as $$
declare
  v_row public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Avtorizatsiya talab qilinadi' using errcode = '42501';
  end if;
  if p_full_name is null or length(trim(p_full_name)) < 3 then
    raise exception 'Ism kamida 3 ta belgidan iborat bo''lsin' using errcode = '22023';
  end if;
  update public.profiles
     set full_name = trim(p_full_name), phone = nullif(trim(p_phone), ''), avatar_url = nullif(trim(p_avatar_url), '')
   where id = auth.uid()
  returning * into v_row;

  update public.employees
     set photo_url = coalesce(nullif(trim(p_avatar_url), ''), photo_url),
         phone = coalesce(nullif(trim(p_phone), ''), phone)
   where profile_id = auth.uid();
  return v_row;
end;
$$;

create or replace function public.touch_last_seen()
returns void
language sql security definer
set search_path = public
as $$
  update public.profiles set last_seen_at = now() where id = auth.uid()
$$;
