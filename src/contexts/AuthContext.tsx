import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { employeesApi, profileApi, settingsApi } from '@/services/api';
import type { AppRole, AppSettings, EmployeeView, Profile } from '@/types';

interface AuthCtx {
  session: Session | null;
  profile: Profile | null;
  employee: EmployeeView | null;
  settings: AppSettings | null;
  role: AppRole | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [employee, setEmployee] = useState<EmployeeView | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSessionReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      // Supabase tavsiyasi: callback ichida boshqa so'rovlarni kutmaslik
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const loadUserData = useCallback(async (uid: string) => {
    setProfileLoading(true);
    try {
      const [p, e, s] = await Promise.all([
        profileApi.getMine(uid),
        employeesApi.getByProfile(uid).catch(() => null),
        settingsApi.get().catch(() => null),
      ]);
      if (!p.is_active) {
        setAuthError('Hisobingiz bloklangan. Administratorga murojaat qiling.');
        await supabase.auth.signOut();
        return;
      }
      setProfile(p);
      setEmployee(e);
      setSettings(s);
      setAuthError(null);
      void profileApi.touch();
    } catch (err) {
      console.error(err);
      setAuthError("Profil topilmadi. Migratsiyalar to'liq bajarilganini tekshiring.");
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setEmployee(null);
      return;
    }
    void loadUserData(userId);
  }, [userId, loadUserData]);

  const signIn = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setEmployee(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (userId) await loadUserData(userId);
  }, [userId, loadUserData]);

  const refreshSettings = useCallback(async () => {
    try {
      setSettings(await settingsApi.get());
    } catch {
      /* e'tiborsiz */
    }
  }, []);

  const role = profile?.role ?? null;
  const loading = !sessionReady || (Boolean(userId) && !profile && (profileLoading || !authError));

  const value = useMemo<AuthCtx>(
    () => ({
      session,
      profile,
      employee,
      settings,
      role,
      isAdmin: role === 'admin' || role === 'super_admin',
      isSuperAdmin: role === 'super_admin',
      loading,
      authError,
      signIn,
      signOut,
      refreshProfile,
      refreshSettings,
    }),
    [session, profile, employee, settings, role, loading, authError, signIn, signOut, refreshProfile, refreshSettings],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth AuthProvider ichida ishlatilishi kerak');
  return ctx;
}
