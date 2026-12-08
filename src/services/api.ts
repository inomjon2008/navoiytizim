// Supabase bilan barcha aloqa shu yerda. Moliyaviy amallar faqat server RPC orqali.
import { supabase, AVATAR_BUCKET } from '@/lib/supabase';
import type {
  ActivityLog, AppRole, AppSettings, BaseAccrualRow, BonusType, BonusView, CategorySummaryRow,
  DailyEarning, DashboardStats, DateRange, Department, DepartmentSummaryRow, DepartmentWithCount,
  EmployeeStatus, EmployeeView, Granularity, MonthlyEarning, PaymentMethod, PaymentView,
  PerformanceRow, PeriodReportRow, Profile, SalaryTransactionView, SalaryType, Task, TaskAssignment,
  TaskCategory, TaskCompletion, TaskPriority, TaskStatus, TaskView,
} from '@/types';

type Result<T> = { data: T | null; error: unknown; count?: number | null };

async function run<T>(promise: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  return data as T;
}

async function runWithCount<T>(promise: PromiseLike<Result<T>>): Promise<{ rows: T; count: number }> {
  const { data, error, count } = await promise;
  if (error) throw error;
  return { rows: (data ?? []) as T, count: count ?? 0 };
}

const escapeLike = (s: string) => s.replace(/[%_,()]/g, ' ').trim();

// =====================================================================
// Sozlamalar va profil
// =====================================================================
export const settingsApi = {
  get: () => run<AppSettings>(supabase.from('app_settings').select('*').single()),
  update: (patch: Partial<Omit<AppSettings, 'id' | 'updated_at' | 'updated_by'>>) =>
    run<AppSettings>(supabase.from('app_settings').update(patch).eq('id', true).select('*').single()),
};

export const profileApi = {
  getMine: (userId: string) => run<Profile>(supabase.from('profiles').select('*').eq('id', userId).single()),
  updateMine: (input: { full_name: string; phone: string | null; avatar_url: string | null }) =>
    run<Profile>(
      supabase.rpc('update_my_profile', {
        p_full_name: input.full_name,
        p_phone: input.phone ?? '',
        p_avatar_url: input.avatar_url ?? '',
      }),
    ),
  touch: async () => {
    await supabase.rpc('touch_last_seen');
  },
  changePassword: async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },
};

export async function uploadAvatar(folder: 'employees' | 'users', ownerId: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Faqat rasm fayllari qabul qilinadi');
  if (file.size > 5 * 1024 * 1024) throw new Error("Rasm hajmi 5 MB dan oshmasligi kerak");
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${folder}/${ownerId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

// =====================================================================
// Bo'limlar va vazifa turlari
// =====================================================================
export interface DepartmentInput {
  name: string;
  description: string | null;
  color: string;
  is_active: boolean;
}

export const departmentsApi = {
  list: () => run<Department[]>(supabase.from('departments').select('*').order('name')),
  listWithCounts: async (): Promise<DepartmentWithCount[]> => {
    const rows = await run<(Department & { employees: { count: number }[] })[]>(
      supabase.from('departments').select('*, employees(count)').order('name'),
    );
    return rows.map(({ employees, ...d }) => ({ ...d, employee_count: employees?.[0]?.count ?? 0 }));
  },
  create: (input: DepartmentInput) => run<Department>(supabase.from('departments').insert(input).select('*').single()),
  update: (id: string, input: Partial<DepartmentInput>) =>
    run<Department>(supabase.from('departments').update(input).eq('id', id).select('*').single()),
  remove: (id: string) => run<null>(supabase.from('departments').delete().eq('id', id)),
};

export interface CategoryInput {
  name: string;
  default_price: number;
  color: string;
  is_active: boolean;
}

export const categoriesApi = {
  list: () => run<TaskCategory[]>(supabase.from('task_categories').select('*').order('name')),
  create: (input: CategoryInput) => run<TaskCategory>(supabase.from('task_categories').insert(input).select('*').single()),
  update: (id: string, input: Partial<CategoryInput>) =>
    run<TaskCategory>(supabase.from('task_categories').update(input).eq('id', id).select('*').single()),
  remove: (id: string) => run<null>(supabase.from('task_categories').delete().eq('id', id)),
};

// =====================================================================
// Xodimlar
// =====================================================================
export interface EmployeeInput {
  full_name: string;
  photo_url: string | null;
  phone: string | null;
  email: string | null;
  position: string;
  department_id: string | null;
  hired_at: string;
  salary_type: SalaryType;
  base_salary: number;
  status: EmployeeStatus;
  notes: string | null;
}

export interface EmployeeFilters {
  search?: string;
  departmentId?: string;
  status?: EmployeeStatus | 'all';
}

export const employeesApi = {
  list: (f: EmployeeFilters = {}) => {
    let q = supabase.from('v_employees').select('*').order('full_name');
    if (f.search?.trim()) {
      const s = escapeLike(f.search);
      q = q.or(`full_name.ilike.%${s}%,position.ilike.%${s}%,phone.ilike.%${s}%,email.ilike.%${s}%`);
    }
    if (f.departmentId) q = q.eq('department_id', f.departmentId);
    if (f.status && f.status !== 'all') q = q.eq('status', f.status);
    return run<EmployeeView[]>(q);
  },
  /** Tanlash ro'yxatlari uchun yengil variant */
  options: () =>
    run<Pick<EmployeeView, 'id' | 'full_name' | 'photo_url' | 'position' | 'status' | 'department_id'>[]>(
      supabase.from('employees').select('id, full_name, photo_url, position, status, department_id').order('full_name'),
    ),
  get: (id: string) => run<EmployeeView>(supabase.from('v_employees').select('*').eq('id', id).single()),
  getByProfile: (profileId: string) =>
    run<EmployeeView | null>(supabase.from('v_employees').select('*').eq('profile_id', profileId).maybeSingle()),
  create: (input: EmployeeInput) => run<EmployeeView>(supabase.from('employees').insert(input).select('*').single()),
  update: (id: string, input: Partial<EmployeeInput>) =>
    run<EmployeeView>(supabase.from('employees').update(input).eq('id', id).select('*').single()),
  setStatus: (id: string, status: EmployeeStatus) =>
    run<null>(supabase.from('employees').update({ status }).eq('id', id)),
  remove: (id: string) => run<null>(supabase.from('employees').delete().eq('id', id)),
};

// =====================================================================
// Vazifalar
// =====================================================================
export interface TaskInput {
  title: string;
  description: string | null;
  category_id: string | null;
  employee_id: string | null;
  quantity: number;
  unit_price: number;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string | null;
}

export type ApprovalFilter = 'all' | 'awaiting' | 'approved' | 'not_approved';

export interface TaskFilters {
  search?: string;
  status?: TaskStatus | 'all';
  employeeId?: string;
  categoryId?: string;
  departmentId?: string;
  approval?: ApprovalFilter;
  overdueOnly?: boolean;
  range?: DateRange | null;
  page?: number;
  pageSize?: number;
}

export const tasksApi = {
  list: (f: TaskFilters = {}) => {
    const page = f.page ?? 1;
    const size = f.pageSize ?? 20;
    let q = supabase
      .from('v_tasks')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range((page - 1) * size, page * size - 1);
    if (f.search?.trim()) {
      const s = escapeLike(f.search);
      q = q.or(`title.ilike.%${s}%,employee_name.ilike.%${s}%,category_name.ilike.%${s}%`);
    }
    if (f.status && f.status !== 'all') q = q.eq('status', f.status);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    if (f.categoryId) q = q.eq('category_id', f.categoryId);
    if (f.departmentId) q = q.eq('department_id', f.departmentId);
    if (f.approval === 'awaiting') q = q.eq('awaiting_approval', true);
    if (f.approval === 'approved') q = q.eq('is_approved', true);
    if (f.approval === 'not_approved') q = q.eq('is_approved', false);
    if (f.overdueOnly) q = q.eq('is_overdue', true);
    if (f.range) q = q.gte('created_at', `${f.range.from}T00:00:00+05:00`).lte('created_at', `${f.range.to}T23:59:59+05:00`);
    return runWithCount<TaskView[]>(q);
  },
  /** Tasdiqlangan vazifalar — ish sanasi bo'yicha (hisobotlar uchun) */
  listApproved: (range: DateRange, employeeId?: string) => {
    let q = supabase
      .from('v_tasks')
      .select('*')
      .eq('is_approved', true)
      .gte('work_date', range.from)
      .lte('work_date', range.to)
      .order('work_date', { ascending: false })
      .limit(5000);
    if (employeeId) q = q.eq('employee_id', employeeId);
    return run<TaskView[]>(q);
  },
  awaiting: (limit = 8) =>
    run<TaskView[]>(
      supabase.from('v_tasks').select('*').eq('awaiting_approval', true).order('completed_at', { ascending: true }).limit(limit),
    ),
  awaitingCount: async () => {
    const { count, error } = await supabase.from('v_tasks').select('id', { count: 'exact', head: true }).eq('awaiting_approval', true);
    if (error) throw error;
    return count ?? 0;
  },
  get: (id: string) => run<TaskView>(supabase.from('v_tasks').select('*').eq('id', id).single()),
  assignments: (id: string) =>
    run<TaskAssignment[]>(
      supabase
        .from('task_assignments')
        .select('*, employee:employees(full_name, photo_url)')
        .eq('task_id', id)
        .order('assigned_at', { ascending: false }),
    ),
  completions: (id: string) =>
    run<TaskCompletion[]>(
      supabase.from('task_completions').select('*').eq('task_id', id).order('approved_at', { ascending: false }),
    ),
  ledger: (id: string) =>
    run<SalaryTransactionView[]>(
      supabase.from('v_salary_transactions').select('*').eq('task_id', id).order('created_at', { ascending: true }),
    ),
  create: (input: TaskInput) => run<Task>(supabase.from('tasks').insert(input).select('*').single()),
  update: (id: string, input: Partial<TaskInput> & { work_date?: string | null }) =>
    run<Task>(supabase.from('tasks').update(input).eq('id', id).select('*').single()),
  remove: (id: string) => run<null>(supabase.from('tasks').delete().eq('id', id)),
  approve: (id: string, workDate?: string | null, note?: string | null) =>
    run<TaskCompletion>(
      supabase.rpc('approve_task', { p_task_id: id, p_work_date: workDate || null, p_note: note || null }),
    ),
  revoke: (id: string, reason: string, newStatus: TaskStatus = 'in_progress') =>
    run<null>(supabase.rpc('revoke_task_approval', { p_task_id: id, p_reason: reason, p_new_status: newStatus })),
  reject: (id: string, reason: string) =>
    run<null>(supabase.rpc('reject_task_submission', { p_task_id: id, p_reason: reason })),
  employeeSetStatus: (id: string, status: TaskStatus) =>
    run<Task>(supabase.rpc('employee_set_task_status', { p_task_id: id, p_status: status })),
};

// =====================================================================
// Bonuslar
// =====================================================================
export interface BonusInput {
  employee_id: string;
  type: BonusType;
  amount: number;
  reason: string;
  description: string | null;
  bonus_date: string;
}

export interface BonusFilters {
  employeeId?: string;
  type?: BonusType | 'all';
  status?: 'active' | 'cancelled' | 'all';
  range?: DateRange | null;
  search?: string;
}

export const bonusesApi = {
  list: (f: BonusFilters = {}) => {
    let q = supabase.from('v_bonuses').select('*').order('bonus_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    if (f.type && f.type !== 'all') q = q.eq('type', f.type);
    if (f.status && f.status !== 'all') q = q.eq('status', f.status);
    if (f.range) q = q.gte('bonus_date', f.range.from).lte('bonus_date', f.range.to);
    if (f.search?.trim()) {
      const s = escapeLike(f.search);
      q = q.or(`reason.ilike.%${s}%,employee_name.ilike.%${s}%`);
    }
    return run<BonusView[]>(q);
  },
  create: (input: BonusInput) => run<BonusView>(supabase.from('bonuses').insert(input).select('*').single()),
  update: (id: string, input: Partial<BonusInput>) =>
    run<BonusView>(supabase.from('bonuses').update(input).eq('id', id).select('*').single()),
  cancel: (id: string, reason: string) =>
    run<null>(supabase.from('bonuses').update({ status: 'cancelled', cancel_reason: reason }).eq('id', id)),
};

// =====================================================================
// To'lovlar
// =====================================================================
export interface PaymentInput {
  employee_id: string;
  amount: number;
  payment_date: string;
  method: PaymentMethod;
  period_month: string | null;
  note: string | null;
  idempotency_key: string;
}

export interface PaymentFilters {
  employeeId?: string;
  status?: 'completed' | 'voided' | 'all';
  method?: PaymentMethod | 'all';
  range?: DateRange | null;
}

export const paymentsApi = {
  list: (f: PaymentFilters = {}) => {
    let q = supabase.from('v_payments').select('*').order('payment_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    if (f.status && f.status !== 'all') q = q.eq('status', f.status);
    if (f.method && f.method !== 'all') q = q.eq('method', f.method);
    if (f.range) q = q.gte('payment_date', f.range.from).lte('payment_date', f.range.to);
    return run<PaymentView[]>(q);
  },
  record: (input: PaymentInput) =>
    run<PaymentView>(
      supabase.rpc('record_salary_payment', {
        p_employee_id: input.employee_id,
        p_amount: input.amount,
        p_idempotency_key: input.idempotency_key,
        p_payment_date: input.payment_date,
        p_method: input.method,
        p_period_month: input.period_month,
        p_note: input.note,
      }),
    ),
  void: (id: string, reason: string) => run<PaymentView>(supabase.rpc('void_salary_payment', { p_payment_id: id, p_reason: reason })),
};

// =====================================================================
// Daromad va oylik
// =====================================================================
export const earningsApi = {
  daily: (f: { range: DateRange; employeeId?: string; departmentId?: string }) => {
    let q = supabase
      .from('v_daily_earnings')
      .select('*')
      .gte('work_date', f.range.from)
      .lte('work_date', f.range.to)
      .order('work_date', { ascending: false })
      .order('total_amount', { ascending: false })
      .limit(5000);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    if (f.departmentId) q = q.eq('department_id', f.departmentId);
    return run<DailyEarning[]>(q);
  },
  monthly: (f: { month?: string; employeeId?: string; from?: string; to?: string }) => {
    let q = supabase.from('v_monthly_earnings').select('*').order('month', { ascending: false }).order('total_amount', { ascending: false });
    if (f.month) q = q.eq('month', f.month);
    if (f.from) q = q.gte('month', f.from);
    if (f.to) q = q.lte('month', f.to);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    return run<MonthlyEarning[]>(q);
  },
  ledger: (f: { employeeId?: string; range?: DateRange | null; limit?: number }) => {
    let q = supabase.from('v_salary_transactions').select('*').order('created_at', { ascending: false }).limit(f.limit ?? 500);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    if (f.range) q = q.gte('work_date', f.range.from).lte('work_date', f.range.to);
    return run<SalaryTransactionView[]>(q);
  },
  accrueBaseSalaries: (month: string) => run<BaseAccrualRow[]>(supabase.rpc('accrue_base_salaries', { p_month: month })),
};

// =====================================================================
// Hisobotlar va bosh sahifa
// =====================================================================
export const reportsApi = {
  dashboard: () => run<DashboardStats>(supabase.rpc('get_dashboard_stats')),
  byPeriod: (range: DateRange, granularity: Granularity, opts: { employeeId?: string; departmentId?: string } = {}) =>
    run<PeriodReportRow[]>(
      supabase.rpc('report_earnings_by_period', {
        p_from: range.from,
        p_to: range.to,
        p_granularity: granularity,
        p_employee_id: opts.employeeId ?? null,
        p_department_id: opts.departmentId ?? null,
      }),
    ),
  performance: (range: DateRange, departmentId?: string) =>
    run<PerformanceRow[]>(
      supabase.rpc('report_employee_performance', { p_from: range.from, p_to: range.to, p_department_id: departmentId ?? null }),
    ),
  departments: (range: DateRange) =>
    run<DepartmentSummaryRow[]>(supabase.rpc('report_department_summary', { p_from: range.from, p_to: range.to })),
  categories: (range: DateRange) =>
    run<CategorySummaryRow[]>(supabase.rpc('report_category_summary', { p_from: range.from, p_to: range.to })),
};

export const activityApi = {
  list: (f: { limit?: number; employeeId?: string; entityType?: string; entityId?: string } = {}) => {
    let q = supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(f.limit ?? 20);
    if (f.employeeId) q = q.eq('employee_id', f.employeeId);
    if (f.entityType) q = q.eq('entity_type', f.entityType);
    if (f.entityId) q = q.eq('entity_id', f.entityId);
    return run<ActivityLog[]>(q);
  },
};

// =====================================================================
// Foydalanuvchilar (admin-users Edge Function orqali — service key serverda)
// =====================================================================
export interface CreateUserInput {
  email: string;
  password: string;
  full_name: string;
  role: AppRole;
  employee_id?: string | null;
}

async function invokeAdmin<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) {
    // Funksiya qaytargan o'zbekcha xabarni olish
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      let payload: { error?: string } | null = null;
      try {
        payload = await ctx.json();
      } catch {
        payload = null;
      }
      if (payload?.error) throw new Error(payload.error);
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const usersApi = {
  list: () => run<Profile[]>(supabase.from('profiles').select('*').order('role').order('full_name')),
  create: (input: CreateUserInput) => invokeAdmin<{ user_id: string }>({ action: 'create_user', ...input }),
  setRole: (userId: string, role: AppRole) => invokeAdmin<{ ok: true }>({ action: 'set_role', user_id: userId, role }),
  setActive: (userId: string, active: boolean) =>
    invokeAdmin<{ ok: true }>({ action: 'set_active', user_id: userId, active }),
  resetPassword: (userId: string, password: string) =>
    invokeAdmin<{ ok: true }>({ action: 'reset_password', user_id: userId, password }),
};
