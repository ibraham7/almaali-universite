import { tr } from './i18n';
import { isRtl, tTerm } from '../../i18n';
import type { CareerRecord, Profile } from './hrApi';

export interface Job { id: string; place: string; title: string; from: string | null; to: string | null; details: string | null; kind: string }
// i18n-data: كما يُكتب في سجلات الخبرة المحفوظة.
const OUR_NAME = 'المعالي';

const UNIVERSITY = tr('almaaliPrivateUniversity');
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// الخبرات العملية: عمله الحالي في الجامعة (من تاريخ المباشرة أو التعيين) ثم الخبرات المسجّلة، الأحدث أولاً.
export function jobsOf(p: Profile): Job[] {
  const rows = p.records.filter((r) => r.kind === 'TEACHING' || r.kind === 'PROFESSIONAL').map((r: CareerRecord): Job => ({ id: r.id, place: r.organization ?? '—', title: r.title, from: r.fromDate, to: r.toDate, details: r.details, kind: r.kindLabel }));
  const start = p.startDate ?? p.hireDate;
  // إن سجّلت الموارد البشرية عمله في الجامعة ضمن الخبرات فلا يتكرر.
  if (start && !rows.some((r) => r.place.includes(OUR_NAME))) rows.push({ id: 'current', place: UNIVERSITY, title: tTerm(p.names.jobTitle ?? p.names.classification) ?? '—', from: start, to: p.endDate, details: null, kind: tr('currentJob') });
  return rows.sort((a, b) => (b.from ?? '').localeCompare(a.from ?? ''));
}
// مجموع سنوات الخبرة: الفترات المتداخلة تُحسب مرة واحدة، والخبرة بلا تاريخ بداية لا تُحسب.
export function yearsOf(jobs: Job[], today = localToday()): number {
  const spans = jobs.filter((j) => j.from && j.from <= today).map((j) => [Date.parse(j.from!), Date.parse(j.to && j.to < today ? j.to : today)]).filter(([a, b]) => b >= a).sort((a, b) => a[0] - b[0]);
  let total = 0; let end = -Infinity;
  for (const [a, b] of spans) { if (b > end) { total += b - Math.max(a, end); end = b; } }
  return Math.floor(total / (365.25 * 86_400_000) + 0.003);
}
export const span = (from: string | null, to: string | null) => (from ? `${from.slice(0, 4)} – ${to ? to.slice(0, 4) : tr('untilNow')}` : to ? tr('until2', { v0: to.slice(0, 4) }) : '—');
// العدد مع معدوده: 1 سنة، 3 سنوات، 12 سنة.
export const counted = (n: number, one: string, few: string) => (isRtl ? (n >= 3 && n <= 10 ? few : one) : n === 1 ? one : few);
export const dmy = (day: string | null | undefined) => (day ? day.slice(0, 10).split('-').reverse().join('/') : null);
