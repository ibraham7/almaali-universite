import { describe, expect, it } from 'vitest';
import { dayResult, isDay, leaveDaysCount, leaveError, loadRows, loadStatus, monthRange, monthsBetween, payCalc, type PayInput } from './hr-calc.js';
import { DEFAULT_PAY_RULES, LOOKUP_KINDS, LOOKUP_SEEDS } from './hr-defs.js';

// 2027-01-03 يوم أحد
const schedule = { days: [0, 1, 2, 3, 4].map((day) => ({ day, start: '08:00', end: '15:00' })), graceMinutes: 15 };
const none = new Set<string>();
const punch = (checkIn: string | null, checkOut: string | null) => ({ checkIn, checkOut, absent: false, excused: false });

describe('dates', () => {
  it('rejects impossible dates and computes ranges', () => {
    expect(isDay('2027-02-30')).toBe(false);
    expect(monthRange('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(monthsBetween('2027-01-15', '2027-07-14')).toBe(5);
    expect(monthsBetween('2027-01-15', '2027-07-15')).toBe(6);
  });
});

describe('leaves', () => {
  it('counts working days only unless the type counts holidays', () => {
    expect(leaveDaysCount('2027-01-03', '2027-01-10', schedule, none, false)).toBe(6);
    expect(leaveDaysCount('2027-01-03', '2027-01-10', schedule, new Set(['2027-01-04']), false)).toBe(5);
    expect(leaveDaysCount('2027-01-03', '2027-01-10', schedule, none, true)).toBe(8);
  });
  const rule = { unit: 'DAY', annualBalance: 21, maxPerRequest: 10, maxTimesPerYear: 2, minServiceMonths: 6, category: null, gender: null };
  const req = { amount: 3, from: '2027-08-01', serviceFrom: '2027-01-01', category: 'ADMIN', gender: 'MALE', remaining: 21, timesThisYear: 0 };
  it('applies eligibility conditions', () => {
    expect(leaveError(rule, req)).toBeNull();
    expect(leaveError(rule, { ...req, amount: 0 })).toContain('أيام عمل');
    expect(leaveError(rule, { ...req, amount: 11 })).toContain('الحد الأقصى');
    expect(leaveError(rule, { ...req, from: '2027-03-01' })).toContain('المباشرة');
    expect(leaveError(rule, { ...req, serviceFrom: null })).toContain('المباشرة');
    expect(leaveError(rule, { ...req, remaining: 2 })).toContain('المتبقي 2');
    expect(leaveError(rule, { ...req, timesThisYear: 2 })).toContain('عدد مرات');
    expect(leaveError({ ...rule, category: 'ACADEMIC' }, req)).toContain('فئتك');
    expect(leaveError({ ...rule, gender: 'FEMALE' }, req)).toContain('للموظفات');
  });
});

describe('attendance', () => {
  it('computes worked hours, lateness with grace, and early leave', () => {
    expect(dayResult('2027-01-03', punch('08:10', '15:00'), schedule, none, false)).toMatchObject({ state: 'PRESENT', lateMinutes: 0, workedMinutes: 410 });
    expect(dayResult('2027-01-03', punch('08:30', '14:00'), schedule, none, false)).toMatchObject({ state: 'LATE_EARLY', lateMinutes: 30, earlyMinutes: 60 });
    expect(dayResult('2027-01-03', punch('08:00', '16:30'), schedule, none, false)).toMatchObject({ state: 'PRESENT', extraMinutes: 90 });
    expect(dayResult('2027-01-03', punch('08:00', null), schedule, none, false).state).toBe('INCOMPLETE');
  });
  it('approved hourly permission covers lateness then early leave', () => {
    expect(dayResult('2027-01-03', punch('09:00', '15:00'), schedule, none, false, 60)).toMatchObject({ state: 'PRESENT', lateMinutes: 0 });
    expect(dayResult('2027-01-03', punch('08:30', '14:00'), schedule, none, false, 90)).toMatchObject({ state: 'PRESENT', earlyMinutes: 0 });
  });
  it('leave, holiday and off days are not absences; absence is only what was recorded', () => {
    const absent = { checkIn: null, checkOut: null, absent: true, excused: false };
    expect(dayResult('2027-01-03', absent, schedule, none, true).state).toBe('LEAVE');
    expect(dayResult('2027-01-03', absent, schedule, new Set(['2027-01-03']), false).state).toBe('HOLIDAY');
    expect(dayResult('2027-01-08', absent, schedule, none, false).state).toBe('OFF');
    expect(dayResult('2027-01-03', absent, schedule, none, false).state).toBe('ABSENT');
    expect(dayResult('2027-01-03', { ...absent, excused: true }, schedule, none, false).state).toBe('EXCUSED');
    expect(dayResult('2027-01-03', null, schedule, none, false).state).toBe('NONE');
  });
  it('work on a holiday is all extra time', () => {
    expect(dayResult('2027-01-03', punch('09:00', '11:00'), schedule, new Set(['2027-01-03']), false)).toMatchObject({ state: 'PRESENT', extraMinutes: 120, requiredMinutes: 0 });
  });
});

describe('teaching load', () => {
  const slot = (day: string, start: string, end: string) => ({ day, start, end });
  it('sums slots, falls back to credits, and counts a joint lecture once', () => {
    const rows = loadRows([
      { id: 'a', title: 'أ', credits: 3, slots: [slot('SUNDAY', '08:00', '10:00'), slot('MONDAY', '08:00', '09:00')], override: null },
      { id: 'b', title: 'ب', credits: 3, slots: [slot('SUNDAY', '08:00', '10:00')], override: null },
      { id: 'c', title: 'ج', credits: 2, slots: [], override: null },
      { id: 'd', title: 'د', credits: 2, slots: [], override: 4 },
    ]);
    expect(rows.map((r) => r.hours)).toEqual([3, 0, 2, 4]);
    expect(rows[1].shared).toBe(true);
    expect(rows[3]).toMatchObject({ overridden: true, auto: 2 });
  });
  it('compares with the quota', () => {
    expect(loadStatus(14, 12)).toEqual({ state: 'OVER', diff: 2 });
    expect(loadStatus(10, 12)).toEqual({ state: 'UNDER', diff: -2 });
    expect(loadStatus(12, 12).state).toBe('FULL');
    expect(loadStatus(12, null).state).toBe('NO_QUOTA');
  });
});

describe('payroll', () => {
  const base: PayInput = { basic: 3000, fixedAllowances: 200, taxRate: 10, items: [], absentDays: 0, unpaidLeaveDays: 0, lateMinutes: 0, dayMinutes: 420, serviceDays: 30, calendarDays: 30, rules: DEFAULT_PAY_RULES };
  it('matches the plain formula when there is nothing extra', () => {
    expect(payCalc(base)).toMatchObject({ basic: 3000, allowances: 200, tax: 320, deductions: 0, net: 2880 });
  });
  it('adds allowances (amount and percent) and deducts absence and unpaid leave', () => {
    const r = payCalc({ ...base, items: [{ name: 'بدل نقل', effect: 'ADD', mode: 'AMOUNT', value: 100 }, { name: 'تأمينات', effect: 'DEDUCT', mode: 'PERCENT', value: 7 }], absentDays: 2, unpaidLeaveDays: 1 });
    expect(r.allowances).toBe(300);
    expect(r.deductions).toBe(210 + 200 + 100);
    expect(r.net).toBe(round(3300 - 330 - 510));
  });
  it('rules can switch deductions off, and lateness on', () => {
    expect(payCalc({ ...base, absentDays: 2, rules: { ...DEFAULT_PAY_RULES, deductAbsence: false } }).deductions).toBe(0);
    expect(payCalc({ ...base, lateMinutes: 210 }).deductions).toBe(0);
    expect(payCalc({ ...base, lateMinutes: 210, rules: { ...DEFAULT_PAY_RULES, deductLate: true } }).deductions).toBe(50);
  });
  it('prorates a partial month and never goes below zero', () => {
    expect(payCalc({ ...base, serviceDays: 15 })).toMatchObject({ basic: 1500, allowances: 100 });
    const r = payCalc({ ...base, absentDays: 60 });
    expect(r.net).toBe(0);
    expect(r.uncollected).toBe(6000 - 2880);
  });
});
const round = (n: number) => Math.round(n * 100) / 100;

describe('defs', () => {
  it('every seeded value uses a known list and a known effect', () => {
    for (const [kind, seeds] of Object.entries(LOOKUP_SEEDS)) {
      const def = LOOKUP_KINDS[kind];
      expect(def, kind).toBeTruthy();
      for (const [name, meta] of seeds) for (const f of def.meta) if (f.options) expect(Object.keys(f.options), `${kind}/${name}`).toContain((meta as Record<string, string>)[f.key]);
    }
  });
});
