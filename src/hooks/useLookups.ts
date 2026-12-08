import { useEffect, useState } from 'react';
import { categoriesApi, departmentsApi, employeesApi } from '@/services/api';
import type { Department, EmployeeStatus, TaskCategory } from '@/types';

export interface EmployeeOption {
  id: string;
  full_name: string;
  photo_url: string | null;
  position: string;
  status: EmployeeStatus;
  department_id: string | null;
}

// Kichik kesh: ro'yxatlar bir nechta sahifada qayta-qayta yuklanmasligi uchun
type Entry<T> = { promise: Promise<T> | null; data: T | null; listeners: Set<(d: T) => void> };
function makeStore<T>(loader: () => Promise<T>) {
  const entry: Entry<T> = { promise: null, data: null, listeners: new Set() };
  const load = (force = false) => {
    if (!entry.promise || force) {
      entry.promise = loader()
        .then((d) => {
          entry.data = d;
          entry.listeners.forEach((l) => l(d));
          return d;
        })
        .catch((e) => {
          entry.promise = null;
          throw e;
        });
    }
    return entry.promise;
  };
  return { entry, load, invalidate: () => void load(true).catch(() => undefined) };
}

const employeesStore = makeStore<EmployeeOption[]>(() => employeesApi.options() as Promise<EmployeeOption[]>);
const departmentsStore = makeStore<Department[]>(() => departmentsApi.list());
const categoriesStore = makeStore<TaskCategory[]>(() => categoriesApi.list());

function useStore<T>(store: ReturnType<typeof makeStore<T>>, enabled = true) {
  const [data, setData] = useState<T | null>(store.entry.data);
  const [loading, setLoading] = useState(!store.entry.data);
  useEffect(() => {
    if (!enabled) return;
    const l = (d: T) => setData(d);
    store.entry.listeners.add(l);
    store
      .load()
      .then((d) => setData(d))
      .catch(() => undefined)
      .finally(() => setLoading(false));
    return () => {
      store.entry.listeners.delete(l);
    };
  }, [store, enabled]);
  return { data: data ?? ([] as unknown as T), loading, refresh: store.invalidate };
}

export const useEmployeeOptions = (enabled = true) => useStore(employeesStore, enabled);
export const useDepartments = () => useStore(departmentsStore);
export const useCategories = () => useStore(categoriesStore);

export const invalidateEmployees = employeesStore.invalidate;
export const invalidateDepartments = departmentsStore.invalidate;
export const invalidateCategories = categoriesStore.invalidate;

/** Chiqishda keshni tozalash */
export function resetLookups() {
  for (const s of [employeesStore, departmentsStore, categoriesStore]) {
    s.entry.promise = null;
    s.entry.data = null;
  }
}
