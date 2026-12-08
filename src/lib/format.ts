import { parseISODate } from './dates';

export const MONTHS_UZ = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr',
];
export const MONTHS_UZ_SHORT = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
export const WEEKDAYS_UZ = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
export const WEEKDAYS_UZ_SHORT = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

const NBSP = ' ';

/** 1250000 -> "1 250 000" */
export function formatNumber(value: number | null | undefined): string {
  const n = Math.round(Number(value ?? 0));
  const sign = n < 0 ? '−' : '';
  return sign + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** 1250000 -> "1 250 000 so'm" */
export function formatUZS(value: number | null | undefined, opts: { sign?: boolean } = {}): string {
  const n = Math.round(Number(value ?? 0));
  const prefix = opts.sign && n > 0 ? '+' : '';
  return `${prefix}${formatNumber(n)}${NBSP}so'm`;
}

/** Grafik o'qlari uchun: 1 250 000 -> "1,3 mln" */
export function formatCompact(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  const fmt = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',');
  if (abs >= 1_000_000_000) return `${sign}${fmt(abs / 1_000_000_000)} mlrd`;
  if (abs >= 1_000_000) return `${sign}${fmt(abs / 1_000_000)} mln`;
  if (abs >= 1_000) return `${sign}${fmt(abs / 1_000)} ming`;
  return `${sign}${Math.round(abs)}`;
}

/** "24-noyabr, 2026" */
export function formatDate(iso: string | null | undefined, opts: { year?: boolean } = {}): string {
  if (!iso) return '—';
  const d = parseISODate(iso);
  const base = `${d.getDate()}-${MONTHS_UZ[d.getMonth()].toLowerCase()}`;
  return opts.year === false ? base : `${base}, ${d.getFullYear()}`;
}

/** "24.11.2026" */
export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = parseISODate(iso);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** "Noyabr 2026" */
export function formatMonth(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = parseISODate(iso.length === 7 ? `${iso}-01` : iso);
  return `${MONTHS_UZ[d.getMonth()]} ${d.getFullYear()}`;
}

/** "24.11.2026, 14:05" */
export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatWeekday(iso: string, short = false): string {
  const d = parseISODate(iso);
  return (short ? WEEKDAYS_UZ_SHORT : WEEKDAYS_UZ)[d.getDay()];
}

/** "5 daqiqa oldin" */
export function formatRelative(ts: string | null | undefined): string {
  if (!ts) return '—';
  const diff = (Date.now() - new Date(ts).getTime()) / 1000;
  if (diff < 45) return 'hozirgina';
  if (diff < 3600) return `${Math.max(1, Math.round(diff / 60))} daqiqa oldin`;
  if (diff < 86400) return `${Math.round(diff / 3600)} soat oldin`;
  if (diff < 172800) return 'kecha';
  if (diff < 604800) return `${Math.round(diff / 86400)} kun oldin`;
  return formatDateTime(ts);
}

export function formatPercent(value: number, digits = 0): string {
  return `${value.toFixed(digits).replace('.', ',')}%`;
}

/** Davr yorlig'i (grafiklar uchun) */
export function formatPeriodLabel(iso: string, granularity: 'day' | 'week' | 'month'): string {
  const d = parseISODate(iso);
  if (granularity === 'month') return `${MONTHS_UZ_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
  return `${d.getDate()} ${MONTHS_UZ_SHORT[d.getMonth()]}`;
}

export function pluralTasks(n: number): string {
  return `${formatNumber(n)} ta vazifa`;
}
