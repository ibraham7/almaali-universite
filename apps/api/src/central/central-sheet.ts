import * as XLSX from 'xlsx';
import { exportCell } from '../i18n/display.js';
import { currentLanguage } from '../i18n/index.js';

// ملف Excel بورقة واحدة باتجاه لغة من طلبه. الخلايا نصوص أو أرقام فقط، فلا تُنفَّذ كمعادلات.
export function sheet(name: string, source: Array<Array<string | number | null>>): Buffer {
  const rows = source.map((r) => r.map((c) => exportCell(c ?? '')));
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = (rows[0] ?? []).map((_, i) => ({ wch: Math.min(45, Math.max(10, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))) }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, exportCell(name).slice(0, 31)); wb.Workbook = { Views: [{ RTL: currentLanguage() === 'ar' }] };
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
