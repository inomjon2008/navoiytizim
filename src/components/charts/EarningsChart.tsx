import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Granularity, PeriodReportRow } from '@/types';
import { CHART_COLORS } from '@/lib/constants';
import { formatCompact, formatPeriodLabel } from '@/lib/format';
import { ChartTooltip } from './ChartTooltip';
import { useChartTheme } from './useChartTheme';

interface EarningsChartProps {
  data: PeriodReportRow[];
  granularity: Granularity;
  height?: number;
  showPaid?: boolean;
  showBase?: boolean;
}

/** Davr bo'yicha daromad: vazifalar + bonuslar (+ fiks) ustunlari, to'lovlar chizig'i */
export function EarningsChart({ data, granularity, height = 300, showPaid = false, showBase }: EarningsChartProps) {
  const t = useChartTheme();
  const hasBase = showBase ?? data.some((d) => d.base_amount !== 0);
  const rows = data.map((d) => ({ ...d, label: formatPeriodLabel(d.period_start, granularity) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={granularity === 'day' ? '22%' : '30%'}>
        <CartesianGrid vertical={false} stroke={t.grid} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: t.axis, fontSize: 11 }} minTickGap={12} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: t.axis, fontSize: 11 }} tickFormatter={formatCompact} width={56} />
        <Tooltip cursor={{ fill: t.cursor }} content={<ChartTooltip showTotal />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        <Bar dataKey="task_amount" name="Vazifalar" stackId="e" fill={CHART_COLORS.task} maxBarSize={36} />
        <Bar dataKey="bonus_amount" name="Bonuslar" stackId="e" fill={CHART_COLORS.bonus} maxBarSize={36} />
        {hasBase && <Bar dataKey="base_amount" name="Fiks oylik" stackId="e" fill={CHART_COLORS.base} maxBarSize={36} />}
        {showPaid && (
          <Line type="monotone" dataKey="paid_amount" name="To'langan" stroke={CHART_COLORS.paid} strokeWidth={2.25} dot={false} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
