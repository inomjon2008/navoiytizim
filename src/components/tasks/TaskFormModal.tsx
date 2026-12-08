import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Info } from 'lucide-react';
import { Button, Input, Modal, MoneyInput, Select, Textarea } from '@/components/ui';
import { EmployeePicker } from '@/components/shared/EmployeePicker';
import { useToast } from '@/contexts/ToastContext';
import { useCategories } from '@/hooks/useLookups';
import { formatUZS } from '@/lib/format';
import { todayISO } from '@/lib/dates';
import { tasksApi, type TaskInput } from '@/services/api';
import type { TaskView } from '@/types';

const schema = z.object({
  title: z.string().trim().min(2, 'Topshiriq nomini kiriting').max(200),
  description: z.string().max(4000),
  category_id: z.string(),
  employee_id: z.string().min(1, 'Xodimni tanlang'),
  quantity: z.number({ invalid_type_error: 'Sonni kiriting' }).int('Butun son').min(1, 'Kamida 1').max(100000),
  unit_price: z.number().int().min(0, 'Manfiy bo\'lmaydi').max(10_000_000_000),
  priority: z.enum(['low', 'medium', 'high']),
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']),
  deadline: z.string(),
  work_date: z.string(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onClose: () => void;
  task?: TaskView | null;
  defaultEmployeeId?: string;
  onSaved: (id: string) => void;
}

export function TaskFormModal({ open, onClose, task, defaultEmployeeId, onSaved }: Props) {
  const toast = useToast();
  const { data: categories } = useCategories();
  const isEdit = Boolean(task);
  const approved = Boolean(task?.is_approved);

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      title: task?.title ?? '',
      description: task?.description ?? '',
      category_id: task?.category_id ?? '',
      employee_id: task?.employee_id ?? defaultEmployeeId ?? '',
      quantity: task?.quantity ?? 1,
      unit_price: task?.unit_price ?? 0,
      priority: task?.priority ?? 'medium',
      status: task?.status ?? 'pending',
      deadline: task?.deadline ?? '',
      work_date: task?.work_date ?? '',
    });
  }, [open, task, defaultEmployeeId, reset]);

  const quantity = watch('quantity');
  const unitPrice = watch('unit_price');
  const status = watch('status');
  const total = (Number(quantity) || 0) * (Number(unitPrice) || 0);

  const onCategoryChange = (id: string) => {
    setValue('category_id', id);
    const cat = categories.find((c) => c.id === id);
    if (!cat) return;
    if (!getValues('unit_price')) setValue('unit_price', cat.default_price, { shouldValidate: true });
    if (!getValues('title').trim()) setValue('title', cat.name, { shouldValidate: true });
  };

  const onSubmit = async (v: FormValues) => {
    const input: TaskInput & { work_date?: string | null } = {
      title: v.title,
      description: v.description || null,
      category_id: v.category_id || null,
      employee_id: v.employee_id || null,
      quantity: v.quantity,
      unit_price: v.unit_price,
      priority: v.priority,
      status: v.status,
      deadline: v.deadline || null,
    };
    if (approved && v.work_date) input.work_date = v.work_date;
    try {
      const saved = isEdit && task ? await tasksApi.update(task.id, input) : await tasksApi.create(input);
      toast.success(isEdit ? 'Topshiriq saqlandi' : 'Haftalik topshiriq yaratildi', approved ? 'Daromad qayta hisoblandi' : undefined);
      onSaved(saved.id);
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
      size="lg"
      title={isEdit ? 'Topshiriqni tahrirlash' : 'Haftalik topshiriq'}
      description={isEdit ? task?.title : 'Haftalik ishni xodimga biriktiring va haqini belgilang'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Bekor qilish
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {isEdit ? 'Saqlash' : 'Yaratish'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {approved && (
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p>
              Bu vazifa tasdiqlangan va daromadga qo'shilgan. Summa, xodim yoki sana o'zgarsa — farq daftarga
              <b> tuzatish yozuvi</b> sifatida avtomatik qo'shiladi. Holatni o'zgartirsangiz, tasdiq bekor qilinadi.
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Ish turi"
            placeholder="Turni tanlang"
            options={categories.filter((c) => c.is_active || c.id === task?.category_id).map((c) => ({ value: c.id, label: c.name }))}
            value={watch('category_id')}
            onChange={(e) => onCategoryChange(e.target.value)}
            hint="Masalan: video montaj yoki Instagram oblojka"
          />
          <Input label="Topshiriq nomi" required placeholder="Masalan: 1-hafta — 3 ta video montaj" error={errors.title?.message} {...register('title')} />
        </div>

        <Controller
          control={control}
          name="employee_id"
          render={({ field }) => (
            <EmployeePicker label="Mas'ul xodim" required value={field.value} onChange={field.onChange} error={errors.employee_id?.message} />
          )}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Haftalik ishlar soni"
            type="number"
            min={1}
            required
            error={errors.quantity?.message}
            hint="Masalan: 3 ta video yoki 2 ta oblojka"
            {...register('quantity', { valueAsNumber: true })}
          />
          <Controller
            control={control}
            name="unit_price"
            render={({ field }) => (
              <MoneyInput label="Bitta ish uchun haq" required value={field.value} onChange={field.onChange} onBlur={field.onBlur} error={errors.unit_price?.message} />
            )}
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300">Jami summa</span>
            <div className="tabular flex h-10 items-center rounded-xl bg-brand-50 px-3.5 text-sm font-bold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
              {formatUZS(total)}
            </div>
          </div>
        </div>

        <div>
          <Input label="Topshirish muddati" type="date" {...register('deadline')} />
        </div>

        {approved && status === 'completed' && (
          <Input
            label="Ish sanasi (daromad shu kunga yoziladi)"
            type="date"
            max={todayISO()}
            {...register('work_date')}
            containerClassName="sm:max-w-xs"
          />
        )}

        <Textarea label="Qisqa izoh" rows={2} placeholder="Kerakli havola yoki qisqa talab" {...register('description')} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
