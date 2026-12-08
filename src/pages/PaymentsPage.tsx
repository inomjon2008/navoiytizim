import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Banknote, CircleCheck, CreditCard, Plus, Receipt, Wallet } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, ConfirmDialog, Dropdown, EmptyState, ErrorState, PageHeader, Select, StatCard, Table,
  TableSkeleton, TBody, TD, TFootRow, TH, THead, TR,
} from '@/components/ui';
import { PaymentFormModal } from '@/components/finance/PaymentFormModal';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Money } from '@/components/shared/Money';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { PAYMENT_METHOD_LABELS } from '@/lib/constants';
import { presetRange } from '@/lib/dates';
import { formatDateShort, formatDateTime, formatMonth, formatUZS } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { employeesApi, paymentsApi } from '@/services/api';
import type { DateRange, PaymentMethod, PaymentView } from '@/types';

export function PaymentsPage() {
  const { isAdmin, employee } = useAuth();
  const toast = useToast();
  const [range, setRange] = useState<DateRange>(() => presetRange('this_year'));
  const [employeeId, setEmployeeId] = useState('');
  const [method, setMethod] = useState<PaymentMethod | 'all'>('all');
  const [status, setStatus] = useState<'completed' | 'voided' | 'all'>('all');
  const [payOpen, setPayOpen] = useState(false);
  const [voiding, setVoiding] = useState<PaymentView | null>(null);

  const list = useAsync(() => paymentsApi.list({ range, employeeId: employeeId || undefined, method, status }), [range.from, range.to, employeeId, method, status]);
  const me = useAsync(() => (!isAdmin && employee ? employeesApi.get(employee.id) : Promise.resolve(null)), [isAdmin, employee?.id]);
  useRealtime(['salary_payments', 'salary_transactions'], () => {
    void list.silentRefetch();
    void me.silentRefetch();
  });
  const rows = list.data ?? [];
  const done = rows.filter((r) => r.status === 'completed');
  const voided = rows.filter((r) => r.status === 'voided');

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? "To'lovlar" : "Mening to'lovlarim"}
        description="Oylik to'lovlari tarixi. To'lovlar o'chirilmaydi — xato to'lov sabab ko'rsatilib bekor qilinadi."
        actions={
          <>
            <ExportButtons
              disabled={!rows.length}
              build={() => ({
                title: "To'lovlar tarixi",
                subtitle: `${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
                filename: 'tolovlar',
                rows,
                columns: [
                  { header: 'Sana', type: 'date', value: (r) => r.payment_date },
                  { header: 'Xodim', value: (r) => r.employee_name, width: 24 },
                  { header: 'Oy', value: (r) => (r.period_month ? formatMonth(r.period_month) : '') },
                  { header: 'Usul', value: (r) => PAYMENT_METHOD_LABELS[r.method] },
                  { header: "To'lagan admin", value: (r) => r.created_by_name ?? '' },
                  { header: 'Holat', value: (r) => (r.status === 'completed' ? "To'langan" : `Bekor: ${r.void_reason ?? ''}`) },
                  { header: 'Summa', type: 'money', value: (r) => r.amount },
                ],
                totals: { Summa: sum(done, (r) => r.amount) },
              })}
            />
            {isAdmin && (
              <Button icon={<Plus className="size-4" />} onClick={() => setPayOpen(true)}>
                To'lov qilish
              </Button>
            )}
          </>
        }
      />

      {!isAdmin && me.data && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
          <StatCard index={0} label="Jami ishlagan" icon={<Wallet />} value={formatUZS(me.data.total_earned)} />
          <StatCard index={1} label="Jami to'langan" icon={<CircleCheck />} accent="green" value={formatUZS(me.data.total_paid)} />
          <StatCard index={2} label="Qoldiq (sizga to'lanadi)" icon={<Receipt />} accent="amber" value={formatUZS(me.data.remaining)} />
        </div>
      )}

      {isAdmin && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard index={0} label="To'langan (oraliqda)" icon={<Banknote />} accent="green" loading={list.initialLoading} value={formatUZS(sum(done, (r) => r.amount))} hint={`${done.length} ta to'lov`} />
          <StatCard index={1} label="Naqd" icon={<Wallet />} loading={list.initialLoading} value={formatUZS(sum(done.filter((r) => r.method === 'cash'), (r) => r.amount))} />
          <StatCard index={2} label="Karta / o'tkazma" icon={<CreditCard />} accent="blue" loading={list.initialLoading} value={formatUZS(sum(done.filter((r) => r.method !== 'cash'), (r) => r.amount))} />
          <StatCard index={3} label="Bekor qilingan" icon={<Ban />} accent="red" loading={list.initialLoading} value={`${voided.length} ta`} hint={formatUZS(sum(voided, (r) => r.amount))} />
        </div>
      )}

      <Card>
        <div className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center">
          <DateRangeFilter value={range} onChange={setRange} initialPreset="this_year" />
          {isAdmin && <EmployeePicker value={employeeId} onChange={setEmployeeId} allowAll includeInactive className="w-full xl:w-60" />}
          <Select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod | 'all')}
            options={[{ value: 'all', label: 'Barcha usullar' }, ...Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))]}
            containerClassName="xl:w-44"
          />
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            options={[
              { value: 'all', label: 'Barcha holatlar' },
              { value: 'completed', label: "To'langan" },
              { value: 'voided', label: 'Bekor qilingan' },
            ]}
            containerClassName="xl:w-44"
          />
        </div>

        {list.error && !list.data ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.initialLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Banknote />} title="To'lovlar topilmadi" description="Tanlangan oraliqda to'lov yo'q." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Sana</TH>
                {isAdmin && <TH>Xodim</TH>}
                <TH>Qaysi oy uchun</TH>
                <TH>Usul</TH>
                <TH>Izoh</TH>
                <TH>Kim to'ladi</TH>
                <TH align="right">Summa</TH>
                {isAdmin && <TH className="w-10" />}
              </tr>
            </THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id} className={cn(p.status === 'voided' && 'opacity-55')}>
                  <TD className="whitespace-nowrap">{formatDateShort(p.payment_date)}</TD>
                  {isAdmin && (
                    <TD>
                      <Link to={`/employees/${p.employee_id}`} className="flex items-center gap-2 hover:text-brand-600">
                        <Avatar src={p.employee_photo} name={p.employee_name} size="sm" />
                        <span className="truncate font-medium">{p.employee_name}</span>
                      </Link>
                    </TD>
                  )}
                  <TD>{p.period_month ? formatMonth(p.period_month) : '—'}</TD>
                  <TD><Badge tone={p.method === 'cash' ? 'green' : 'blue'}>{PAYMENT_METHOD_LABELS[p.method]}</Badge></TD>
                  <TD className="max-w-[220px]">
                    <p className="truncate text-zinc-600 dark:text-zinc-400">{p.note ?? '—'}</p>
                    {p.status === 'voided' && (
                      <p className="text-xs text-red-600 dark:text-red-400">
                        Bekor: {p.void_reason} ({p.voided_by_name ?? ''}, {formatDateTime(p.voided_at)})
                      </p>
                    )}
                  </TD>
                  <TD className="text-zinc-500">
                    {p.created_by_name ?? '—'}
                    <p className="text-xs text-zinc-400">{formatDateTime(p.created_at)}</p>
                  </TD>
                  <TD align="right">
                    <Money value={p.amount} className={cn('font-semibold', p.status === 'voided' ? 'line-through' : 'text-zinc-900 dark:text-zinc-100')} />
                  </TD>
                  {isAdmin && (
                    <TD>
                      <Dropdown items={[{ label: "To'lovni bekor qilish", icon: <Ban />, tone: 'danger', hidden: p.status !== 'completed', onClick: () => setVoiding(p) }]} />
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
            <TFootRow>
              <TD colSpan={isAdmin ? 6 : 5}>Jami to'langan ({done.length} ta)</TD>
              <TD align="right"><Money value={sum(done, (r) => r.amount)} className="text-emerald-600 dark:text-emerald-400" /></TD>
              {isAdmin && <TD />}
            </TFootRow>
          </Table>
        )}
      </Card>

      <PaymentFormModal open={payOpen} onClose={() => setPayOpen(false)} onSaved={() => void list.refetch()} />
      <ConfirmDialog
        open={Boolean(voiding)}
        onClose={() => setVoiding(null)}
        title="To'lovni bekor qilasizmi?"
        description={
          voiding && (
            <>
              {voiding.employee_name} uchun {formatDateShort(voiding.payment_date)} dagi {formatUZS(voiding.amount)} to'lov bekor qilinadi va qoldiq
              shunchaga oshadi. Yozuv tarixda qoladi.
            </>
          )
        }
        confirmText="Bekor qilish"
        requireReason
        onConfirm={async (reason) => {
          if (!voiding) return;
          try {
            await paymentsApi.void(voiding.id, reason);
            toast.success("To'lov bekor qilindi");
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
