import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Gift, Pencil, Plus, Search } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, ConfirmDialog, Dropdown, EmptyState, ErrorState, Input, PageHeader, Select, StatCard,
  Table, TableSkeleton, TBody, TD, TFootRow, TH, THead, TR,
} from '@/components/ui';
import { BonusFormModal } from '@/components/finance/BonusFormModal';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Money } from '@/components/shared/Money';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useDebounce } from '@/hooks/useDebounce';
import { useRealtime } from '@/hooks/useRealtime';
import { BONUS_TYPE_LABELS, BONUS_TYPE_TONES } from '@/lib/constants';
import { presetRange } from '@/lib/dates';
import { formatDateShort, formatDateTime, formatUZS } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { bonusesApi } from '@/services/api';
import type { BonusType, BonusView, DateRange } from '@/types';

export function BonusesPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [range, setRange] = useState<DateRange>(() => presetRange('this_month'));
  const [employeeId, setEmployeeId] = useState('');
  const [type, setType] = useState<BonusType | 'all'>('all');
  const [status, setStatus] = useState<'active' | 'cancelled' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BonusView | null>(null);
  const [cancelling, setCancelling] = useState<BonusView | null>(null);
  const q = useDebounce(search, 300);

  const list = useAsync(() => bonusesApi.list({ range, employeeId: employeeId || undefined, type, status, search: q }), [range.from, range.to, employeeId, type, status, q]);
  useRealtime(['bonuses'], () => void list.silentRefetch());
  const rows = list.data ?? [];
  const active = rows.filter((r) => r.status === 'active');

  const byType = useMemo(() => {
    const m: Record<BonusType, number> = { performance: 0, extra_work: 0, reward: 0, other: 0 };
    active.forEach((r) => (m[r.type] += r.amount));
    return m;
  }, [active]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? "Bonuslar va qo'shimcha to'lovlar" : 'Bonuslarim'}
        description="Har bir bonus xodimning tanlangan kungi daromadiga darhol qo'shiladi. Bekor qilingan bonuslar tarixda qoladi."
        actions={
          <>
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: 'Bonuslar hisoboti',
                subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
                filename: 'bonuslar',
                rows,
                columns: [
                  { header: 'Sana', type: 'date', value: (r) => r.bonus_date },
                  { header: 'Xodim', value: (r) => r.employee_name, width: 24 },
                  { header: 'Turi', value: (r) => BONUS_TYPE_LABELS[r.type] },
                  { header: 'Sabab', value: (r) => r.reason, width: 30 },
                  { header: "Qo'shgan", value: (r) => r.created_by_name ?? '' },
                  { header: 'Holat', value: (r) => (r.status === 'active' ? 'Faol' : 'Bekor qilingan') },
                  { header: 'Summa', type: 'money', value: (r) => r.amount },
                ],
                totals: { Summa: sum(active, (r) => r.amount) },
              })}
            />
            {isAdmin && (
              <Button
                icon={<Plus className="size-4" />}
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                Bonus qo'shish
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {(Object.keys(BONUS_TYPE_LABELS) as BonusType[]).map((t, i) => (
          <StatCard
            key={t}
            index={i}
            label={BONUS_TYPE_LABELS[t]}
            icon={<Gift />}
            accent={(['brand', 'blue', 'violet', 'zinc'] as const)[i]}
            loading={list.initialLoading}
            value={formatUZS(byType[t])}
            onClick={() => setType(type === t ? 'all' : t)}
          />
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center">
          <DateRangeFilter value={range} onChange={setRange} />
          {isAdmin && <EmployeePicker value={employeeId} onChange={setEmployeeId} allowAll includeInactive className="w-full xl:w-56" />}
          <Select
            value={type}
            onChange={(e) => setType(e.target.value as BonusType | 'all')}
            options={[{ value: 'all', label: 'Barcha turlar' }, ...Object.entries(BONUS_TYPE_LABELS).map(([value, label]) => ({ value, label }))]}
            containerClassName="xl:w-48"
          />
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            options={[
              { value: 'active', label: 'Faol' },
              { value: 'cancelled', label: 'Bekor qilingan' },
              { value: 'all', label: 'Barchasi' },
            ]}
            containerClassName="xl:w-40"
          />
          <Input placeholder="Sabab bo'yicha…" leftIcon={<Search />} value={search} onChange={(e) => setSearch(e.target.value)} containerClassName="flex-1" />
        </div>

        {list.error && !list.data ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.initialLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Gift />} title="Bonuslar topilmadi" description="Tanlangan oraliqda bonus yo'q." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Sana</TH>
                {isAdmin && <TH>Xodim</TH>}
                <TH>Turi</TH>
                <TH>Sabab</TH>
                <TH>Qo'shgan admin</TH>
                <TH align="right">Summa</TH>
                {isAdmin && <TH className="w-10" />}
              </tr>
            </THead>
            <TBody>
              {rows.map((b) => (
                <TR key={b.id} className={cn(b.status === 'cancelled' && 'opacity-55')}>
                  <TD className="whitespace-nowrap">{formatDateShort(b.bonus_date)}</TD>
                  {isAdmin && (
                    <TD>
                      <Link to={`/employees/${b.employee_id}`} className="flex items-center gap-2 hover:text-brand-600">
                        <Avatar src={b.employee_photo} name={b.employee_name} size="sm" />
                        <span className="truncate font-medium">{b.employee_name}</span>
                      </Link>
                    </TD>
                  )}
                  <TD><Badge tone={BONUS_TYPE_TONES[b.type]}>{BONUS_TYPE_LABELS[b.type]}</Badge></TD>
                  <TD className="max-w-xs">
                    <p className="truncate">{b.reason}</p>
                    {b.description && <p className="truncate text-xs text-zinc-500">{b.description}</p>}
                    {b.status === 'cancelled' && (
                      <p className="text-xs text-red-600 dark:text-red-400">
                        Bekor qilindi {formatDateTime(b.cancelled_at)}: {b.cancel_reason}
                      </p>
                    )}
                  </TD>
                  <TD className="text-zinc-500">
                    {b.created_by_name ?? '—'}
                    <p className="text-xs text-zinc-400">{formatDateTime(b.created_at)}</p>
                  </TD>
                  <TD align="right">
                    <Money value={b.amount} sign={b.status === 'active'} className={cn('font-semibold', b.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'line-through')} />
                  </TD>
                  {isAdmin && (
                    <TD>
                      <Dropdown
                        items={[
                          { label: 'Tahrirlash', icon: <Pencil />, hidden: b.status !== 'active', onClick: () => { setEditing(b); setFormOpen(true); } },
                          { label: 'Bekor qilish', icon: <Ban />, tone: 'danger', hidden: b.status !== 'active', onClick: () => setCancelling(b) },
                        ]}
                      />
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
            <TFootRow>
              <TD colSpan={isAdmin ? 5 : 4}>Jami faol bonuslar ({active.length})</TD>
              <TD align="right"><Money value={sum(active, (r) => r.amount)} className="text-emerald-600 dark:text-emerald-400" /></TD>
              {isAdmin && <TD />}
            </TFootRow>
          </Table>
        )}
      </Card>

      <BonusFormModal open={formOpen} bonus={editing} onClose={() => setFormOpen(false)} onSaved={() => void list.refetch()} />
      <ConfirmDialog
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title="Bonusni bekor qilasizmi?"
        description={cancelling && <>{cancelling.employee_name} daromadidan {formatUZS(cancelling.amount)} ayriladi. Yozuv o'chirilmaydi, tarixda qoladi.</>}
        confirmText="Bekor qilish"
        requireReason
        onConfirm={async (reason) => {
          if (!cancelling) return;
          try {
            await bonusesApi.cancel(cancelling.id, reason);
            toast.success('Bonus bekor qilindi');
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
