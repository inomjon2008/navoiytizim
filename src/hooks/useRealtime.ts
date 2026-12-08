import { useEffect, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

/**
 * Jadval(lar)dagi o'zgarishlarni tinglaydi va callback'ni chaqiradi.
 * Supabase Realtime RLS ni hisobga oladi — xodim faqat o'z o'zgarishlarini oladi.
 */
export function useRealtime(tables: string[], onChange: () => void, enabled = true) {
  const cbRef = useRef(onChange);
  cbRef.current = onChange;
  const key = tables.join(',');

  useEffect(() => {
    if (!enabled || !isSupabaseConfigured || !key) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => cbRef.current(), 400);
    };
    const channel = supabase.channel(`rt:${key}:${Math.random().toString(36).slice(2, 8)}`);
    for (const table of key.split(',')) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, fire);
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [key, enabled]);
}
