import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CircleCheck, ClipboardList, Plus, TrendingUp, Users, Wallet } from 'lucide-react';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@/components/ui';
import { EarningsChart } from '@/components/charts/EarningsChart';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { ApproveTaskModal } from '@/components/tasks/ApproveTaskModal';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { reportsApi, tasksApi } from '@/services/api';
import { addDays, addMonths, startOfMonth, todayISO } from '@/lib/dates';
import { formatMonth, formatNumber, formatRelative, formatUZS } from '@/lib/format';
import type { TaskView } from '@/types';

export function DashboardPage() {
  const navigate = useNavigate();
  const today = todayISO();
  const monthStart = startOfMonth(today);
  const [taskOpen, setTaskOpen] = useState(false);
  const [approveTask, setApproveTask] = useState<TaskView | null>(null);

  const stats = useAsync(() => reportsApi.dashboard(), []);
  const daily = useAsync(() => reportsApi.byPeriod({ from: addDays(today, -29), to: today }, 'day'), [today]);
  const monthly = useAsync(() => reportsApi.byPeriod({ from: addMonths(monthStart, -5), to: today }, 'month'), [today]);
  const awaiting = useAsync(() => tasksApi.awaiting(6), []);

  const refreshAll = () => {
    void stats.silentRefetch();
    void daily.silentRefetch();
    void monthly.silentRefetch();
    void awaiting.silentRefetch();
  };
  useRealtime(['salary_transactions', 'tasks', 'employees'], refreshAll);

  const s = stats.data;
  if (stats.error && !s) return <ErrorState error={stats.error} onRetry={stats.refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agentlik paneli"
        description={`${formatMonth(today)} holati`}
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setTaskOpen(true)}>Haftalik topshiriq berish</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label="Xodimlar" icon={<Users />} loading={stats.initialLoading} value={formatNumber(s?.active_employees)} hint="Faol jamoa" onClick={() => navigate('/employees')} />
        <StatCard index={1} label="Direktor tasdig‘i" icon={<ClipboardList />} accent="amber" loading={stats.initialLoading} value={`${formatNumber(s?.pending_approvals)} ta`} hint="Ko‘rib chiqiladigan ishlar" onClick={() => navigate('/tasks?approval=awaiting')} />
        <StatCard index={2} label="Bugungi daromad" icon={<TrendingUp />} accent="blue" loading={stats.initialLoading} value={formatUZS(s?.today_earned)} hint="Tasdiqlangan ishlar" onClick={() => navigate('/earnings')} />
        <StatCard index={3} label="Shu oy hisoblangan" icon={<Wallet />} loading={stats.initialLoading} value={formatUZS(s?.month_earned)} hint="Tasdiqlangan ishlar" onClick={() => navigate('/salary')} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={<TrendingUp />} title="Kunlik daromad" description="Oxirgi 30 kun · direktor tasdiqlagan ishlar" />
          <div className="px-2 pb-4 pt-2 sm:px-4">
            {daily.initialLoading ? <Skeleton className="mx-3 h-[300px]" /> : <EarningsChart data={daily.data ?? []} granularity="day" />}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            icon={<ClipboardList />}
            title="Tasdiq kutayotgan ishlar"
            description="Xodim topshirgan ishlar"
            action={s?.pending_approvals ? <Badge tone="amber">{s.pending_approvals}</Badge> : undefined}
          />
          <div className="flex-1 p-3">
            {awaiting.initialLoading ? (
              <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : !awaiting.data?.length ? (
              <EmptyState icon={<CircleCheck />} title="Tasdiqlanadigan ish yo‘q" description="Xodim topshirgan ishlar shu yerda chiqadi." className="py-10" />
            ) : (
              <ul className="space-y-1">
                {awaiting.data.map((task) => (
                  <li key={task.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <Avatar src={task.employee_photo} name={task.employee_name} size="sm" />
                    <Link to={`/tasks/${task.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{task.title}</p>
                      <p className="truncate text-xs text-zinc-500">{task.employee_name} · {formatRelative(task.completed_at)}</p>
                    </Link>
                    <Button size="xs" variant="success" onClick={() => setApproveTask(task)}>{formatUZS(task.amount)}</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {Boolean(awaiting.data?.length) && (
            <Link to="/tasks?approval=awaiting" className="flex items-center justify-center gap-1 border-t border-zinc-100 py-3 text-sm font-medium text-zinc-600 hover:text-brand-600 dark:border-zinc-800 dark:text-zinc-400">
              Barchasini ko‘rish <ArrowRight className="size-4" />
            </Link>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader icon={<CalendarCheck />} title="Oylik hisob" description="Oxirgi 6 oy · tasdiqlangan ishlar va to‘lovlar" />
        <div className="px-2 pb-4 pt-2 sm:px-4">
          {monthly.initialLoading ? <Skeleton className="mx-3 h-[280px]" /> : <EarningsChart data={monthly.data ?? []} granularity="month" height={280} showPaid />}
        </div>
      </Card>

      <TaskFormModal open={taskOpen} onClose={() => setTaskOpen(false)} onSaved={(id) => navigate(`/tasks/${id}`)} />
      <ApproveTaskModal task={approveTask} onClose={() => setApproveTask(null)} onDone={refreshAll} />
    </div>
  );
}
