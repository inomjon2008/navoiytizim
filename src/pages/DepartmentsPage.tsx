import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Building2, Check, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, Dropdown, EmptyState, ErrorState, Input, Modal, PageHeader, Skeleton, Switch, Textarea } from '@/components/ui';
import { Money } from '@/components/shared/Money';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { invalidateDepartments, invalidateEmployees } from '@/hooks/useLookups';
import { COLOR_SWATCHES } from '@/lib/constants';
import { startOfMonth, todayISO } from '@/lib/dates';
import { formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { departmentsApi, reportsApi } from '@/services/api';
import type { DepartmentWithCount } from '@/types';

export function DepartmentsPage() {
  const toast = useToast();
  const today = todayISO();
  const list = useAsync(() => departmentsApi.listWithCounts(), []);
  const stats = useAsync(() => reportsApi.departments({ from: startOfMonth(today), to: today }), [today]);
  const [editing, setEditing] = useState<DepartmentWithCount | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<DepartmentWithCount | null>(null);

  const statById = useMemo(() => new Map((stats.data ?? []).map((s) => [s.department_id, s])), [stats.data]);
  const rows = list.data ?? [];

  const refresh = () => {
    invalidateDepartments();
    void list.refetch();
    void stats.refetch();
  };

  return (
    <div>
      <PageHeader
        title="Bo'limlar"
        description="Jamoani bo'limlarga ajrating — hisobotlar va filtrlar bo'lim kesimida ishlaydi"
        actions={
          <Button
            icon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Bo'lim qo'shish
          </Button>
        }
      />

      {list.error && !list.data ? (
        <Card><ErrorState error={list.error} onRetry={list.refetch} /></Card>
      ) : list.initialLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 />}
            title="Bo'limlar yo'q"
            description="Masalan: SMM, Dizayn, Mobilografiya, Dasturlash, O'qituvchilar."
            action={<Button icon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>Bo'lim qo'shish</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((d, i) => {
            const st = statById.get(d.id);
            return (
              <motion.div key={d.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <Card className={cn('relative overflow-hidden p-5', !d.is_active && 'opacity-60')}>
                  <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: d.color }} />
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-11 items-center justify-center rounded-xl text-white" style={{ backgroundColor: d.color }}>
                        <Building2 className="size-5" />
                      </span>
                      <div>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{d.name}</p>
                        <p className="text-xs text-zinc-500">{d.is_active ? 'Faol' : 'Faol emas'}</p>
                      </div>
                    </div>
                    <Dropdown
                      items={[
                        { label: 'Tahrirlash', icon: <Pencil />, onClick: () => { setEditing(d); setFormOpen(true); } },
                        { label: "O'chirish", icon: <Trash2 />, tone: 'danger', onClick: () => setToDelete(d) },
                      ]}
                    />
                  </div>
                  {d.description && <p className="mt-3 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">{d.description}</p>}
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <Link to={`/employees?department=${d.id}`} className="group">
                      <p className="flex items-center gap-1.5 text-xs text-zinc-500"><Users className="size-3.5" />Xodimlar</p>
                      <p className="mt-0.5 text-lg font-bold text-zinc-900 group-hover:text-brand-600 dark:text-zinc-100">{d.employee_count}</p>
                    </Link>
                    <div>
                      <p className="text-xs text-zinc-500">{formatMonth(today)}</p>
                      <Money value={st?.total_amount ?? 0} className="mt-0.5 block text-lg font-bold text-zinc-900 dark:text-zinc-100" />
                    </div>
                  </div>
                  {st && st.task_count > 0 && <Badge className="mt-3" tone="orange">{st.task_count} ta vazifa bajarildi</Badge>}
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      <DepartmentFormModal open={formOpen} department={editing} onClose={() => setFormOpen(false)} onSaved={refresh} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Bo'limni o'chirasizmi?"
        description={
          <>
            <b>{toDelete?.name}</b> o'chiriladi. Undagi {toDelete?.employee_count ?? 0} xodim "Bo'limsiz" bo'lib qoladi, ularning ma'lumotlari saqlanadi.
          </>
        }
        confirmText="O'chirish"
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await departmentsApi.remove(toDelete.id);
            invalidateEmployees();
            toast.success("Bo'lim o'chirildi");
            refresh();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />
    </div>
  );
}

function DepartmentFormModal({
  open,
  onClose,
  department,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  department: DepartmentWithCount | null;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(department?.name ?? '');
    setDescription(department?.description ?? '');
    setColor(department?.color ?? COLOR_SWATCHES[0]);
    setActive(department?.is_active ?? true);
    setError(null);
  }, [open, department]);

  const submit = async () => {
    if (name.trim().length < 2) return setError("Nomi kamida 2 ta belgi bo'lsin");
    setBusy(true);
    try {
      const input = { name: name.trim(), description: description.trim() || null, color, is_active: active };
      if (department) await departmentsApi.update(department.id, input);
      else await departmentsApi.create(input);
      toast.success(department ? "Bo'lim saqlandi" : "Bo'lim yaratildi");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      size="sm"
      title={department ? "Bo'limni tahrirlash" : "Yangi bo'lim"}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Bekor qilish</Button>
          <Button onClick={submit} loading={busy}>{department ? 'Saqlash' : 'Yaratish'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Nomi" required value={name} onChange={(e) => setName(e.target.value)} error={error ?? undefined} placeholder="Masalan: SMM" autoFocus />
        <Textarea label="Tavsif" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        <div>
          <p className="mb-2 text-[13px] font-medium text-zinc-700 dark:text-zinc-300">Rang</p>
          <div className="flex flex-wrap gap-2">
            {COLOR_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="flex size-8 items-center justify-center rounded-full ring-offset-2 transition hover:scale-110 dark:ring-offset-zinc-900"
                style={{ backgroundColor: c, boxShadow: color === c ? `0 0 0 2px ${c}` : undefined }}
                aria-label={c}
              >
                {color === c && <Check className="size-4 text-white" />}
              </button>
            ))}
          </div>
        </div>
        <Switch checked={active} onChange={setActive} label="Faol" description="Faol bo'lmagan bo'lim xira ko'rinadi, ma'lumotlari saqlanadi" />
      </div>
    </Modal>
  );
}
