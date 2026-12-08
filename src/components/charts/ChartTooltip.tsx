import { formatUZS } from '@/lib/format';

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  labelFormatter?: (label: string | number) => string;
  valueFormatter?: (v: number) => string;
  showTotal?: boolean;
}

export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter = formatUZS, showTotal }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value !== undefined && p.value !== null);
  const total = rows.reduce((s, p) => s + (Number(p.value) || 0), 0);
  return (
    <div className="min-w-[180px] rounded-xl border border-zinc-200 bg-white/95 px-3 py-2.5 text-xs shadow-pop backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/95">
      {label !== undefined && (
        <p className="mb-1.5 font-semibold text-zinc-900 dark:text-zinc-100">{labelFormatter ? labelFormatter(label) : String(label)}</p>
      )}
      <div className="space-y-1">
        {rows.map((p) => (
          <div key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
              <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
              {p.name}
            </span>
            <span className="tabular font-semibold text-zinc-800 dark:text-zinc-200">{valueFormatter(Number(p.value))}</span>
          </div>
        ))}
        {showTotal && rows.length > 1 && (
          <div className="mt-1 flex items-center justify-between gap-4 border-t border-zinc-100 pt-1 dark:border-zinc-800">
            <span className="font-medium text-zinc-600 dark:text-zinc-300">Jami</span>
            <span className="tabular font-bold text-zinc-900 dark:text-zinc-50">{valueFormatter(total)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
