import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Select, inputBase } from '@/components/ui';
import { RANGE_PRESET_LABELS, presetRange, todayISO, type RangePreset } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { DateRange } from '@/types';

interface DateRangeFilterProps {
  value: DateRange;
  onChange: (r: DateRange) => void;
  presets?: RangePreset[];
  initialPreset?: RangePreset;
  className?: string;
}

const DEFAULT_PRESETS: RangePreset[] = ['today', 'yesterday', 'this_week', 'last_7', 'this_month', 'last_month', 'last_30', 'last_90', 'this_year', 'custom'];

export function DateRangeFilter({ value, onChange, presets = DEFAULT_PRESETS, initialPreset = 'this_month', className }: DateRangeFilterProps) {
  const [preset, setPreset] = useState<RangePreset>(initialPreset);
  const today = todayISO();

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Select
        value={preset}
        onChange={(e) => {
          const p = e.target.value as RangePreset;
          setPreset(p);
          if (p !== 'custom') onChange(presetRange(p, today));
        }}
        options={presets.map((p) => ({ value: p, label: RANGE_PRESET_LABELS[p] }))}
        containerClassName="w-40"
      />
      {preset === 'custom' && (
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="date"
              value={value.from}
              max={value.to}
              onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })}
              className={cn(inputBase, 'h-10 w-[150px] pl-9 pr-2')}
              aria-label="Boshlanish sanasi"
            />
          </div>
          <span className="text-zinc-400">—</span>
          <input
            type="date"
            value={value.to}
            min={value.from}
            max={today}
            onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })}
            className={cn(inputBase, 'h-10 w-[140px] px-3')}
            aria-label="Tugash sanasi"
          />
        </div>
      )}
    </div>
  );
}
