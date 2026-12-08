import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck } from 'lucide-react';
import { Button, Input, Modal, MoneyInput, Select, Skeleton, Textarea } from '@/components/ui';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { PAYMENT_METHOD_LABELS } from '@/lib/constants';
import { formatMonth, formatUZS } from '@/lib/format';
import { monthKey, todayISO } from '@/lib/dates';
import { cn, uuid } from '@/lib/utils';
import { employeesApi, paymentsApi } from '@/services/api';

const schema = z.object({
  employee_id: z.string().min(1, 'Xodimni tanlang'),
  amount: z.number().int().min(1, 'Summani kiriting'),
  payment_date: z.string().min(1, 'Sanani tanlang'),
  method: z.enum(['cash', 'card', 'transfer', 'other']),
  period_month: z.string(),
  note: z.string().max(500),
});
type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onClose: () => void;
  defaultEmployeeId?: string;
  onSaved: () => void;
}

export function PaymentFormModal({ open, onClose, defaultEmployeeId, onSaved }: Props) {
  const toast = useToast();
  const { settings } = useAuth();
  const today = todayISO();
  // Har bir forma ochilishi uchun yagona kalit: ikki marta bosish takroriy to'lov yaratmaydi
  const [idempotencyKey, setIdempotencyKey] = useState(uuid);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setIdempotencyKey(uuid());
    reset({
      employee_id: defaultEmployeeId ?? '',
      amount: 0,
      payment_date: today,
      method: 'cash',
      period_month: monthKey(today),
      note: '',
    });
  }, [open, defaultEmployeeId, reset, today]);

  const employeeId = watch('employee_id');
  const amount = watch('amount');
  const balance = useAsync(() => (employeeId ? employeesApi.get(employeeId) : Promise.resolve(null)), [employeeId, open], {
    enabled: open,
  });
  const emp = balance.data;
  const remaining = emp?.remaining ?? 0;
  const over = Boolean(emp) && amount > remaining && !settings?.allow_overpayment;

  const after = useMemo(() => remaining - (amount || 0), [remaining, amount]);

  const onSubmit = async (v: FormValues) => {
    if (v.payment_date > today) return setError('payment_date', { message: "Sana kelajakda bo'lmaydi" });
    if (over) return setError('amount', { message: `Qoldiqdan oshmasin: ${formatUZS(Math.max(remaining, 0))}` });
    try {
      await paymentsApi.record({
        employee_id: v.employee_id,
        amount: v.amount,
        payment_date: v.payment_date,
        method: v.method,
        period_month: v.period_month ? `${v.period_month}-01` : null,
        note: v.note || null,
        idempotency_key: idempotencyKey,
      });
      toast.success("To'lov yozildi", `${emp?.full_name ?? ''}: ${formatUZS(v.amount)}`);
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={isSubmitting}
      title="Oylik to'lash"
      description="To'liq yoki qisman to'lov. To'lov qoldiqni kamaytiradi, ishlab topilgan summani emas."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Bekor qilish
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting} disabled={over}>
            To'lovni yozish
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Controller
          control={control}
          name="employee_id"
          render={({ field }) => (
            <EmployeePicker label="Xodim" required includeInactive value={field.value} onChange={field.onChange} error={errors.employee_id?.message} />
          )}
        />

        {employeeId && (
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-800/40">
            {[
              { l: 'Jami ishlagan', v: emp?.total_earned },
              { l: "To'langan", v: emp?.total_paid },
              { l: 'Qoldiq', v: emp?.remaining, strong: true },
            ].map((x) => (
              <div key={x.l} className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{x.l}</p>
                {balance.loading && !emp ? (
                  <Skeleton className="mt-1 h-5 w-20" />
                ) : (
                  <p className={cn('tabular truncate text-sm font-semibold', x.strong ? 'text-brand-600 dark:text-brand-400' : 'text-zinc-800 dark:text-zinc-200')}>
                    {formatUZS(x.v ?? 0)}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <Controller
          control={control}
          name="amount"
          render={({ field }) => (
            <div className="space-y-2">
              <MoneyInput
                label="To'lov summasi"
                required
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.amount?.message ?? (over ? `Qoldiqdan ko'p: maksimum ${formatUZS(Math.max(remaining, 0))}` : undefined)}
              />
              {remaining > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <QuickBtn onClick={() => setValue('amount', remaining, { shouldValidate: true })}>To'liq — {formatUZS(remaining)}</QuickBtn>
                  <QuickBtn onClick={() => setValue('amount', Math.round(remaining / 2), { shouldValidate: true })}>50%</QuickBtn>
                </div>
              )}
              {emp && amount > 0 && !over && (
                <p className="text-xs text-zinc-500">
                  To'lovdan keyin qoldiq: <b className="tabular text-zinc-800 dark:text-zinc-200">{formatUZS(after)}</b>
                </p>
              )}
            </div>
          )}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Sana" type="date" required max={today} error={errors.payment_date?.message} {...register('payment_date')} />
          <Select label="Usul" options={Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))} {...register('method')} />
          <Input label="Qaysi oy uchun" type="month" max={monthKey(today)} hint={watch('period_month') ? formatMonth(watch('period_month')) : undefined} {...register('period_month')} />
        </div>
        <Textarea label="Izoh" rows={2} placeholder="Masalan: noyabr avansi" {...register('note')} />
        <p className="flex items-center gap-1.5 text-xs text-zinc-500">
          <ShieldCheck className="size-3.5 text-emerald-500" />
          Takroriy to'lovdan himoya yoqilgan — tugmani ikki marta bossangiz ham bitta to'lov yoziladi.
        </p>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function QuickBtn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-brand-300 hover:text-brand-600 dark:border-zinc-700 dark:text-zinc-300"
    >
      {children}
    </button>
  );
}
