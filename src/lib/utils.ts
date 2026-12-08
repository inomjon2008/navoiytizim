import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const second = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : parts[0][1] ?? '';
  return (first + second).toUpperCase();
}

const AVATAR_PALETTE = [
  ['#FFE4D5', '#BF3300'],
  ['#DBEAFE', '#1D4ED8'],
  ['#DCFCE7', '#15803D'],
  ['#F3E8FF', '#7E22CE'],
  ['#FEF3C7', '#B45309'],
  ['#CFFAFE', '#0E7490'],
  ['#FCE7F3', '#BE185D'],
  ['#E0E7FF', '#4338CA'],
];

export function avatarColors(seed: string | null | undefined): { bg: string; fg: string } {
  const s = seed ?? '';
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const [bg, fg] = AVATAR_PALETTE[h % AVATAR_PALETTE.length];
  return { bg, fg };
}

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Supabase / tarmoq xatolarini o'zbekcha tushunarli xabarga aylantirish */
export function getErrorMessage(error: unknown): string {
  if (!error) return "Noma'lum xatolik";
  const e = error as { message?: string; code?: string; details?: string; context?: unknown };
  const msg = String(e.message ?? error);
  const code = e.code ?? '';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return "Server bilan aloqa yo'q. Internetni tekshiring.";
  if (/Invalid login credentials/i.test(msg)) return "Email yoki parol noto'g'ri";
  if (/Email not confirmed/i.test(msg)) return 'Email tasdiqlanmagan';
  if (/JWT expired|invalid JWT/i.test(msg)) return 'Sessiya muddati tugadi. Qayta kiring.';
  if (code === '42501' && /permission denied|row-level security/i.test(msg)) return "Bu amal uchun ruxsat yo'q";
  if (/row-level security/i.test(msg)) return "Bu amal uchun ruxsat yo'q";
  if (/permission denied/i.test(msg)) return "Bu amal uchun ruxsat yo'q";
  if (/violates foreign key/i.test(msg)) return "Bog'liq yozuvlar mavjud — avval ularni o'zgartiring yoki holatni faolsizlantiring";
  if (code === '23505' && /duplicate key/i.test(msg)) {
    if (/email/i.test(msg)) return 'Bu email bilan xodim allaqachon mavjud';
    if (/name/i.test(msg)) return 'Bu nom allaqachon mavjud';
    return 'Bunday yozuv allaqachon mavjud';
  }
  if (code === '23514' && /check constraint/i.test(msg)) return "Kiritilgan qiymat noto'g'ri";
  if (/Edge Function|FunctionsFetchError|FunctionsRelayError/i.test(msg))
    return "admin-users funksiyasi ishlamadi. U o'rnatilganini tekshiring (README).";
  return msg;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function sum<T>(rows: T[], pick: (r: T) => number): number {
  return rows.reduce((acc, r) => acc + (Number(pick(r)) || 0), 0);
}

export function percentChange(current: number, previous: number): number | null {
  if (!previous) return current ? null : 0;
  return ((current - previous) / Math.abs(previous)) * 100;
}
