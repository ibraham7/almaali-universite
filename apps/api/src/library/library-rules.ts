import { STUDENT_STATUS_LABEL, type StudentStatus } from '../students/student-status.js';

// قواعد المكتبة الخالصة (بلا قاعدة بيانات).
export const ITEM_KINDS: Record<string, string> = { BOOK: 'كتاب', REFERENCE: 'مرجع', THESIS: 'رسالة أو أطروحة', RESEARCH: 'بحث', PERIODICAL: 'دورية', OTHER: 'أخرى' };
export const TERM_KINDS = { AUTHOR: 'author', PUBLISHER: 'publisher', KEYWORD: 'keywords', SHELF: 'location' } as const;
export type TermKind = keyof typeof TERM_KINDS;
export type MemberType = 'STUDENT' | 'FACULTY' | 'STAFF';
export interface PolicyShape { studentDays: number; facultyDays: number; staffDays: number; maxLoans: number; facultyMax: number; staffMax: number; maxRenewals: number; selfRenew: boolean; holdDays: number; finesOn: boolean; finePerDay: unknown; blockFines: boolean }

export const at = (d: string) => new Date(`${d}T00:00:00Z`);
export const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(at(d).getTime()) && at(d).toISOString().slice(0, 10) === d;
export const addDays = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const daysLate = (dueOn: string, today: string) => Math.max(0, Math.round((at(today).getTime() - at(dueOn).getTime()) / 86_400_000));
export const loanDays = (p: PolicyShape, t: MemberType) => (t === 'STUDENT' ? p.studentDays : t === 'FACULTY' ? p.facultyDays : p.staffDays);
export const loanMax = (p: PolicyShape, t: MemberType) => (t === 'STUDENT' ? p.maxLoans : t === 'FACULTY' ? p.facultyMax : p.staffMax);

// أكثر من مؤلف أو كلمة مفتاحية في الحقل نفسه، والفاصل «؛». الناشر والرف قيمة واحدة.
export const splitTerms = (v: string | null | undefined) => [...new Set((v ?? '').split(/[؛;]/).map((x) => x.trim()).filter(Boolean))];
export const joinTerms = (v: string[]) => [...new Set(v.map((x) => x.trim()).filter(Boolean))].join('؛ ') || null;
export const termsOf = (kind: TermKind, v: string | null | undefined) => (kind === 'AUTHOR' || kind === 'KEYWORD' ? splitTerms(v) : v?.trim() ? [v.trim()] : []);
export const replaceTerm = (kind: TermKind, v: string | null, from: string, to: string) => (kind === 'AUTHOR' || kind === 'KEYWORD' ? joinTerms(splitTerms(v).map((x) => (x === from ? to : x))) : v?.trim() === from ? to : v);

const ENDED = ['WITHDRAWN', 'DISMISSED', 'GRADUATED', 'DEREGISTERED'];
// أسباب منع الاستعارة؛ قائمة فارغة = مؤهل.
export function whyNot(m: { type: MemberType; studentStatus?: string | null; accountActive: boolean; open: number; late: number; unpaid: number; block?: { reason: string; until: string | null } | null }, p: PolicyShape): string[] {
  const out: string[] = [];
  if (m.block) out.push(`موقوف عن الاستعارة${m.block.until ? ` حتى ${m.block.until}` : ''}: ${m.block.reason}`);
  if (m.studentStatus && ENDED.includes(m.studentStatus)) out.push(`حالة الطالب: ${STUDENT_STATUS_LABEL[m.studentStatus as StudentStatus]}`);
  if (m.type !== 'STUDENT' && !m.accountActive) out.push('حسابه في النظام غير نشط');
  if (m.late) out.push(m.late === 1 ? 'لديه كتاب متأخر، يُعيده أولاً' : `لديه ${m.late} كتب متأخرة، يُعيدها أولاً`);
  if (p.finesOn && p.blockFines && m.unpaid > 0) out.push('عليه غرامة غير مسدَّدة');
  const max = loanMax(p, m.type); if (m.open >= max) out.push(`بلغ الحد الأقصى للكتب معاً (${max})`);
  return out;
}

export const copyNo = (n: number) => String(n).padStart(6, '0');
