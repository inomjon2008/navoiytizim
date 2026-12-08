import { useEffect, useRef, useState } from 'react';
import { Camera, Check, KeyRound, Laptop, Moon, Palette, Plus, Save, Sun, Tags, Trash2, UserRound } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Input, Modal, MoneyInput, Segmented, Switch,
  Table, TBody, TD, TH, THead, TR,
} from '@/components/ui';
import { Money } from '@/components/shared/Money';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { invalidateCategories, useCategories } from '@/hooks/useLookups';
import { COLOR_SWATCHES, ROLE_LABELS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { categoriesApi, profileApi, uploadAvatar } from '@/services/api';
import type { TaskCategory } from '@/types';

export function SettingsPage() {
  const { isAdmin } = useAuth();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Sozlamalar</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Profil, parol va ish turlari</p>
      </div>
      <ProfileSection />
      <PasswordSection />
      <AppearanceSection />
      {isAdmin && <CategoriesSection />}
    </div>
  );
}

function ProfileSection() {
  const { profile, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [avatar, setAvatar] = useState(profile?.avatar_url ?? '');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setAvatar(profile?.avatar_url ?? '');
  }, [profile]);

  const upload = async (file?: File) => {
    if (!file || !profile) return;
    setUploading(true);
    try {
      const url = await uploadAvatar('users', profile.id, file);
      setAvatar(url);
      toast.info('Rasm yuklandi', 'Saqlash tugmasini bosing');
    } catch (e) {
      toast.error(e);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (name.trim().length < 3) return toast.error('Ism kamida 3 ta belgi');
    setBusy(true);
    try {
      await profileApi.updateMine({ full_name: name.trim(), phone: phone.trim() || null, avatar_url: avatar || null });
      await refreshProfile();
      toast.success('Profil saqlandi');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader icon={<UserRound />} title="Profil" description="Ismingiz va rasmingiz boshqa foydalanuvchilarga ko'rinadi" />
      <div className="space-y-5 p-5">
        <div className="flex items-center gap-4">
          <Avatar src={avatar || null} name={name} size="xl" />
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" loading={uploading} icon={<Camera className="size-4" />} onClick={() => fileRef.current?.click()}>
                Rasm yuklash
              </Button>
              {avatar && (
                <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setAvatar('')}>
                  Olib tashlash
                </Button>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              {profile?.email} · <Badge tone="orange">{profile ? ROLE_LABELS[profile.role] : ''}</Badge>
            </p>
            <input ref={fileRef} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => void upload(e.target.files?.[0])} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="To'liq ism" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Telefon" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" />
        </div>
        <div className="flex justify-end">
          <Button onClick={save} loading={busy} icon={<Save className="size-4" />}>
            Saqlash
          </Button>
        </div>
      </div>
    </Card>
  );
}

function PasswordSection() {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = pw2.length > 0 && pw !== pw2;

  const save = async () => {
    if (pw.length < 8) return toast.error("Parol kamida 8 ta belgidan iborat bo'lsin");
    if (pw !== pw2) return toast.error('Parollar mos emas');
    setBusy(true);
    try {
      await profileApi.changePassword(pw);
      setPw('');
      setPw2('');
      toast.success("Parol o'zgartirildi");
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader icon={<KeyRound />} title="Xavfsizlik" description="Parolni muntazam yangilab turing" />
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Input label="Yangi parol" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="Kamida 8 ta belgi" />
        <Input label="Parolni takrorlang" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={mismatch ? 'Parollar mos emas' : undefined} />
        <div className="flex justify-end sm:col-span-2">
          <Button variant="dark" onClick={save} loading={busy} disabled={!pw || mismatch}>
            Parolni yangilash
          </Button>
        </div>
      </div>
    </Card>
  );
}

function AppearanceSection() {
  const { mode, setMode } = useTheme();
  return (
    <Card>
      <CardHeader
        icon={<Palette />}
        title="Ko'rinish"
        description="Yorug', qorong'i yoki tizim mavzusi"
        action={
          <Segmented
            value={mode}
            onChange={setMode}
            items={[
              { value: 'light', label: "Yorug'", icon: <Sun /> },
              { value: 'dark', label: "Qorong'i", icon: <Moon /> },
              { value: 'system', label: 'Tizim', icon: <Laptop /> },
            ]}
          />
        }
        className="pb-5"
      />
    </Card>
  );
}

function CategoriesSection() {
  const toast = useToast();
  const { data: categories, loading } = useCategories();
  const [editing, setEditing] = useState<TaskCategory | null>(null);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<TaskCategory | null>(null);

  return (
    <Card>
      <CardHeader
        icon={<Tags />}
        title="Ish turlari va haqi"
        description="Video montaj, reels, oblojka kabi ishlar uchun birlik haqini belgilang"
        action={
          <Button
            size="sm"
            icon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            Ish turi qo'shish
          </Button>
        }
      />
      <div className="pt-4">
        {!loading && categories.length === 0 ? (
          <EmptyState icon={<Tags />} title="Ish turlari qo‘shilmagan" description="Masalan: Video montaj, Instagram reels yoki oblojka." />
        ) : (
          <Table>
            <THead>
              <tr>
        <TH>Ish turi</TH>
        <TH align="right">Bitta ish haqi</TH>
                <TH>Holat</TH>
                <TH className="w-24" />
              </tr>
            </THead>
            <TBody>
              {categories.map((c) => (
                <TR key={c.id} onClick={() => { setEditing(c); setOpen(true); }}>
                  <TD>
                    <span className="inline-flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                      {c.name}
                    </span>
                  </TD>
                  <TD align="right"><Money value={c.default_price} className="font-semibold" /></TD>
                  <TD>{c.is_active ? <Badge tone="green" dot>Faol</Badge> : <Badge dot>Faol emas</Badge>}</TD>
                  <TD align="right" onClick={(e) => e.stopPropagation()}>
                    <Button size="icon-sm" variant="ghost" onClick={() => setToDelete(c)} aria-label="O'chirish">
                      <Trash2 className="size-4 text-red-500" />
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </div>
      <CategoryModal
        open={open}
        category={editing}
        onClose={() => setOpen(false)}
        onSaved={invalidateCategories}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Vazifa turini o'chirasizmi?"
        description="Bu turdagi mavjud vazifalar 'Turkumsiz' bo'lib qoladi, summalari o'zgarmaydi."
        confirmText="O'chirish"
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await categoriesApi.remove(toDelete.id);
            invalidateCategories();
            toast.success("O'chirildi");
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />
    </Card>
  );
}

function CategoryModal({ open, category, onClose, onSaved }: { open: boolean; category: TaskCategory | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [price, setPrice] = useState(0);
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setPrice(category?.default_price ?? 0);
    setColor(category?.color ?? COLOR_SWATCHES[0]);
    setActive(category?.is_active ?? true);
  }, [open, category]);

  const save = async () => {
    if (name.trim().length < 2) return toast.error('Nomini kiriting');
    setBusy(true);
    try {
      const input = { name: name.trim(), default_price: price, color, is_active: active };
      if (category) await categoriesApi.update(category.id, input);
      else await categoriesApi.create(input);
      toast.success('Saqlandi', "Yangi narx faqat yangi vazifalarga qo'llanadi");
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
      title={category ? 'Ish turini tahrirlash' : 'Yangi ish turi'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Bekor qilish</Button>
          <Button onClick={save} loading={busy}>Saqlash</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Ish turi nomi" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Video montaj" autoFocus />
        <MoneyInput label="Bitta ish haqi" value={price} onChange={setPrice} />
        <div className="flex flex-wrap gap-2">
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={cn('flex size-7 items-center justify-center rounded-full transition hover:scale-110')}
              style={{ backgroundColor: c }}
              aria-label={c}
            >
              {color === c && <Check className="size-3.5 text-white" />}
            </button>
          ))}
        </div>
        <Switch checked={active} onChange={setActive} label="Faol" description="Faol bo'lmagan tur yangi vazifalarda tanlanmaydi" />
      </div>
    </Modal>
  );
}

