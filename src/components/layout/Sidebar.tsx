import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CalendarDays, ClipboardList, LayoutDashboard, LogOut, Settings, UserRound, Users, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/constants';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  end?: boolean;
}

interface NavGroup {
  title?: string;
  items: NavItem[];
}

export function useNavGroups(pendingApprovals: number): NavGroup[] {
  const { isAdmin, isSuperAdmin, employee } = useAuth();
  if (!isAdmin) {
    return [
      {
        items: [
          { to: '/me', label: 'Mening panelim', icon: <LayoutDashboard />, end: true },
          { to: '/tasks', label: 'Topshiriqlarim', icon: <ClipboardList /> },
          { to: '/earnings', label: 'Kunlik daromad', icon: <CalendarDays /> },
          { to: '/settings', label: 'Profil va parol', icon: <Settings /> },
        ],
      },
    ];
  }
  return [
    {
      items: [
        { to: '/', label: 'Bosh sahifa', icon: <LayoutDashboard />, end: true },
        ...(employee ? [{ to: '/me', label: 'Mening panelim', icon: <UserRound /> }] : []),
      ],
    },
    {
      title: 'Agentlik',
      items: [
        { to: '/employees', label: 'Xodimlar', icon: <Users /> },
        { to: '/tasks', label: 'Topshiriqlar', icon: <ClipboardList />, badge: pendingApprovals },
      ],
    },
    {
      title: 'Ish haqi',
      items: [
        { to: '/earnings', label: 'Kunlik daromad', icon: <CalendarDays /> },
        { to: '/salary', label: 'Oylik hisoboti', icon: <Wallet /> },
      ],
    },
    {
      title: 'Hisob',
      items: [
        ...(isSuperAdmin ? [{ to: '/admins', label: 'Hisoblar', icon: <UserRound /> }] : []),
        { to: '/settings', label: 'Profil va ish turlari', icon: <Settings /> },
      ],
    },
  ];
}

export function Sidebar({ pendingApprovals, onNavigate }: { pendingApprovals: number; onNavigate?: () => void }) {
  const { profile, signOut } = useAuth();
  const groups = useNavGroups(pendingApprovals);
  const company = 'Navoiyliklar';

  return (
    <div className="flex h-full flex-col bg-sidebar text-zinc-300">
      <div className="flex h-16 items-center gap-3 px-5">
        <img src="/navoiyliklar-logo.webp" alt="Navoiyliklar logotipi" className="size-11 shrink-0 rounded-xl object-contain" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[15px] font-bold text-white">{company}</p>
          <p className="text-[11px] font-medium text-zinc-500">Axborot agentligi</p>
        </div>
      </div>

      <nav className="scrollbar-thin flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.title && <p className="mb-2 px-3 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-600">{g.title}</p>}
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.to}>
                  <NavLink
                    to={it.to}
                    end={it.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition [&>svg]:size-[18px]',
                        isActive ? 'text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="nav-active"
                            className="absolute inset-0 rounded-xl bg-white/[0.07] ring-1 ring-white/[0.06]"
                            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                          />
                        )}
                        {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-500" />}
                        <span className={cn('relative [&>svg]:size-[18px]', isActive && 'text-brand-400')}>{it.icon}</span>
                        <span className="relative flex-1">{it.label}</span>
                        {Boolean(it.badge) && (
                          <span className="relative rounded-full bg-brand-500 px-1.5 py-0.5 text-[10.5px] font-bold text-white">{it.badge}</span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/5 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <Avatar src={profile?.avatar_url} name={profile?.full_name} size="sm" className="[&>*]:ring-sidebar" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-white">{profile?.full_name}</p>
            <p className="truncate text-[11px] text-zinc-500">{profile ? ROLE_LABELS[profile.role] : ''}</p>
          </div>
          <button
            onClick={() => void signOut()}
            className="rounded-lg p-2 text-zinc-500 transition hover:bg-white/5 hover:text-white"
            aria-label="Chiqish"
            title="Chiqish"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
