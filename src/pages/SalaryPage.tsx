import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Calculator, CircleCheck, Hourglass, Receipt, Scale, Wallet } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, PageHeader, Select, StatCard, Table,
  TableSkeleton, Tabs, TBody, TD, TFootRow, TH, THead, TR,
} from '@/components/ui';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { Money } from '@/components/shared/Money';
import { PaymentFormModal } from '@/components/finance/PaymentFormModal';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { LEDGER_ENTRY_LABELS, LEDGER_KIND_LABELS } from '@/lib/constants';
import { endOfMonth, monthKey, monthKeyToDate, todayISO } from '@/lib/dates';
import { formatDateShort, formatDateTime, formatMonth, formatUZS } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { earningsApi, employeesApi } from '@/services/api';
import type { BaseAccrualRow } from '@/types';

type Tab = 'month' | 'balances' | 'ledger';

export function SalaryPage() {
  const toast = useToast();
  const today = todayISO();
  const [month, setMonth] = useState(monthKey(today));
  const [tab, setTab] = useState<Tab>('month');
  const [payFor, setPayFor] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [accrueOpen, setAccrueOpen] = useState(false);
  const [accrued, setAccrued] = useState<BaseAccrualRow[] | null>(null);
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'debt' | 'paid'>('debt');
  const [ledgerEmployee, setLedgerEmployee] = useState('');

  const monthDate = monthKeyToDate(month);
  const monthly = useAsync(() => earningsApi.monthly({ month: monthDate }), [monthDate]);
  const employees = useAsync(() => employeesApi.list({}), []);
  const ledger = useAsync(
    () => (tab === 'ledger' ? earningsApi.ledger({ range: { from: monthDate, to: endOfMonth(monthDate) }, employeeId: ledgerEmployee || undefined, limit: 1000 }) : Promise.resolve([])),
    [tab, monthDate, ledgerEmployee],
  );

  const refresh = () => {
    void monthly.silentRefetch();
    void employees.silentRefetch();
    void ledger.silentRefetch();
  };
  useRealtime(['salary_transactions', 'salary_payments'], refresh);

  const mRows = monthly.data ?? [];
  const eRows = employees.data ?? [];
  const remainingById = useMemo(() => new Map(eRows.map((e) => [e.id, e.remaining])), [eRows]);
  const balanceRows = eRows.filter((e) =>
    balanceFilter === 'debt' ? e.remaining > 0 : balanceFilter === 'paid' ? e.remaining <= 0 && e.total_earned > 0 : true,
  );

  const mTotals = {
    earned: sum(mRows, (r) => r.total_amount),
    paid: sum(mRows, (r) => r.paid_amount),
    remaining: sum(mRows, (r) => r.month_remaining),
    tasks: sum(mRows, (r) => r.task_amount),
    bonus: sum(mRows, (r) => r.bonus_amount),
    base: sum(mRows, (r) => r.base_amount),
  };
  const allDebt = sum(eRows, (e) => Math.max(0, e.remaining));
  const hasFixed = eRows.some((e) => e.salary_type !== 'task_based');

  const openPay = (employeeId?: string) => {
    setPayFor(employeeId ?? null);
    setPayOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Oylik boshqaruvi"
        description="Hisoblangan, to'langan va qoldiq. Qoldiq = Jami ishlagan − Jami to'langan."
        actions={
          <>
            {hasFixed && (
              <Button variant="outline" icon={<Calculator className="size-4" />} onClick={() => setAccrueOpen(true)}>
                Fiks oyliklarni hisoblash
              </Button>
            )}
            <Button icon={<Banknote className="size-4" />} onClick={() => openPay()}>
              To'lov qilish
            </Button>
          </>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Input type="month" value={month} max={monthKey(today)} onChange={(e) => e.target.value && setMonth(e.target.value)} containerClassName="w-48" aria-label="Oy" />
        <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{formatMonth(monthDate)}</span>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label={`${formatMonth(monthDate)} — hisoblangan`} icon={<Wallet />} loading={monthly.initialLoading} value={formatUZS(mTotals.earned)} hint={`Vazifa ${formatUZS(mTotals.tasks)}`} />
        <StatCard index={1} label="Shu oy uchun to'langan" icon={<CircleCheck />} accent="green" loading={monthly.initialLoading} value={formatUZS(mTotals.paid)} />
        <StatCard index={2} label="Oy qoldig'i" icon={<Hourglass />} accent="amber" loading={monthly.initialLoading} value={formatUZS(mTotals.remaining)} />
        <StatCard index={3} label="Umumiy qarz (barcha oylar)" icon={<Scale />} accent="red" loading={employees.initialLoading} value={formatUZS(allDebt)} hint={`${eRows.filter((e) => e.remaining > 0).length} xodim`} />
      </div>

      <Card>
        <div className="flex flex-col gap-3 px-4 pt-3 sm:flex-row sm:items-end sm:justify-between">
          <Tabs
            value={tab}
            onChange={setTab}
            layoutId="salary-tabs"
            className="border-b-0"
            items={[
              { value: 'month', label: 'Oylik jadvali' },
              { value: 'balances', label: 'Balanslar' },
              { value: 'ledger', label: 'Hisob daftari' },
            ]}
          />
          <div className="pb-2">
            {tab === 'month' && (
              <ExportButtons
                disabled={!mRows.length}
                build={() => ({
                  title: `Oylik jadvali — ${formatMonth(monthDate)}`,
                  filename: `oylik-${month}`,
                  rows: mRows,
                  columns: [
                    { header: 'Xodim', value: (r) => r.employee_name, width: 26 },
                    { header: 'Lavozim', value: (r) => r.employee_position ?? '' },
                    { header: 'Vazifalar soni', type: 'number', value: (r) => r.task_count },
                    { header: 'Vazifalar', type: 'money', value: (r) => r.task_amount },
                    { header: 'Bonuslar', type: 'money', value: (r) => r.bonus_amount },
                    { header: 'Fiks', type: 'money', value: (r) => r.base_amount },
                    { header: 'Hisoblangan', type: 'money', value: (r) => r.total_amount },
                    { header: "To'langan", type: 'money', value: (r) => r.paid_amount },
                    { header: 'Qoldiq', type: 'money', value: (r) => r.month_remaining },
                  ],
                  totals: { Hisoblangan: mTotals.earned, "To'langan": mTotals.paid, Qoldiq: mTotals.remaining },
                })}
              />
            )}
            {tab === 'balances' && (
              <ExportButtons
                disabled={!balanceRows.length}
                build={() => ({
                  title: "Xodimlar balansi (to'langan / to'lanmagan)",
                  filename: 'balanslar',
                  rows: balanceRows,
                  columns: [
                    { header: 'Xodim', value: (r) => r.full_name, width: 26 },
                    { header: 'Jami ishlagan', type: 'money', value: (r) => r.total_earned },
                    { header: "Jami to'langan", type: 'money', value: (r) => r.total_paid },
                    { header: 'Qoldiq', type: 'money', value: (r) => r.remaining },
                    { header: "Oxirgi to'lov", type: 'date', value: (r) => r.last_payment_date },
                  ],
                  totals: { Qoldiq: sum(balanceRows, (r) => r.remaining) },
                })}
              />
            )}
          </div>
        </div>
        <div className="border-t border-zinc-100 dark:border-zinc-800" />

        {tab === 'month' &&
          (monthly.error && !monthly.data ? (
            <ErrorState error={monthly.error} onRetry={monthly.refetch} />
          ) : monthly.initialLoading ? (
            <TableSkeleton />
          ) : mRows.length === 0 ? (
            <EmptyState icon={<Receipt />} title={`${formatMonth(monthDate)} uchun hisob yo'q`} description="Bu oyda tasdiqlangan vazifa, bonus yoki to'lov bo'lmagan." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Xodim</TH>
                  <TH align="right">Vazifalar</TH>
                  <TH align="right">Bonuslar</TH>
                  {mTotals.base !== 0 && <TH align="right">Fiks</TH>}
                  <TH align="right">Hisoblangan</TH>
                  <TH align="right">To'langan</TH>
                  <TH align="right">Oy qoldig'i</TH>
                  <TH align="right">Umumiy qoldiq</TH>
                  <TH />
                </tr>
              </THead>
              <TBody>
                {mRows.map((r) => {
                  const overall = remainingById.get(r.employee_id) ?? 0;
                  return (
                    <TR key={r.employee_id}>
                      <TD>
                        <Link to={`/employees/${r.employee_id}`} className="flex items-center gap-3 hover:text-brand-600">
                          <Avatar src={r.employee_photo} name={r.employee_name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{r.employee_name}</p>
                            <p className="text-xs text-zinc-500">{r.task_count} ta vazifa · {r.active_days} kun</p>
                          </div>
                        </Link>
                      </TD>
                      <TD align="right"><Money value={r.task_amount} muted0 /></TD>
                      <TD align="right"><Money value={r.bonus_amount} muted0 /></TD>
                      {mTotals.base !== 0 && <TD align="right"><Money value={r.base_amount} muted0 /></TD>}
                      <TD align="right"><Money value={r.total_amount} className="font-semibold text-zinc-900 dark:text-zinc-100" /></TD>
                      <TD align="right"><Money value={r.paid_amount} className="text-emerald-600 dark:text-emerald-400" muted0 /></TD>
                      <TD align="right"><Money value={r.month_remaining} className={cn(r.month_remaining > 0 && 'text-amber-600')} muted0 /></TD>
                      <TD align="right">
                        {overall > 0 ? (
                          <Money value={overall} className="font-semibold text-brand-600 dark:text-brand-400" />
                        ) : (
                          <Badge tone="green" icon={<CircleCheck />}>To'langan</Badge>
                        )}
                      </TD>
                      <TD align="right">
                        <Button size="icon-sm" variant="outline" title="To'lash" aria-label="To'lash" disabled={overall <= 0} onClick={() => openPay(r.employee_id)}>
                          <Banknote className="size-4" />
                        </Button>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
              <TFootRow>
                <TD>Jami ({mRows.length} xodim)</TD>
                <TD align="right"><Money value={mTotals.tasks} /></TD>
                <TD align="right"><Money value={mTotals.bonus} /></TD>
                {mTotals.base !== 0 && <TD align="right"><Money value={mTotals.base} /></TD>}
                <TD align="right"><Money value={mTotals.earned} /></TD>
                <TD align="right"><Money value={mTotals.paid} /></TD>
                <TD align="right"><Money value={mTotals.remaining} /></TD>
                <TD />
                <TD />
              </TFootRow>
            </Table>
          ))}

        {tab === 'balances' && (
          <>
            <div className="flex items-center gap-2 p-4">
              <Select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value as typeof balanceFilter)}
                options={[
                  { value: 'debt', label: "To'lanmagan qoldig'i borlar" },
                  { value: 'paid', label: "To'liq to'langanlar" },
                  { value: 'all', label: 'Barcha xodimlar' },
                ]}
                containerClassName="w-64"
              />
            </div>
            {employees.initialLoading ? (
              <TableSkeleton />
            ) : balanceRows.length === 0 ? (
              <EmptyState icon={<CircleCheck />} title={balanceFilter === 'debt' ? "Barcha oyliklar to'langan" : "Ma'lumot yo'q"} />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH>Xodim</TH>
                    <TH align="right">Jami ishlagan</TH>
                    <TH align="right">Jami to'langan</TH>
                    <TH align="right">Qoldiq</TH>
                    <TH>Oxirgi to'lov</TH>
                    <TH>To'lov holati</TH>
                    <TH />
                  </tr>
                </THead>
                <TBody>
                  {balanceRows.map((e) => {
                    const pct = e.total_earned > 0 ? Math.min(100, Math.round((e.total_paid / e.total_earned) * 100)) : 0;
                    return (
                      <TR key={e.id}>
                        <TD>
                          <Link to={`/employees/${e.id}`} className="flex items-center gap-3 hover:text-brand-600">
                            <Avatar src={e.photo_url} name={e.full_name} size="sm" />
                            <span className="truncate font-medium">{e.full_name}</span>
                          </Link>
                        </TD>
                        <TD align="right"><Money value={e.total_earned} /></TD>
                        <TD align="right"><Money value={e.total_paid} className="text-emerald-600 dark:text-emerald-400" /></TD>
                        <TD align="right"><Money value={e.remaining} className={cn('font-semibold', e.remaining > 0 ? 'text-brand-600 dark:text-brand-400' : e.remaining < 0 ? 'text-red-600' : '')} /></TD>
                        <TD>{formatDateShort(e.last_payment_date)}</TD>
                        <TD>
                          <div className="flex w-32 items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs text-zinc-500">{pct}%</span>
                          </div>
                          {e.remaining < 0 && <p className="mt-1 text-xs text-red-600">Ortiqcha to'langan</p>}
                        </TD>
                        <TD align="right">
                          <Button size="icon-sm" variant="outline" title="To'lash" aria-label="To'lash" disabled={e.remaining <= 0} onClick={() => openPay(e.id)}>
                            <Banknote className="size-4" />
                          </Button>
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </>
        )}

        {tab === 'ledger' && (
          <>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <EmployeePicker value={ledgerEmployee} onChange={setLedgerEmployee} allowAll includeInactive className="w-64" />
              <p className="text-xs text-zinc-500">O'zgarmas daftar: har bir hisoblash, tuzatish va bekor qilish alohida yozuv.</p>
            </div>
            {ledger.initialLoading ? (
              <TableSkeleton />
            ) : !ledger.data?.length ? (
              <EmptyState icon={<Receipt />} title="Yozuvlar yo'q" />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH>Vaqt</TH>
                    <TH>Ish sanasi</TH>
                    <TH>Xodim</TH>
                    <TH>Turi</TH>
                    <TH>Tavsif</TH>
                    <TH align="right">Summa</TH>
                  </tr>
                </THead>
                <TBody>
                  {ledger.data.map((r) => (
                    <TR key={r.id}>
                      <TD className="whitespace-nowrap text-xs text-zinc-500">{formatDateTime(r.created_at)}</TD>
                      <TD>{formatDateShort(r.work_date)}</TD>
                      <TD className="font-medium">{r.employee_name}</TD>
                      <TD>
                        <div className="flex gap-1">
                          <Badge tone={r.kind === 'task' ? 'orange' : r.kind === 'bonus' ? 'amber' : 'purple'}>{LEDGER_KIND_LABELS[r.kind]}</Badge>
                          {r.entry_type !== 'accrual' && <Badge tone={r.entry_type === 'reversal' ? 'red' : 'blue'}>{LEDGER_ENTRY_LABELS[r.entry_type]}</Badge>}
                        </div>
                      </TD>
                      <TD className="max-w-xs truncate">
                        {r.task_id ? <Link to={`/tasks/${r.task_id}`} className="hover:text-brand-600 hover:underline">{r.description}</Link> : r.description}
                      </TD>
                      <TD align="right"><Money value={r.amount} colored sign className="font-semibold" /></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </>
        )}
      </Card>

      <PaymentFormModal open={payOpen} defaultEmployeeId={payFor ?? undefined} onClose={() => setPayOpen(false)} onSaved={refresh} />

      <ConfirmDialog
        open={accrueOpen}
        onClose={() => setAccrueOpen(false)}
        tone="primary"
        title={`${formatMonth(monthDate)} uchun fiks oyliklarni hisoblash`}
        description="Fiks va aralash turdagi xodimlarga oylik summa (ishga kirgan kundan proporsional) oy oxirgi kuniga yoziladi. Qayta ishga tushirish xavfsiz — takroriy hisoblanmaydi, faqat farq tuzatiladi."
        confirmText="Hisoblash"
        onConfirm={async () => {
          try {
            const res = await earningsApi.accrueBaseSalaries(monthDate);
            setAccrued(res);
            toast.success('Fiks oyliklar hisoblandi', `${res.filter((r) => r.amount > 0).length} xodim, jami ${formatUZS(sum(res, (r) => r.amount))}`);
            refresh();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />
      {accrued && accrued.length > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl border border-zinc-200 bg-white p-4 shadow-pop dark:border-zinc-700 dark:bg-zinc-900">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold">Hisoblangan fiks oyliklar</p>
            <button className="text-xs text-zinc-500 hover:text-zinc-800" onClick={() => setAccrued(null)}>
              Yopish
            </button>
          </div>
          <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
            {accrued.map((r) => (
              <li key={r.employee_id} className="flex justify-between">
                <span>{r.full_name}</span>
                <Money value={r.amount} className="font-medium" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
