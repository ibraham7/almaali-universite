import { locale } from '../../i18n';
import { TONES } from '../../theme/theme';

// ألوان أنواع المواعيد في الجدول والخط الزمني.
export const EVENT_COLOR: Record<string, string> = {
  REGISTRATION: TONES.blue.main,
  ADD_DROP: '#4F7CAC',
  TEACHING: TONES.green.main,
  MIDTERM_EXAMS: TONES.gold.main,
  FINAL_EXAMS: TONES.red.main,
  GRADE_ENTRY: TONES.navy.main,
  RESULTS: '#7A5AA6',
  HOLIDAY: '#8A9AAB',
  ACTIVITY: '#2E9C9C',
  OTHER: '#6B7785',
};

const LOCALE = locale();
export const fmtDate = (v: string | Date) => new Date(v).toLocaleDateString(LOCALE, { year: 'numeric', month: 'short', day: 'numeric' });
export const fmtDateTime = (v: string | Date) => new Date(v).toLocaleString(LOCALE, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// قيمة حقل datetime-local بالتوقيت المحلي.
export function toLocalInput(v: string | Date) {
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function downloadCsv(name: string, header: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${name}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
