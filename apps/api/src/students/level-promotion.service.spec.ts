import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LevelPromotionService } from './level-promotion.service.js';

const levels = [1, 2, 3, 4, 5].map((n) => ({ id: `y${n}`, levelNumber: n, nameAr: `سنة ${n}`, semesters: [1, 2].map((m) => ({ id: `y${n}s${m}`, semesterNumber: m, nameAr: `فصل ${m}` })) }));
const student = (id: string, level: number, over = {}) => ({ id, universityId: id, firstName: id, middleName: null, familyName: 'ع', status: 'CONTINUING', userId: `u-${id}`, studyPlanId: 'p', academicYearId: `y${level}`, semesterId: `y${level}s2`, collegeId: 'c', levelExceptionReason: null, ...over });
const RULES = [[2, 24], [3, 56], [4, 88]].map(([n, value]) => ({ key: `promotionHoursYear${n}`, scope: 'UNIVERSITY', scopeId: '', term: 'ALL', value, effectiveFrom: new Date('2026-01-01'), createdAt: new Date('2026-01-01') }));

// كل مقرر بثماني ساعات: passed = عدد المقررات الناجحة لكل طالب.
function setup(students: Array<ReturnType<typeof student>>, passed: Record<string, number>, studying: string[] = [], auto: { off?: boolean; rules?: boolean; years?: number; finished?: Array<{ studentId: string; createdAt: string }>; terms?: string[] } = {}) {
  const updateManyAndReturn = vi.fn(async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ id })));
  const tx = { student: { updateManyAndReturn }, studentDataChange: { createMany: vi.fn() }, auditLog: { create: vi.fn() } };
  const prisma = {
    student: { findMany: vi.fn().mockResolvedValue(students) },
    studyPlan: { findMany: vi.fn().mockResolvedValue([{ id: 'p', program: { id: 'pr', collegeId: 'c', department: null }, academicYears: levels.slice(0, auto.years ?? 4) }]) },
    academicSettingValue: { findMany: vi.fn().mockResolvedValue([...(auto.rules === false ? [] : RULES), ...(auto.off ? [{ ...RULES[0], key: 'automaticPromotion', value: false }] : [])]) },
    universityTerm: { findMany: vi.fn().mockResolvedValue((auto.terms ?? []).map((term) => ({ term, semesters: [{ semesterId: 'y1s1' }] }))) },
    universityTermSemester: { findMany: vi.fn(async ({ where }: { where: { term?: unknown } }) => (where.term ? [{ semesterId: 'y1s1', term: { closedAt: new Date('2026-02-15') } }] : [])) },
    studyPlanCourse: { findMany: vi.fn().mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({ studyPlanId: 'p', courseId: `c${i}`, creditsInPlan: null, course: { credits: 8 } }))) },
    courseResult: { findMany: vi.fn().mockResolvedValue(Object.entries(passed).flatMap(([studentId, n]) => Array.from({ length: n }, (_, i) => ({ studentId, courseId: `c${i}` })))) },
    studentEnrollment: { findMany: vi.fn(async ({ where }: { where: { status: unknown } }) => (where.status === 'CONFIRMED'
      ? (auto.finished ?? []).map((row) => ({ studentId: row.studentId, semesterId: 'y1s1', createdAt: new Date(row.createdAt) }))
      : studying.map((studentId) => ({ studentId, semesterId: students.find((x) => x.id === studentId)!.semesterId })))) },
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  return { service: new LevelPromotionService(prisma), ...tx };
}

describe('الترفيع التلقائي', () => {
  it('يرفّع المستحق وحده بلا موظف، ويترك من له مقررات بلا علامات ومن لا يستحق', async () => {
    const { service, student: table, studentDataChange, auditLog } = setup([student('a', 1), student('b', 1), student('d', 2)], { a: 3, b: 3, d: 3 }, ['b']);
    expect(await service.promoteDue()).toBe(1);
    expect(table.updateManyAndReturn).toHaveBeenCalledTimes(1);
    expect(table.updateManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['a'] }, academicYearId: 'y1' }, data: { academicYearId: 'y2', semesterId: 'y2s1', levelExceptionReason: null } }));
    expect(studentDataChange.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ studentId: 'a', changedByUserId: null })] });
    expect(auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'STUDENTS_PROMOTED_AUTO', userId: null }) });
  });

  it('لا يُنزل أحداً إلى سنة أدنى', async () => {
    const { service, student: table } = setup([student('a', 3)], {});
    expect(await service.promoteDue()).toBe(0);
    expect(table.updateManyAndReturn).not.toHaveBeenCalled();
  });

  it('لا يعمل إذا أُوقف من الإعدادات', async () => {
    expect(await setup([student('a', 1)], { a: 3 }, [], { off: true }).service.promoteDue()).toBe(0);
  });

  it('قبل اعتماد الساعات: يعمل بالافتراضي لخطة الأربع سنوات فقط', async () => {
    expect(await setup([student('a', 1)], { a: 3 }, [], { rules: false }).service.promoteDue()).toBe(1);
    expect(await setup([student('a', 1)], { a: 3 }, [], { rules: false, years: 5 }).service.promoteDue()).toBe(0);
  });

  it('يبدأ بالفصل الجاري، ومن أنهى مقرراته يبدأ بالذي يليه، وتسجيل سنة ماضية لا يُحسب', async () => {
    const people = ['a', 'b', 'd'].map((id) => student(id, 1, { semesterId: 'y1s1' }));
    const { service, student: table } = setup(people, { a: 3, b: 3, d: 3 }, [], { terms: ['FIRST', 'SECOND'], finished: [{ studentId: 'b', createdAt: '2026-10-10' }, { studentId: 'd', createdAt: '2025-10-10' }] });
    expect(await service.promoteDue()).toBe(3);
    const target = Object.fromEntries(table.updateManyAndReturn.mock.calls.flatMap(([call]) => call.where.id.in.map((id) => [id, (call as unknown as { data: { semesterId: string } }).data.semesterId])));
    expect(target).toEqual({ a: 'y2s1', b: 'y2s2', d: 'y2s1' });
  });
});

describe('ترفيع الطلاب', () => {
  it('يرفّع المستحق إلى سنته في الفصل المختار، ويتجاوز من له مقررات بلا علامات ومن لا يستحق', async () => {
    const { service, student: table, studentDataChange } = setup([student('a', 1), student('b', 1), student('d', 2)], { a: 7, b: 3, d: 3 }, ['b']);
    const result = await service.promote(['a', 'b', 'd'], 2, 'staff');
    expect(result).toMatchObject({ moved: 1, outdated: 1, skipped: [{ universityId: 'b' }] });
    expect(table.updateManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['a'] }, academicYearId: 'y1' }, data: { academicYearId: 'y3', semesterId: 'y3s2', levelExceptionReason: null } }));
    expect(studentDataChange.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ studentId: 'a', oldValue: 'y1', newValue: 'y3' })] });
  });

  it('لا يرفّع من حالته ليست «مستمر»', async () => {
    const { service } = setup([student('a', 1, { status: 'DEFERRED' })], { a: 4 });
    expect(await service.promote(['a'], 1, 'staff')).toMatchObject({ moved: 0, skipped: [{ universityId: 'a' }] });
  });

  it('يعيد من سنته أعلى من ساعاته بسبب مكتوب، وفي الفصل نفسه', async () => {
    const { service, student: table, auditLog } = setup([student('a', 3, { status: 'PENDING_REGISTRATION' })], {});
    expect(() => service.correct(['a'], ' ', 'staff')).toThrow();
    expect(await service.correct(['a'], 'لا علامات مسجلة', 'staff')).toMatchObject({ moved: 1, skipped: [], outdated: 0 });
    expect(table.updateManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({ data: { academicYearId: 'y1', semesterId: 'y1s2', levelExceptionReason: null } }));
    expect(auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'STUDENTS_LEVEL_CORRECTED', userId: 'staff' }) });
  });
});
