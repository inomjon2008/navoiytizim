// Ma'lumotlar bazasi sxemasiga mos domen tiplari.
// Barcha pul qiymatlari — butun son (so'm).

export type AppRole = 'super_admin' | 'admin' | 'employee';
export type EmployeeStatus = 'active' | 'on_leave' | 'inactive';
export type SalaryType = 'task_based' | 'fixed' | 'mixed';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export type TaskPriority = 'low' | 'medium' | 'high';
export type BonusType = 'performance' | 'extra_work' | 'reward' | 'other';
export type BonusStatus = 'active' | 'cancelled';
export type LedgerKind = 'task' | 'bonus' | 'base_salary';
export type LedgerEntryType = 'accrual' | 'adjustment' | 'reversal';
export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'other';
export type PaymentStatus = 'completed' | 'voided';
export type Granularity = 'day' | 'week' | 'month';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: AppRole;
  is_active: boolean;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppSettings {
  id: boolean;
  company_name: string;
  company_logo_url: string | null;
  timezone: string;
  employees_can_submit: boolean;
  allow_overpayment: boolean;
  salary_day: number;
  updated_at: string;
  updated_by: string | null;
}

export interface Department {
  id: string;
  name: string;
  description: string | null;
  color: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DepartmentWithCount extends Department {
  employee_count: number;
}

export interface TaskCategory {
  id: string;
  name: string;
  default_price: number;
  color: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Employee {
  id: string;
  profile_id: string | null;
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
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeView extends Employee {
  department_name: string | null;
  department_color: string | null;
  account_email: string | null;
  account_role: AppRole | null;
  account_active: boolean | null;
  last_seen_at: string | null;
  total_earned: number;
  total_bonus: number;
  total_paid: number;
  remaining: number;
  month_earned: number;
  month_paid: number;
  today_earned: number;
  month_task_count: number;
  last_payment_date: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  category_id: string | null;
  employee_id: string | null;
  quantity: number;
  unit_price: number;
  amount: number;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string | null;
  started_at: string | null;
  completed_at: string | null;
  work_date: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskView extends Task {
  employee_name: string | null;
  employee_photo: string | null;
  employee_position: string | null;
  department_id: string | null;
  department_name: string | null;
  category_name: string | null;
  category_color: string | null;
  completion_id: string | null;
  approved_at: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  created_by_name: string | null;
  is_approved: boolean;
  awaiting_approval: boolean;
  is_overdue: boolean;
}

export interface TaskAssignment {
  id: string;
  task_id: string;
  employee_id: string;
  assigned_by: string | null;
  assigned_at: string;
  unassigned_at: string | null;
  employee?: { full_name: string; photo_url: string | null } | null;
}

export interface TaskCompletion {
  id: string;
  task_id: string;
  employee_id: string;
  amount: number;
  work_date: string;
  note: string | null;
  approved_by: string | null;
  approved_at: string;
  revoked_at: string | null;
  revoked_by: string | null;
  revoke_reason: string | null;
}

export interface Bonus {
  id: string;
  employee_id: string;
  type: BonusType;
  amount: number;
  reason: string;
  description: string | null;
  bonus_date: string;
  status: BonusStatus;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BonusView extends Bonus {
  employee_name: string;
  employee_photo: string | null;
  employee_position: string | null;
  created_by_name: string | null;
  cancelled_by_name: string | null;
}

export interface SalaryPayment {
  id: string;
  employee_id: string;
  amount: number;
  payment_date: string;
  method: PaymentMethod;
  period_month: string | null;
  note: string | null;
  idempotency_key: string;
  status: PaymentStatus;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PaymentView extends SalaryPayment {
  employee_name: string;
  employee_photo: string | null;
  employee_position: string | null;
  created_by_name: string | null;
  voided_by_name: string | null;
}

export interface SalaryTransactionView {
  id: string;
  employee_id: string;
  kind: LedgerKind;
  entry_type: LedgerEntryType;
  amount: number;
  work_date: string;
  task_id: string | null;
  bonus_id: string | null;
  period_month: string | null;
  description: string | null;
  created_by: string | null;
  created_at: string;
  employee_name: string;
  task_title: string | null;
  bonus_reason: string | null;
  created_by_name: string | null;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  employee_id: string | null;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface DailyEarning {
  employee_id: string;
  work_date: string;
  employee_name: string;
  employee_photo: string | null;
  employee_position: string | null;
  department_id: string | null;
  task_amount: number;
  bonus_amount: number;
  base_amount: number;
  total_amount: number;
  task_count: number;
  bonus_count: number;
}

export interface MonthlyEarning {
  employee_id: string;
  month: string;
  employee_name: string;
  employee_photo: string | null;
  employee_position: string | null;
  department_id: string | null;
  task_amount: number;
  bonus_amount: number;
  base_amount: number;
  total_amount: number;
  task_count: number;
  active_days: number;
  paid_amount: number;
  payment_count: number;
  month_remaining: number;
}

export interface PeriodReportRow {
  period_start: string;
  task_amount: number;
  bonus_amount: number;
  base_amount: number;
  total_amount: number;
  task_count: number;
  employee_count: number;
  paid_amount: number;
}

export interface PerformanceRow {
  employee_id: string;
  full_name: string;
  photo_url: string | null;
  position: string;
  department_name: string | null;
  status: EmployeeStatus;
  task_count: number;
  task_amount: number;
  bonus_amount: number;
  base_amount: number;
  total_amount: number;
  active_days: number;
  on_time_count: number;
  late_count: number;
  paid_amount: number;
  avg_per_day: number;
}

export interface DepartmentSummaryRow {
  department_id: string | null;
  department_name: string;
  color: string;
  employee_count: number;
  task_count: number;
  total_amount: number;
}

export interface CategorySummaryRow {
  category_id: string | null;
  category_name: string;
  color: string;
  task_count: number;
  total_amount: number;
}

export interface DashboardStats {
  today: string;
  total_employees: number;
  active_employees: number;
  tasks_completed_today: number;
  tasks_completed_month: number;
  pending_approvals: number;
  open_tasks: number;
  overdue_tasks: number;
  today_earned: number;
  month_earned: number;
  prev_month_earned: number;
  month_bonuses: number;
  prev_month_bonuses: number;
  month_paid: number;
  total_earned: number;
  total_paid: number;
  unpaid_total: number;
  employees_with_debt: number;
}

export interface BaseAccrualRow {
  employee_id: string;
  full_name: string;
  amount: number;
}

export interface DateRange {
  from: string;
  to: string;
}
