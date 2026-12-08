import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarClock, CircleCheck, ClipboardList, History, Pencil, Receipt, UserRound } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, CardHeader, Dropdown, EmptyState, ErrorState, LoadingScreen, PageHeader, Skeleton,
} from '@/components/ui';
import { ActivityFeed } from '@/components/shared/ActivityFeed';
import { Money } from '@/components/shared/Money';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { useTaskActions } from '@/components/tasks/useTaskActions';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { LEDGER_ENTRY_LABELS, PRIORITY_LABELS, PRIORITY_TONES } from '@/lib/constants';
import { formatDate, formatDateTime, formatUZS } from '@/lib/format';
import { cn } from '@/lib/utils';
import { activityApi, tasksApi } from '@/services/api';

export function TaskDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const task = useAsync(() => tasksApi.get(id), [id]);
  const ledger = useAsync(() => tasksApi.ledger(id), [id]);
  const completions = useAsync(() => tasksApi.completions(id), [id]);
  const assignments = useAsync(() => (isAdmin ? tasksApi.assignments(id) : Promise.resolve([])), [id, isAdmin]);
  const activity = useAsync(() => activityApi.list({ entityType: 'task', entityId: id, limit: 30 }), [id]);

  const refresh = () => {
    void task.silentRefetch();
    void ledger.silentRefetch();
    void completions.silentRefetch();
    void assignments.silentRefetch();
    void activity.silentRefetch();
  };
  useRealtime(['tasks', 'task_completions', 'salary_transactions'], refresh);
  const actions = useTaskActions(refresh, { onDeleted: () => navigate('/tasks', { replace: true }) });

  if (task.initialLoading) return <LoadingScreen />;
  if (task.error || !task.data) return <ErrorState error={task.error ?? 'Vazifa topilmadi'} onRetry={task.refetch} />;
  const t = task.data;
  const ledgerRows = ledger.data ?? [];
  const net = ledgerRows.reduce((s, r) => s + r.amount, 0);
  const menu = actions.menuFor(t);
  const primary = menu.find((m) => m.label === 'Tasdiqlash' && !m.hidden);
  const employeePrimary = !isAdmin ? menu.filter((m) => !m.hidden) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: '/tasks', label: 'Vazifalar' }}
        title={t.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge task={t} />
            <Badge tone={PRIORITY_TONES[t.priority]}>{PRIORITY_LABELS[t.priority]} muhimlik</Badge>
            {t.category_name && (
              <Badge>
                <span className="size-2 rounded-full" style={{ backgroundColor: t.category_color ?? '#a1a1aa' }} />
                {t.category_name}
              </Badge>
            )}
          </span>
        }
        actions={
          <>
            {employeePrimary.map((m) => (
              <Button key={m.label} variant={m.tone === 'success' ? 'success' : 'outline'} icon={m.icon} onClick={m.onClick}>
                {m.label}
              </Button>
            ))}
            {isAdmin && t.status !== 'cancelled' && (
              <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => actions.openEdit(t)}>
                Tahrirlash
              </Button>
            )}
            {primary && (
              <Button variant="success" icon={<CircleCheck className="size-4" />} onClick={primary.onClick}>
                Tasdiqlash · {formatUZS(t.amount)}
              </Button>
            )}
            {isAdmin && <Dropdown items={menu.filter((m) => m.label !== 'Tasdiqlash' && m.label !== 'Tahrirlash')} />}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader icon={<ClipboardList />} title="Vazifa ma'lumotlari" />
            <div className="grid gap-5 p-5 sm:grid-cols-3">
              <div className="rounded-2xl bg-zinc-50 p-4 dark:bg-zinc-800/40">
                <p className="text-xs text-zinc-500">Soni × narx</p>
                <p className="tabular mt-1 font-semibold text-zinc-900 dark:text-zinc-100">
                  {t.quantity} × {formatUZS(t.unit_price)}
                </p>
              </div>
              <div className="rounded-2xl bg-brand-50 p-4 dark:bg-brand-500/10">
                <p className="text-xs text-brand-700 dark:text-brand-300">Jami summa</p>
                <p className="tabular mt-1 text-lg font-bold text-brand-700 dark:text-brand-300">{formatUZS(t.amount)}</p>
              </div>
              <div className={cn('rounded-2xl p-4', t.is_approved ? 'bg-emerald-50 dark:bg-emerald-500/10' : 'bg-zinc-50 dark:bg-zinc-800/40')}>
                <p className="text-xs text-zinc-500">Daromadga qo'shilgan</p>
                <p className={cn('tabular mt-1 text-lg font-bold', t.is_approved ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-400')}>
                  {formatUZS(net)}
                </p>
              </div>
            </div>
            {t.description && (
              <div className="px-5 pb-2">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-400">Tavsif</p>
                <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{t.description}</p>
              </div>
            )}
            <dl className="grid gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-2">
              {[
                ['Yaratildi', `${formatDateTime(t.created_at)}${t.created_by_name ? ` · ${t.created_by_name}` : ''}`],
                ['Muddat', t.deadline ? formatDate(t.deadline) : '—'],
                ['Boshlangan', formatDateTime(t.started_at)],
                ['Bajarilgan', formatDateTime(t.completed_at)],
                ['Ish sanasi (daromad kuni)', t.work_date ? formatDate(t.work_date) : '—'],
                ['Tasdiqladi', t.approved_at ? `${formatDateTime(t.approved_at)}${t.approved_by_name ? ` · ${t.approved_by_name}` : ''}` : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-dashed border-zinc-200 pb-2 dark:border-zinc-800">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className={cn('text-right font-medium text-zinc-800 dark:text-zinc-200', k === 'Muddat' && t.is_overdue && 'text-red-600')}>{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHeader
              icon={<Receipt />}
              title="Moliyaviy tarix"
              description="Bu vazifa bo'yicha hisob daftaridagi yozuvlar (o'zgarmas audit)"
              action={<Money value={net} className="text-sm font-bold" />}
            />
            <div className="p-3">
              {ledger.initialLoading ? (
                <Skeleton className="m-2 h-20" />
              ) : ledgerRows.length === 0 ? (
                <EmptyState title="Hali hisoblanmagan" description="Vazifa tasdiqlangach summa shu yerda paydo bo'ladi." className="py-8" />
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {ledgerRows.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-2 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge tone={r.entry_type === 'accrual' ? 'green' : r.entry_type === 'reversal' ? 'red' : 'blue'}>
                            {LEDGER_ENTRY_LABELS[r.entry_type]}
                          </Badge>
                          <span className="truncate text-sm text-zinc-700 dark:text-zinc-300">{r.description}</span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">
                          {r.employee_name} · ish sanasi {formatDate(r.work_date)} · {formatDateTime(r.created_at)}
                          {r.created_by_name ? ` · ${r.created_by_name}` : ''}
                        </p>
                      </div>
                      <Money value={r.amount} colored sign className="text-sm font-semibold" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader icon={<UserRound />} title="Mas'ul xodim" />
            <div className="p-5">
              {t.employee_id ? (
                <Link to={isAdmin ? `/employees/${t.employee_id}` : '/me'} className="group flex items-center gap-3">
                  <Avatar src={t.employee_photo} name={t.employee_name} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-zinc-900 group-hover:text-brand-600 dark:text-zinc-100">{t.employee_name}</p>
                    <p className="truncate text-sm text-zinc-500">{t.employee_position}</p>
                    {t.department_name && <p className="truncate text-xs text-zinc-400">{t.department_name}</p>}
                  </div>
                </Link>
              ) : (
                <p className="text-sm text-zinc-500">Xodim biriktirilmagan</p>
              )}
              {isAdmin && (assignments.data?.length ?? 0) > 1 && (
                <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-zinc-400">
                    <History className="size-3.5" /> Biriktirish tarixi
                  </p>
                  <ul className="space-y-2">
                    {assignments.data?.map((a) => (
                      <li key={a.id} className="flex items-center gap-2 text-sm">
                        <Avatar src={a.employee?.photo_url} name={a.employee?.full_name} size="xs" />
                        <span className={cn('flex-1 truncate', a.unassigned_at && 'text-zinc-400 line-through')}>{a.employee?.full_name}</span>
                        <span className="text-xs text-zinc-400">{formatDateTime(a.assigned_at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader icon={<CalendarClock />} title="Tasdiqlar tarixi" />
            <div className="p-5 pt-3">
              {!completions.data?.length ? (
                <p className="text-sm text-zinc-500">Hali tasdiqlanmagan</p>
              ) : (
                <ul className="space-y-3">
                  {completions.data.map((c) => (
                    <li key={c.id} className="rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                      <div className="flex items-center justify-between">
                        <Badge tone={c.revoked_at ? 'red' : 'green'}>{c.revoked_at ? 'Bekor qilingan' : 'Faol tasdiq'}</Badge>
                        <Money value={c.amount} className="font-semibold" />
                      </div>
                      <p className="mt-2 text-xs text-zinc-500">
                        Tasdiq: {formatDateTime(c.approved_at)} · ish sanasi {formatDate(c.work_date)}
                      </p>
                      {c.note && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">"{c.note}"</p>}
                      {c.revoked_at && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          Bekor: {formatDateTime(c.revoked_at)} — {c.revoke_reason}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader icon={<History />} title="Faoliyat" />
            <ActivityFeed items={activity.data} loading={activity.initialLoading} compact />
          </Card>
        </div>
      </div>
      {actions.modals}
    </div>
  );
}
