import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Banknote, CalendarDays, ClipboardList, TrendingUp, UserX, Wallet } from 'lucide-react';
import { Avatar, Card, CardHeader, Dropdown, EmptyState, ErrorState, LoadingScreen, Skeleton, StatCard } from '@/components/ui';
import { EarningsChart } from '@/components/charts/EarningsChart';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { useTaskActions } from '@/components/tasks/useTaskActions';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { addDays, todayISO } from '@/lib/dates';
import { formatDateShort, formatMonth, formatUZS } from '@/lib/format';
import { employeesApi, reportsApi, tasksApi } from '@/services/api';

export function MyDashboardPage() {
  const { employee, profile } = useAuth();
  const today = todayISO();
  const employeeId = employee?.id ?? '';

  const me = useAsync(() => employeesApi.get(employeeId), [employeeId], { enabled: Boolean(employeeId) });
  const chart = useAsync(() => reportsApi.byPeriod({ from: addDays(today, -29), to: today }, 'day', { employeeId }), [employeeId], { enabled: Boolean(employeeId) });
  const active = useAsync(async () => {
    const [awaiting, progress, pending] = await Promise.all([
      tasksApi.list({ employeeId, approval: 'awaiting', pageSize: 10 }),
      tasksApi.list({ employeeId, status: 'in_progress', pageSize: 10 }),
      tasksApi.list({ employeeId, status: 'pending', pageSize: 10 }),
    ]);
    return [...awaiting.rows, ...progress.rows, ...pending.rows];
  }, [employeeId], { enabled: Boolean(employeeId) });

  const refresh = () => {
    void me.silentRefetch();
    void chart.silentRefetch();
    void active.silentRefetch();
  };
  useRealtime(['tasks', 'task_completions', 'salary_transactions'], refresh, Boolean(employeeId));
  const actions = useTaskActions(refresh);

  if (!employee) {
    return (
      <Card className="mx-auto mt-10 max-w-lg">
        <EmptyState icon={<UserX />} title="Xodim profili ulanmagan" description={`${profile?.email ?? ''} hisobi xodim kartasiga biriktirilmagan. Direktorga murojaat qiling.`} />
      </Card>
    );
  }
  if (me.initialLoading) return <LoadingScreen />;
  if (me.error || !me.data) return <ErrorState error={me.error} onRetry={me.refetch} />;
  const person = me.data;

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="relative overflow-hidden bg-sidebar p-6 text-white dark:bg-sidebar">
          <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full opacity-25 blur-3xl" style={{ background: 'radial-gradient(circle, #2878c7 0%, transparent 65%)' }} />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Avatar src={person.photo_url} name={person.full_name} size="xl" className="[&>*]:ring-white/20" />
              <div>
                <p className="text-sm text-zinc-400">Xush kelibsiz,</p>
                <h1 className="text-2xl font-bold">{person.full_name}</h1>
                <p className="mt-0.5 text-sm text-zinc-400">{person.position}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.06] px-5 py-4 ring-1 ring-white/10">
              <p className="text-xs uppercase tracking-wide text-zinc-400">Hisoblangan, to‘lanmagan</p>
              <p className="tabular mt-1 text-3xl font-bold text-brand-400">{formatUZS(person.remaining)}</p>
              <p className="mt-1 text-xs text-zinc-400">{person.last_payment_date ? `Oxirgi to‘lov: ${formatDateShort(person.last_payment_date)}` : 'Hali to‘lov bo‘lmagan'}</p>
            </div>
          </div>
        </Card>
      </motion.div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label="Bugungi daromad" icon={<TrendingUp />} accent="blue" value={formatUZS(person.today_earned)} />
        <StatCard index={1} label={formatMonth(today)} icon={<CalendarDays />} value={formatUZS(person.month_earned)} hint={`${person.month_task_count} ta ish tasdiqlandi`} />
        <StatCard index={2} label="Jami ishlab topilgan" icon={<Wallet />} accent="violet" value={formatUZS(person.total_earned)} />
        <StatCard index={3} label="Jami to‘langan" icon={<Banknote />} accent="green" value={formatUZS(person.total_paid)} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={<TrendingUp />} title="Kunlik daromadim" description="Faqat direktor tasdiqlagan ishlar hisoblanadi" />
          <div className="px-2 pb-4 pt-2 sm:px-4">
            {chart.initialLoading ? <Skeleton className="mx-3 h-[280px]" /> : <EarningsChart data={chart.data ?? []} granularity="day" height={280} />}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader icon={<ClipboardList />} title="Haftalik topshiriqlarim" description="Ishni boshlang, bajaring va tasdiqqa yuboring" />
          <div className="flex-1 p-3">
            {active.initialLoading ? (
              <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : !active.data?.length ? (
              <EmptyState icon={<ClipboardList />} title="Faol topshiriq yo‘q" className="py-8" />
            ) : (
              <ul className="space-y-1">
                {active.data.slice(0, 7).map((task) => (
                  <li key={task.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <Link to={`/tasks/${task.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{task.title}</p>
                      <div className="mt-1 flex items-center gap-2"><TaskStatusBadge task={task} /><span className="tabular text-xs text-zinc-500">{formatUZS(task.amount)}</span></div>
                    </Link>
                    <Dropdown items={actions.menuFor(task)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link to="/tasks" className="flex items-center justify-center gap-1 border-t border-zinc-100 py-3 text-sm font-medium text-zinc-600 hover:text-brand-600 dark:border-zinc-800 dark:text-zinc-400">
            Barcha topshiriqlar <ArrowRight className="size-4" />
          </Link>
        </Card>
      </div>
      {actions.modals}
    </div>
  );
}
