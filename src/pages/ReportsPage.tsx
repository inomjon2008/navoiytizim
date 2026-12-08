import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarRange, ChartColumn, CircleCheck, ClipboardList, Gift, Scale, Trophy, Wallet } from 'lucide-react';
import {
  Avatar, Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatCard, Table, TableSkeleton,
  Tabs, TBody, TD, TFootRow, TH, THead, TR,
} from '@/components/ui';
import { EarningsChart } from '@/components/charts/EarningsChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Money } from '@/components/shared/Money';
import { useAsync } from '@/hooks/useAsync';
import { useDepartments } from '@/hooks/useLookups';
import { BONUS_TYPE_LABELS, CHART_COLORS, EMPLOYEE_STATUS_LABELS } from '@/lib/constants';
import { presetRange, type RangePreset } from '@/lib/dates';
import { formatDate, formatDateShort, formatMonth, formatPercent, formatUZS, formatPeriodLabel } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { bonusesApi, employeesApi, reportsApi, tasksApi } from '@/services/api';
import type { BonusType, DateRange, Granularity } from '@/types';

type ReportTab = 'daily' | 'weekly' | 'monthly' | 'performance' | 'tasks' | 'bonuses' | 'expenses' | 'balances';

const TAB_PRESET: Record<ReportTab, RangePreset> = {
  daily: 'last_30',
  weekly: 'last_90',
  monthly: 'this_year',
  performance: 'this_month',
  tasks: 'this_month',
  bonuses: 'this_month',
  expenses: 'this_year',
  balances: 'this_year',
};

const TABS: { value: ReportTab; label: string; icon: ReactNode }[] = [
  { value: 'daily', label: 'Kunlik', icon: <CalendarDays /> },
  { value: 'weekly', label: 'Haftalik', icon: <CalendarRange /> },
  { value: 'monthly', label: 'Oylik', icon: <ChartColumn /> },
  { value: 'performance', label: 'Samaradorlik', icon: <Trophy /> },
  { value: 'tasks', label: 'Bajarilgan vazifalar', icon: <ClipboardList /> },
  { value: 'bonuses', label: 'Bonuslar', icon: <Gift /> },
  { value: 'expenses', label: 'Oylik xarajatlari', icon: <Wallet /> },
  { value: 'balances', label: "To'langan / to'lanmagan", icon: <Scale /> },
];

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const initial = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'daily') as ReportTab;
  const [tab, setTab] = useState<ReportTab>(initial);
  const [range, setRange] = useState<DateRange>(() => presetRange(TAB_PRESET[initial]));
  const [departmentId, setDepartmentId] = useState('');
  const { data: departments } = useDepartments();

  const changeTab = (t: ReportTab) => {
    setTab(t);
    setRange(presetRange(TAB_PRESET[t]));
    setParams({ tab: t }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Hisobotlar va tahlil" description="Barcha raqamlar serverdagi o'zgarmas hisob daftaridan olinadi" />
      <Card>
        <div className="px-4 pt-3">
          <Tabs value={tab} onChange={changeTab} items={TABS} layoutId="report-tabs" />
        </div>
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          {tab !== 'balances' && <DateRangeFilter key={tab} value={range} onChange={setRange} initialPreset={TAB_PRESET[tab]} />}
          {tab !== 'balances' && tab !== 'bonuses' && tab !== 'tasks' && (
            <Select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              placeholder="Barcha bo'limlar"
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
              containerClassName="lg:w-52"
            />
          )}
          <p className="text-sm text-zinc-500 lg:ml-auto">
            {tab === 'balances' ? 'Barcha davr (hozirgi holat)' : `${formatDate(range.from)} — ${formatDate(range.to)}`}
          </p>
        </div>
      </Card>

      {(tab === 'daily' || tab === 'weekly' || tab === 'monthly') && (
        <PeriodReport range={range} granularity={tab === 'daily' ? 'day' : tab === 'weekly' ? 'week' : 'month'} departmentId={departmentId} />
      )}
      {tab === 'performance' && <PerformanceReport range={range} departmentId={departmentId} />}
      {tab === 'tasks' && <TasksReport range={range} />}
      {tab === 'bonuses' && <BonusReport range={range} />}
      {tab === 'expenses' && <ExpenseReport range={range} departmentId={departmentId} />}
      {tab === 'balances' && <BalanceReport />}
    </div>
  );
}

const GRAN_LABEL: Record<Granularity, string> = { day: 'Kun', week: 'Hafta', month: 'Oy' };

function periodTitle(iso: string, g: Granularity) {
  if (g === 'month') return formatMonth(iso);
  if (g === 'week') return `${formatPeriodLabel(iso, 'day')} haftasi`;
  return formatDate(iso);
}

function PeriodReport({ range, granularity, departmentId }: { range: DateRange; granularity: Granularity; departmentId: string }) {
  const data = useAsync(() => reportsApi.byPeriod(range, granularity, { departmentId: departmentId || undefined }), [range.from, range.to, granularity, departmentId]);
  const rows = data.data ?? [];
  const t = {
    total: sum(rows, (r) => r.total_amount),
    tasks: sum(rows, (r) => r.task_amount),
    bonus: sum(rows, (r) => r.bonus_amount),
    base: sum(rows, (r) => r.base_amount),
    paid: sum(rows, (r) => r.paid_amount),
    count: sum(rows, (r) => r.task_count),
  };
  const nonZero = rows.filter((r) => r.total_amount !== 0 || r.paid_amount !== 0);
  if (data.error && !data.data) return <ErrorState error={data.error} onRetry={data.refetch} />;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label="Jami hisoblangan" icon={<Wallet />} loading={data.initialLoading} value={formatUZS(t.total)} hint={`${t.count} ta vazifa`} />
        <StatCard index={1} label="Vazifalardan" icon={<ClipboardList />} accent="blue" loading={data.initialLoading} value={formatUZS(t.tasks)} />
        <StatCard index={2} label="Bonuslar" icon={<Gift />} accent="amber" loading={data.initialLoading} value={formatUZS(t.bonus)} hint={t.base ? `Fiks: ${formatUZS(t.base)}` : undefined} />
        <StatCard index={3} label="To'langan" icon={<CircleCheck />} accent="green" loading={data.initialLoading} value={formatUZS(t.paid)} />
      </div>
      <Card>
        <CardHeader icon={<ChartColumn />} title={`${GRAN_LABEL[granularity]}lar kesimida`} description="Hisoblangan daromad va to'lovlar" />
        <div className="px-2 pb-4 pt-2 sm:px-4">
          {data.initialLoading ? <Skeleton className="mx-3 h-[320px]" /> : <EarningsChart data={rows} granularity={granularity} height={320} showPaid />}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Jadval"
          action={
            <ExportButtons
              disabled={!nonZero.length}
              build={() => ({
                title: `${GRAN_LABEL[granularity]}lik hisobot`,
                subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
                filename: `hisobot-${granularity}`,
                rows: nonZero,
                columns: [
                  { header: GRAN_LABEL[granularity], value: (r) => periodTitle(r.period_start, granularity), width: 20 },
                  { header: 'Xodimlar', type: 'number', value: (r) => r.employee_count },
                  { header: 'Vazifalar soni', type: 'number', value: (r) => r.task_count },
                  { header: 'Vazifalar', type: 'money', value: (r) => r.task_amount },
                  { header: 'Bonuslar', type: 'money', value: (r) => r.bonus_amount },
                  { header: 'Fiks', type: 'money', value: (r) => r.base_amount },
                  { header: 'Jami', type: 'money', value: (r) => r.total_amount },
                  { header: "To'langan", type: 'money', value: (r) => r.paid_amount },
                ],
                totals: { Jami: t.total, "To'langan": t.paid, Vazifalar: t.tasks, Bonuslar: t.bonus },
              })}
            />
          }
        />
        <div className="pt-4">
          {data.initialLoading ? (
            <TableSkeleton />
          ) : nonZero.length === 0 ? (
            <EmptyState title="Bu oraliqda ma'lumot yo'q" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>{GRAN_LABEL[granularity]}</TH>
                  <TH align="right">Xodimlar</TH>
                  <TH align="right">Vazifalar</TH>
                  <TH align="right">Vazifa summasi</TH>
                  <TH align="right">Bonuslar</TH>
                  {t.base !== 0 && <TH align="right">Fiks</TH>}
                  <TH align="right">Jami</TH>
                  <TH align="right">To'langan</TH>
                </tr>
              </THead>
              <TBody>
                {[...nonZero].reverse().map((r) => (
                  <TR key={r.period_start}>
                    <TD className="font-medium text-zinc-900 dark:text-zinc-100">{periodTitle(r.period_start, granularity)}</TD>
                    <TD align="right">{r.employee_count}</TD>
                    <TD align="right">{r.task_count}</TD>
                    <TD align="right"><Money value={r.task_amount} muted0 /></TD>
                    <TD align="right"><Money value={r.bonus_amount} muted0 /></TD>
                    {t.base !== 0 && <TD align="right"><Money value={r.base_amount} muted0 /></TD>}
                    <TD align="right"><Money value={r.total_amount} className="font-semibold text-zinc-900 dark:text-zinc-100" /></TD>
                    <TD align="right"><Money value={r.paid_amount} className="text-emerald-600 dark:text-emerald-400" muted0 /></TD>
                  </TR>
                ))}
              </TBody>
              <TFootRow>
                <TD>Jami</TD>
                <TD />
                <TD align="right">{t.count}</TD>
                <TD align="right"><Money value={t.tasks} /></TD>
                <TD align="right"><Money value={t.bonus} /></TD>
                {t.base !== 0 && <TD align="right"><Money value={t.base} /></TD>}
                <TD align="right"><Money value={t.total} className="text-brand-600 dark:text-brand-400" /></TD>
                <TD align="right"><Money value={t.paid} /></TD>
              </TFootRow>
            </Table>
          )}
        </div>
      </Card>
    </>
  );
}

function PerformanceReport({ range, departmentId }: { range: DateRange; departmentId: string }) {
  const data = useAsync(() => reportsApi.performance(range, departmentId || undefined), [range.from, range.to, departmentId]);
  const rows = data.data ?? [];
  const max = Math.max(1, ...rows.map((r) => r.total_amount));
  if (data.error && !data.data) return <ErrorState error={data.error} onRetry={data.refetch} />;
  return (
    <Card>
      <CardHeader
        icon={<Trophy />}
        title="Xodimlar samaradorligi"
        description="Tasdiqlangan vazifalar, daromad, faol kunlar va muddatga rioya"
        action={
          <ExportButtons
            disabled={!rows.length}
            build={() => ({
              title: 'Xodimlar samaradorligi',
              subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
              filename: 'samaradorlik',
              rows,
              columns: [
                { header: 'Xodim', value: (r) => r.full_name, width: 24 },
                { header: "Bo'lim", value: (r) => r.department_name ?? '' },
                { header: 'Vazifalar', type: 'number', value: (r) => r.task_count },
                { header: 'Faol kunlar', type: 'number', value: (r) => r.active_days },
                { header: "O'z vaqtida", type: 'number', value: (r) => r.on_time_count },
                { header: 'Kechikkan', type: 'number', value: (r) => r.late_count },
                { header: 'Vazifa summasi', type: 'money', value: (r) => r.task_amount },
                { header: 'Bonuslar', type: 'money', value: (r) => r.bonus_amount },
                { header: 'Jami', type: 'money', value: (r) => r.total_amount },
              ],
            })}
          />
        }
      />
      <div className="pt-4">
        {data.initialLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState title="Ma'lumot yo'q" />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH className="w-10">#</TH>
                <TH>Xodim</TH>
                <TH align="right">Vazifalar</TH>
                <TH align="right">Faol kun</TH>
                <TH align="right">O'z vaqtida</TH>
                <TH align="right">O'rtacha / kun</TH>
                <TH align="right">Bonuslar</TH>
                <TH>Jami daromad</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r, i) => {
                const timed = r.on_time_count + r.late_count;
                return (
                  <TR key={r.employee_id}>
                    <TD className="font-bold text-zinc-400">{i + 1}</TD>
                    <TD>
                      <Link to={`/employees/${r.employee_id}`} className="flex items-center gap-3 hover:text-brand-600">
                        <Avatar src={r.photo_url} name={r.full_name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{r.full_name}</p>
                          <p className="truncate text-xs text-zinc-500">
                            {r.position}
                            {r.status !== 'active' && ` · ${EMPLOYEE_STATUS_LABELS[r.status]}`}
                          </p>
                        </div>
                      </Link>
                    </TD>
                    <TD align="right">{r.task_count}</TD>
                    <TD align="right">{r.active_days}</TD>
                    <TD align="right">
                      {timed ? (
                        <Badge tone={r.on_time_count / timed >= 0.8 ? 'green' : r.on_time_count / timed >= 0.5 ? 'amber' : 'red'}>
                          {formatPercent((r.on_time_count / timed) * 100)}
                        </Badge>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </TD>
                    <TD align="right"><Money value={r.avg_per_day} muted0 /></TD>
                    <TD align="right"><Money value={r.bonus_amount} muted0 /></TD>
                    <TD className="min-w-[200px]">
                      <div className="flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.max(2, (r.total_amount / max) * 100)}%` }} />
                        </div>
                        <Money value={r.total_amount} className="w-28 text-right text-sm font-semibold text-zinc-900 dark:text-zinc-100" />
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </div>
    </Card>
  );
}

function TasksReport({ range }: { range: DateRange }) {
  const tasks = useAsync(() => tasksApi.listApproved(range), [range.from, range.to]);
  const cats = useAsync(() => reportsApi.categories(range), [range.from, range.to]);
  const rows = tasks.data ?? [];
  if (tasks.error && !tasks.data) return <ErrorState error={tasks.error} onRetry={tasks.refetch} />;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader
          icon={<ClipboardList />}
          title="Bajarilgan va tasdiqlangan vazifalar"
          description={`${rows.length} ta · ${formatUZS(sum(rows, (r) => r.amount))}`}
          action={
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: 'Bajarilgan vazifalar',
                subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
                filename: 'bajarilgan-vazifalar',
                rows,
                columns: [
                  { header: 'Ish sanasi', type: 'date', value: (r) => r.work_date },
                  { header: 'Vazifa', value: (r) => r.title, width: 30 },
                  { header: 'Xodim', value: (r) => r.employee_name ?? '', width: 22 },
                  { header: 'Turi', value: (r) => r.category_name ?? '' },
                  { header: 'Soni', type: 'number', value: (r) => r.quantity },
                  { header: 'Narx', type: 'money', value: (r) => r.unit_price },
                  { header: 'Summa', type: 'money', value: (r) => r.amount },
                ],
                totals: { Summa: sum(rows, (r) => r.amount) },
              })}
            />
          }
        />
        <div className="pt-4">
          {tasks.initialLoading ? (
            <TableSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState icon={<ClipboardList />} title="Tasdiqlangan vazifa yo'q" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Sana</TH>
                  <TH>Vazifa</TH>
                  <TH>Xodim</TH>
                  <TH align="right">Summa</TH>
                </tr>
              </THead>
              <TBody>
                {rows.slice(0, 300).map((t) => (
                  <TR key={t.id}>
                    <TD className="whitespace-nowrap">{formatDateShort(t.work_date)}</TD>
                    <TD>
                      <Link to={`/tasks/${t.id}`} className="font-medium text-zinc-900 hover:text-brand-600 dark:text-zinc-100">{t.title}</Link>
                      <p className="text-xs text-zinc-500">{t.category_name ?? 'Turkumsiz'} · {t.quantity} dona</p>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <Avatar src={t.employee_photo} name={t.employee_name} size="xs" />
                        <span className="truncate">{t.employee_name}</span>
                      </div>
                    </TD>
                    <TD align="right"><Money value={t.amount} className="font-semibold" /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          {rows.length > 300 && <p className="px-5 py-3 text-xs text-zinc-500">Ekranda 300 tasi ko'rsatildi. To'liq ro'yxat uchun Excel yuklab oling.</p>}
        </div>
      </Card>
      <Card>
        <CardHeader title="Vazifa turlari bo'yicha" />
        <div className="p-5">
          {cats.initialLoading ? (
            <Skeleton className="h-52" />
          ) : (
            <DonutChart data={(cats.data ?? []).map((c) => ({ name: `${c.category_name} (${c.task_count})`, value: c.total_amount, color: c.color }))} />
          )}
        </div>
      </Card>
    </div>
  );
}

const BONUS_COLORS: Record<BonusType, string> = { performance: '#FF4F0A', extra_work: '#0EA5E9', reward: '#8B5CF6', other: '#A1A1AA' };

function BonusReport({ range }: { range: DateRange }) {
  const data = useAsync(() => bonusesApi.list({ range, status: 'active' }), [range.from, range.to]);
  const rows = data.data ?? [];
  const byEmployee = Object.values(
    rows.reduce<Record<string, { id: string; name: string; photo: string | null; amount: number; count: number }>>((acc, b) => {
      const cur = acc[b.employee_id] ?? { id: b.employee_id, name: b.employee_name, photo: b.employee_photo, amount: 0, count: 0 };
      cur.amount += b.amount;
      cur.count += 1;
      acc[b.employee_id] = cur;
      return acc;
    }, {}),
  ).sort((a, b) => b.amount - a.amount);
  if (data.error && !data.data) return <ErrorState error={data.error} onRetry={data.refetch} />;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader
          icon={<Gift />}
          title="Bonuslar xodimlar kesimida"
          description={`${rows.length} ta bonus · ${formatUZS(sum(rows, (r) => r.amount))}`}
          action={
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: 'Bonuslar hisoboti',
                subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
                filename: 'bonus-hisoboti',
                rows,
                columns: [
                  { header: 'Sana', type: 'date', value: (r) => r.bonus_date },
                  { header: 'Xodim', value: (r) => r.employee_name, width: 24 },
                  { header: 'Turi', value: (r) => BONUS_TYPE_LABELS[r.type] },
                  { header: 'Sabab', value: (r) => r.reason, width: 30 },
                  { header: "Qo'shgan", value: (r) => r.created_by_name ?? '' },
                  { header: 'Summa', type: 'money', value: (r) => r.amount },
                ],
                totals: { Summa: sum(rows, (r) => r.amount) },
              })}
            />
          }
        />
        <div className="pt-4">
          {data.initialLoading ? (
            <TableSkeleton />
          ) : byEmployee.length === 0 ? (
            <EmptyState icon={<Gift />} title="Bonuslar yo'q" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Xodim</TH>
                  <TH align="right">Bonuslar soni</TH>
                  <TH align="right">Jami</TH>
                </tr>
              </THead>
              <TBody>
                {byEmployee.map((e) => (
                  <TR key={e.id}>
                    <TD>
                      <Link to={`/employees/${e.id}`} className="flex items-center gap-2 hover:text-brand-600">
                        <Avatar src={e.photo} name={e.name} size="sm" />
                        <span className="font-medium">{e.name}</span>
                      </Link>
                    </TD>
                    <TD align="right">{e.count}</TD>
                    <TD align="right"><Money value={e.amount} className="font-semibold text-emerald-600 dark:text-emerald-400" /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      </Card>
      <Card>
        <CardHeader title="Turlar bo'yicha" />
        <div className="p-5">
          {data.initialLoading ? (
            <Skeleton className="h-52" />
          ) : (
            <DonutChart
              data={(Object.keys(BONUS_TYPE_LABELS) as BonusType[]).map((t) => ({
                name: BONUS_TYPE_LABELS[t],
                value: sum(rows.filter((r) => r.type === t), (r) => r.amount),
                color: BONUS_COLORS[t],
              }))}
            />
          )}
        </div>
      </Card>
    </div>
  );
}

function ExpenseReport({ range, departmentId }: { range: DateRange; departmentId: string }) {
  const months = useAsync(() => reportsApi.byPeriod(range, 'month', { departmentId: departmentId || undefined }), [range.from, range.to, departmentId]);
  const depts = useAsync(() => reportsApi.departments(range), [range.from, range.to]);
  const rows = months.data ?? [];
  const total = sum(rows, (r) => r.total_amount);
  const paid = sum(rows, (r) => r.paid_amount);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label="Oylik xarajati (hisoblangan)" icon={<Wallet />} loading={months.initialLoading} value={formatUZS(total)} />
        <StatCard index={1} label="Haqiqatda to'langan" icon={<CircleCheck />} accent="green" loading={months.initialLoading} value={formatUZS(paid)} />
        <StatCard index={2} label="Oylik o'rtacha" icon={<ChartColumn />} accent="blue" loading={months.initialLoading} value={formatUZS(rows.length ? Math.round(total / rows.length) : 0)} />
        <StatCard index={3} label="Bonus ulushi" icon={<Gift />} accent="amber" loading={months.initialLoading} value={total ? formatPercent((sum(rows, (r) => r.bonus_amount) / total) * 100, 1) : '0%'} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            icon={<Wallet />}
            title="Oylar bo'yicha xarajat"
            action={
              <ExportButtons
                disabled={!rows.length}
                build={() => ({
                  title: 'Oylik xarajatlari hisoboti',
                  subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
                  filename: 'oylik-xarajatlari',
                  rows,
                  columns: [
                    { header: 'Oy', value: (r) => formatMonth(r.period_start), width: 16 },
                    { header: 'Vazifalar', type: 'money', value: (r) => r.task_amount },
                    { header: 'Bonuslar', type: 'money', value: (r) => r.bonus_amount },
                    { header: 'Fiks', type: 'money', value: (r) => r.base_amount },
                    { header: 'Jami xarajat', type: 'money', value: (r) => r.total_amount },
                    { header: "To'langan", type: 'money', value: (r) => r.paid_amount },
                  ],
                  totals: { 'Jami xarajat': total, "To'langan": paid },
                })}
              />
            }
          />
          <div className="px-2 pb-4 pt-2 sm:px-4">
            {months.initialLoading ? <Skeleton className="mx-3 h-[300px]" /> : <EarningsChart data={rows} granularity="month" showPaid />}
          </div>
        </Card>
        <Card>
          <CardHeader title="Bo'limlar ulushi" />
          <div className="p-5">
            {depts.initialLoading ? (
              <Skeleton className="h-52" />
            ) : (
              <DonutChart data={(depts.data ?? []).map((d) => ({ name: d.department_name, value: d.total_amount, color: d.color }))} />
            )}
          </div>
        </Card>
      </div>
      <p className="text-xs text-zinc-400">
        Ranglar: <span style={{ color: CHART_COLORS.task }}>■</span> vazifalar, <span style={{ color: CHART_COLORS.bonus }}>■</span> bonuslar,{' '}
        <span style={{ color: CHART_COLORS.base }}>■</span> fiks, <span style={{ color: CHART_COLORS.paid }}>—</span> to'langan
      </p>
    </>
  );
}

function BalanceReport() {
  const data = useAsync(() => employeesApi.list({}), []);
  const rows = (data.data ?? []).filter((e) => e.total_earned !== 0 || e.total_paid !== 0);
  const unpaid = rows.filter((e) => e.remaining > 0);
  const paidFull = rows.filter((e) => e.remaining <= 0);
  if (data.error && !data.data) return <ErrorState error={data.error} onRetry={data.refetch} />;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label="Jami hisoblangan (hammasi)" icon={<Wallet />} loading={data.initialLoading} value={formatUZS(sum(rows, (r) => r.total_earned))} />
        <StatCard index={1} label="Jami to'langan" icon={<CircleCheck />} accent="green" loading={data.initialLoading} value={formatUZS(sum(rows, (r) => r.total_paid))} />
        <StatCard index={2} label="To'lanmagan" icon={<Scale />} accent="red" loading={data.initialLoading} value={formatUZS(sum(unpaid, (r) => r.remaining))} hint={`${unpaid.length} xodim`} />
        <StatCard index={3} label="To'liq to'langan" icon={<CircleCheck />} accent="blue" loading={data.initialLoading} value={`${paidFull.length} xodim`} />
      </div>
      <Card>
        <CardHeader
          icon={<Scale />}
          title="To'langan va to'lanmagan oyliklar"
          description="Barcha davr uchun: qoldiq = jami ishlagan − jami to'langan"
          action={
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: "To'langan / to'lanmagan oyliklar",
                filename: 'tolangan-tolanmagan',
                rows,
                columns: [
                  { header: 'Xodim', value: (r) => r.full_name, width: 26 },
                  { header: 'Jami ishlagan', type: 'money', value: (r) => r.total_earned },
                  { header: "Jami to'langan", type: 'money', value: (r) => r.total_paid },
                  { header: 'Qoldiq', type: 'money', value: (r) => r.remaining },
                  { header: 'Holat', value: (r) => (r.remaining > 0 ? "To'lanmagan" : r.remaining < 0 ? "Ortiqcha to'langan" : "To'liq to'langan") },
                  { header: "Oxirgi to'lov", type: 'date', value: (r) => r.last_payment_date },
                ],
                totals: { Qoldiq: sum(unpaid, (r) => r.remaining) },
              })}
            />
          }
        />
        <div className="pt-4">
          {data.initialLoading ? (
            <TableSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState title="Ma'lumot yo'q" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Xodim</TH>
                  <TH align="right">Jami ishlagan</TH>
                  <TH align="right">Jami to'langan</TH>
                  <TH align="right">Qoldiq</TH>
                  <TH>Holat</TH>
                  <TH>Oxirgi to'lov</TH>
                </tr>
              </THead>
              <TBody>
                {[...rows].sort((a, b) => b.remaining - a.remaining).map((e) => (
                  <TR key={e.id}>
                    <TD>
                      <Link to={`/employees/${e.id}`} className="flex items-center gap-2 hover:text-brand-600">
                        <Avatar src={e.photo_url} name={e.full_name} size="sm" />
                        <span className="font-medium">{e.full_name}</span>
                      </Link>
                    </TD>
                    <TD align="right"><Money value={e.total_earned} /></TD>
                    <TD align="right"><Money value={e.total_paid} className="text-emerald-600 dark:text-emerald-400" /></TD>
                    <TD align="right"><Money value={e.remaining} className={cn('font-semibold', e.remaining > 0 && 'text-brand-600 dark:text-brand-400', e.remaining < 0 && 'text-red-600')} /></TD>
                    <TD>
                      {e.remaining > 0 ? <Badge tone="red" dot>To'lanmagan</Badge> : e.remaining < 0 ? <Badge tone="amber" dot>Ortiqcha to'langan</Badge> : <Badge tone="green" dot>To'liq to'langan</Badge>}
                    </TD>
                    <TD>{formatDateShort(e.last_payment_date)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      </Card>
    </>
  );
}
