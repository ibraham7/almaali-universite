import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StudentsService } from '../students/students.service.js';
import { FirstPaymentAlertsService } from './first-payment-alerts.service.js';

const student = (id: string, extra = {}) => ({ id, universityId: id, fullName: id, firstName: null, middleName: null, familyName: null, status: 'CONTINUING', advisorId: 'adv', programId: 'p', collegeId: 'c', studyPlanId: 'plan', semesterId: 's', ...extra });

function setup(students: ReturnType<typeof student>[], paid: string[] = [], exceptions: Array<{ studentId: string; status: string }> = []) {
  const sent: Array<{ userId: string; kind: string; dedupeKey: string; i18n: { body: { params: { count: number; keys: string[] } } } }> = [];
  const prisma = {
    advisorProgramAssignment: { findMany: vi.fn(async () => []) },
    advisorCollegeAssignment: { findMany: vi.fn(async () => []) },
    user: { findMany: vi.fn(async () => [{ id: 'adv' }]) },
    student: { findMany: vi.fn(async () => students) },
    semesterInstallment: { findMany: vi.fn(async () => [{ semesterId: 's', number: 1, dueDate: new Date('2026-10-26'), requiredForRegistration: false }, { semesterId: 's', number: 2, dueDate: new Date('2026-12-15'), requiredForRegistration: false }]) },
    studentCharge: { findMany: vi.fn(async () => []) },
    financialAdjustment: { findMany: vi.fn(async () => []) },
    studentEnrollment: { findMany: vi.fn(async () => []) },
    studentPayment: { findMany: vi.fn(async () => paid.map((studentId) => ({ studentId, installmentNo: 1, amount: 100 }))) },
    studentPaymentException: { findMany: vi.fn(async ({ where }: { where: { status?: string } }) => exceptions.filter((row) => !where.status || row.status === where.status)) },
    affairsNotification: {
      findMany: vi.fn(async () => sent),
      createManyAndReturn: vi.fn(async ({ data }: { data: typeof sent }) => { const made = data.filter((row) => !sent.some((old) => old.userId === row.userId && old.dedupeKey === row.dedupeKey)); sent.push(...made); return made; }),
    },
    $transaction: async (run: (tx: unknown) => unknown) => run(prisma),
  };
  return { sent, service: new FirstPaymentAlertsService(prisma as unknown as PrismaService, {} as StudentsService) };
}

describe('first payment alerts', () => {
  it('lists the unpaid students of the advisor, with the state of their exception', async () => {
    const { service } = setup([student('a'), student('b'), student('c'), student('d')], ['b'], [{ studentId: 'c', status: 'PENDING' }, { studentId: 'd', status: 'APPROVED' }]);
    const { total, rows } = await service.mine({ id: 'adv', role: 'ADVISOR' } as never, new Date('2027-01-02'));
    expect(total).toBe(2);
    expect(rows.map((row) => [row.universityId, row.exception, row.overdue])).toEqual([['a', null, true], ['c', 'PENDING', true]]);
  });
  it('tells the advisor about each student once, at most one notice a day', async () => {
    const students = [student('a')];
    const { service, sent } = setup(students);
    expect(await service.sweep(new Date('2027-01-02T08:00:00Z'))).toBe(1);
    expect(await service.sweep(new Date('2027-01-03T08:00:00Z'))).toBe(0);
    students.push(student('b'));
    expect(await service.sweep(new Date('2027-01-02T12:00:00Z'))).toBe(0);
    expect(await service.sweep(new Date('2027-01-03T12:00:00Z'))).toBe(1);
    expect(sent.map((row) => row.i18n.body.params.keys)).toEqual([['a:s'], ['b:s']]);
  });
});
