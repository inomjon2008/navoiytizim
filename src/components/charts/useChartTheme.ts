import { useTheme } from '@/contexts/ThemeContext';

export function useChartTheme() {
  const { resolved } = useTheme();
  const dark = resolved === 'dark';
  return {
    grid: dark ? '#27272a' : '#f0f0f2',
    axis: dark ? '#71717a' : '#a1a1aa',
    cursor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(24,24,27,0.04)',
    dark,
  };
}
