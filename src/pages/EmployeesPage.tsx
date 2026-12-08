import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, LayoutGrid, List, Pencil, Plus, Power, Search, Trash2, Users } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, ConfirmDialog, Dropdown, EmptyState, ErrorState, Input, PageHeader, Segmented, Select,
  Table, TableSkeleton, TBody, TD, TH, THead, TR,
} from '@/components/ui';
import { EmployeeFormModal } from '@/components/employees/EmployeeFormModal';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Money } from '@/components/shared/Money';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useDebounce } from '@/hooks/useDebounce';
import { invalidateEmployees, useDepartments } from '@/hooks/useLookups';
import { useRealtime } from '@/hooks/useRealtime';
import { EMPLOYEE_STATUS_LABELS, EMPLOYEE_STATUS_TONES, SALARY_TYPE_SHORT } from '@/lib/constants';
import { formatDateShort } from '@/lib/format';
import { employeesApi } from '@/services/api';
import type { EmployeeStatus, EmployeeView } from '@/types';

type View = 'table' | 'grid';

export function EmployeesPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { data: departments } = useDepartments();
  const [search, setSearch] = useState('');
  const [params] = useSearchParams();
  const [departmentId, setDepartmentId] = useState(params.get('department') ?? '');
  const [status, setStatus] = useState<EmployeeStatus | 'all'>('all');
  const [view, setView] = useState<View>(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'table'));
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeView | null>(null);
  const [toDelete, setToDelete] = useState<EmployeeView | null>(null);
  const [toToggle, setToToggle] = useState<EmployeeView | null>(null);
  const q = useDebounce(search, 300);

  const list = useAsync(() => employeesApi.list({ search: q, departmentId, status }), [q, departmentId, status]);
  useRealtime(['employees', 'salary_transactions', 'salary_payments'], () => void list.silentRefetch());
  const rows = list.data ?? [];

  const counts = useMemo(() => {
    const c = { all: rows.length, active: 0, on_leave: 0, inactive: 0 };
    rows.forEach((r) => (c[r.status] += 1));
    return c;
  }, [rows]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (e: EmployeeView) => {
    setEditing(e);
    setFormOpen(true);
  };

  const menu = (e: EmployeeView) => [
    { label: "Profilni ko'rish", icon: <Eye />, onClick: () => navigate(`/employees/${e.id}`) },
    { label: 'Tahrirlash', icon: <Pencil />, onClick: () => openEdit(e) },
    { label: e.status === 'inactive' ? 'Faollashtirish' : 'Faolsizlantirish', icon: <Power />, onClick: () => setToToggle(e) },
    { label: "O'chirish", icon: <Trash2 />, tone: 'danger' as const, onClick: () => setToDelete(e) },
  ];

  return (
    <div>
      <PageHeader
        title="Xodimlar"
        description="Jamoa a'zolari, ularning lavozimi, holati va moliyaviy ko'rsatkichlari"
        actions={
          <>
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: "Xodimlar ro'yxati",
                filename: 'xodimlar',
                rows,
                columns: [
                  { header: 'F.I.Sh.', value: (r) => r.full_name, width: 26 },
                  { header: 'Lavozim', value: (r) => r.position, width: 20 },
                  { header: "Bo'lim", value: (r) => r.department_name ?? '' },
                  { header: 'Telefon', value: (r) => r.phone ?? '' },
                  { header: 'Holat', value: (r) => EMPLOYEE_STATUS_LABELS[r.status] },
                  { header: 'Shu oy', type: 'money', value: (r) => r.month_earned },
                  { header: 'Jami ishlagan', type: 'money', value: (r) => r.total_earned },
                  { header: 'Qoldiq', type: 'money', value: (r) => r.remaining },
                ],
              })}
            />
            <Button icon={<Plus className="size-4" />} onClick={openCreate}>
              Xodim qo'shish
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          <Input
            placeholder="Ism, lavozim, telefon yoki email…"
            leftIcon={<Search />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="flex-1"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              placeholder="Barcha bo'limlar"
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
              containerClassName="w-44"
            />
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as EmployeeStatus | 'all')}
              options={[{ value: 'all', label: 'Barcha holatlar' }, ...Object.entries(EMPLOYEE_STATUS_LABELS).map(([value, label]) => ({ value, label }))]}
              containerClassName="w-40"
            />
            <Segmented
              value={view}
              onChange={setView}
              items={[
                { value: 'table', label: 'Jadval', icon: <List /> },
                { value: 'grid', label: 'Kartalar', icon: <LayoutGrid /> },
              ]}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 px-4 pb-3 text-xs text-zinc-500">
          <span>Topildi: <b className="text-zinc-800 dark:text-zinc-200">{counts.all}</b></span>
          <span>·</span>
          <span>Faol: {counts.active}</span>
          <span>·</span>
          <span>Ta'tilda: {counts.on_leave}</span>
          <span>·</span>
          <span>Faol emas: {counts.inactive}</span>
        </div>

        {list.error && !list.data ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.initialLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Users />}
            title={q || departmentId || status !== 'all' ? 'Hech narsa topilmadi' : "Hali xodim qo'shilmagan"}
            description={q || departmentId || status !== 'all' ? "Filtrlarni o'zgartirib ko'ring." : "Birinchi xodimni qo'shing va unga vazifalar biriktiring."}
            action={!q && <Button icon={<Plus className="size-4" />} onClick={openCreate}>Xodim qo'shish</Button>}
          />
        ) : view === 'table' ? (
          <Table>
            <THead>
              <tr>
                <TH>Xodim</TH>
                <TH>Bo'lim</TH>
                <TH>Holat</TH>
                <TH>Ish haqi</TH>
                <TH align="right">Shu oy</TH>
                <TH align="right">Qoldiq</TH>
                <TH className="w-10" />
              </tr>
            </THead>
            <TBody>
              {rows.map((e) => (
                <TR key={e.id} onClick={() => navigate(`/employees/${e.id}`)}>
                  <TD>
                    <div className="flex items-center gap-3">
                      <Avatar src={e.photo_url} name={e.full_name} size="md" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">{e.full_name}</p>
                        <p className="truncate text-xs text-zinc-500">{e.position}</p>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    {e.department_name ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: e.department_color ?? '#a1a1aa' }} />
                        {e.department_name}
                      </span>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </TD>
                  <TD>
                    <Badge tone={EMPLOYEE_STATUS_TONES[e.status]} dot>
                      {EMPLOYEE_STATUS_LABELS[e.status]}
                    </Badge>
                  </TD>
                  <TD>
                    <span className="text-zinc-600 dark:text-zinc-300">{SALARY_TYPE_SHORT[e.salary_type]}</span>
                    <p className="text-xs text-zinc-400">{formatDateShort(e.hired_at)} dan</p>
                  </TD>
                  <TD align="right">
                    <Money value={e.month_earned} className="font-medium text-zinc-900 dark:text-zinc-100" muted0 />
                    <p className="text-xs text-zinc-400">{e.month_task_count} ta vazifa</p>
                  </TD>
                  <TD align="right">
                    <Money value={e.remaining} className={e.remaining > 0 ? 'font-semibold text-brand-600 dark:text-brand-400' : ''} muted0 />
                  </TD>
                  <TD onClick={(ev) => ev.stopPropagation()}>
                    <Dropdown items={menu(e)} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <div className="grid gap-3 p-4 pt-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map((e, i) => (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.03, 0.3) }}
                onClick={() => navigate(`/employees/${e.id}`)}
                className="group cursor-pointer rounded-2xl border border-zinc-200 p-4 transition hover:border-brand-200 hover:shadow-md dark:border-zinc-800 dark:hover:border-brand-500/30"
              >
                <div className="flex items-start justify-between">
                  <Avatar src={e.photo_url} name={e.full_name} size="lg" />
                  <div onClick={(ev) => ev.stopPropagation()}>
                    <Dropdown items={menu(e)} />
                  </div>
                </div>
                <p className="mt-3 truncate font-semibold text-zinc-900 group-hover:text-brand-600 dark:text-zinc-100">{e.full_name}</p>
                <p className="truncate text-sm text-zinc-500">{e.position}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={EMPLOYEE_STATUS_TONES[e.status]} dot>
                    {EMPLOYEE_STATUS_LABELS[e.status]}
                  </Badge>
                  {e.department_name && <Badge>{e.department_name}</Badge>}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-zinc-400">Shu oy</p>
                    <Money value={e.month_earned} className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" />
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-zinc-400">Qoldiq</p>
                    <Money value={e.remaining} className="text-sm font-semibold text-brand-600 dark:text-brand-400" />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </Card>

      <EmployeeFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        employee={editing}
        onSaved={(id) => {
          void list.refetch();
          if (!editing) navigate(`/employees/${id}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(toToggle)}
        onClose={() => setToToggle(null)}
        tone={toToggle?.status === 'inactive' ? 'primary' : 'danger'}
        title={toToggle?.status === 'inactive' ? 'Xodimni faollashtirasizmi?' : 'Xodimni faolsizlantirasizmi?'}
        description={
          toToggle?.status === 'inactive'
            ? 'Xodim yana vazifa olishi mumkin bo\'ladi.'
            : "Xodim yangi vazifalar ro'yxatida ko'rinmaydi. Barcha moliyaviy tarix saqlanadi."
        }
        confirmText={toToggle?.status === 'inactive' ? 'Faollashtirish' : 'Faolsizlantirish'}
        onConfirm={async () => {
          if (!toToggle) return;
          try {
            await employeesApi.setStatus(toToggle.id, toToggle.status === 'inactive' ? 'active' : 'inactive');
            invalidateEmployees();
            toast.success('Holat yangilandi');
            void list.refetch();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Xodimni o'chirasizmi?"
        description={
          <>
            <b>{toDelete?.full_name}</b> butunlay o'chiriladi. Vazifa yoki moliyaviy tarixi bo'lgan xodimni o'chirib bo'lmaydi — uni
            faolsizlantiring.
          </>
        }
        confirmText="O'chirish"
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await employeesApi.remove(toDelete.id);
            invalidateEmployees();
            toast.success("Xodim o'chirildi");
            void list.refetch();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />
    </div>
  );
}
