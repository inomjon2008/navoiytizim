-- =====================================================================
-- Smart Oylik — 1/5: Sxema (enumlar, jadvallar, indekslar)
-- Barcha pul qiymatlari BUTUN SON (bigint) ko'rinishida, so'mda saqlanadi.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------
-- Enumlar
-- ---------------------------------------------------------------------
create type public.app_role          as enum ('super_admin', 'admin', 'employee');
create type public.employee_status   as enum ('active', 'on_leave', 'inactive');
create type public.salary_type       as enum ('task_based', 'fixed', 'mixed');
create type public.task_status       as enum ('pending', 'in_progress', 'completed', 'cancelled');
create type public.task_priority     as enum ('low', 'medium', 'high');
create type public.bonus_type        as enum ('performance', 'extra_work', 'reward', 'other');
create type public.bonus_status      as enum ('active', 'cancelled');
create type public.ledger_kind       as enum ('task', 'bonus', 'base_salary');
create type public.ledger_entry_type as enum ('accrual', 'adjustment', 'reversal');
create type public.payment_method    as enum ('cash', 'card', 'transfer', 'other');
create type public.payment_status    as enum ('completed', 'voided');

-- ---------------------------------------------------------------------
-- Tizim sozlamalari (bitta qator)
-- ---------------------------------------------------------------------
create table public.app_settings (
  id                   boolean primary key default true check (id),
  company_name         text not null default 'navtech',
  company_logo_url     text,
  timezone             text not null default 'Asia/Tashkent',
  employees_can_submit boolean not null default true,
  allow_overpayment    boolean not null default false,
  salary_day           smallint not null default 5 check (salary_day between 1 and 28),
  updated_at           timestamptz not null default now(),
  updated_by           uuid
);
insert into public.app_settings (id) values (true);

-- Kompaniya vaqt zonasidagi bugungi sana (standart: Asia/Tashkent)
create or replace function public.app_today()
returns date
language sql stable security definer
set search_path = public
as $$
  select (now() at time zone coalesce((select timezone from public.app_settings limit 1), 'Asia/Tashkent'))::date
$$;

-- ---------------------------------------------------------------------
-- Profillar (auth.users bilan 1:1)
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null default '',
  email        text,
  phone        text,
  avatar_url   text,
  role         public.app_role not null default 'employee',
  is_active    boolean not null default true,
  last_seen_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------
-- Bo'limlar
-- ---------------------------------------------------------------------
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) >= 2),
  description text,
  color       text not null default '#FF4F0A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index departments_name_key on public.departments (lower(name));

-- ---------------------------------------------------------------------
-- Xodimlar
-- ---------------------------------------------------------------------
create table public.employees (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid unique references public.profiles (id) on delete set null,
  full_name     text not null check (length(trim(full_name)) >= 3),
  photo_url     text,
  phone         text,
  email         text,
  position      text not null check (length(trim(position)) >= 2),
  department_id uuid references public.departments (id) on delete set null,
  hired_at      date not null default public.app_today(),
  salary_type   public.salary_type not null default 'task_based',
  base_salary   bigint not null default 0 check (base_salary >= 0),
  status        public.employee_status not null default 'active',
  notes         text,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index employees_email_key on public.employees (lower(email)) where email is not null;
create index employees_department_idx on public.employees (department_id);
create index employees_status_idx on public.employees (status);
create index employees_name_idx on public.employees (lower(full_name));

-- ---------------------------------------------------------------------
-- Vazifa turlari (standart narxlar bilan)
-- ---------------------------------------------------------------------
create table public.task_categories (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) >= 2),
  default_price bigint not null default 0 check (default_price >= 0),
  color         text not null default '#FF4F0A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index task_categories_name_key on public.task_categories (lower(name));

-- ---------------------------------------------------------------------
-- Vazifalar
-- amount = quantity * unit_price (avtomatik)
-- work_date = ish qaysi kunga hisoblanadi (tasdiqlashda belgilanadi)
-- ---------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) >= 2),
  description  text,
  category_id  uuid references public.task_categories (id) on delete set null,
  employee_id  uuid references public.employees (id) on delete restrict,
  quantity     integer not null default 1 check (quantity between 1 and 100000),
  unit_price   bigint not null default 0 check (unit_price >= 0 and unit_price <= 10000000000),
  amount       bigint generated always as (quantity::bigint * unit_price) stored,
  priority     public.task_priority not null default 'medium',
  status       public.task_status not null default 'pending',
  deadline     date,
  started_at   timestamptz,
  completed_at timestamptz,
  work_date    date,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_employee_status_idx on public.tasks (employee_id, status);
create index tasks_status_idx on public.tasks (status);
create index tasks_work_date_idx on public.tasks (work_date);
create index tasks_deadline_idx on public.tasks (deadline);
create index tasks_category_idx on public.tasks (category_id);
create index tasks_created_at_idx on public.tasks (created_at desc);

-- Biriktirish tarixi (joriy biriktirish: unassigned_at IS NULL)
create table public.task_assignments (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks (id) on delete cascade,
  employee_id   uuid not null references public.employees (id) on delete restrict,
  assigned_by   uuid,
  assigned_at   timestamptz not null default now(),
  unassigned_at timestamptz
);
create unique index task_assignments_one_active on public.task_assignments (task_id) where unassigned_at is null;
create index task_assignments_employee_idx on public.task_assignments (employee_id);

-- Tasdiqlashlar. Bitta vazifa uchun faqat BITTA faol tasdiq — ikki marta hisoblanmaydi.
create table public.task_completions (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks (id) on delete restrict,
  employee_id   uuid not null references public.employees (id) on delete restrict,
  amount        bigint not null check (amount >= 0),
  work_date     date not null,
  note          text,
  approved_by   uuid,
  approved_at   timestamptz not null default now(),
  revoked_at    timestamptz,
  revoked_by    uuid,
  revoke_reason text
);
create unique index task_completions_one_active on public.task_completions (task_id) where revoked_at is null;
create index task_completions_employee_date_idx on public.task_completions (employee_id, work_date);
create index task_completions_work_date_idx on public.task_completions (work_date);

-- ---------------------------------------------------------------------
-- Bonuslar va qo'shimcha to'lovlar
-- ---------------------------------------------------------------------
create table public.bonuses (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.employees (id) on delete restrict,
  type          public.bonus_type not null default 'performance',
  amount        bigint not null check (amount > 0 and amount <= 10000000000),
  reason        text not null check (length(trim(reason)) >= 2),
  description   text,
  bonus_date    date not null default public.app_today(),
  status        public.bonus_status not null default 'active',
  cancelled_at  timestamptz,
  cancelled_by  uuid,
  cancel_reason text,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index bonuses_employee_date_idx on public.bonuses (employee_id, bonus_date);
create index bonuses_date_idx on public.bonuses (bonus_date);

-- ---------------------------------------------------------------------
-- Ish haqi daftari (ledger) — HAQIQAT MANBAI.
-- Faqat server funksiyalari yozadi. O'zgartirish/o'chirish taqiqlangan:
-- tuzatishlar yangi "adjustment"/"reversal" yozuvi sifatida qo'shiladi.
-- ---------------------------------------------------------------------
create table public.salary_transactions (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.employees (id) on delete restrict,
  kind         public.ledger_kind not null,
  entry_type   public.ledger_entry_type not null default 'accrual',
  amount       bigint not null check (amount <> 0),
  work_date    date not null,
  task_id      uuid references public.tasks (id) on delete restrict,
  bonus_id     uuid references public.bonuses (id) on delete restrict,
  period_month date,
  description  text,
  created_by   uuid,
  created_at   timestamptz not null default now(),
  constraint salary_transactions_source_chk check (
       (kind = 'task'        and task_id is not null and bonus_id is null and period_month is null)
    or (kind = 'bonus'       and bonus_id is not null and task_id is null and period_month is null)
    or (kind = 'base_salary' and period_month is not null and task_id is null and bonus_id is null)
  )
);
create index salary_transactions_employee_date_idx on public.salary_transactions (employee_id, work_date);
create index salary_transactions_work_date_idx on public.salary_transactions (work_date);
create index salary_transactions_task_idx on public.salary_transactions (task_id) where task_id is not null;
create index salary_transactions_bonus_idx on public.salary_transactions (bonus_id) where bonus_id is not null;
create index salary_transactions_period_idx on public.salary_transactions (employee_id, period_month) where period_month is not null;

-- ---------------------------------------------------------------------
-- Oylik to'lovlari. Qoldiqni kamaytiradi, ishlab topilgan summani emas.
-- idempotency_key — bir xil to'lov ikki marta yozilmasligi uchun.
-- ---------------------------------------------------------------------
create table public.salary_payments (
  id              uuid primary key default gen_random_uuid(),
  employee_id     uuid not null references public.employees (id) on delete restrict,
  amount          bigint not null check (amount > 0 and amount <= 100000000000),
  payment_date    date not null default public.app_today(),
  method          public.payment_method not null default 'cash',
  period_month    date check (period_month is null or extract(day from period_month) = 1),
  note            text,
  idempotency_key uuid not null unique,
  status          public.payment_status not null default 'completed',
  voided_at       timestamptz,
  voided_by       uuid,
  void_reason     text,
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now()
);
create index salary_payments_employee_date_idx on public.salary_payments (employee_id, payment_date);
create index salary_payments_date_idx on public.salary_payments (payment_date);

-- ---------------------------------------------------------------------
-- Faoliyat jurnali (audit). Faqat qo'shiladi, o'zgarmaydi.
-- ---------------------------------------------------------------------
create table public.activity_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  actor_name  text,
  action      text not null,
  entity_type text not null,
  entity_id   uuid,
  employee_id uuid,  -- FK yo'q: jurnal o'zgarmas, xodim o'chirilsa ham yozuv qoladi
  summary     text not null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index activity_logs_created_idx on public.activity_logs (created_at desc);
create index activity_logs_employee_idx on public.activity_logs (employee_id, created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);
