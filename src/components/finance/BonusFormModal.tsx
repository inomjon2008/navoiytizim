import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Input, Modal, MoneyInput, Select, Textarea } from '@/components/ui';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { useToast } from '@/contexts/ToastContext';
import { BONUS_TYPE_LABELS } from '@/lib/constants';
import { formatUZS } from '@/lib/format';
import { todayISO } from '@/lib/dates';
import { bonusesApi } from '@/services/api';
import type { BonusView } from '@/types';

const QUICK = [50_000, 100_000, 200_000, 500_000];

const schema = z.object({
  employee_id: z.string().min(1, 'Xodimni tanlang'),
  type: z.enum(['performance', 'extra_work', 'reward', 'other']),
  amount: z.number().int().min(1, 'Summani kiriting').max(10_000_000_000, 'Juda katta summa'),
  reason: z.string().trim().min(2, 'Sababini kiriting').max(200),
  description: z.string().max(2000),
  bonus_date: z.string().min(1, 'Sanani tanlang'),
});
type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onClose: () => void;
  bonus?: BonusView | null;
  defaultEmployeeId?: string;
  onSaved: () => void;
}

export function BonusFormModal({ open, onClose, bonus, defaultEmployeeId, onSaved }: Props) {
  const toast = useToast();
  const today = todayISO();
  const isEdit = Boolean(bonus);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      employee_id: bonus?.employee_id ?? defaultEmployeeId ?? '',
      type: bonus?.type ?? 'performance',
      amount: bonus?.amount ?? 0,
      reason: bonus?.reason ?? '',
      description: bonus?.description ?? '',
      bonus_date: bonus?.bonus_date ?? today,
    });
  }, [open, bonus, defaultEmployeeId, reset, today]);

  const onSubmit = async (v: FormValues) => {
    if (v.bonus_date > today) {
      toast.error("Sana kelajakda bo'lishi mumkin emas");
      return;
    }
    const input = { ...v, description: v.description || null };
    try {
      if (isEdit && bonus) await bonusesApi.update(bonus.id, input);
      else await bonusesApi.create(input);
      toast.success(isEdit ? 'Bonus yangilandi' : "Bonus qo'shildi", `${formatUZS(v.amount)} — daromadga darhol qo'shildi`);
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
      title={isEdit ? 'Bonusni tahrirlash' : "Bonus yoki qo'shimcha to'lov"}
      description="Summa xodimning tanlangan kungi daromadiga darhol qo'shiladi"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Bekor qilish
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {isEdit ? 'Saqlash' : "Qo'shish"}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Controller
          control={control}
          name="employee_id"
          render={({ field }) => <EmployeePicker label="Xodim" required value={field.value} onChange={field.onChange} error={errors.employee_id?.message} />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Turi" required options={Object.entries(BONUS_TYPE_LABELS).map(([value, label]) => ({ value, label }))} {...register('type')} />
          <Input label="Sana" type="date" required max={today} error={errors.bonus_date?.message} {...register('bonus_date')} />
        </div>
        <Controller
          control={control}
          name="amount"
          render={({ field }) => (
            <div className="space-y-2">
              <MoneyInput label="Summa" required value={field.value} onChange={field.onChange} onBlur={field.onBlur} error={errors.amount?.message} />
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setValue('amount', q, { shouldValidate: true })}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-brand-300 hover:text-brand-600 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    {formatUZS(q)}
                  </button>
                ))}
              </div>
            </div>
          )}
        />
        <Input label="Sabab" required placeholder="Masalan: oylik reja bajarildi" error={errors.reason?.message} {...register('reason')} />
        <Textarea label="Tavsif" rows={2} placeholder="Qo'shimcha izoh (ixtiyoriy)" {...register('description')} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
