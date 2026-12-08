import { Ban, Banknote, CircleCheck, ClipboardList, Gift, RotateCcw, Settings2, UserPlus, UserRound } from 'lucide-react';
import type { ActivityLog } from '@/types';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EmptyState, Skeleton } from '@/components/ui';

function iconFor(action: string) {
  if (action === 'task.approved') return { Icon: CircleCheck, cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' };
  if (action.includes('revoked') || action.includes('rejected') || action.includes('cancelled') || action.includes('voided'))
    return { Icon: action.includes('voided') ? Ban : RotateCcw, cls: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400' };
  if (action.startsWith('bonus')) return { Icon: Gift, cls: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400' };
  if (action.startsWith('payment')) return { Icon: Banknote, cls: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400' };
  if (action === 'employee.created') return { Icon: UserPlus, cls: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400' };
  if (action.startsWith('employee') || action.startsWith('profile')) return { Icon: UserRound, cls: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400' };
  if (action.startsWith('task')) return { Icon: ClipboardList, cls: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400' };
  return { Icon: Settings2, cls: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300' };
}

export function ActivityFeed({ items, loading, compact }: { items: ActivityLog[] | undefined; loading?: boolean; compact?: boolean }) {
  if (loading && !items) {
    return (
      <div className="space-y-4 p-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (!items?.length) return <EmptyState title="Hozircha faoliyat yo'q" description="Amallar shu yerda ko'rinadi." className="py-10" />;
  return (
    <ol className={cn('relative space-y-0.5', compact ? 'px-3 pb-3' : 'p-3')}>
      {items.map((a) => {
        const { Icon, cls } = iconFor(a.action);
        return (
          <li key={a.id} className="flex gap-3 rounded-xl px-2 py-2.5 transition hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
            <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full', cls)}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug text-zinc-800 dark:text-zinc-200">{a.summary}</p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {a.actor_name ?? 'Tizim'} · {formatRelative(a.created_at)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
