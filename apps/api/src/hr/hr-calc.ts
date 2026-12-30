// قواعد حساب نقية للموارد البشرية: أيام الإجازة، الدوام، العبء التدريسي، والراتب. كل التواريخ «YYYY-MM-DD» والأوقات «HH:MM».
import { tr } from '../i18n/index.js';
import type { PayRules } from './hr-defs.js';

const DAY = 86_400_000;
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toDate(s).getTime()) && iso(toDate(s)) === s;
export const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const weekday = (s: string) => toDate(s).getUTCDay();
export function eachDay(from: string, to: string) {
  const out: string[] = [];
  for (let t = toDate(from).getTime(); t <= toDate(to).getTime() && out.length < 1000; t += DAY) out.push(iso(new Date(t)));
  return out;
}
export const monthRange = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: iso(new Date(Date.UTC(y, m, 0))) };
};
// عدد الأشهر الكاملة بين تاريخين.
export function monthsBetween(from: string, to: string) {
  const a = toDate(from), b = toDate(to);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
}

export interface ScheduleDay { day: number; start: string; end: string }
export interface Schedule { days: ScheduleDay[]; graceMinutes: number }
export type Holidays = Set<string>;

export const isWorkday = (date: string, schedule: Schedule | null, holidays: Holidays) => !holidays.has(date) && (!schedule || schedule.days.some((d) => d.day === weekday(date)));

// أيام الإجازة المحسوبة: أيام العمل فقط، إلا إن كان النوع يحسب العطل ضمن المدة.
export const leaveDaysCount = (from: string, to: string, schedule: Schedule | null, holidays: Holidays, countHolidays: boolean) =>
  eachDay(from, to).filter((d) => countHolidays || isWorkday(d, schedule, holidays)).length;

/* ---------- استحقاق الإجازة ---------- */

export interface LeaveRule { unit: string; annualBalance: number | null; maxPerRequest: number | null; maxTimesPerYear: number | null; minServiceMonths: number; category: string | null; gender: string | null }
export function leaveError(rule: LeaveRule, r: { amount: number; from: string; serviceFrom: string | null; category: string; gender: string | null; remaining: number | null; timesThisYear: number }): string | null {
  const unit = rule.unit === 'HOUR' ? tr('hr:hours') : tr('hr:days');
  if (rule.category && rule.category !== r.category) return tr('hr:thisTypeIsNotAvailableForYour');
  if (rule.gender && rule.gender !== r.gender) return rule.gender === 'FEMALE' ? tr('hr:thisTypeIsAvailableToFemaleEmployees') : tr('hr:thisTypeIsAvailableToMaleEmployees');
  if (r.amount <= 0) return rule.unit === 'HOUR' ? tr('hr:thePermitDurationIsNotValid') : tr('hr:thereAreNoWorkingDaysInThis');
  if (rule.maxPerRequest != null && r.amount > rule.maxPerRequest) return tr('hr:theMaximumForOneRequestIsMaxperrequest', { maxPerRequest: rule.maxPerRequest, unit });
  if (rule.minServiceMonths > 0) {
    if (!r.serviceFrom) return tr('hr:theStartOfWorkDateIsNot');
    if (monthsBetween(r.serviceFrom, r.from) < rule.minServiceMonths) return tr('hr:thisTypeBecomesAvailableMinservicemonthsMonthsAfter', { minServiceMonths: rule.minServiceMonths });
  }
  if (rule.maxTimesPerYear != null && r.timesThisYear >= rule.maxTimesPerYear) return tr('hr:youHaveReachedTheMaximumNumberOf', { maxTimesPerYear: rule.maxTimesPerYear });
  if (r.remaining != null && r.amount > r.remaining) return tr('hr:theRemainingBalanceIsNotEnoughRemaining', { remaining: r.remaining, unit, amount: r.amount });
  return null;
}

/* ---------- الدوام ---------- */

export interface Punch { checkIn: string | null; checkOut: string | null; absent: boolean; excused: boolean }
export type DayState = 'PRESENT' | 'LATE' | 'EARLY' | 'LATE_EARLY' | 'INCOMPLETE' | 'ABSENT' | 'EXCUSED' | 'LEAVE' | 'HOLIDAY' | 'OFF' | 'NONE';
export interface DayResult { state: DayState; workedMinutes: number; lateMinutes: number; earlyMinutes: number; extraMinutes: number; requiredMinutes: number }

// حساب يوم: الحضور يغلب، ثم الإجازة، ثم العطلة، ثم الغياب المثبَّت. السماح يُعفي من التأخير إن لم يتجاوزه.
// excusedMinutes: دقائق الأذونات المعتمدة لهذا اليوم، تُطرح من التأخير ثم من الخروج المبكر.
export function dayResult(date: string, punch: Punch | null, schedule: Schedule | null, holidays: Holidays, onLeave: boolean, excusedMinutes = 0): DayResult {
  const plan = schedule?.days.find((d) => d.day === weekday(date)) ?? null;
  const work = plan && !holidays.has(date) && !onLeave;
  const requiredMinutes = work ? minutes(plan.end) - minutes(plan.start) : 0;
  const base = { workedMinutes: 0, lateMinutes: 0, earlyMinutes: 0, extraMinutes: 0, requiredMinutes };
  if (punch && !punch.absent && (punch.checkIn || punch.checkOut)) {
    let late = 0, early = 0;
    const grace = schedule?.graceMinutes ?? 0;
    if (work && punch.checkIn) { const m = minutes(punch.checkIn) - minutes(plan.start); late = m > grace ? m : 0; }
    if (work && punch.checkOut) { const m = minutes(plan.end) - minutes(punch.checkOut); early = m > 0 ? m : 0; }
    const cutLate = Math.min(late, excusedMinutes); late -= cutLate; early = Math.max(0, early - (excusedMinutes - cutLate));
    if (!punch.checkIn || !punch.checkOut) return { ...base, state: 'INCOMPLETE', lateMinutes: late, earlyMinutes: early };
    const worked = Math.max(0, minutes(punch.checkOut) - minutes(punch.checkIn));
    const state: DayState = late && early ? 'LATE_EARLY' : late ? 'LATE' : early ? 'EARLY' : 'PRESENT';
    return { ...base, state, workedMinutes: worked, lateMinutes: late, earlyMinutes: early, extraMinutes: Math.max(0, worked - requiredMinutes) };
  }
  if (onLeave) return { ...base, state: 'LEAVE' };
  if (holidays.has(date)) return { ...base, state: 'HOLIDAY' };
  if (schedule && !plan) return { ...base, state: 'OFF' };
  if (punch?.absent) return { ...base, state: punch.excused ? 'EXCUSED' : 'ABSENT' };
  return { ...base, state: 'NONE' };
}

/* ---------- العبء التدريسي ---------- */

export interface LoadSection { id: string; title: string; credits: number; slots: Array<{ day: string; start: string; end: string }>; override: number | null }
export interface LoadRow { id: string; title: string; hours: number; auto: number; basis: 'SLOTS' | 'CREDITS'; shared: boolean; overridden: boolean }

// ساعات كل شعبة = مجموع مدد محاضراتها الأسبوعية؛ وإن لم تُجدول بعد فالساعات المعتمدة للمقرر.
// محاضرة مشتركة لأكثر من شعبة (نفس المدرّس واليوم والوقت) تُحتسب مرة واحدة فقط.
export function loadRows(sections: LoadSection[]): LoadRow[] {
  const seen = new Set<string>();
  return sections.map((s) => {
    let mins = 0, shared = false;
    for (const x of s.slots) {
      const key = `${x.day}|${x.start}|${x.end}`;
      if (seen.has(key)) { shared = true; continue; }
      seen.add(key); mins += Math.max(0, minutes(x.end) - minutes(x.start));
    }
    const auto = s.slots.length ? round2(mins / 60) : s.credits;
    return { id: s.id, title: s.title, auto, hours: s.override ?? auto, basis: s.slots.length ? 'SLOTS' : 'CREDITS', shared, overridden: s.override != null };
  });
}
export function loadStatus(total: number, quota: number | null) {
  if (quota == null) return { state: 'NO_QUOTA' as const, diff: 0 };
  const diff = round2(total - quota);
  return { state: diff > 0 ? ('OVER' as const) : diff < 0 ? ('UNDER' as const) : ('FULL' as const), diff };
}

/* ---------- الراتب ---------- */

export interface PayItemInput { name: string; effect: 'ADD' | 'DEDUCT'; mode: string; value: number }
export interface PayInput {
  basic: number; fixedAllowances: number; taxRate: number; items: PayItemInput[];
  absentDays: number; unpaidLeaveDays: number; lateMinutes: number; dayMinutes: number;
  // أيام الاستحقاق ضمن الشهر لمن باشر أو انتهت خدمته خلاله، وعدد أيام الشهر.
  serviceDays: number; calendarDays: number; rules: PayRules;
}
export interface PayDetail { name: string; amount: number; effect: 'ADD' | 'DEDUCT' }

export function payCalc(i: PayInput) {
  const part = i.rules.prorate && i.serviceDays < i.calendarDays ? Math.max(0, i.serviceDays) / i.calendarDays : 1;
  const basic = round2(i.basic * part);
  const details: PayDetail[] = [];
  if (part < 1) details.push({ name: `راتب ${i.serviceDays} يوم من ${i.calendarDays}`, amount: basic, effect: 'ADD' });
  const fixed = round2(i.fixedAllowances * part);
  if (fixed > 0) details.push({ name: 'بدلات ثابتة', amount: fixed, effect: 'ADD' });
  let allowances = fixed, deductions = 0;
  for (const it of i.items) {
    const amount = round2(it.mode === 'PERCENT' ? (basic * it.value) / 100 : it.value);
    if (amount <= 0) continue;
    details.push({ name: it.name, amount, effect: it.effect });
    if (it.effect === 'ADD') allowances += amount; else deductions += amount;
  }
  const daily = i.rules.monthDays > 0 ? i.basic / i.rules.monthDays : 0;
  const cut = (name: string, value: number) => { const amount = round2(value); if (amount > 0) { details.push({ name, amount, effect: 'DEDUCT' }); deductions += amount; } };
  if (i.rules.deductAbsence) cut(`غياب ${i.absentDays} يوم`, (i.absentDays * daily * i.rules.absenceDayPercent) / 100);
  if (i.rules.deductUnpaidLeave) cut(`إجازة غير مدفوعة ${round2(i.unpaidLeaveDays)} يوم`, i.unpaidLeaveDays * daily);
  if (i.rules.deductLate && i.dayMinutes > 0) cut(`تأخير ${i.lateMinutes} دقيقة`, (i.lateMinutes / i.dayMinutes) * daily);
  allowances = round2(allowances);
  const gross = round2(basic + allowances);
  const tax = round2((gross * i.taxRate) / 100);
  const wanted = round2(deductions);
  // لا ينزل الصافي تحت الصفر: يُحسم الممكن فقط ويظهر الباقي في التفصيل.
  const applied = Math.max(0, Math.min(wanted, round2(gross - tax)));
  return { basic, allowances, tax, deductions: applied, uncollected: round2(wanted - applied), net: round2(gross - tax - applied), details };
}
