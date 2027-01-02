import { describe, expect, it } from 'vitest';
import { amountInRange, installmentLimits, installmentState, registrationCleared, validatePlan } from './finance-calc.js';

const ok = [{ number: 1, minAmount: 100, dueDate: '2027-01-10', requiredForRegistration: true }, { number: 2, minAmount: 0, dueDate: '2027-03-01', requiredForRegistration: false }];

describe('finance-calc', () => {
  it('validates plans', () => {
    expect(validatePlan(ok)).toBeNull();
    expect(validatePlan([])).not.toBeNull();
    expect(validatePlan([{ ...ok[0], minAmount: 0 }, ok[1]])).toMatch(/الحد الأدنى/);
    expect(validatePlan([ok[0], { ...ok[0] }])).toMatch(/مكررة/);
    expect(validatePlan([ok[0], { ...ok[1], dueDate: '2026-12-01' }])).toMatch(/قبل موعد/);
    expect(validatePlan([{ ...ok[0], dueDate: 'x' }])).toMatch(/مطلوب/);
  });
  it('computes installment states', () => {
    expect(installmentState(true, '2027-01-10', '2027-02-01')).toBe('PAID');
    expect(installmentState(false, '2027-01-10', '2027-01-10')).toBe('DUE');
    expect(installmentState(false, '2027-01-10', '2027-01-11')).toBe('OVERDUE');
  });
  it('limits come from the semester fees: a minimum for the first, and the last is exactly what remains', () => {
    const none = new Set<number>(); const first = new Set([1]);
    expect(installmentLimits(ok, 1, none, { total: 450, paid: 0 })).toEqual({ min: 100, max: 450, settled: false, blocked: null });
    expect(installmentLimits(ok, 2, first, { total: 450, paid: 200 })).toEqual({ min: 250, max: 250, settled: false, blocked: null });
    expect(installmentLimits(ok, 2, none, { total: 450, paid: 0 }).blocked).toBe('EARLIER_FIRST');
    // الرسوم لم تُعرف بعد: الأولى بلا سقف، والأخيرة تنتظر.
    expect(installmentLimits(ok, 1, none, { total: null, paid: 0 })).toEqual({ min: 100, max: null, settled: false, blocked: null });
    expect(installmentLimits(ok, 2, first, { total: null, paid: 200 }).blocked).toBe('FEES_UNKNOWN');
    // رسوم أقل من الحد الأدنى، ومن سدّد كل شيء.
    expect(installmentLimits(ok, 1, none, { total: 60, paid: 0 })).toMatchObject({ min: 60, max: 60 });
    expect(installmentLimits(ok, 2, first, { total: 450, paid: 450 }).settled).toBe(true);
    expect(installmentLimits(ok, 2, first, { total: 450, paid: 500 }).settled).toBe(true);
    expect(installmentLimits([ok[0]], 1, none, { total: 450, paid: 0 })).toMatchObject({ min: 100, max: 450 });
  });
  it('range and clearance', () => {
    expect(amountInRange(100, 100, 300)).toBe(true);
    expect(amountInRange(99, 100, 300)).toBe(false);
    expect(amountInRange(9999, 100, null)).toBe(true);
    expect(registrationCleared([])).toBe(true);
    expect(registrationCleared([{ requiredForRegistration: true, paid: false }, { requiredForRegistration: false, paid: false }])).toBe(false);
    expect(registrationCleared([{ requiredForRegistration: true, paid: true }, { requiredForRegistration: false, paid: false }])).toBe(true);
  });
});
