import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export function Table({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('scrollbar-thin overflow-x-auto', className)}>
      <table className="w-full min-w-[640px] border-collapse text-sm">{children}</table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-y border-zinc-100 bg-zinc-50/70 text-left dark:border-zinc-800 dark:bg-zinc-800/40">{children}</thead>
  );
}

export function TH({ className, align, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center' }) {
  return (
    <th
      className={cn(
        'whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 first:pl-5 last:pr-5 dark:text-zinc-400',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{children}</tbody>;
}

export function TR({ className, onClick, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      onClick={onClick}
      className={cn('transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40', onClick && 'cursor-pointer', className)}
      {...props}
    />
  );
}

export function TD({ className, align, ...props }: TdHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center' }) {
  return (
    <td
      className={cn(
        'px-4 py-3 align-middle text-zinc-700 first:pl-5 last:pr-5 dark:text-zinc-300',
        align === 'right' && 'tabular text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  );
}

export function TFootRow({ children }: { children: ReactNode }) {
  return (
    <tfoot className="border-t-2 border-zinc-200 bg-zinc-50/70 font-semibold dark:border-zinc-700 dark:bg-zinc-800/40">
      <tr>{children}</tr>
    </tfoot>
  );
}

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-zinc-100 px-5 py-3 text-sm dark:border-zinc-800">
      <span className="text-zinc-500 dark:text-zinc-400">
        {from}–{to} / {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon-sm" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Oldingi">
          <ChevronLeft className="size-4" />
        </Button>
        <span className="px-2 text-zinc-600 dark:text-zinc-300">
          {page} / {pages}
        </span>
        <Button variant="outline" size="icon-sm" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Keyingi">
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
