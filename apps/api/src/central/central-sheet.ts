import * as XLSX from 'xlsx';

// ملف Excel بورقة واحدة من اليمين إلى اليسار. الخلايا نصوص أو أرقام فقط، فلا تُنفَّذ كمعادلات.
export function sheet(name: string, rows: Array<Array<string | number | null>>): Buffer {
  const ws = XLSX.utils.aoa_to_sheet(rows.map((r) => r.map((c) => c ?? '')));
  ws['!cols'] = (rows[0] ?? []).map((_, i) => ({ wch: Math.min(45, Math.max(10, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))) }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31)); wb.Workbook = { Views: [{ RTL: true }] };
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
