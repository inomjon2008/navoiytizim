import { useEffect, useState } from 'react';
import { Copy, KeyRound, RefreshCw } from 'lucide-react';
import { Button, Input, Modal, Select } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useAuth } from '@/contexts/AuthContext';
import { usersApi } from '@/services/api';
import { ROLE_LABELS } from '@/lib/constants';
import type { AppRole } from '@/types';

export function generatePassword(len = 12) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  /** Xodim kartasiga bog'lash uchun */
  employee?: { id: string; full_name: string; email: string | null } | null;
  defaultRole?: AppRole;
}

export function CreateAccountModal({ open, onClose, onCreated, employee, defaultRole = 'employee' }: Props) {
  const toast = useToast();
  const { isSuperAdmin } = useAuth();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AppRole>(defaultRole);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEmail(employee?.email ?? '');
    setFullName(employee?.full_name ?? '');
    setPassword(generatePassword());
    setRole(defaultRole);
    setError(null);
  }, [open, employee, defaultRole]);

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Email noto'g'ri");
    if (fullName.trim().length < 3) return setError('Ismni kiriting');
    if (password.length < 8) return setError("Parol kamida 8 ta belgidan iborat bo'lsin");
    setBusy(true);
    try {
      await usersApi.create({ email: email.trim().toLowerCase(), password, full_name: fullName.trim(), role, employee_id: employee?.id ?? null });
      toast.success('Hisob yaratildi', `${email} — parolni xodimga xavfsiz yo'l bilan yuboring`);
      onCreated();
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const roleOptions = (Object.keys(ROLE_LABELS) as AppRole[])
    .filter((r) => (employee ? r === 'employee' || isSuperAdmin : isSuperAdmin || r === 'employee'))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      title={employee ? 'Tizimga kirish hisobi' : 'Yangi foydalanuvchi'}
      description={employee ? `${employee.full_name} o'z daromadini ko'rishi uchun login yarating` : 'Admin yoki xodim hisobi'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Bekor qilish
          </Button>
          <Button onClick={submit} loading={busy} icon={<KeyRound className="size-4" />}>
            Hisob yaratish
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!employee && <Input label="To'liq ism" required value={fullName} onChange={(e) => setFullName(e.target.value)} />}
        <Input label="Email (login)" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <div className="flex items-end gap-2">
          <Input
            label="Vaqtinchalik parol"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            containerClassName="flex-1"
            className="font-mono"
            hint="Xodim kirgandan so'ng Sozlamalarda parolni o'zgartiradi"
          />
          <Button variant="outline" size="icon" className="mb-6" onClick={() => setPassword(generatePassword())} aria-label="Yangi parol">
            <RefreshCw className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="mb-6"
            aria-label="Nusxalash"
            onClick={() => {
              void navigator.clipboard?.writeText(`${email}\n${password}`);
              toast.info('Login va parol nusxalandi');
            }}
          >
            <Copy className="size-4" />
          </Button>
        </div>
        {roleOptions.length > 1 && <Select label="Rol" value={role} onChange={(e) => setRole(e.target.value as AppRole)} options={roleOptions} />}
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
      </div>
    </Modal>
  );
}
