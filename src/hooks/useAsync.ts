import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

interface AsyncState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
}

/**
 * Oddiy ma'lumot yuklash hook'i: loading / error / refetch.
 * Filtr o'zgarganda eski ma'lumot ekranda qoladi (miltillamaydi).
 */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList, opts: { enabled?: boolean } = {}) {
  const enabled = opts.enabled ?? true;
  const [state, setState] = useState<AsyncState<T>>({ data: undefined, error: null, loading: enabled });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const reqId = useRef(0);

  const execute = useCallback(async (silent = false) => {
    const id = ++reqId.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      if (id === reqId.current) setState({ data, error: null, loading: false });
      return data;
    } catch (error) {
      if (id === reqId.current) setState((s) => ({ data: s.data, error, loading: false }));
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState((s) => ({ ...s, loading: false }));
      return;
    }
    void execute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, execute, ...deps]);

  const setData = useCallback((updater: T | ((prev: T | undefined) => T)) => {
    setState((s) => ({
      ...s,
      data: typeof updater === 'function' ? (updater as (p: T | undefined) => T)(s.data) : updater,
    }));
  }, []);

  return {
    ...state,
    /** Birinchi yuklanish (ma'lumot hali yo'q) */
    initialLoading: state.loading && state.data === undefined,
    refetch: () => execute(false),
    silentRefetch: () => execute(true),
    setData,
  };
}
