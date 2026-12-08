import { Database } from 'lucide-react';

/** .env sozlanmagan bo'lsa ko'rsatiladi */
export function SetupRequiredPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-card dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-brand-500 text-white">
          <Database className="size-6" />
        </div>
        <h1 className="text-xl font-bold">Supabase ulanmagan</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Loyiha ildizida <code className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">.env</code> fayl yarating va Supabase kalitlarini kiriting:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-zinc-950 p-4 text-xs text-zinc-100">
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...`}
        </pre>
        <p className="mt-4 text-sm text-zinc-500">So'ng serverni qayta ishga tushiring: <code>npm run dev</code>. Batafsil — README.md.</p>
      </div>
    </div>
  );
}
