import { useState } from 'react';
import { KeyRound, Lock, LockOpen, Plus, ShieldCheck, UserCog } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, ConfirmDialog, Dropdown, EmptyState, ErrorState, Input, Modal, PageHeader, Select,
  Table, TableSkeleton, Tabs, TBody, TD, TH, THead, TR,
} from '@/components/ui';
import { CreateAccountModal, generatePassword } from '@/components/employees/CreateAccountModal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { ROLE_LABELS, ROLE_TONES } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { usersApi } from '@/services/api';
import type { AppRole, Profile } from '@/types';

export function AdminsPage() {
  const { profile: me } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'admins' | 'all'>('admins');
  const [createOpen, setCreateOpen] = useState(false);
  const [roleFor, setRoleFor] = useState<Profile | null>(null);
  const [newRole, setNewRole] = useState<AppRole>('admin');
  const [blockFor, setBlockFor] = useState<Profile | null>(null);
  const [pwFor, setPwFor] = useState<Profile | null>(null);
  const [newPw, setNewPw] = useState('');
  const [busy, setBusy] = useState(false);

  const list = useAsync(() => usersApi.list(), []);
  const all = list.data ?? [];
  const rows = tab === 'admins' ? all.filter((p) => p.role !== 'employee') : all;

  const changeRole = async () => {
    if (!roleFor) return;
    setBusy(true);
    try {
      await usersApi.setRole(roleFor.id, newRole);
      toast.success('Rol yangilandi', `${roleFor.full_name} → ${ROLE_LABELS[newRole]}`);
      setRoleFor(null);
      void list.refetch();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const resetPw = async () => {
    if (!pwFor) return;
    if (newPw.length < 8) return toast.error("Parol kamida 8 ta belgi bo'lsin");
    setBusy(true);
    try {
      await usersApi.resetPassword(pwFor.id, newPw);
      toast.success('Parol yangilandi', "Yangi parolni foydalanuvchiga xavfsiz yo'l bilan yuboring");
      setPwFor(null);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Adminlar va foydalanuvchilar"
        description="Tizimga kirish huquqlari. Faqat super admin rollarni o'zgartira oladi."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreateOpen(true)}>
            Foydalanuvchi qo'shish
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {(['super_admin', 'admin', 'employee'] as AppRole[]).map((r) => (
          <Card key={r} className="flex items-center gap-3 p-4">
            <span className={cn('flex size-10 items-center justify-center rounded-xl', r === 'employee' ? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800' : 'bg-brand-50 text-brand-600 dark:bg-brand-500/10')}>
              {r === 'employee' ? <UserCog className="size-5" /> : <ShieldCheck className="size-5" />}
            </span>
            <div>
              <p className="text-xs text-zinc-500">{ROLE_LABELS[r]}</p>
              <p className="text-lg font-bold">{all.filter((p) => p.role === r).length}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="px-4 pt-3">
          <Tabs
            value={tab}
            onChange={setTab}
            layoutId="admin-tabs"
            items={[
              { value: 'admins', label: 'Adminlar', count: all.filter((p) => p.role !== 'employee').length },
              { value: 'all', label: 'Barcha foydalanuvchilar', count: all.length },
            ]}
          />
        </div>
        {list.error && !list.data ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.initialLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState icon={<ShieldCheck />} title="Foydalanuvchilar yo'q" />
        ) : (
          <Table className="mt-2">
            <THead>
              <tr>
                <TH>Foydalanuvchi</TH>
                <TH>Rol</TH>
                <TH>Holat</TH>
                <TH>Oxirgi faollik</TH>
                <TH className="w-10" />
              </tr>
            </THead>
            <TBody>
              {rows.map((p) => {
                const self = p.id === me?.id;
                return (
                  <TR key={p.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar src={p.avatar_url} name={p.full_name} size="md" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {p.full_name} {self && <span className="text-xs font-normal text-zinc-400">(siz)</span>}
                          </p>
                          <p className="truncate text-xs text-zinc-500">{p.email}</p>
                        </div>
                      </div>
                    </TD>
                    <TD><Badge tone={ROLE_TONES[p.role]}>{ROLE_LABELS[p.role]}</Badge></TD>
                    <TD>{p.is_active ? <Badge tone="green" dot>Faol</Badge> : <Badge tone="red" dot>Bloklangan</Badge>}</TD>
                    <TD className="text-zinc-500">{p.last_seen_at ? formatRelative(p.last_seen_at) : 'Hali kirmagan'}</TD>
                    <TD>
                      <Dropdown
                        items={[
                          { label: "Rolni o'zgartirish", icon: <ShieldCheck />, hidden: self, onClick: () => { setNewRole(p.role === 'employee' ? 'admin' : p.role); setRoleFor(p); } },
                          { label: 'Parolni tiklash', icon: <KeyRound />, onClick: () => { setNewPw(generatePassword()); setPwFor(p); } },
                          { label: p.is_active ? 'Bloklash' : 'Blokdan chiqarish', icon: p.is_active ? <Lock /> : <LockOpen />, tone: p.is_active ? 'danger' : 'default', hidden: self, onClick: () => setBlockFor(p) },
                        ]}
                      />
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <CreateAccountModal open={createOpen} defaultRole="admin" onClose={() => setCreateOpen(false)} onCreated={() => void list.refetch()} />

      <Modal
        open={Boolean(roleFor)}
        onClose={() => setRoleFor(null)}
        busy={busy}
        size="sm"
        title="Rolni o'zgartirish"
        description={roleFor?.full_name}
        footer={
          <>
            <Button variant="outline" onClick={() => setRoleFor(null)} disabled={busy}>Bekor qilish</Button>
            <Button onClick={changeRole} loading={busy}>Saqlash</Button>
          </>
        }
      >
        <Select
          label="Yangi rol"
          value={newRole}
          onChange={(e) => setNewRole(e.target.value as AppRole)}
          options={(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
          hint="Admin — xodimlar va moliyani boshqaradi. Super admin — hammasi, shu jumladan rollar."
        />
      </Modal>

      <Modal
        open={Boolean(pwFor)}
        onClose={() => setPwFor(null)}
        busy={busy}
        size="sm"
        title="Parolni tiklash"
        description={pwFor?.email ?? undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setPwFor(null)} disabled={busy}>Bekor qilish</Button>
            <Button onClick={resetPw} loading={busy} icon={<KeyRound className="size-4" />}>Yangilash</Button>
          </>
        }
      >
        <Input label="Yangi parol" value={newPw} onChange={(e) => setNewPw(e.target.value)} className="font-mono" hint="Kamida 8 ta belgi" />
      </Modal>

      <ConfirmDialog
        open={Boolean(blockFor)}
        onClose={() => setBlockFor(null)}
        tone={blockFor?.is_active ? 'danger' : 'primary'}
        title={blockFor?.is_active ? 'Foydalanuvchini bloklaysizmi?' : 'Blokdan chiqarasizmi?'}
        description={blockFor?.is_active ? `${blockFor?.full_name} tizimga kira olmaydi. Barcha ma'lumotlari saqlanadi.` : `${blockFor?.full_name} yana tizimga kira oladi.`}
        confirmText={blockFor?.is_active ? 'Bloklash' : 'Blokdan chiqarish'}
        onConfirm={async () => {
          if (!blockFor) return;
          try {
            await usersApi.setActive(blockFor.id, !blockFor.is_active);
            toast.success('Holat yangilandi');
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
