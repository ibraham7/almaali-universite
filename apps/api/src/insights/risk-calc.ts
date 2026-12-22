import type { Standing } from '../exams/standing-calc.js';

export type RiskKind = 'ABSENCE' | 'STANDING' | 'FAILED' | 'UNREGISTERED';
export interface Risk { kind: RiskKind; high: boolean; text: string }
export interface RiskInput {
  absences: Array<{ course: string; held: number; percent: number | null }>;
  absenceFrom: number; deprivation: number | null;
  standing: Standing; cumGpa: number | null; streak: number;
  failedLast: number; registered: boolean; openedThisTerm: boolean;
}
// أقل من ذلك لا تُبنى عليه نسبة غياب (محاضرة واحدة = 100%).
export const MIN_LECTURES = 3;

// أسباب الإنذار المبكر لطالب. تنبيه للمتابعة فقط، لا قرار ولا حرمان.
export function risksOf(x: RiskInput): Risk[] {
  const out: Risk[] = [];
  for (const a of x.absences) {
    if (a.percent === null || a.held < MIN_LECTURES || a.percent < x.absenceFrom) continue;
    const over = x.deprivation !== null && a.percent >= x.deprivation;
    out.push({ kind: 'ABSENCE', high: over, text: `غياب ${a.percent}% في «${a.course}»${over ? ' (بلغ نسبة الحرمان)' : ''}` });
  }
  if (x.standing === 'REVIEW') out.push({ kind: 'STANDING', high: true, text: `المعدل التراكمي ${x.cumGpa} تحت حدّ الإنذار منذ ${x.streak} فصول` });
  else if (x.standing === 'PROBATION') out.push({ kind: 'STANDING', high: x.streak > 1, text: `المعدل التراكمي ${x.cumGpa} دون الحدّ المقبول` });
  if (x.failedLast >= 2) out.push({ kind: 'FAILED', high: x.failedLast >= 3, text: `رسب في ${x.failedLast} مقررات بآخر فصل له نتائج` });
  if (!x.registered && x.openedThisTerm) out.push({ kind: 'UNREGISTERED', high: false, text: 'لم يسجّل مقررات فصله الحالي' });
  return out;
}
