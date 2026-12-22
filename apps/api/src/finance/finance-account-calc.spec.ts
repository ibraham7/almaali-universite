import { describe, expect, it } from 'vitest';
import { adjustmentAmount, balanceOf, receivableAge, resolvePrice, type PriceRow } from './finance-account-calc.js';

const row = (o: Partial<PriceRow>): PriceRow => ({ id: 'x', scopeType: 'UNIVERSITY', scopeId: null, levelNumber: null, pricePerHour: 100, effectiveFrom: '2026-01-01', cancelled: false, ...o });
const T = { collegeId: 'c', departmentId: 'd', programId: 'p', levelNumber: 2 };

describe('resolvePrice', () => {
  it('most specific scope wins', () => {
    const rows = [row({ id: 'u' }), row({ id: 'c', scopeType: 'COLLEGE', scopeId: 'c', pricePerHour: 120 }), row({ id: 'p', scopeType: 'PROGRAM', scopeId: 'p', pricePerHour: 150 })];
    expect(resolvePrice(rows, T, '2026-09-01')?.id).toBe('p');
    expect(resolvePrice(rows, { collegeId: 'c' }, '2026-09-01')?.id).toBe('c');
    expect(resolvePrice(rows, { collegeId: 'z' }, '2026-09-01')?.id).toBe('u');
  });
  it('level-specific beats general in same scope; wrong level ignored', () => {
    const rows = [row({ id: 'g', scopeType: 'PROGRAM', scopeId: 'p' }), row({ id: 'l2', scopeType: 'PROGRAM', scopeId: 'p', levelNumber: 2 }), row({ id: 'l3', scopeType: 'PROGRAM', scopeId: 'p', levelNumber: 3 })];
    expect(resolvePrice(rows, T, '2026-09-01')?.id).toBe('l2');
    expect(resolvePrice(rows, { ...T, levelNumber: 1 }, '2026-09-01')?.id).toBe('g');
  });
  it('respects effective date, latest wins, cancelled ignored', () => {
    const rows = [row({ id: 'old', effectiveFrom: '2026-01-01', pricePerHour: 100 }), row({ id: 'new', effectiveFrom: '2026-09-01', pricePerHour: 130 }), row({ id: 'bad', effectiveFrom: '2026-10-01', cancelled: true })];
    expect(resolvePrice(rows, T, '2026-08-31')?.id).toBe('old');
    expect(resolvePrice(rows, T, '2026-12-01')?.id).toBe('new');
    expect(resolvePrice([], T, '2026-12-01')).toBeNull();
  });
});

describe('account maths', () => {
  it('balance', () => expect(balanceOf({ charges: [1000, 200.5], adjustments: [300], payments: [400] })).toEqual({ due: 1200.5, adjusted: 300, paid: 400, balance: 500.5 }));
  it('adjustments', () => {
    expect(adjustmentAmount('EXEMPTION_FULL', 800)).toEqual({ ok: true, amount: 800 });
    expect(adjustmentAmount('EXEMPTION_FULL', 0).ok).toBe(false);
    expect(adjustmentAmount('DISCOUNT', 1000, null, 10)).toEqual({ ok: true, amount: 100 });
    expect(adjustmentAmount('DISCOUNT', 500, null, 10, 1050)).toEqual({ ok: true, amount: 105 });
    expect(adjustmentAmount('EXEMPTION_PARTIAL', 100, 150).ok).toBe(false);
    expect(adjustmentAmount('SETTLEMENT', 100, 150).ok).toBe(true);
    expect(adjustmentAmount('DISCOUNT', 100, null, 120).ok).toBe(false);
  });
});

describe('receivableAge', () => {
  const D = (s: string) => new Date(`${s}T00:00:00Z`); const plan = [{ number: 1, dueDate: D('2026-10-01') }, { number: 2, dueDate: D('2026-12-01') }, { number: 3, dueDate: D('2027-02-01') }];
  it('counts from the oldest unpaid due installment', () => {
    expect(receivableAge(plan, new Set(), D('2026-12-22'))).toEqual({ days: 82, missing: [1, 2], bucket: 'D90' });
    expect(receivableAge(plan, new Set([1]), D('2026-12-22'))).toEqual({ days: 21, missing: [2], bucket: 'D30' });
  });
  it('due today, all paid, or no plan is not late', () => {
    expect(receivableAge(plan, new Set([1]), D('2026-12-01')).bucket).toBe('NOT_DUE');
    expect(receivableAge(plan, new Set([1, 2]), D('2026-12-22')).days).toBe(0);
    expect(receivableAge([], new Set(), D('2026-12-22')).bucket).toBe('NOT_DUE');
  });
});
