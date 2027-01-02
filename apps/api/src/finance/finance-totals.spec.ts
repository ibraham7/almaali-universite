import { describe, expect, it } from 'vitest';
import { semesterMoney, type TotalsDb } from './finance-totals.js';

const rows = <T>(list: T[]) => ({ findMany: async () => list });
const db = (parts: Partial<Record<keyof TotalsDb, unknown>>) => ({ studentCharge: rows([]), financialAdjustment: rows([]), studentPayment: rows([]), studentEnrollment: rows([]), ...parts }) as unknown as TotalsDb;

describe('semester money', () => {
  it('uses the recorded charges, less the exemptions', async () => {
    const money = await semesterMoney(db({
      studentCharge: rows([{ studentId: 'a', kind: 'TUITION', amount: '450.00' }, { studentId: 'a', kind: 'FEE', amount: '20.00' }]),
      financialAdjustment: rows([{ studentId: 'a', amount: '70.00' }]), studentPayment: rows([{ studentId: 'a', amount: '200.00' }]),
    }), ['a'], 's');
    expect(money.get('a')).toEqual({ total: 400, paid: 200 });
  });
  it('calculates fees not charged yet from the approved hours, and leaves them unknown without hours', async () => {
    const money = await semesterMoney(db({
      studentCharge: rows([{ studentId: 'a', kind: 'FEE', amount: 20 }, { studentId: 'b', kind: 'FEE', amount: 20 }]),
      studentEnrollment: rows([{ studentId: 'a', items: [{ course: { credits: 3 } }, { course: { credits: 2 } }] }]),
      student: rows([{ id: 'a', collegeId: 'c', departmentId: null, programId: 'p' }]),
      semester: { findUnique: async () => ({ academicYear: { levelNumber: 1, studyPlan: { programId: 'p', program: { departmentId: null, collegeId: 'c', department: null } } } }) },
      creditHourPrice: rows([{ id: 'x', scopeType: 'COLLEGE', scopeId: 'c', levelNumber: null, pricePerHour: '30', effectiveFrom: new Date('2026-01-01'), cancelled: false }]),
    }), ['a', 'b'], 's');
    expect(money.get('a')).toEqual({ total: 170, paid: 0 });
    expect(money.get('b')).toEqual({ total: null, paid: 0 });
  });
});
