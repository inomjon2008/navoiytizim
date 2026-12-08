import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Avatar, Field } from '@/components/ui';
import { useEmployeeOptions } from '@/hooks/useLookups';
import { EMPLOYEE_STATUS_LABELS } from '@/lib/constants';
import { cn } from '@/lib/utils';

interface EmployeePickerProps {
  value: string | null | undefined;
  onChange: (id: string) => void;
  label?: string;
  error?: string;
  required?: boolean;
  placeholder?: string;
  /** Filtr rejimi: "Barcha xodimlar" varianti */
  allowAll?: boolean;
  includeInactive?: boolean;
  className?: string;
  disabled?: boolean;
}

export function EmployeePicker({
  value,
  onChange,
  label,
  error,
  required,
  placeholder = 'Xodimni tanlang',
  allowAll,
  includeInactive = false,
  className,
  disabled,
}: EmployeePickerProps) {
  const { data: employees, loading } = useEmployeeOptions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = employees.find((e) => e.id === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees
      .filter((e) => includeInactive || e.status !== 'inactive' || e.id === value)
      .filter((e) => !q || e.full_name.toLowerCase().includes(q) || e.position.toLowerCase().includes(q));
  }, [employees, query, includeInactive, value]);

  useEffect(() => {
    if (!open) return;
    setActive(0);
    setTimeout(() => inputRef.current?.focus(), 10);
    const close = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const choose = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  const control = (
    <div ref={rootRef} className={cn('relative', !label && className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-10 w-full items-center gap-2.5 rounded-xl border border-zinc-200 bg-white pl-2.5 pr-9 text-left text-sm shadow-card transition',
          'hover:border-zinc-300 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-500/10',
          'disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900',
          error && 'border-red-400',
        )}
      >
        {selected ? (
          <>
            <Avatar src={selected.photo_url} name={selected.full_name} size="xs" />
            <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">{selected.full_name}</span>
          </>
        ) : (
          <span className="truncate pl-1 text-zinc-400">{loading ? 'Yuklanmoqda…' : allowAll ? 'Barcha xodimlar' : placeholder}</span>
        )}
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
      </button>
      {allowAll && selected && !disabled && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700"
          aria-label="Tozalash"
        >
          <X className="size-3.5" />
        </button>
      )}

      {open && (
        <div className="absolute z-40 mt-1.5 w-full min-w-[260px] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-pop dark:border-zinc-700 dark:bg-zinc-900">
          <div className="flex items-center gap-2 border-b border-zinc-100 px-3 dark:border-zinc-800">
            <Search className="size-4 text-zinc-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, filtered.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filtered[active]) choose(filtered[active].id);
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              placeholder="Ism yoki lavozim…"
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-zinc-400"
            />
          </div>
          <div className="scrollbar-thin max-h-64 overflow-y-auto p-1">
            {allowAll && (
              <button
                type="button"
                onClick={() => choose('')}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Barcha xodimlar
              </button>
            )}
            {filtered.length === 0 && <p className="px-3 py-6 text-center text-sm text-zinc-400">Xodim topilmadi</p>}
            {filtered.map((e, i) => (
              <button
                type="button"
                key={e.id}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(e.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm',
                  i === active ? 'bg-zinc-100 dark:bg-zinc-800' : '',
                )}
              >
                <Avatar src={e.photo_url} name={e.full_name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-zinc-900 dark:text-zinc-100">{e.full_name}</span>
                  <span className="block truncate text-xs text-zinc-500">
                    {e.position}
                    {e.status !== 'active' && ` · ${EMPLOYEE_STATUS_LABELS[e.status]}`}
                  </span>
                </span>
                {e.id === value && <Check className="size-4 text-brand-500" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (!label) return control;
  return (
    <Field label={label} error={error} required={required} className={className}>
      {control}
    </Field>
  );
}
