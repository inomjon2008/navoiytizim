// Sana yordamchilari. Sanalar 'YYYY-MM-DD' satr ko'rinishida (vaqt zonasiz) saqlanadi.
import type { DateRange } from '@/types';

export const COMPANY_TZ = 'Asia/Tashkent';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' -> mahalliy Date (soat 12:00, DST xavfsiz) */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}

/** Kompaniya vaqt zonasidagi bugungi sana */
export function todayISO(tz: string = COMPANY_TZ): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return toISODate(new Date());
  }
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function addMonths(iso: string, months: number): string {
  const d = parseISODate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISODate(d);
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: string): string {
  const d = parseISODate(startOfMonth(iso));
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}

/** Dushanba — hafta boshi */
export function startOfWeek(iso: string): string {
  const d = parseISODate(iso);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return toISODate(d);
}

export function startOfYear(iso: string): string {
  return `${iso.slice(0, 4)}-01-01`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((parseISODate(toIso).getTime() - parseISODate(fromIso).getTime()) / 86400000);
}

/** 'YYYY-MM' <-> 'YYYY-MM-01' */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}
export function monthKeyToDate(key: string): string {
  return `${key}-01`;
}

export function eachDay(range: DateRange): string[] {
  const out: string[] = [];
  let cur = range.from;
  let guard = 0;
  while (cur <= range.to && guard++ < 1200) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export type RangePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_7'
  | 'this_month'
  | 'last_month'
  | 'last_30'
  | 'last_90'
  | 'this_year'
  | 'custom';

export const RANGE_PRESET_LABELS: Record<RangePreset, string> = {
  today: 'Bugun',
  yesterday: 'Kecha',
  this_week: 'Shu hafta',
  last_7: 'Oxirgi 7 kun',
  this_month: 'Shu oy',
  last_month: "O'tgan oy",
  last_30: 'Oxirgi 30 kun',
  last_90: 'Oxirgi 90 kun',
  this_year: 'Shu yil',
  custom: 'Boshqa oraliq',
};

export function presetRange(preset: RangePreset, today: string = todayISO()): DateRange {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case 'this_week':
      return { from: startOfWeek(today), to: today };
    case 'last_7':
      return { from: addDays(today, -6), to: today };
    case 'last_month': {
      const prev = addMonths(startOfMonth(today), -1);
      return { from: prev, to: endOfMonth(prev) };
    }
    case 'last_30':
      return { from: addDays(today, -29), to: today };
    case 'last_90':
      return { from: addDays(today, -89), to: today };
    case 'this_year':
      return { from: startOfYear(today), to: today };
    case 'this_month':
    case 'custom':
    default:
      return { from: startOfMonth(today), to: today };
  }
}
