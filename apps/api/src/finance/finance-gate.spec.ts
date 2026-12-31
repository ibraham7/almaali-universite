import { describe, expect, it, vi } from 'vitest';
import { missingRequiredInstallments, overdueInstallments, unpaidForRegistration } from './finance-gate.js';

const db = (plan: Array<{ number: number; dueDate: Date; requiredForRegistration: boolean }>, paid: Array<{ studentId: string; installmentNo: number }>) => ({
  semesterInstallment: { findMany: vi.fn(async ({ where }: { where: { requiredForRegistration?: boolean } }) => plan.filter((p) => where.requiredForRegistration === undefined || p.requiredForRegistration === where.requiredForRegistration)) },
  studentPayment: { findMany: vi.fn(async () => paid) },
}) as never;

const plan = [{ number: 1, dueDate: new Date('2026-12-01'), requiredForRegistration: true }, { number: 2, dueDate: new Date('2027-03-01'), requiredForRegistration: false }];

describe('finance gates', () => {
  it('registration needs only the required installment', async () => {
    const m = await missingRequiredInstallments(db(plan, [{ studentId: 'a', installmentNo: 1 }]), ['a', 'b'], 's');
    expect(m.has('a')).toBe(false);
    expect(m.get('b')).toEqual([1]);
  });
  it('exam is blocked for installments past due and unpaid', async () => {
    const now = new Date('2027-03-02');
    const m = await overdueInstallments(db(plan, [{ studentId: 'a', installmentNo: 1 }, { studentId: 'a', installmentNo: 2 }, { studentId: 'b', installmentNo: 1 }]), ['a', 'b'], 's', now);
    expect(m.has('a')).toBe(false);
    expect(m.get('b')).toEqual([2]);
  });
  it('second installment not yet due does not block', async () => {
    const m = await overdueInstallments(db(plan, [{ studentId: 'b', installmentNo: 1 }]), ['b'], 's', new Date('2026-12-15'));
    expect(m.has('b')).toBe(false);
  });
  it('tells the student which installment opens registration, and whether its date has passed', async () => {
    const early = await unpaidForRegistration(db(plan.slice(0, 1), []), 'b', 's', new Date('2026-11-20'));
    expect(early).toEqual([{ number: 1, dueDate: plan[0].dueDate, requiredForRegistration: true, overdue: false }]);
    expect((await unpaidForRegistration(db(plan.slice(0, 1), []), 'b', 's', new Date('2026-12-02')))[0].overdue).toBe(true);
    expect(await unpaidForRegistration(db(plan, [{ studentId: 'b', installmentNo: 1 }]), 'b', 's')).toEqual([]);
  });
});
