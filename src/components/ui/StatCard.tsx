import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPercent } from '@/lib/format';
import { Skeleton } from './Feedback';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  hint?: ReactNode;
  change?: number | null;
  accent?: 'brand' | 'green' | 'blue' | 'amber' | 'red' | 'violet' | 'zinc';
  loading?: boolean;
  onClick?: () => void;
  index?: number;
}

const ACCENTS = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400',
  green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  blue: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  red: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400',
  zinc: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300',
};

export function StatCard({ label, value, icon, hint, change, accent = 'brand', loading, onClick, index = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e: { key: string }) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      className={cn(
        'group flex w-full flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 text-left shadow-card transition sm:p-5',
        'dark:border-zinc-800 dark:bg-zinc-900',
        onClick && 'cursor-pointer hover:border-brand-200 hover:shadow-md dark:hover:border-brand-500/30',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-[13px] font-medium leading-tight text-zinc-500 dark:text-zinc-400">{label}</span>
        <span className={cn('flex size-9 items-center justify-center rounded-xl [&>svg]:size-[18px]', ACCENTS[accent])}>{icon}</span>
      </div>
      {loading ? (
        <Skeleton className="h-7 w-32" />
      ) : (
        <div className="tabular truncate text-base font-bold tracking-tight text-zinc-900 min-[420px]:text-lg sm:text-2xl dark:text-zinc-50">{value}</div>
      )}
      {(hint || change !== undefined) && (
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          {change !== undefined && change !== null && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
                change >= 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                  : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400',
              )}
            >
              {change >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
              {formatPercent(Math.abs(change))}
            </span>
          )}
          {hint && <span className="truncate">{hint}</span>}
        </div>
      )}
    </motion.div>
  );
}
