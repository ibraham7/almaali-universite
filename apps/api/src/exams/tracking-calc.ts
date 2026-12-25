// حسابات سجل المتابعة: الحالة وأيام التأخير تُحسب دائماً من المواعيد، ولا تُدخل يدوياً.
export const PARTIES = { TEACHER: 'المدرّس', EXAMS: 'قسم الامتحانات', APPEALS: 'لجنة الاعتراضات', COMMITTEE: 'لجنة الرصد' } as const;
export const STEPS = [
  { key: 'QUESTIONS_1', label: 'نموذج الأسئلة الأول', party: 'TEACHER' }, { key: 'QUESTIONS_2', label: 'نموذج الأسئلة الثاني', party: 'TEACHER' },
  { key: 'KEY_1', label: 'سلم التصحيح الأول', party: 'TEACHER' }, { key: 'KEY_2', label: 'سلم التصحيح الثاني', party: 'TEACHER' },
  { key: 'PAPERS_OUT', label: 'تسليم الأوراق للمدرّس', party: 'EXAMS' }, { key: 'PAPERS_IN', label: 'استلام الأوراق من المدرّس', party: 'TEACHER' },
  { key: 'OBJECTIONS', label: 'اعتراضات الطلاب', party: 'APPEALS' },
  { key: 'COMMITTEE_IN', label: 'التسليم للجنة الرصد', party: 'EXAMS' }, { key: 'COMMITTEE_OUT', label: 'الاستلام من لجنة الرصد', party: 'COMMITTEE' },
] as const;
export type StepKey = (typeof STEPS)[number]['key'];
export const stepOf = (key: unknown) => STEPS.find((s) => s.key === key);
export type StepState = 'SKIPPED' | 'NO_DATE' | 'WAITING' | 'LATE' | 'DONE' | 'DONE_LATE';
export type TrackState = 'NO_DATE' | 'WAITING' | 'FOLLOW' | 'LATE' | 'DONE' | 'DONE_LATE';
export interface StepDates { kind: string; dueDate: string | null; doneDate: string | null; skipped: boolean }

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export function stepState(s: StepDates, today: string): { state: StepState; lateDays: number } {
  if (s.skipped) return { state: 'SKIPPED', lateDays: 0 };
  if (!s.dueDate) return { state: 'NO_DATE', lateDays: 0 };
  const lateDays = Math.max(0, daysBetween(s.dueDate, s.doneDate ?? today));
  return { state: s.doneDate ? (lateDays ? 'DONE_LATE' : 'DONE') : lateDays ? 'LATE' : 'WAITING', lateDays };
}
export function trackState(steps: Array<{ state: StepState; lateDays: number }>): { state: TrackState; lateDays: number } {
  const active = steps.filter((s) => s.state !== 'SKIPPED'); const late = active.filter((s) => s.state === 'LATE'); const done = active.filter((s) => s.state === 'DONE' || s.state === 'DONE_LATE');
  const max = (list: typeof active) => Math.max(0, ...list.map((s) => s.lateDays));
  if (late.length) return { state: 'LATE', lateDays: max(late) };
  if (active.length && done.length === active.length) return max(done) ? { state: 'DONE_LATE', lateDays: max(done) } : { state: 'DONE', lateDays: 0 };
  return { state: done.length ? 'FOLLOW' : active.some((s) => s.state === 'WAITING') ? 'WAITING' : 'NO_DATE', lateDays: 0 };
}

export interface Op { group: string; state: StepState; lateDays: number }
export interface Rate { label: string; total: number; onTime: number; doneLate: number; overdue: number; waiting: number; rate: number | null; avgLate: number | null }
// نسبة الالتزام = المنجز في موعده ÷ كل ما حان حسابه (المنجز + ما تجاوز موعده ولم يُنجز). ما لم يحن موعده لا يدخل في النسبة.
export function rateOf(label: string, ops: Array<Omit<Op, 'group'>>): Rate {
  const n = (s: StepState) => ops.filter((o) => o.state === s).length; const onTime = n('DONE'), doneLate = n('DONE_LATE'), overdue = n('LATE'); const due = onTime + doneLate + overdue; const late = doneLate + overdue;
  return { label, total: ops.filter((o) => o.state !== 'SKIPPED').length, onTime, doneLate, overdue, waiting: n('WAITING') + n('NO_DATE'), rate: due ? Math.round((onTime / due) * 100) : null, avgLate: late ? Math.round((ops.reduce((a, o) => a + o.lateDays, 0) / late) * 10) / 10 : null };
}
export function ratesBy(ops: Op[]): Rate[] {
  const groups = new Map<string, Op[]>(); for (const o of ops) groups.set(o.group, [...(groups.get(o.group) ?? []), o]);
  return [...groups].map(([label, list]) => rateOf(label, list)).sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || b.overdue - a.overdue || a.label.localeCompare(b.label, 'ar'));
}
