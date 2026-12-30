import { tr, trLater, trNow, type Message } from '../i18n/index.js';
// حسابات مكتب الجودة: دوال خالصة بلا قاعدة بيانات.
export type Rating = 'MET' | 'PARTIAL' | 'NOT_MET' | 'NA';
export const RATINGS: Record<Rating, string> = { MET: 'مستوفٍ', PARTIAL: 'مستوفٍ جزئياً', NOT_MET: 'غير مستوفٍ', NA: 'لا ينطبق' };
export const isRating = (v: unknown): v is Rating => typeof v === 'string' && Object.hasOwn(RATINGS, v);
const POINTS: Record<Exclude<Rating, 'NA'>, number> = { MET: 100, PARTIAL: 50, NOT_MET: 0 };
const round1 = (n: number) => Math.round(n * 10) / 10;

// نتيجة مرجّحة بأوزان المتطلبات؛ «لا ينطبق» خارج الحساب.
export function scoreOf(items: Array<{ weight: number; rating: string | null }>): number | null {
  let sum = 0; let of = 0;
  for (const i of items) { if (!isRating(i.rating) || i.rating === 'NA') continue; sum += POINTS[i.rating] * i.weight; of += i.weight; }
  return of ? round1(sum / of) : null;
}

const DAY = 86_400_000;
// تاريخ كما يُكتب في الموقع: 24/12/2026.
export const showDay = (d: string | null) => (d ? d.split('-').reverse().map(Number).join('/') : '');
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

// مرحلة التذكير الحالية: قبل الموعد بـ 7 و3 أيام ويوم، وفي يومه، ثم بعد التأخر بيوم و3 أيام و7، وبعدها كل أسبوع.
export function reminderStage(due: string, today: string): number | null {
  const left = daysBetween(today, due);
  if (left > 7) return null;
  if (left >= 0) return left > 3 ? 7 : left > 1 ? 3 : left;
  const late = -left;
  return late < 3 ? -1 : late < 7 ? -3 : -Math.floor(late / 7) * 7;
}
export const reminderMessage = (left: number): Message => (left > 2 ? trLater('quality:leftDaysLeft', { left }) : left === 2 ? trLater('quality:text2DaysLeft') : left === 1 ? trLater('quality:text1DayLeft') : left === 0 ? trLater('quality:dueToday') : left === -1 ? trLater('quality:text1DayOverdue') : left === -2 ? trLater('quality:text2DaysOverdue') : trLater('quality:v0V1Overdue', { v0: -left, v1: -left <= 10 ? trLater('quality:days') : trLater('quality:days2') }));
export const reminderText = (left: number) => trNow(reminderMessage(left));

// نسبة تحقق المؤشر. مع قيمة ابتدائية تُقاس المسافة المقطوعة منها إلى المستهدف.
export function achievement(k: { direction: string; baseline: number | null; target: number }, value: number | null): number | null {
  if (value === null) return null;
  const reached = k.direction === 'DOWN' ? value <= k.target : value >= k.target;
  if (reached) return 100;
  const { baseline: b, target: t } = k;
  const towards = b !== null && (k.direction === 'DOWN' ? b > t : b < t);
  const p = towards ? ((value - b!) / (t - b!)) * 100 : k.direction === 'DOWN' ? (value > 0 ? (t / value) * 100 : 0) : t > 0 ? (value / t) * 100 : 0;
  return round1(Math.min(99.9, Math.max(0, p)));
}
export const kpiState = (p: number | null) => (p === null ? 'NONE' : p >= 100 ? 'ACHIEVED' : p >= 80 ? 'NEAR' : 'BEHIND');

export const EDITABLE = ['OPEN', 'RETURNED'];
export const PENDING_UNIT = ['OPEN', 'UNIT_REVIEW', 'RETURNED'];
export const isLate = (a: { status: string; dueOn: string }, today: string) => PENDING_UNIT.includes(a.status) && a.dueOn < today;
// التزمت الوحدة بالموعد؟ يُثبَّت عند أول تسليم فلا يغيّره تمديد لاحق. null: لم يحن الموعد ولم تُسلّم بعد.
export const onTime = (a: { dueOn: string; firstOnTime: boolean | null }, today: string): boolean | null => a.firstOnTime ?? (a.dueOn < today ? false : null);

// ما ينقص الاستجابة قبل إرسالها: كل متطلب يحتاج تقديراً ذاتياً وشرحاً أو دليلاً، والدليل الإلزامي لا يُستغنى عنه.
export function missing(r: { evidenceRequired: boolean }, a: { text: string | null; selfRating: string | null; docs: number } | undefined): string | null {
  if (!a || !isRating(a.selfRating)) return tr('quality:setTheSelfAssessmentRating');
  if (a.selfRating === 'NA') return a.text ? null : tr('quality:giveTheReasonItDoesNotApply');
  if (r.evidenceRequired && !a.docs && a.selfRating !== 'NOT_MET') return tr('quality:attachEvidence');
  return a.text || a.docs ? null : tr('quality:enterAnExplanationOrAttachEvidence');
}
