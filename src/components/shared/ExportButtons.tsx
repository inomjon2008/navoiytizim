import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { Button } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { exportToExcel, exportToPDF, type ExportOptions } from '@/lib/export';

/** PDF va Excel tugmalari. `build` faqat bosilganda chaqiriladi. */
export function ExportButtons<T>({ build, disabled }: { build: () => ExportOptions<T>; disabled?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null);

  const run = async (kind: 'pdf' | 'xlsx') => {
    setBusy(kind);
    try {
      const opts = { company: 'Navoiyliklar', ...build() };
      if (opts.rows.length === 0) {
        toast.info("Eksport uchun ma'lumot yo'q");
        return;
      }
      if (kind === 'pdf') await exportToPDF(opts);
      else await exportToExcel(opts);
      toast.success(kind === 'pdf' ? 'PDF yuklab olindi' : 'Excel fayl yuklab olindi');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="md" icon={<FileText className="size-4 text-red-500" />} loading={busy === 'pdf'} disabled={disabled} onClick={() => run('pdf')}>
        PDF
      </Button>
      <Button variant="outline" size="md" icon={<FileSpreadsheet className="size-4 text-emerald-600" />} loading={busy === 'xlsx'} disabled={disabled} onClick={() => run('xlsx')}>
        Excel
      </Button>
    </div>
  );
}
