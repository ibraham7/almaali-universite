import { describe, expect, it } from 'vitest';
import { amountInRange, installmentState, registrationCleared, validatePlan } from './finance-calc.js';

const ok = [{ number: 1, minAmount: 100, maxAmount: 300, dueDate: '2027-01-10', requiredForRegistration: true }, { number: 2, minAmount: 100, maxAmount: 300, dueDate: '2027-03-01', requiredForRegistration: false }];

describe('finance-calc', () => {
  it('validates plans', () => {
    expect(validatePlan(ok)).toBeNull();
    expect(validatePlan([])).not.toBeNull();
    expect(validatePlan([{ ...ok[0], minAmount: 500 }])).toMatch(/الحد الأدنى/);
    expect(validatePlan([ok[0], { ...ok[0] }])).toMatch(/مكررة/);
    expect(validatePlan([ok[0], { ...ok[1], dueDate: '2026-12-01' }])).toMatch(/قبل موعد/);
    expect(validatePlan([{ ...ok[0], dueDate: 'x' }])).toMatch(/مطلوب/);
  });
  it('computes installment states', () => {
    expect(installmentState(true, '2027-01-10', '2027-02-01')).toBe('PAID');
    expect(installmentState(false, '2027-01-10', '2027-01-10')).toBe('DUE');
    expect(installmentState(false, '2027-01-10', '2027-01-11')).toBe('OVERDUE');
  });
  it('range and clearance', () => {
    expect(amountInRange(100, 100, 300)).toBe(true);
    expect(amountInRange(99, 100, 300)).toBe(false);
    expect(registrationCleared([])).toBe(true);
    expect(registrationCleared([{ requiredForRegistration: true, paid: false }, { requiredForRegistration: false, paid: false }])).toBe(false);
    expect(registrationCleared([{ requiredForRegistration: true, paid: true }, { requiredForRegistration: false, paid: false }])).toBe(true);
  });
});
