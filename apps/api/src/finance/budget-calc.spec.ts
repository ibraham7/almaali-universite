import { describe, expect, it } from 'vitest';
import { alertLevelOf, budgetHealth, budgetRow, cashFlow, payrollLine } from './budget-calc.js';

describe('budget-calc', () => {
  it('computes payroll line', () => {
    const l = payrollLine({ basic: 1000, allowances: 200, taxRate: 10, advanceRecovery: 100, otherDeductions: 20 });
    expect(l).toMatchObject({ gross: 1200, tax: 120, net: 960 });
    expect(payrollLine({ basic: 100, allowances: 0, taxRate: 0, advanceRecovery: 150 }).error).toBeTruthy();
  });
  it('computes budget row', () => {
    expect(budgetRow(1000, 250)).toEqual({ planned: 1000, actual: 250, remaining: 750, pct: 25 });
    expect(budgetRow(0, 50).pct).toBeNull();
  });
  it('builds monthly cash flow', () => {
    const r = cashFlow([
      { kind: 'RECEIPT', amount: 500, date: new Date('2027-01-10') },
      { kind: 'PAYMENT', amount: 200, date: new Date('2027-01-20') },
      { kind: 'ADVANCE', amount: 50, date: new Date('2027-02-01') },
      { kind: 'DUE', amount: 999, date: new Date('2027-02-01') },
      { kind: 'RECEIPT', amount: 7, date: new Date('2026-12-31') },
    ], 2027);
    expect(r.months[0]).toMatchObject({ inflow: 500, outflow: 200, net: 300, balance: 300 });
    expect(r.months[1]).toMatchObject({ outflow: 50, balance: 250 });
    expect(r.totals).toEqual({ inflow: 500, outflow: 250 });
  });
  it('classifies budget health', () => {
    expect(budgetHealth(50, 100, 80)).toBe('OK');
    expect(budgetHealth(80, 100, 80)).toBe('NEAR');
    expect(budgetHealth(100, 100, 80)).toBe('NEAR');
    expect(budgetHealth(100.5, 100, 80)).toBe('OVER');
    expect(budgetHealth(1, 0, 80)).toBe('OVER');
    expect(budgetHealth(0, 0, 80)).toBe('OK');
    expect(alertLevelOf('OVER')).toBe(2);
  });
});
