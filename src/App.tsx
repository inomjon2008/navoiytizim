import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { HomeRedirect, RequireAuth, RequireRole } from '@/components/layout/Guards';
import { LoadingScreen } from '@/components/ui';
import { resetLookups } from '@/hooks/useLookups';
import { isSupabaseConfigured } from '@/lib/supabase';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { SetupRequiredPage } from '@/pages/SetupRequiredPage';

// Sahifalar kerak bo'lganda yuklanadi (tezroq ochilish)
const named = <T extends Record<string, unknown>, K extends keyof T>(loader: () => Promise<T>, key: K) =>
  lazy(async () => ({ default: (await loader())[key] as ComponentType }));

const DashboardPage = named(() => import('@/pages/DashboardPage'), 'DashboardPage');
const MyDashboardPage = named(() => import('@/pages/MyDashboardPage'), 'MyDashboardPage');
const EmployeesPage = named(() => import('@/pages/EmployeesPage'), 'EmployeesPage');
const EmployeeDetailsPage = named(() => import('@/pages/EmployeeDetailsPage'), 'EmployeeDetailsPage');
const TasksPage = named(() => import('@/pages/TasksPage'), 'TasksPage');
const TaskDetailsPage = named(() => import('@/pages/TaskDetailsPage'), 'TaskDetailsPage');
const DailyEarningsPage = named(() => import('@/pages/DailyEarningsPage'), 'DailyEarningsPage');
const SalaryPage = named(() => import('@/pages/SalaryPage'), 'SalaryPage');
const BonusesPage = named(() => import('@/pages/BonusesPage'), 'BonusesPage');
const PaymentsPage = named(() => import('@/pages/PaymentsPage'), 'PaymentsPage');
const ReportsPage = named(() => import('@/pages/ReportsPage'), 'ReportsPage');
const DepartmentsPage = named(() => import('@/pages/DepartmentsPage'), 'DepartmentsPage');
const AdminsPage = named(() => import('@/pages/AdminsPage'), 'AdminsPage');
const SettingsPage = named(() => import('@/pages/SettingsPage'), 'SettingsPage');

function LookupReset() {
  const { session } = useAuth();
  const uid = session?.user.id;
  useEffect(() => {
    resetLookups();
  }, [uid]);
  return null;
}

function AppRoutes() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <LookupReset />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<HomeRedirect admin={<DashboardPage />} />} />
          <Route path="me" element={<MyDashboardPage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="tasks/:id" element={<TaskDetailsPage />} />
          <Route path="earnings" element={<DailyEarningsPage />} />
          <Route path="bonuses" element={<BonusesPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="settings" element={<SettingsPage />} />

          <Route path="employees" element={<RequireRole role="admin"><EmployeesPage /></RequireRole>} />
          <Route path="employees/:id" element={<RequireRole role="admin"><EmployeeDetailsPage /></RequireRole>} />
          <Route path="departments" element={<RequireRole role="admin"><DepartmentsPage /></RequireRole>} />
          <Route path="salary" element={<RequireRole role="admin"><SalaryPage /></RequireRole>} />
          <Route path="reports" element={<RequireRole role="admin"><ReportsPage /></RequireRole>} />
          <Route path="admins" element={<RequireRole role="super_admin"><AdminsPage /></RequireRole>} />
          <Route path="dashboard" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <ThemeProvider>
        <SetupRequiredPage />
      </ThemeProvider>
    );
  }
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
