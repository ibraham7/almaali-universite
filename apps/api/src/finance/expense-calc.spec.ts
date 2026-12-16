import { describe, expect, it } from 'vitest';
import { isOverdue, remainingOf } from './expense-calc.js';

describe('expense-calc', () => {
  it('remaining', () => { expect(remainingOf(100, 30.5)).toBe(69.5); expect(remainingOf(100, 120)).toBe(0); });
  it('overdue only when approved, unpaid and past due', () => {
    const now = new Date('2026-05-10T10:00:00Z');
    expect(isOverdue('APPROVED', new Date('2026-05-09T00:00:00Z'), 10, now)).toBe(true);
    expect(isOverdue('APPROVED', new Date('2026-05-10T00:00:00Z'), 10, now)).toBe(false);
    expect(isOverdue('PENDING', new Date('2026-05-01T00:00:00Z'), 10, now)).toBe(false);
    expect(isOverdue('APPROVED', new Date('2026-05-01T00:00:00Z'), 0, now)).toBe(false);
    expect(isOverdue('APPROVED', null, 10, now)).toBe(false);
  });
});
