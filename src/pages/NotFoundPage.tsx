import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/10">
        <Compass className="size-8" />
      </div>
      <p className="text-sm font-semibold text-brand-600">404</p>
      <h1 className="mt-1 text-2xl font-bold">Sahifa topilmadi</h1>
      <p className="mt-2 max-w-sm text-sm text-zinc-500">Siz izlagan sahifa mavjud emas yoki ko'chirilgan.</p>
      <Link to="/" className="mt-6">
        <Button>Bosh sahifaga qaytish</Button>
      </Link>
    </div>
  );
}
