import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatCompact, formatUZS } from '@/lib/format';
import { ChartTooltip } from './ChartTooltip';

export interface DonutDatum {
  name: string;
  value: number;
  color: string;
}

export function DonutChart({ data, height = 220, centerLabel = 'Jami' }: { data: DonutDatum[]; height?: number; centerLabel?: string }) {
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-full max-w-[220px] shrink-0" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<ChartTooltip />} />
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="92%" paddingAngle={rows.length > 1 ? 2 : 0} stroke="none">
              {rows.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{centerLabel}</span>
          <span className="tabular text-lg font-bold text-zinc-900 dark:text-zinc-50">{formatCompact(total)}</span>
        </div>
      </div>
      <ul className="w-full flex-1 space-y-2">
        {rows.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="truncate text-zinc-600 dark:text-zinc-300">{d.name}</span>
            </span>
            <span className="tabular shrink-0 font-medium text-zinc-900 dark:text-zinc-100">
              {formatUZS(d.value)}
              <span className="ml-1.5 text-xs text-zinc-400">{total ? Math.round((d.value / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="text-sm text-zinc-400">Ma'lumot yo'q</li>}
      </ul>
    </div>
  );
}
