import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Camera, Trash2 } from 'lucide-react';
import { Avatar, Button, Input, Modal, MoneyInput, Select, Textarea } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { invalidateEmployees, useDepartments } from '@/hooks/useLookups';
import { EMPLOYEE_STATUS_LABELS, SALARY_TYPE_LABELS } from '@/lib/constants';
import { todayISO } from '@/lib/dates';
import { employeesApi, uploadAvatar, type EmployeeInput } from '@/services/api';
import type { EmployeeView } from '@/types';

const PHONE_RE = /^\+?[\d\s\-()]{9,20}$/;

const schema = z
  .object({
    full_name: z.string().trim().min(3, "Ism-familiya kamida 3 ta belgidan iborat bo'lsin"),
    position: z.string().trim().min(2, 'Lavozimni kiriting'),
    phone: z.string().trim().refine((v) => v === '' || PHONE_RE.test(v), "Telefon raqam noto'g'ri (masalan: +998 90 123 45 67)"),
    email: z.string().trim().refine((v) => v === '' || z.string().email().safeParse(v).success, "Email noto'g'ri"),
    department_id: z.string(),
    hired_at: z.string().min(1, 'Ishga kirgan sanani tanlang'),
    salary_type: z.enum(['task_based', 'fixed', 'mixed']),
    base_salary: z.number().int().min(0),
    status: z.enum(['active', 'on_leave', 'inactive']),
    notes: z.string().max(2000, 'Juda uzun'),
  })
  .refine((d) => d.salary_type === 'task_based' || d.base_salary > 0, {
    path: ['base_salary'],
    message: 'Fiks oylik summasini kiriting',
  });

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onClose: () => void;
  employee?: EmployeeView | null;
  onSaved: (id: string) => void;
}

export function EmployeeFormModal({ open, onClose, employee, onSaved }: Props) {
  const toast = useToast();
  const { data: departments } = useDepartments();
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const isEdit = Boolean(employee);

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      full_name: employee?.full_name ?? '',
      position: employee?.position ?? '',
      phone: employee?.phone ?? '',
      email: employee?.email ?? '',
      department_id: employee?.department_id ?? '',
      hired_at: employee?.hired_at ?? todayISO(),
      salary_type: employee?.salary_type ?? 'task_based',
      base_salary: employee?.base_salary ?? 0,
      status: employee?.status ?? 'active',
      notes: employee?.notes ?? '',
    });
    setPhotoFile(null);
    setPhotoPreview(null);
    setRemovePhoto(false);
  }, [open, employee, reset]);

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const salaryType = watch('salary_type');
  const name = watch('full_name');
  const currentPhoto = removePhoto ? null : photoPreview ?? employee?.photo_url ?? null;

  const onPickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Faqat rasm tanlang');
    if (file.size > 5 * 1024 * 1024) return toast.error('Rasm 5 MB dan katta');
    setPhotoFile(file);
    setRemovePhoto(false);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (v: FormValues) => {
    const input: EmployeeInput = {
      full_name: v.full_name,
      position: v.position,
      phone: v.phone || null,
      email: v.email || null,
      department_id: v.department_id || null,
      hired_at: v.hired_at,
      salary_type: v.salary_type,
      base_salary: v.salary_type === 'task_based' ? 0 : v.base_salary,
      status: v.status,
      notes: v.notes || null,
      photo_url: removePhoto ? null : employee?.photo_url ?? null,
    };
    try {
      const saved = isEdit && employee ? await employeesApi.update(employee.id, input) : await employeesApi.create(input);
      if (photoFile) {
        try {
          const url = await uploadAvatar('employees', saved.id, photoFile);
          await employeesApi.update(saved.id, { photo_url: url });
        } catch (e) {
          toast.error('Rasm yuklanmadi', e instanceof Error ? e.message : undefined);
        }
      }
      invalidateEmployees();
      toast.success(isEdit ? "Ma'lumotlar saqlandi" : "Xodim qo'shildi", saved.full_name);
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
      title={isEdit ? 'Xodimni tahrirlash' : "Yangi xodim qo'shish"}
      description={isEdit ? employee?.full_name : "Asosiy ma'lumotlar va ish haqi turini kiriting"}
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
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <div className="flex items-center gap-4">
          <Avatar src={currentPhoto} name={name || '?'} size="xl" />
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Profil rasmi</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" icon={<Camera className="size-4" />} onClick={() => fileRef.current?.click()}>
                {currentPhoto ? 'Almashtirish' : 'Rasm yuklash'}
              </Button>
              {currentPhoto && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 className="size-4" />}
                  onClick={() => {
                    setPhotoFile(null);
                    setPhotoPreview(null);
                    setRemovePhoto(true);
                  }}
                >
                  Olib tashlash
                </Button>
              )}
            </div>
            <p className="text-xs text-zinc-500">JPG, PNG yoki WEBP, 5 MB gacha. Rasm bo'lmasa bosh harflar ko'rsatiladi.</p>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => onPickPhoto(e.target.files?.[0])} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Ism-familiya" required placeholder="Aziz Karimov" error={errors.full_name?.message} {...register('full_name')} />
          <Input label="Lavozim" required placeholder="SMM mutaxassis" error={errors.position?.message} {...register('position')} />
          <Input label="Telefon" placeholder="+998 90 123 45 67" inputMode="tel" error={errors.phone?.message} {...register('phone')} />
          <Input label="Email" type="email" placeholder="aziz@kompaniya.uz" error={errors.email?.message} {...register('email')} hint="Login yaratilganda shu email ishlatiladi" />
          <Select label="Bo'lim" placeholder="Bo'limsiz" options={departments.map((d) => ({ value: d.id, label: d.name }))} {...register('department_id')} />
          <Input label="Ishga kirgan sana" type="date" required error={errors.hired_at?.message} {...register('hired_at')} />
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-800/30">
          <p className="mb-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">Ish haqi</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Hisoblash turi"
              required
              options={Object.entries(SALARY_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              {...register('salary_type')}
            />
            {salaryType !== 'task_based' && (
              <Controller
                control={control}
                name="base_salary"
                render={({ field }) => (
                  <MoneyInput
                    label="Fiks oylik (oyiga)"
                    required
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.base_salary?.message}
                  />
                )}
              />
            )}
          </div>
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            {salaryType === 'task_based'
              ? 'Daromad faqat tasdiqlangan vazifalar va bonuslardan avtomatik hisoblanadi.'
              : salaryType === 'fixed'
                ? 'Har oy fiks summa hisoblanadi (Oylik boshqaruvi → "Fiks oyliklarni hisoblash"). Bonuslar alohida qo\'shiladi.'
                : 'Fiks summa + tasdiqlangan vazifalar + bonuslar.'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Holat"
            options={Object.entries(EMPLOYEE_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
            {...register('status')}
          />
        </div>
        <Textarea label="Shaxsiy izoh" rows={3} placeholder="Ichki izoh: kelishuvlar, eslatmalar…" error={errors.notes?.message} {...register('notes')} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
