import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronDown, ChevronRight, ClipboardList, TrendingUp, Wallet } from 'lucide-react';
import {
  Avatar, Card, CardHeader, EmptyState, ErrorState, InlineLoading, PageHeader, Segmented, Skeleton, StatCard,
  Table, TableSkeleton, TBody, TD, TFootRow, TH, THead, TR,
} from '@/components/ui';
import { EarningsChart } from '@/components/charts/EarningsChart';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Money } from '@/components/shared/Money';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { presetRange } from '@/lib/dates';
import { formatDate, formatDateShort, formatUZS, formatWeekday } from '@/lib/format';
import { sum } from '@/lib/utils';
import { earningsApi, reportsApi } from '@/services/api';
import type { DailyEarning, DateRange } from '@/types';

type View = 'days' | 'flat';

export function DailyEarningsPage() {
  const { isAdmin, employee } = useAuth();
  const [range, setRange] = useState<DateRange>(() => presetRange('this_month'));
  const [employeeId, setEmployeeId] = useState('');
  const [view, setView] = useState<View>('days');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const effectiveEmployee = isAdmin ? employeeId || undefined : employee?.id;

  const rows = useAsync(() => earningsApi.daily({ range, employeeId: effectiveEmployee }), [range.from, range.to, effectiveEmployee]);
  const chart = useAsync(() => reportsApi.byPeriod(range, 'day', { employeeId: effectiveEmployee }), [range.from, range.to, effectiveEmployee]);
  useRealtime(['salary_transactions'], () => {
    void rows.silentRefetch();
    void chart.silentRefetch();
  });

  const data = rows.data ?? [];
  const days = useMemo(() => (chart.data ?? []).filter((day) => day.total_amount !== 0 || day.task_count > 0).reverse(), [chart.data]);
  const byDay = useMemo(() => {
    const grouped = new Map<string, DailyEarning[]>();
    data.forEach((row) => grouped.set(row.work_date, [...(grouped.get(row.work_date) ?? []), row]));
    return grouped;
  }, [data]);
  const total = sum(chart.data ?? [], (day) => day.total_amount);
  const taskCount = sum(chart.data ?? [], (day) => day.task_count);
  const activeDays = days.length;
  const average = activeDays ? Math.round(total / activeDays) : 0;

  const toggle = (date: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(date)) next.delete(date);
    else next.add(date);
    return next;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'Kunlik daromad' : 'Mening kunlik daromadim'}
        description="Daromad direktor tasdiqlagan ishlardan hisoblanadi."
        actions={
          <ExportButtons
            disabled={!data.length}
            build={() => ({
              title: 'Kunlik ish haqi',
              subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
              filename: 'kunlik-daromad',
              rows: data,
              columns: [
                { header: 'Sana', type: 'date', value: (row) => row.work_date },
                { header: 'Xodim', value: (row) => row.employee_name, width: 24 },
                { header: 'Ishlar soni', type: 'number', value: (row) => row.task_count },
                { header: 'Hisoblangan', type: 'money', value: (row) => row.total_amount },
              ],
              totals: { 'Hisoblangan jami': total },
            })}
          />
        }
      />

      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <DateRangeFilter value={range} onChange={setRange} />
        {isAdmin && <EmployeePicker value={employeeId} onChange={setEmployeeId} allowAll includeInactive className="w-full lg:w-60" />}
        <InlineLoading show={rows.loading && Boolean(rows.data)} />
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
        <StatCard index={0} label="Jami hisoblangan" icon={<Wallet />} loading={chart.initialLoading} value={formatUZS(total)} hint={`${activeDays} faol kun`} />
        <StatCard index={1} label="Tasdiqlangan ishlar" icon={<ClipboardList />} accent="blue" loading={chart.initialLoading} value={`${taskCount} ta`} />
        <StatCard index={2} label="Kunlik o‘rtacha" icon={<TrendingUp />} accent="green" loading={chart.initialLoading} value={formatUZS(average)} />
      </div>

      <Card>
        <CardHeader icon={<CalendarDays />} title="Kunlik hisob" description={`${formatDate(range.from)} — ${formatDate(range.to)}`} />
        <div className="px-2 pb-4 pt-2 sm:px-4">
          {chart.initialLoading ? <Skeleton className="mx-3 h-[280px]" /> : <EarningsChart data={chart.data ?? []} granularity="day" height={280} />}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Ishlar bo‘yicha tafsilot"
          description={view === 'days' ? 'Sanani ochib xodimlar bo‘yicha ko‘ring' : 'Har bir xodimning kunlik hisoboti'}
          action={isAdmin && <Segmented value={view} onChange={setView} items={[{ value: 'days', label: 'Kunlar' }, { value: 'flat', label: 'Xodimlar' }]} />}
        />
        <div className="pt-4">
          {rows.error && !rows.data ? (
            <ErrorState error={rows.error} onRetry={rows.refetch} />
          ) : rows.initialLoading || chart.initialLoading ? (
            <TableSkeleton />
          ) : days.length === 0 ? (
            <EmptyState icon={<CalendarDays />} title="Bu davrda tasdiqlangan ish yo‘q" />
          ) : view === 'days' || !isAdmin ? (
            <Table>
              <THead><tr><TH>Sana</TH>{isAdmin && <TH align="right">Xodimlar</TH>}<TH align="right">Ishlar soni</TH><TH align="right">Kunlik jami</TH></tr></THead>
              <TBody>
                {days.map((day) => {
                  const open = expanded.has(day.period_start);
                  const people = byDay.get(day.period_start) ?? [];
                  return (
                    <Fragment key={day.period_start}>
                      <TR onClick={isAdmin ? () => toggle(day.period_start) : undefined}>
                        <TD><div className="flex items-center gap-2">{isAdmin && (open ? <ChevronDown className="size-4 text-zinc-400" /> : <ChevronRight className="size-4 text-zinc-400" />)}<div><p className="font-medium text-zinc-900 dark:text-zinc-100">{formatDate(day.period_start)}</p><p className="text-xs text-zinc-500">{formatWeekday(day.period_start)}</p></div></div></TD>
                        {isAdmin && <TD align="right">{day.employee_count}</TD>}
                        <TD align="right">{day.task_count} ta</TD>
                        <TD align="right"><Money value={day.total_amount} className="font-semibold" /></TD>
                      </TR>
                      {open && people.map((person) => (
                        <tr key={person.employee_id} className="bg-zinc-50/70 dark:bg-zinc-800/30">
                          <TD className="pl-12"><Link to={`/employees/${person.employee_id}`} className="flex items-center gap-2 hover:text-brand-600"><Avatar src={person.employee_photo} name={person.employee_name} size="xs" /><span className="truncate">{person.employee_name}</span></Link></TD>
                          <TD align="right" /><TD align="right">{person.task_count} ta</TD><TD align="right"><Money value={person.total_amount} className="font-medium" /></TD>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </TBody>
              <TFootRow><TD>Jami</TD>{isAdmin && <TD /> }<TD align="right">{taskCount} ta</TD><TD align="right"><Money value={total} className="text-brand-600 dark:text-brand-400" /></TD></TFootRow>
            </Table>
          ) : (
            <Table>
              <THead><tr><TH>Sana</TH><TH>Xodim</TH><TH align="right">Ishlar soni</TH><TH align="right">Kunlik jami</TH></tr></THead>
              <TBody>{data.map((row) => <TR key={`${row.employee_id}-${row.work_date}`}><TD className="whitespace-nowrap">{formatDateShort(row.work_date)}</TD><TD><Link to={`/employees/${row.employee_id}`} className="flex items-center gap-2 hover:text-brand-600"><Avatar src={row.employee_photo} name={row.employee_name} size="sm" /><span className="truncate font-medium">{row.employee_name}</span></Link></TD><TD align="right">{row.task_count}</TD><TD align="right"><Money value={row.total_amount} className="font-semibold" /></TD></TR>)}</TBody>
            </Table>
          )}
        </div>
      </Card>
    </div>
  );
}
