import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CircleCheck, ClipboardList, Plus, Search } from 'lucide-react';
import {
  Avatar, Button, Card, Dropdown, EmptyState, ErrorState, InlineLoading, Input, PageHeader, Pagination, Select,
  Table, TableSkeleton, Tabs, TBody, TD, TH, THead, TR,
} from '@/components/ui';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Money } from '@/components/shared/Money';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { useTaskActions } from '@/components/tasks/useTaskActions';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useDebounce } from '@/hooks/useDebounce';
import { useCategories } from '@/hooks/useLookups';
import { useRealtime } from '@/hooks/useRealtime';
import { TASK_STATUS_LABELS } from '@/lib/constants';
import { formatDateShort, formatUZS } from '@/lib/format';
import { todayISO } from '@/lib/dates';
import { cn, getErrorMessage } from '@/lib/utils';
import { tasksApi, type TaskFilters } from '@/services/api';
import type { TaskView } from '@/types';

type TabKey = 'all' | 'awaiting' | 'in_progress' | 'approved';
const PAGE_SIZE = 20;

function filtersForTab(tab: TabKey): Pick<TaskFilters, 'status' | 'approval' | 'overdueOnly'> {
  switch (tab) {
    case 'awaiting':
      return { approval: 'awaiting' };
    case 'approved':
      return { approval: 'approved' };
    case 'in_progress':
      return { status: 'in_progress' };
    default:
      return {};
  }
}

export function TasksPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { isAdmin, employee } = useAuth();
  const { data: categories } = useCategories();
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get('approval') === 'awaiting' ? 'awaiting' : params.get('tab')) as TabKey | null;
  const [tab, setTab] = useState<TabKey>(initialTab ?? 'all');
  const [search, setSearch] = useState('');
  const [employeeId, setEmployeeId] = useState(params.get('employee') ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const q = useDebounce(search, 300);

  useEffect(() => setPage(1), [tab, q, employeeId, categoryId]);
  useEffect(() => setSelected(new Set()), [tab, q, employeeId, categoryId, page]);

  const filters: TaskFilters = { ...filtersForTab(tab), search: q, employeeId: employeeId || undefined, categoryId: categoryId || undefined, page, pageSize: PAGE_SIZE };
  const list = useAsync(() => tasksApi.list(filters), [tab, q, employeeId, categoryId, page]);
  const awaitingCount = useAsync(() => (isAdmin ? tasksApi.awaitingCount() : Promise.resolve(0)), [isAdmin]);
  const refresh = () => {
    void list.silentRefetch();
    void awaitingCount.silentRefetch();
  };
  useRealtime(['tasks', 'task_completions'], refresh);
  const actions = useTaskActions(refresh);

  const rows = list.data?.rows ?? [];
  const total = list.data?.count ?? 0;
  const selectable = useMemo(() => rows.filter((r) => isAdmin && !r.is_approved && r.status !== 'cancelled' && r.employee_id), [rows, isAdmin]);
  const selectedTotal = rows.filter((r) => selected.has(r.id)).reduce((s, r) => s + r.amount, 0);

  const changeTab = (t: TabKey) => {
    setTab(t);
    const next = new URLSearchParams(params);
    next.delete('approval');
    if (t === 'all') next.delete('tab');
    else next.set('tab', t);
    setParams(next, { replace: true });
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const bulkApprove = async () => {
    const targets = rows.filter((r) => selected.has(r.id));
    setBulkBusy(true);
    let ok = 0;
    let approvedSum = 0;
    const errors: string[] = [];
    const today = todayISO();
    for (const t of targets) {
      try {
        const wd = t.work_date && t.work_date <= today ? t.work_date : today;
        await tasksApi.approve(t.id, wd);
        ok++;
        approvedSum += t.amount;
      } catch (e) {
        errors.push(`${t.title}: ${getErrorMessage(e)}`);
      }
    }
    setBulkBusy(false);
    setSelected(new Set());
    if (ok) toast.success(`${ok} ta vazifa tasdiqlandi`, `Jami ${formatUZS(approvedSum)} daromadga qo'shildi`);
    if (errors.length) toast.error(`${errors.length} ta vazifa tasdiqlanmadi`, errors[0]);
    refresh();
  };

  const tabs: { value: TabKey; label: string; count?: number }[] = [
    { value: 'all', label: 'Barchasi' },
    ...(isAdmin ? [{ value: 'awaiting' as const, label: 'Direktor tasdig‘i', count: awaitingCount.data ?? 0 }] : []),
    { value: 'in_progress', label: 'Bajarilmoqda' },
    { value: 'approved', label: 'Tasdiqlangan' },
  ];

  const renderActions = (t: TaskView) => <Dropdown items={actions.menuFor(t)} />;

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'Topshiriqlar' : 'Topshiriqlarim'}
        description={
          isAdmin
            ? 'Haftalik video, reels va oblojka ishlarini xodimlarga bering. Daromad direktor tasdiqlagandan keyin hisoblanadi.'
            : 'Biriktirilgan ishni bajaring va direktor tasdiqlashi uchun topshiring.'
        }
        actions={
          <>
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: 'Vazifalar',
                subtitle: tabs.find((x) => x.value === tab)?.label,
                filename: 'vazifalar',
                rows,
                columns: [
                  { header: 'Vazifa', value: (r) => r.title, width: 30 },
                  { header: 'Xodim', value: (r) => r.employee_name ?? '', width: 22 },
                  { header: 'Turi', value: (r) => r.category_name ?? '' },
                  { header: 'Holat', value: (r) => (r.is_approved ? 'Tasdiqlangan' : r.awaiting_approval ? 'Tasdiq kutilmoqda' : TASK_STATUS_LABELS[r.status]) },
                  { header: 'Muddat', type: 'date', value: (r) => r.deadline },
                  { header: 'Ish sanasi', type: 'date', value: (r) => r.work_date },
                  { header: 'Soni', type: 'number', value: (r) => r.quantity },
                  { header: 'Summa', type: 'money', value: (r) => r.amount },
                ],
              })}
            />
            {isAdmin && (
              <Button icon={<Plus className="size-4" />} onClick={() => setCreateOpen(true)}>
                Haftalik topshiriq berish
              </Button>
            )}
          </>
        }
      />

      <Card>
        <div className="px-4 pt-3">
          <Tabs value={tab} onChange={changeTab} items={tabs} layoutId="task-tabs" />
        </div>
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          <Input placeholder="Topshiriq yoki xodimni qidirish…" leftIcon={<Search />} value={search} onChange={(e) => setSearch(e.target.value)} containerClassName="flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && <EmployeePicker value={employeeId} onChange={setEmployeeId} allowAll includeInactive className="w-60" />}
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} placeholder="Barcha turlar" options={categories.map((c) => ({ value: c.id, label: c.name }))} containerClassName="w-44" />
            <InlineLoading show={list.loading && Boolean(list.data)} />
          </div>
        </div>

        {isAdmin && selected.size > 0 && (
          <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <p className="text-sm text-emerald-900 dark:text-emerald-200">
              <b>{selected.size}</b> ta vazifa tanlandi · jami <b className="tabular">{formatUZS(selectedTotal)}</b>
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Bekor qilish
              </Button>
              <Button size="sm" variant="success" icon={<CircleCheck className="size-4" />} loading={bulkBusy} onClick={bulkApprove}>
                Tanlanganlarni tasdiqlash
              </Button>
            </div>
          </div>
        )}

        {list.error && !list.data ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.initialLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardList />}
            title={tab === 'awaiting' ? 'Tasdiq kutayotgan ish yo‘q' : 'Topshiriq topilmadi'}
            description={isAdmin ? 'Haftalik topshiriq qo‘shing.' : employee ? 'Sizga hali topshiriq biriktirilmagan.' : 'Xodim profilingiz bog‘lanmagan. Direktorga murojaat qiling.'}
            action={isAdmin && <Button icon={<Plus className="size-4" />} onClick={() => setCreateOpen(true)}>Topshiriq berish</Button>}
          />
        ) : (
          <>
            <Table>
              <THead>
                <tr>
                  {isAdmin && (
                    <TH className="w-10">
                      <input
                        type="checkbox"
                        aria-label="Barchasini tanlash"
                        className="size-4 rounded accent-brand-500"
                        checked={selectable.length > 0 && selectable.every((r) => selected.has(r.id))}
                        onChange={(e) => setSelected(e.target.checked ? new Set(selectable.map((r) => r.id)) : new Set())}
                        disabled={!selectable.length}
                      />
                    </TH>
                  )}
                  <TH>Topshiriq</TH>
                  {isAdmin && <TH>Xodim</TH>}
                  <TH>Holat</TH>
                  <TH>Topshirish</TH>
                  <TH align="right">Summa</TH>
                  <TH className="w-10" />
                </tr>
              </THead>
              <TBody>
                {rows.map((t) => {
                  const canSelect = selectable.some((r) => r.id === t.id);
                  return (
                    <TR key={t.id} onClick={() => navigate(`/tasks/${t.id}`)} className={cn(selected.has(t.id) && 'bg-emerald-50/60 dark:bg-emerald-500/5')}>
                      {isAdmin && (
                        <TD onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label="Tanlash"
                            className="size-4 rounded accent-brand-500"
                            disabled={!canSelect}
                            checked={selected.has(t.id)}
                            onChange={() => toggle(t.id)}
                          />
                        </TD>
                      )}
                      <TD>
                        <div className="flex items-center gap-2.5">
                          <span className="h-8 w-1 shrink-0 rounded-full" style={{ backgroundColor: t.category_color ?? '#d4d4d8' }} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{t.title}</p>
                            <p className="truncate text-xs text-zinc-500">
                              {t.category_name ?? 'Turkumsiz'} · {t.quantity} × {formatUZS(t.unit_price)}
                            </p>
                          </div>
                        </div>
                      </TD>
                      {isAdmin && (
                        <TD>
                          {t.employee_name ? (
                            <div className="flex items-center gap-2">
                              <Avatar src={t.employee_photo} name={t.employee_name} size="sm" />
                              <span className="truncate">{t.employee_name}</span>
                            </div>
                          ) : (
                            <span className="text-zinc-400">Biriktirilmagan</span>
                          )}
                        </TD>
                      )}
                      <TD><TaskStatusBadge task={t} /></TD>
                      <TD className={cn(t.is_overdue && 'font-medium text-red-600 dark:text-red-400')}>{formatDateShort(t.deadline)}</TD>
                      <TD align="right">
                        <Money value={t.amount} className={cn('font-semibold', t.is_approved ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-zinc-100')} />
                      </TD>
                      <TD onClick={(e) => e.stopPropagation()}>{renderActions(t)}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
          </>
        )}
      </Card>

      <TaskFormModal open={createOpen} onClose={() => setCreateOpen(false)} onSaved={() => refresh()} />
      {actions.modals}
    </div>
  );
}
