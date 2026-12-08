// PDF va Excel eksport (kutubxonalar faqat kerak bo'lganda yuklanadi)
import { formatDateShort, formatNumber } from './format';

export type ExportColumnType = 'text' | 'money' | 'number' | 'date';

export interface ExportColumn<T> {
  header: string;
  type?: ExportColumnType;
  value: (row: T) => string | number | null | undefined;
  width?: number;
}

export interface ExportOptions<T> {
  title: string;
  subtitle?: string;
  filename: string;
  columns: ExportColumn<T>[];
  rows: T[];
  /** Jadval ostidagi jami qatori: ustun sarlavhasi -> qiymat */
  totals?: Record<string, string | number>;
  company?: string;
}

/** jsPDF standart shriftida yo'q belgilarni almashtirish */
function pdfSafe(text: string): string {
  const ch = (...codes: number[]) => String.fromCharCode(...codes);
  const apostrophes = new RegExp(`[${ch(0x2bb, 0x2bc, 0x2018, 0x2019, 0x60)}]`, 'g');
  const allowed = new RegExp(`[^\\x20-\\x7E\\xA0-\\xFF${ch(0x2013, 0x2014, 0x201c, 0x201d, 0x2026, 0x2022)}]`, 'g');
  return text
    .replace(apostrophes, "'")
    .split(ch(0x2192)).join('->')
    .split(ch(0x2212)).join('-')
    .split(ch(0xa0)).join(' ')
    .replace(allowed, '');
}

function cellText<T>(col: ExportColumn<T>, row: T): string {
  const v = col.value(row);
  if (v === null || v === undefined || v === '') return '—';
  if (col.type === 'money') return `${formatNumber(Number(v))} so'm`;
  if (col.type === 'number') return formatNumber(Number(v));
  if (col.type === 'date') return formatDateShort(String(v));
  return String(v);
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export async function exportToExcel<T>(opts: ExportOptions<T>): Promise<void> {
  const XLSX = await import('xlsx');
  const header = opts.columns.map((c) => c.header);
  const body = opts.rows.map((row) =>
    opts.columns.map((c) => {
      const v = c.value(row);
      if (v === null || v === undefined) return '';
      if (c.type === 'money' || c.type === 'number') return Number(v);
      if (c.type === 'date') return formatDateShort(String(v));
      return String(v);
    }),
  );
  const aoa: (string | number)[][] = [[opts.title], ...(opts.subtitle ? [[opts.subtitle]] : []), [], header, ...body];
  if (opts.totals) {
    aoa.push(opts.columns.map((c) => (opts.totals && c.header in opts.totals ? opts.totals[c.header] : '')));
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = opts.columns.map((c) => ({ wch: c.width ?? Math.max(12, c.header.length + 4) }));
  const headerRow = opts.subtitle ? 3 : 2;
  // Pul ustunlariga son formati
  opts.columns.forEach((c, ci) => {
    if (c.type !== 'money' && c.type !== 'number') return;
    for (let r = headerRow + 1; r < aoa.length; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: ci });
      const cell = ws[ref];
      if (cell && typeof cell.v === 'number') cell.z = '#,##0';
    }
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Hisobot');
  XLSX.writeFile(wb, `${opts.filename}-${stamp()}.xlsx`);
}

export async function exportToPDF<T>(opts: ExportOptions<T>): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = autoTableModule.default;
  const landscape = opts.columns.length > 5;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(255, 79, 10);
  doc.rect(0, 0, pageWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(pdfSafe(opts.title), 40, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(113, 113, 122);
  const meta = [opts.company, opts.subtitle, `Yaratildi: ${new Date().toLocaleString('ru-RU')}`].filter(Boolean).join('  •  ');
  doc.text(pdfSafe(meta), 40, 62);

  const head = [opts.columns.map((c) => pdfSafe(c.header))];
  const body = opts.rows.map((row) => opts.columns.map((c) => pdfSafe(cellText(c, row))));
  const foot = opts.totals
    ? [opts.columns.map((c, i) => {
        if (opts.totals && c.header in opts.totals) {
          const v = opts.totals[c.header];
          return pdfSafe(typeof v === 'number' ? `${formatNumber(v)} so'm` : String(v));
        }
        return i === 0 ? 'Jami' : '';
      })]
    : undefined;

  autoTable(doc, {
    head,
    body,
    foot,
    startY: 78,
    margin: { left: 40, right: 40 },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 5, textColor: [39, 39, 42], lineColor: [228, 228, 231], lineWidth: 0.5 },
    headStyles: { fillColor: [24, 24, 27], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [255, 243, 237], textColor: [191, 51, 0], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: Object.fromEntries(
      opts.columns.map((c, i) => [i, { halign: c.type === 'money' || c.type === 'number' ? 'right' : 'left' }]),
    ),
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(161, 161, 170);
      doc.text(`${pageCount}`, pageWidth - 40, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
    },
  });

  doc.save(`${opts.filename}-${stamp()}.pdf`);
}
