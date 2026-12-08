import { Link } from 'react-router-dom';
import { Bell, Menu, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { formatDate, formatWeekday } from '@/lib/format';
import { todayISO } from '@/lib/dates';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Xayrli tun';
  if (h < 12) return 'Xayrli tong';
  if (h < 18) return 'Xayrli kun';
  return 'Xayrli kech';
}

export function Topbar({ onMenu, pendingApprovals }: { onMenu: () => void; pendingApprovals: number }) {
  const { profile, isAdmin } = useAuth();
  const { resolved, toggle } = useTheme();
  const today = todayISO();
  const firstName = profile?.full_name?.split(' ')[0] ?? '';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-zinc-200/70 bg-zinc-50/80 px-4 backdrop-blur-md sm:px-6 lg:px-8 dark:border-zinc-800/70 dark:bg-zinc-950/80">
      <button
        onClick={onMenu}
        className="-ml-1 rounded-lg p-2 text-zinc-600 hover:bg-zinc-200/60 lg:hidden dark:text-zinc-300 dark:hover:bg-zinc-800"
        aria-label="Menyu"
      >
        <Menu className="size-5" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {greeting()}, {firstName} 👋
        </p>
        <p className="hidden text-xs text-zinc-500 sm:block dark:text-zinc-400">
          {formatWeekday(today)}, {formatDate(today)}
        </p>
      </div>
      <div className="flex items-center gap-1">
        {isAdmin && (
          <Link
            to="/tasks?approval=awaiting"
            className="relative rounded-xl p-2.5 text-zinc-600 transition hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="Tasdiq kutayotgan vazifalar"
            title="Tasdiq kutayotgan vazifalar"
          >
            <Bell className="size-5" />
            {pendingApprovals > 0 && (
              <span className="absolute right-1 top-1 flex min-w-[18px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-zinc-50 dark:ring-zinc-950">
                {pendingApprovals > 99 ? '99+' : pendingApprovals}
              </span>
            )}
          </Link>
        )}
        <button
          onClick={toggle}
          className="rounded-xl p-2.5 text-zinc-600 transition hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          aria-label={resolved === 'dark' ? "Yorug' rejim" : "Qorong'i rejim"}
          title={resolved === 'dark' ? "Yorug' rejim" : "Qorong'i rejim"}
        >
          {resolved === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
      </div>
    </header>
  );
}
