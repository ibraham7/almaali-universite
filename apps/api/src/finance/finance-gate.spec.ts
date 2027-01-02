import { describe, expect, it, vi } from 'vitest';
import { hiddenMarkSemesters, missingRequiredInstallments, overdueInstallments, unpaidForRegistration } from './finance-gate.js';

const db = (plan: Array<{ number: number; dueDate: Date; requiredForRegistration: boolean }>, paid: Array<{ studentId: string; installmentNo: number }>, excepted: string[] = []) => ({
  semesterInstallment: { findMany: vi.fn(async ({ where }: { where: { requiredForRegistration?: boolean } }) => plan.filter((p) => where.requiredForRegistration === undefined || p.requiredForRegistration === where.requiredForRegistration)) },
  studentPayment: { findMany: vi.fn(async () => paid) },
  studentPaymentException: { findMany: vi.fn(async ({ where }: { where: { studentId: { in: string[] } } }) => excepted.filter((id) => where.studentId.in.includes(id)).map((studentId) => ({ studentId }))) },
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
  it('an approved exception stands in for the first installment only', async () => {
    const now = new Date('2027-03-02');
    expect((await missingRequiredInstallments(db(plan, [], ['a']), ['a', 'b'], 's')).has('a')).toBe(false);
    expect((await overdueInstallments(db(plan, [], ['a']), ['a', 'b'], 's', now)).get('a')).toEqual([2]);
    expect((await overdueInstallments(db(plan, [], ['a']), ['a', 'b'], 's', now)).get('b')).toEqual([1, 2]);
    expect((await overdueInstallments(db(plan, [], ['a']), ['a'], 's', new Date('2026-12-15'))).has('a')).toBe(false);
  });
  it('the first installment is always required, even when the plan does not mark any', async () => {
    const unmarked = plan.map((p) => ({ ...p, requiredForRegistration: false }));
    expect((await missingRequiredInstallments(db(unmarked, []), ['a'], 's')).get('a')).toEqual([1]);
    expect((await missingRequiredInstallments(db(unmarked, [{ studentId: 'a', installmentNo: 1 }]), ['a'], 's')).has('a')).toBe(false);
    expect((await missingRequiredInstallments(db(unmarked, [], ['a']), ['a'], 's')).has('a')).toBe(false);
    expect((await missingRequiredInstallments(db([], []), ['a'], 's')).has('a')).toBe(false);
  });
  it('a second required installment is not covered by the exception', async () => {
    const both = plan.map((p) => ({ ...p, requiredForRegistration: true }));
    expect((await missingRequiredInstallments(db(both, [], ['a']), ['a'], 's')).get('a')).toEqual([2]);
  });
  it('hides marks of the unpaid semester only, and never of semesters studied before they had a plan', async () => {
    const rows = [{ semesterId: 'now', number: 1, dueDate: new Date('2026-12-01'), requiredForRegistration: true, createdAt: new Date('2026-11-01') }, { semesterId: 'old', number: 1, dueDate: new Date('2026-12-01'), requiredForRegistration: true, createdAt: new Date('2026-11-01') }, { semesterId: 'paid', number: 1, dueDate: new Date('2026-12-01'), requiredForRegistration: true, createdAt: new Date('2026-01-01') }];
    const prisma = {
      student: { findUnique: async () => ({ semesterId: 'now' }) },
      studentEnrollment: { findMany: async () => [{ semesterId: 'old', createdAt: new Date('2025-10-01') }, { semesterId: 'paid', createdAt: new Date('2026-02-01') }] },
      semesterInstallment: { findMany: async ({ where }: { where: { semesterId: string | { in: string[] } } }) => rows.filter((r) => (typeof where.semesterId === 'string' ? r.semesterId === where.semesterId : where.semesterId.in.includes(r.semesterId))) },
      studentPayment: { findMany: async ({ where }: { where: { semesterId: string } }) => (where.semesterId === 'paid' ? [{ studentId: 'a', installmentNo: 1 }] : []) },
      studentPaymentException: { findMany: async () => [] },
    } as never;
    expect([...(await hiddenMarkSemesters(prisma, 'a'))]).toEqual(['now']);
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
