import { cn } from '@/lib/utils';
import { formatUZS } from '@/lib/format';

interface MoneyProps {
  value: number | null | undefined;
  className?: string;
  /** musbat -> yashil, manfiy -> qizil */
  colored?: boolean;
  sign?: boolean;
  muted0?: boolean;
}

export function Money({ value, className, colored, sign, muted0 }: MoneyProps) {
  const n = Number(value ?? 0);
  return (
    <span
      className={cn(
        'tabular whitespace-nowrap',
        colored && n > 0 && 'text-emerald-600 dark:text-emerald-400',
        colored && n < 0 && 'text-red-600 dark:text-red-400',
        muted0 && n === 0 && 'text-zinc-400 dark:text-zinc-500',
        className,
      )}
    >
      {formatUZS(n, { sign })}
    </span>
  );
}
