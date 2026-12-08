import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Banknote, Briefcase, Building2, CalendarDays, ClipboardList, Gift, KeyRound, Mail, Pencil, Phone, Plus,
  Receipt, ShieldCheck, StickyNote, Timer, TrendingUp, Wallet,
} from 'lucide-react';
import {
  Avatar, Badge, Button, Card, EmptyState, ErrorState, LoadingScreen, PageHeader, Skeleton, StatCard,
  Table, TBody, TD, TH, THead, TR, Tabs,
} from '@/components/ui';
import { EarningsChart } from '@/components/charts/EarningsChart';
import { ActivityFeed } from '@/components/shared/ActivityFeed';
import { Money } from '@/components/shared/Money';
import { EmployeeFormModal } from '@/components/employees/EmployeeFormModal';
import { CreateAccountModal } from '@/components/employees/CreateAccountModal';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { BonusFormModal } from '@/components/finance/BonusFormModal';
import { PaymentFormModal } from '@/components/finance/PaymentFormModal';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import {
  BONUS_TYPE_LABELS, BONUS_TYPE_TONES, EMPLOYEE_STATUS_LABELS, EMPLOYEE_STATUS_TONES, LEDGER_ENTRY_LABELS,
  LEDGER_KIND_LABELS, PAYMENT_METHOD_LABELS, ROLE_LABELS, SALARY_TYPE_LABELS,
} from '@/lib/constants';
import { addDays, startOfMonth, todayISO } from '@/lib/dates';
import { formatDate, formatDateShort, formatDateTime, formatMonth, formatPercent, formatUZS, formatWeekday } from '@/lib/format';
import { cn } from '@/lib/utils';
import { activityApi, bonusesApi, earningsApi, employeesApi, paymentsApi, reportsApi, tasksApi } from '@/services/api';
import type { EmployeeView } from '@/types';

type Tab = 'overview' | 'tasks' | 'daily' | 'bonuses' | 'payments' | 'ledger' | 'activity';

export function EmployeeDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [modal, setModal] = useState<'edit' | 'task' | 'bonus' | 'pay' | 'account' | null>(null);

  const emp = useAsync(() => employeesApi.get(id), [id]);
  const refreshEmp = () => void emp.silentRefetch();
  useRealtime(['salary_transactions', 'salary_payments', 'employees'], refreshEmp);

  if (emp.initialLoading) return <LoadingScreen />;
  if (emp.error || !emp.data) return <ErrorState error={emp.error ?? 'Xodim topilmadi'} onRetry={emp.refetch} />;
  const e = emp.data;

  return (
    <div className="space-y-6">
      <PageHeader back={{ to: '/employees', label: 'Xodimlar' }} title="Xodim profili" />

      <Card className="overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-zinc-900 via-zinc-800 to-brand-700 sm:h-28" />
        <div className="flex flex-col gap-5 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="-mt-14 shrink-0">
              <Avatar src={e.photo_url} name={e.full_name} size="2xl" className="[&>*]:ring-4" />
            </div>
            <div className="pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">{e.full_name}</h2>
                <Badge tone={EMPLOYEE_STATUS_TONES[e.status]} dot>
                  {EMPLOYEE_STATUS_LABELS[e.status]}
                </Badge>
                {e.account_role && (
                  <Badge tone="purple" icon={<ShieldCheck />}>
                    {ROLE_LABELS[e.account_role]} hisobi
                  </Badge>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5"><Briefcase className="size-4" />{e.position}</span>
                {e.department_name && <span className="inline-flex items-center gap-1.5"><Building2 className="size-4" />{e.department_name}</span>}
                {e.phone && <a href={`tel:${e.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-600"><Phone className="size-4" />{e.phone}</a>}
                {e.email && <a href={`mailto:${e.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-600"><Mail className="size-4" />{e.email}</a>}
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" />{formatDate(e.hired_at)} dan</span>
              </div>
            </div>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap gap-2 sm:justify-end">
              {!e.profile_id && (
                <Button variant="outline" size="sm" icon={<KeyRound className="size-4" />} onClick={() => setModal('account')}>
                  Login yaratish
                </Button>
              )}
              <Button variant="outline" size="sm" icon={<Pencil className="size-4" />} onClick={() => setModal('edit')}>
                Tahrirlash
              </Button>
              <Button variant="outline" size="sm" icon={<Gift className="size-4" />} onClick={() => setModal('bonus')}>
                Bonus
              </Button>
              <Button variant="outline" size="sm" icon={<Banknote className="size-4" />} onClick={() => setModal('pay')}>
                To'lash
              </Button>
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setModal('task')}>
                Vazifa
              </Button>
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard index={0} label="Bugun" icon={<TrendingUp />} accent="blue" value={formatUZS(e.today_earned)} />
        <StatCard index={1} label="Shu oy" icon={<CalendarDays />} value={formatUZS(e.month_earned)} hint={`${e.month_task_count} ta vazifa`} />
        <StatCard index={2} label="Jami ishlagan" icon={<Wallet />} accent="violet" value={formatUZS(e.total_earned)} />
        <StatCard index={3} label="Jami bonuslar" icon={<Gift />} accent="amber" value={formatUZS(e.total_bonus)} />
        <StatCard index={4} label="To'langan" icon={<Banknote />} accent="green" value={formatUZS(e.total_paid)} hint={e.last_payment_date ? `Oxirgi: ${formatDateShort(e.last_payment_date)}` : "Hali to'lanmagan"} />
        <StatCard index={5} label="Qoldiq (to'lanmagan)" icon={<Receipt />} accent={e.remaining > 0 ? 'red' : 'zinc'} value={formatUZS(e.remaining)} />
      </div>

      <Card>
        <div className="px-5 pt-4">
          <Tabs
            value={tab}
            onChange={setTab}
            layoutId="emp-tabs"
            items={[
              { value: 'overview', label: 'Umumiy' },
              { value: 'tasks', label: 'Vazifalar' },
              { value: 'daily', label: 'Kunlik daromad' },
              { value: 'bonuses', label: 'Bonuslar' },
              { value: 'payments', label: "To'lovlar" },
              { value: 'ledger', label: 'Hisob daftari' },
              ...(isAdmin ? [{ value: 'activity' as const, label: 'Faoliyat' }] : []),
            ]}
          />
        </div>
        {tab === 'overview' && <OverviewTab employee={e} />}
        {tab === 'tasks' && <TasksTab employeeId={e.id} />}
        {tab === 'daily' && <DailyTab employeeId={e.id} />}
        {tab === 'bonuses' && <BonusesTab employeeId={e.id} />}
        {tab === 'payments' && <PaymentsTab employeeId={e.id} />}
        {tab === 'ledger' && <LedgerTab employeeId={e.id} />}
        {tab === 'activity' && <ActivityTab employeeId={e.id} />}
      </Card>

      <EmployeeFormModal open={modal === 'edit'} employee={e} onClose={() => setModal(null)} onSaved={refreshEmp} />
      <TaskFormModal open={modal === 'task'} defaultEmployeeId={e.id} onClose={() => setModal(null)} onSaved={(tid) => navigate(`/tasks/${tid}`)} />
      <BonusFormModal open={modal === 'bonus'} defaultEmployeeId={e.id} onClose={() => setModal(null)} onSaved={refreshEmp} />
      <PaymentFormModal open={modal === 'pay'} defaultEmployeeId={e.id} onClose={() => setModal(null)} onSaved={refreshEmp} />
      <CreateAccountModal
        open={modal === 'account'}
        employee={{ id: e.id, full_name: e.full_name, email: e.email }}
        onClose={() => setModal(null)}
        onCreated={refreshEmp}
      />
    </div>
  );
}

function OverviewTab({ employee: e }: { employee: EmployeeView }) {
  const today = todayISO();
  const monthStart = startOfMonth(today);
  const chart = useAsync(() => reportsApi.byPeriod({ from: addDays(today, -29), to: today }, 'day', { employeeId: e.id }), [e.id]);
  const perf = useAsync(
    async () => (await reportsApi.performance({ from: monthStart, to: today })).find((r) => r.employee_id === e.id) ?? null,
    [e.id],
  );
  const p = perf.data;
  const timed = p ? p.on_time_count + p.late_count : 0;
  const onTimeRate = p && timed ? (p.on_time_count / timed) * 100 : null;

  return (
    <div className="grid grid-cols-1 gap-6 p-5 xl:grid-cols-3">
      <div className="xl:col-span-2">
        <h4 className="mb-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">Oxirgi 30 kunlik daromad</h4>
        {chart.initialLoading ? <Skeleton className="h-[280px]" /> : <EarningsChart data={chart.data ?? []} granularity="day" height={280} />}
      </div>
      <div className="space-y-4">
        <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">Samaradorlik · {formatMonth(today)}</h4>
        <div className="grid grid-cols-2 gap-3">
          {[
            { icon: <ClipboardList />, label: 'Bajarilgan vazifalar', value: p ? `${p.task_count} ta` : '—' },
            { icon: <CalendarDays />, label: 'Faol kunlar', value: p ? `${p.active_days} kun` : '—' },
            { icon: <TrendingUp />, label: "O'rtacha kunlik", value: p ? formatUZS(p.avg_per_day) : '—' },
            { icon: <Timer />, label: "O'z vaqtida", value: onTimeRate === null ? '—' : formatPercent(onTimeRate) },
          ].map((x) => (
            <div key={x.label} className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800">
              <span className="text-zinc-400 [&>svg]:size-4">{x.icon}</span>
              <p className="mt-2 text-xs text-zinc-500">{x.label}</p>
              {perf.initialLoading ? <Skeleton className="mt-1 h-5 w-16" /> : <p className="tabular mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">{x.value}</p>}
            </div>
          ))}
        </div>
        <div className="space-y-2 rounded-2xl bg-zinc-50 p-4 text-sm dark:bg-zinc-800/40">
          <div className="flex justify-between gap-3">
            <span className="text-zinc-500">Ish haqi turi</span>
            <span className="text-right font-medium">{SALARY_TYPE_LABELS[e.salary_type]}</span>
          </div>
          {e.salary_type !== 'task_based' && (
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500">Fiks oylik</span>
              <Money value={e.base_salary} className="font-medium" />
            </div>
          )}
          {e.account_email && (
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500">Login</span>
              <span className="truncate font-medium">{e.account_email}</span>
            </div>
          )}
          {e.notes && (
            <div className="border-t border-zinc-200 pt-2 dark:border-zinc-700">
              <p className="mb-1 flex items-center gap-1.5 text-zinc-500"><StickyNote className="size-3.5" />Izoh</p>
              <p className="whitespace-pre-line text-zinc-700 dark:text-zinc-300">{e.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TasksTab({ employeeId }: { employeeId: string }) {
  const navigate = useNavigate();
  const list = useAsync(() => tasksApi.list({ employeeId, pageSize: 50 }), [employeeId]);
  useRealtime(['tasks', 'task_completions'], () => void list.silentRefetch());
  const rows = list.data?.rows ?? [];
  if (list.initialLoading) return <div className="p-5"><Skeleton className="h-40" /></div>;
  if (!rows.length) return <EmptyState icon={<ClipboardList />} title="Vazifalar yo'q" />;
  return (
    <Table className="mt-2">
      <THead>
        <tr>
          <TH>Vazifa</TH>
          <TH>Holat</TH>
          <TH>Muddat</TH>
          <TH>Ish sanasi</TH>
          <TH align="right">Summa</TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((t) => (
          <TR key={t.id} onClick={() => navigate(`/tasks/${t.id}`)}>
            <TD>
              <p className="font-medium text-zinc-900 dark:text-zinc-100">{t.title}</p>
              <p className="text-xs text-zinc-500">{t.category_name ?? 'Turkumsiz'} · {t.quantity} dona</p>
            </TD>
            <TD><TaskStatusBadge task={t} /></TD>
            <TD>{formatDateShort(t.deadline)}</TD>
            <TD>{formatDateShort(t.work_date)}</TD>
            <TD align="right"><Money value={t.amount} className={cn('font-medium', t.is_approved && 'text-emerald-600 dark:text-emerald-400')} /></TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function DailyTab({ employeeId }: { employeeId: string }) {
  const today = todayISO();
  const list = useAsync(() => earningsApi.daily({ range: { from: addDays(today, -89), to: today }, employeeId }), [employeeId]);
  const rows = list.data ?? [];
  if (list.initialLoading) return <div className="p-5"><Skeleton className="h-40" /></div>;
  if (!rows.length) return <EmptyState icon={<CalendarDays />} title="Oxirgi 90 kunda daromad yo'q" />;
  return (
    <Table className="mt-2">
      <THead>
        <tr>
          <TH>Sana</TH>
          <TH align="right">Vazifalar</TH>
          <TH align="right">Bonuslar</TH>
          <TH align="right">Fiks</TH>
          <TH align="right">Kunlik jami</TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((d) => (
          <TR key={d.work_date}>
            <TD>
              <p className="font-medium text-zinc-900 dark:text-zinc-100">{formatDate(d.work_date)}</p>
              <p className="text-xs text-zinc-500">{formatWeekday(d.work_date)} · {d.task_count} ta vazifa</p>
            </TD>
            <TD align="right"><Money value={d.task_amount} muted0 /></TD>
            <TD align="right"><Money value={d.bonus_amount} muted0 /></TD>
            <TD align="right"><Money value={d.base_amount} muted0 /></TD>
            <TD align="right"><Money value={d.total_amount} className="font-semibold text-zinc-900 dark:text-zinc-100" /></TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function BonusesTab({ employeeId }: { employeeId: string }) {
  const list = useAsync(() => bonusesApi.list({ employeeId }), [employeeId]);
  const rows = list.data ?? [];
  if (list.initialLoading) return <div className="p-5"><Skeleton className="h-40" /></div>;
  if (!rows.length) return <EmptyState icon={<Gift />} title="Bonuslar yo'q" />;
  return (
    <Table className="mt-2">
      <THead>
        <tr>
          <TH>Sana</TH>
          <TH>Turi</TH>
          <TH>Sabab</TH>
          <TH>Kim qo'shdi</TH>
          <TH align="right">Summa</TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((b) => (
          <TR key={b.id} className={cn(b.status === 'cancelled' && 'opacity-50')}>
            <TD>{formatDateShort(b.bonus_date)}</TD>
            <TD><Badge tone={BONUS_TYPE_TONES[b.type]}>{BONUS_TYPE_LABELS[b.type]}</Badge></TD>
            <TD>
              {b.reason}
              {b.status === 'cancelled' && <p className="text-xs text-red-500">Bekor qilingan: {b.cancel_reason}</p>}
            </TD>
            <TD className="text-zinc-500">{b.created_by_name ?? '—'}</TD>
            <TD align="right"><Money value={b.amount} className={cn('font-medium', b.status === 'cancelled' && 'line-through')} /></TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function PaymentsTab({ employeeId }: { employeeId: string }) {
  const list = useAsync(() => paymentsApi.list({ employeeId }), [employeeId]);
  const rows = list.data ?? [];
  if (list.initialLoading) return <div className="p-5"><Skeleton className="h-40" /></div>;
  if (!rows.length) return <EmptyState icon={<Banknote />} title="To'lovlar yo'q" />;
  return (
    <Table className="mt-2">
      <THead>
        <tr>
          <TH>Sana</TH>
          <TH>Oy</TH>
          <TH>Usul</TH>
          <TH>Izoh</TH>
          <TH align="right">Summa</TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((p) => (
          <TR key={p.id} className={cn(p.status === 'voided' && 'opacity-50')}>
            <TD>{formatDateShort(p.payment_date)}</TD>
            <TD>{p.period_month ? formatMonth(p.period_month) : '—'}</TD>
            <TD>{PAYMENT_METHOD_LABELS[p.method]}</TD>
            <TD className="text-zinc-500">
              {p.note ?? '—'}
              {p.status === 'voided' && <p className="text-xs text-red-500">Bekor qilingan: {p.void_reason}</p>}
            </TD>
            <TD align="right"><Money value={p.amount} className={cn('font-medium', p.status === 'voided' && 'line-through')} /></TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function LedgerTab({ employeeId }: { employeeId: string }) {
  const list = useAsync(() => earningsApi.ledger({ employeeId, limit: 300 }), [employeeId]);
  const rows = list.data ?? [];
  if (list.initialLoading) return <div className="p-5"><Skeleton className="h-40" /></div>;
  if (!rows.length) return <EmptyState icon={<Receipt />} title="Daftar bo'sh" />;
  return (
    <>
      <p className="px-5 pt-4 text-xs text-zinc-500">
        Hisob daftari o'zgarmas: har qanday tuzatish yoki bekor qilish yangi yozuv sifatida qo'shiladi. Bu yerda barcha hisob-kitob tarixi saqlanadi.
      </p>
      <Table className="mt-2">
        <THead>
          <tr>
            <TH>Yozilgan vaqt</TH>
            <TH>Ish sanasi</TH>
            <TH>Manba</TH>
            <TH>Tavsif</TH>
            <TH align="right">Summa</TH>
          </tr>
        </THead>
        <TBody>
          {rows.map((r) => (
            <TR key={r.id}>
              <TD className="whitespace-nowrap text-zinc-500">{formatDateTime(r.created_at)}</TD>
              <TD>{formatDateShort(r.work_date)}</TD>
              <TD>
                <div className="flex flex-wrap gap-1">
                  <Badge tone={r.kind === 'task' ? 'orange' : r.kind === 'bonus' ? 'amber' : 'purple'}>{LEDGER_KIND_LABELS[r.kind]}</Badge>
                  {r.entry_type !== 'accrual' && <Badge tone={r.entry_type === 'reversal' ? 'red' : 'blue'}>{LEDGER_ENTRY_LABELS[r.entry_type]}</Badge>}
                </div>
              </TD>
              <TD>
                {r.task_id ? (
                  <Link to={`/tasks/${r.task_id}`} className="hover:text-brand-600 hover:underline">{r.description}</Link>
                ) : (
                  r.description
                )}
              </TD>
              <TD align="right"><Money value={r.amount} colored sign className="font-semibold" /></TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </>
  );
}

function ActivityTab({ employeeId }: { employeeId: string }) {
  const list = useAsync(() => activityApi.list({ employeeId, limit: 50 }), [employeeId]);
  return (
    <div className="pt-2">
      <ActivityFeed items={list.data} loading={list.initialLoading} />
    </div>
  );
}
