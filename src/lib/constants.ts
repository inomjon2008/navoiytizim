import type {
  AppRole, BonusType, BonusStatus, EmployeeStatus, LedgerEntryType, LedgerKind,
  PaymentMethod, PaymentStatus, SalaryType, TaskPriority, TaskStatus,
} from '@/types';

export type Tone = 'gray' | 'orange' | 'green' | 'blue' | 'red' | 'amber' | 'purple';

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: 'Direktor',
  admin: 'Mas’ul administrator',
  employee: 'Xodim',
};
export const ROLE_TONES: Record<AppRole, Tone> = { super_admin: 'purple', admin: 'orange', employee: 'gray' };

export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: 'Faol',
  on_leave: "Ta'tilda",
  inactive: 'Faol emas',
};
export const EMPLOYEE_STATUS_TONES: Record<EmployeeStatus, Tone> = { active: 'green', on_leave: 'amber', inactive: 'gray' };

export const SALARY_TYPE_LABELS: Record<SalaryType, string> = {
  task_based: 'Ishbay (vazifa bo\'yicha)',
  fixed: 'Fiks oylik',
  mixed: 'Aralash (fiks + ishbay)',
};
export const SALARY_TYPE_SHORT: Record<SalaryType, string> = { task_based: 'Ishbay', fixed: 'Fiks', mixed: 'Aralash' };

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Kutilmoqda',
  in_progress: 'Jarayonda',
  completed: 'Bajarildi',
  cancelled: 'Bekor qilingan',
};
export const TASK_STATUS_TONES: Record<TaskStatus, Tone> = {
  pending: 'gray',
  in_progress: 'blue',
  completed: 'green',
  cancelled: 'red',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = { low: 'Past', medium: "O'rta", high: 'Yuqori' };
export const PRIORITY_TONES: Record<TaskPriority, Tone> = { low: 'gray', medium: 'blue', high: 'red' };

export const BONUS_TYPE_LABELS: Record<BonusType, string> = {
  performance: 'Samaradorlik bonusi',
  extra_work: "Qo'shimcha ish",
  reward: 'Maxsus mukofot',
  other: "Boshqa to'lov",
};
export const BONUS_TYPE_TONES: Record<BonusType, Tone> = {
  performance: 'orange',
  extra_work: 'blue',
  reward: 'purple',
  other: 'gray',
};
export const BONUS_STATUS_LABELS: Record<BonusStatus, string> = { active: 'Faol', cancelled: 'Bekor qilingan' };

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Naqd',
  card: 'Karta',
  transfer: "Bank o'tkazmasi",
  other: 'Boshqa',
};
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = { completed: "To'langan", voided: 'Bekor qilingan' };

export const LEDGER_KIND_LABELS: Record<LedgerKind, string> = { task: 'Vazifa', bonus: 'Bonus', base_salary: 'Fiks oylik' };
export const LEDGER_ENTRY_LABELS: Record<LedgerEntryType, string> = {
  accrual: 'Hisoblandi',
  adjustment: 'Tuzatish',
  reversal: 'Bekor qilish',
};

export const COLOR_SWATCHES = [
  '#2878c7', '#F59E0B', '#10B981', '#0EA5E9', '#6366F1', '#8B5CF6', '#EC4899', '#EF4444', '#14B8A6', '#71717A',
];

/** Grafiklar uchun izchil ranglar */
export const CHART_COLORS = {
  task: '#2878c7',
  bonus: '#F59E0B',
  base: '#6366F1',
  paid: '#10B981',
  muted: '#A1A1AA',
};
