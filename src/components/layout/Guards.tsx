import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, LoadingScreen } from '@/components/ui';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, profile, loading, authError, signOut } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!profile) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <ShieldAlert className="size-10 text-brand-500" />
        <p className="max-w-md text-sm text-zinc-600 dark:text-zinc-300">{authError ?? 'Profil yuklanmoqda…'}</p>
        <Button variant="outline" onClick={() => void signOut()}>
          Chiqish
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}

export function RequireRole({ role, children }: { role: 'admin' | 'super_admin'; children: ReactNode }) {
  const { isAdmin, isSuperAdmin } = useAuth();
  const ok = role === 'super_admin' ? isSuperAdmin : isAdmin;
  if (!ok) return <Navigate to={isAdmin ? '/' : '/me'} replace />;
  return <>{children}</>;
}

/** "/" — admin uchun bosh sahifa, xodim uchun shaxsiy panel */
export function HomeRedirect({ admin }: { admin: ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/me" replace />;
  return <>{admin}</>;
}
