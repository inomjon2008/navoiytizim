-- =====================================================================
-- Smart Oylik — 3/5: Ko'rinishlar (views) va hisobot funksiyalari
-- Barcha view'lar security_invoker = on: RLS chaqiruvchi nomidan ishlaydi,
-- ya'ni xodim faqat o'z ma'lumotlarini ko'radi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Xodim balanslari: jami ishlagan, to'langan, qoldiq, shu oy, bugun
-- ---------------------------------------------------------------------
create or replace view public.v_employee_balances
with (security_invoker = on) as
with bounds as (
  select public.app_today() as today,
         date_trunc('month', public.app_today())::date as month_start,
         (date_trunc('month', public.app_today()) + interval '1 month')::date as next_month
),
ledger as (
  select st.employee_id,
         sum(st.amount) as total_earned,
         sum(st.amount) filter (where st.kind = 'bonus') as total_bonus,
         sum(st.amount) filter (where st.work_date >= b.month_start and st.work_date < b.next_month) as month_earned,
         sum(st.amount) filter (where st.work_date = b.today) as today_earned
    from public.salary_transactions st cross join bounds b
   group by st.employee_id
),
pays as (
  select sp.employee_id,
         sum(sp.amount) as total_paid,
         sum(sp.amount) filter (where sp.payment_date >= b.month_start and sp.payment_date < b.next_month) as month_paid,
         max(sp.payment_date) as last_payment_date
    from public.salary_payments sp cross join bounds b
   where sp.status = 'completed'
   group by sp.employee_id
),
done as (
  select tc.employee_id, count(*) as month_task_count
    from public.task_completions tc cross join bounds b
   where tc.revoked_at is null and tc.work_date >= b.month_start and tc.work_date < b.next_month
   group by tc.employee_id
)
select e.id                                                         as employee_id,
       coalesce(l.total_earned, 0)::bigint                          as total_earned,
       coalesce(l.total_bonus, 0)::bigint                           as total_bonus,
       coalesce(p.total_paid, 0)::bigint                            as total_paid,
       (coalesce(l.total_earned, 0) - coalesce(p.total_paid, 0))::bigint as remaining,
       coalesce(l.month_earned, 0)::bigint                          as month_earned,
       coalesce(p.month_paid, 0)::bigint                            as month_paid,
       coalesce(l.today_earned, 0)::bigint                          as today_earned,
       coalesce(d.month_task_count, 0)::bigint                      as month_task_count,
       p.last_payment_date
  from public.employees e
  left join ledger l on l.employee_id = e.id
  left join pays   p on p.employee_id = e.id
  left join done   d on d.employee_id = e.id;

-- ---------------------------------------------------------------------
-- Xodimlar ro'yxati (bo'lim, hisob, balans bilan)
-- ---------------------------------------------------------------------
create or replace view public.v_employees
with (security_invoker = on) as
select e.*,
       d.name        as department_name,
       d.color       as department_color,
       p.email       as account_email,
       p.role        as account_role,
       p.is_active   as account_active,
       p.last_seen_at,
       b.total_earned, b.total_bonus, b.total_paid, b.remaining,
       b.month_earned, b.month_paid, b.today_earned, b.month_task_count, b.last_payment_date
  from public.employees e
  left join public.departments d on d.id = e.department_id
  left join public.profiles p on p.id = e.profile_id
  left join public.v_employee_balances b on b.employee_id = e.id;

-- ---------------------------------------------------------------------
-- Vazifalar (xodim, tur, tasdiq holati bilan)
-- ---------------------------------------------------------------------
create or replace view public.v_tasks
with (security_invoker = on) as
select t.*,
       e.full_name     as employee_name,
       e.photo_url     as employee_photo,
       e.position      as employee_position,
       e.department_id as department_id,
       dp.name         as department_name,
       c.name          as category_name,
       c.color         as category_color,
       tc.id           as completion_id,
       tc.approved_at,
       tc.approved_by,
       ap.full_name    as approved_by_name,
       cr.full_name    as created_by_name,
       (tc.id is not null)                              as is_approved,
       (t.status = 'completed' and tc.id is null)       as awaiting_approval,
       (t.deadline is not null and t.status in ('pending', 'in_progress') and t.deadline < public.app_today()) as is_overdue
  from public.tasks t
  left join public.employees e        on e.id = t.employee_id
  left join public.departments dp     on dp.id = e.department_id
  left join public.task_categories c  on c.id = t.category_id
  left join public.task_completions tc on tc.task_id = t.id and tc.revoked_at is null
  left join public.profiles ap        on ap.id = tc.approved_by
  left join public.profiles cr        on cr.id = t.created_by;

-- ---------------------------------------------------------------------
-- Bonuslar va to'lovlar (ismlar bilan)
-- ---------------------------------------------------------------------
create or replace view public.v_bonuses
with (security_invoker = on) as
select b.*,
       e.full_name  as employee_name,
       e.photo_url  as employee_photo,
       e.position   as employee_position,
       cr.full_name as created_by_name,
       cx.full_name as cancelled_by_name
  from public.bonuses b
  join public.employees e on e.id = b.employee_id
  left join public.profiles cr on cr.id = b.created_by
  left join public.profiles cx on cx.id = b.cancelled_by;

create or replace view public.v_payments
with (security_invoker = on) as
select sp.*,
       e.full_name  as employee_name,
       e.photo_url  as employee_photo,
       e.position   as employee_position,
       cr.full_name as created_by_name,
       vx.full_name as voided_by_name
  from public.salary_payments sp
  join public.employees e on e.id = sp.employee_id
  left join public.profiles cr on cr.id = sp.created_by
  left join public.profiles vx on vx.id = sp.voided_by;

-- ---------------------------------------------------------------------
-- Kunlik daromad: xodim × kun
-- = tasdiqlangan vazifalar + bonuslar/qo'shimcha to'lovlar (+ fiks oylik)
-- ---------------------------------------------------------------------
create or replace view public.v_daily_earnings
with (security_invoker = on) as
with per_source as (
  select st.employee_id, st.work_date, st.kind,
         coalesce(st.task_id, st.bonus_id) as source_id,
         sum(st.amount) as net
    from public.salary_transactions st
   group by st.employee_id, st.work_date, st.kind, coalesce(st.task_id, st.bonus_id)
)
select ps.employee_id,
       ps.work_date,
       e.full_name  as employee_name,
       e.photo_url  as employee_photo,
       e.position   as employee_position,
       e.department_id,
       coalesce(sum(ps.net) filter (where ps.kind = 'task'), 0)::bigint        as task_amount,
       coalesce(sum(ps.net) filter (where ps.kind = 'bonus'), 0)::bigint       as bonus_amount,
       coalesce(sum(ps.net) filter (where ps.kind = 'base_salary'), 0)::bigint as base_amount,
       coalesce(sum(ps.net), 0)::bigint                                        as total_amount,
       count(*) filter (where ps.kind = 'task' and ps.net > 0)                 as task_count,
       count(*) filter (where ps.kind = 'bonus' and ps.net > 0)                as bonus_count
  from per_source ps
  join public.employees e on e.id = ps.employee_id
 group by ps.employee_id, ps.work_date, e.full_name, e.photo_url, e.position, e.department_id
having bool_or(ps.net <> 0);

-- ---------------------------------------------------------------------
-- Oylik daromad: xodim × oy (+ shu oy uchun to'langan)
-- ---------------------------------------------------------------------
create or replace view public.v_monthly_earnings
with (security_invoker = on) as
with earned as (
  select employee_id,
         date_trunc('month', work_date)::date as month,
         sum(task_amount)  as task_amount,
         sum(bonus_amount) as bonus_amount,
         sum(base_amount)  as base_amount,
         sum(total_amount) as total_amount,
         sum(task_count)   as task_count,
         count(*)          as active_days
    from public.v_daily_earnings
   group by employee_id, date_trunc('month', work_date)
),
paid as (
  select employee_id,
         coalesce(period_month, date_trunc('month', payment_date)::date) as month,
         sum(amount) as paid_amount,
         count(*)    as payment_count
    from public.salary_payments
   where status = 'completed'
   group by employee_id, coalesce(period_month, date_trunc('month', payment_date)::date)
)
select coalesce(er.employee_id, pd.employee_id) as employee_id,
       coalesce(er.month, pd.month)             as month,
       e.full_name  as employee_name,
       e.photo_url  as employee_photo,
       e.position   as employee_position,
       e.department_id,
       coalesce(er.task_amount, 0)::bigint  as task_amount,
       coalesce(er.bonus_amount, 0)::bigint as bonus_amount,
       coalesce(er.base_amount, 0)::bigint  as base_amount,
       coalesce(er.total_amount, 0)::bigint as total_amount,
       coalesce(er.task_count, 0)::bigint   as task_count,
       coalesce(er.active_days, 0)::bigint  as active_days,
       coalesce(pd.paid_amount, 0)::bigint  as paid_amount,
       coalesce(pd.payment_count, 0)::bigint as payment_count,
       (coalesce(er.total_amount, 0) - coalesce(pd.paid_amount, 0))::bigint as month_remaining
  from earned er
  full join paid pd on pd.employee_id = er.employee_id and pd.month = er.month
  join public.employees e on e.id = coalesce(er.employee_id, pd.employee_id);

-- ---------------------------------------------------------------------
-- Daftar yozuvlari (audit ko'rinishi)
-- ---------------------------------------------------------------------
create or replace view public.v_salary_transactions
with (security_invoker = on) as
select st.*,
       e.full_name as employee_name,
       t.title     as task_title,
       b.reason    as bonus_reason,
       cr.full_name as created_by_name
  from public.salary_transactions st
  join public.employees e on e.id = st.employee_id
  left join public.tasks t on t.id = st.task_id
  left join public.bonuses b on b.id = st.bonus_id
  left join public.profiles cr on cr.id = st.created_by;

-- =====================================================================
-- HISOBOT FUNKSIYALARI (security invoker — RLS amal qiladi)
-- =====================================================================

-- Davr bo'yicha daromad: kun / hafta / oy
create or replace function public.report_earnings_by_period(
  p_from          date,
  p_to            date,
  p_granularity   text default 'day',
  p_employee_id   uuid default null,
  p_department_id uuid default null
)
returns table (
  period_start   date,
  task_amount    bigint,
  bonus_amount   bigint,
  base_amount    bigint,
  total_amount   bigint,
  task_count     bigint,
  employee_count bigint,
  paid_amount    bigint
)
language plpgsql stable
set search_path = public
as $$
begin
  if p_granularity not in ('day', 'week', 'month') then
    raise exception 'granularity: day | week | month' using errcode = '22023';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Sana oralig''i noto''g''ri' using errcode = '22023';
  end if;
  if p_to - p_from > 1100 then
    raise exception 'Oraliq juda katta (maksimum 3 yil)' using errcode = '22023';
  end if;

  return query
  with periods as (
    select gs::date as ps
      from generate_series(date_trunc(p_granularity, p_from::timestamp),
                           date_trunc(p_granularity, p_to::timestamp),
                           ('1 ' || p_granularity)::interval) gs
  ),
  src as (
    select date_trunc(p_granularity, st.work_date::timestamp)::date as ps,
           st.employee_id, st.kind,
           coalesce(st.task_id, st.bonus_id) as source_id,
           sum(st.amount) as net
      from public.salary_transactions st
      join public.employees e on e.id = st.employee_id
     where st.work_date between p_from and p_to
       and (p_employee_id is null or st.employee_id = p_employee_id)
       and (p_department_id is null or e.department_id = p_department_id)
     group by 1, 2, 3, 4
  ),
  agg as (
    select s.ps,
           sum(s.net) filter (where s.kind = 'task')        as task_amount,
           sum(s.net) filter (where s.kind = 'bonus')       as bonus_amount,
           sum(s.net) filter (where s.kind = 'base_salary') as base_amount,
           sum(s.net)                                       as total_amount,
           count(*) filter (where s.kind = 'task' and s.net > 0) as task_count,
           count(distinct s.employee_id) filter (where s.net <> 0) as employee_count
      from src s
     group by s.ps
  ),
  paid as (
    select date_trunc(p_granularity, sp.payment_date::timestamp)::date as ps,
           sum(sp.amount) as paid_amount
      from public.salary_payments sp
      join public.employees e on e.id = sp.employee_id
     where sp.status = 'completed'
       and sp.payment_date between p_from and p_to
       and (p_employee_id is null or sp.employee_id = p_employee_id)
       and (p_department_id is null or e.department_id = p_department_id)
     group by 1
  )
  select p.ps,
         coalesce(a.task_amount, 0)::bigint,
         coalesce(a.bonus_amount, 0)::bigint,
         coalesce(a.base_amount, 0)::bigint,
         coalesce(a.total_amount, 0)::bigint,
         coalesce(a.task_count, 0)::bigint,
         coalesce(a.employee_count, 0)::bigint,
         coalesce(pd.paid_amount, 0)::bigint
    from periods p
    left join agg a   on a.ps = p.ps
    left join paid pd on pd.ps = p.ps
   order by p.ps;
end;
$$;

-- Xodimlar samaradorligi
create or replace function public.report_employee_performance(
  p_from          date,
  p_to            date,
  p_department_id uuid default null
)
returns table (
  employee_id     uuid,
  full_name       text,
  photo_url       text,
  "position"      text,
  department_name text,
  status          public.employee_status,
  task_count      bigint,
  task_amount     bigint,
  bonus_amount    bigint,
  base_amount     bigint,
  total_amount    bigint,
  active_days     bigint,
  on_time_count   bigint,
  late_count      bigint,
  paid_amount     bigint,
  avg_per_day     bigint
)
language sql stable
set search_path = public
as $$
  with earn as (
    select d.employee_id,
           sum(d.task_count)   as task_count,
           sum(d.task_amount)  as task_amount,
           sum(d.bonus_amount) as bonus_amount,
           sum(d.base_amount)  as base_amount,
           sum(d.total_amount) as total_amount,
           count(*) filter (where d.task_count > 0) as active_days
      from public.v_daily_earnings d
     where d.work_date between p_from and p_to
     group by d.employee_id
  ),
  timing as (
    select tc.employee_id,
           count(*) filter (where t.deadline is not null and tc.work_date <= t.deadline) as on_time_count,
           count(*) filter (where t.deadline is not null and tc.work_date > t.deadline)  as late_count
      from public.task_completions tc
      join public.tasks t on t.id = tc.task_id
     where tc.revoked_at is null and tc.work_date between p_from and p_to
     group by tc.employee_id
  ),
  paid as (
    select sp.employee_id, sum(sp.amount) as paid_amount
      from public.salary_payments sp
     where sp.status = 'completed' and sp.payment_date between p_from and p_to
     group by sp.employee_id
  )
  select e.id, e.full_name, e.photo_url, e.position, dp.name, e.status,
         coalesce(er.task_count, 0)::bigint,
         coalesce(er.task_amount, 0)::bigint,
         coalesce(er.bonus_amount, 0)::bigint,
         coalesce(er.base_amount, 0)::bigint,
         coalesce(er.total_amount, 0)::bigint,
         coalesce(er.active_days, 0)::bigint,
         coalesce(tm.on_time_count, 0)::bigint,
         coalesce(tm.late_count, 0)::bigint,
         coalesce(pd.paid_amount, 0)::bigint,
         case when coalesce(er.active_days, 0) > 0
              then round(coalesce(er.task_amount, 0)::numeric / er.active_days)::bigint
              else 0 end
    from public.employees e
    left join public.departments dp on dp.id = e.department_id
    left join earn er  on er.employee_id = e.id
    left join timing tm on tm.employee_id = e.id
    left join paid pd  on pd.employee_id = e.id
   where (p_department_id is null or e.department_id = p_department_id)
     and (e.status <> 'inactive' or coalesce(er.total_amount, 0) <> 0)
   order by coalesce(er.total_amount, 0) desc, e.full_name;
$$;

-- Bo'limlar kesimida
create or replace function public.report_department_summary(p_from date, p_to date)
returns table (
  department_id   uuid,
  department_name text,
  color           text,
  employee_count  bigint,
  task_count      bigint,
  total_amount    bigint
)
language sql stable
set search_path = public
as $$
  select d.id, coalesce(d.name, 'Bo''limsiz'), coalesce(d.color, '#A1A1AA'),
         count(distinct e.id)::bigint,
         coalesce(sum(de.task_count), 0)::bigint,
         coalesce(sum(de.total_amount), 0)::bigint
    from public.employees e
    left join public.departments d on d.id = e.department_id
    left join public.v_daily_earnings de on de.employee_id = e.id and de.work_date between p_from and p_to
   where e.status <> 'inactive'
   group by d.id, d.name, d.color
   order by 6 desc;
$$;

-- Vazifa turlari kesimida (tasdiqlangan vazifalar)
create or replace function public.report_category_summary(p_from date, p_to date)
returns table (
  category_id   uuid,
  category_name text,
  color         text,
  task_count    bigint,
  total_amount  bigint
)
language sql stable
set search_path = public
as $$
  select c.id, coalesce(c.name, 'Turkumsiz'), coalesce(c.color, '#A1A1AA'),
         count(*)::bigint, coalesce(sum(tc.amount), 0)::bigint
    from public.task_completions tc
    join public.tasks t on t.id = tc.task_id
    left join public.task_categories c on c.id = t.category_id
   where tc.revoked_at is null and tc.work_date between p_from and p_to
   group by c.id, c.name, c.color
   order by 5 desc;
$$;

-- Bosh sahifa ko'rsatkichlari
create or replace function public.get_dashboard_stats()
returns jsonb
language sql stable
set search_path = public
as $$
  with b as (
    select public.app_today() as today,
           date_trunc('month', public.app_today())::date as m0,
           (date_trunc('month', public.app_today()) + interval '1 month')::date as m1,
           (date_trunc('month', public.app_today()) - interval '1 month')::date as pm0
  )
  select jsonb_build_object(
    'today', (select today from b),
    'total_employees',  (select count(*) from public.employees),
    'active_employees', (select count(*) from public.employees where status = 'active'),
    'tasks_completed_today', (select count(*) from public.task_completions, b
                               where revoked_at is null and work_date = b.today),
    'tasks_completed_month', (select count(*) from public.task_completions, b
                               where revoked_at is null and work_date >= b.m0 and work_date < b.m1),
    'pending_approvals', (select count(*) from public.tasks t
                           where t.status = 'completed'
                             and not exists (select 1 from public.task_completions tc
                                              where tc.task_id = t.id and tc.revoked_at is null)),
    'open_tasks', (select count(*) from public.tasks where status in ('pending', 'in_progress')),
    'overdue_tasks', (select count(*) from public.tasks, b
                       where status in ('pending', 'in_progress') and deadline < b.today),
    'today_earned', (select coalesce(sum(amount), 0) from public.salary_transactions, b where work_date = b.today),
    'month_earned', (select coalesce(sum(amount), 0) from public.salary_transactions, b
                      where work_date >= b.m0 and work_date < b.m1),
    'prev_month_earned', (select coalesce(sum(amount), 0) from public.salary_transactions, b
                           where work_date >= b.pm0 and work_date < b.m0),
    'month_bonuses', (select coalesce(sum(amount), 0) from public.salary_transactions, b
                       where kind = 'bonus' and work_date >= b.m0 and work_date < b.m1),
    'prev_month_bonuses', (select coalesce(sum(amount), 0) from public.salary_transactions, b
                            where kind = 'bonus' and work_date >= b.pm0 and work_date < b.m0),
    'month_paid', (select coalesce(sum(amount), 0) from public.salary_payments, b
                    where status = 'completed' and payment_date >= b.m0 and payment_date < b.m1),
    'total_earned', (select coalesce(sum(amount), 0) from public.salary_transactions),
    'total_paid', (select coalesce(sum(amount), 0) from public.salary_payments where status = 'completed'),
    'unpaid_total', (select coalesce(sum(greatest(remaining, 0)), 0) from public.v_employee_balances),
    'employees_with_debt', (select count(*) from public.v_employee_balances where remaining > 0)
  );
$$;
