import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LevelPromotionService } from './level-promotion.service.js';

const levels = [1, 2, 3, 4].map((n) => ({ id: `y${n}`, levelNumber: n, nameAr: `سنة ${n}`, semesters: [1, 2].map((m) => ({ id: `y${n}s${m}`, semesterNumber: m, nameAr: `فصل ${m}` })) }));
const student = (id: string, level: number, over = {}) => ({ id, universityId: id, firstName: id, middleName: null, familyName: 'ع', status: 'CONTINUING', userId: `u-${id}`, studyPlanId: 'p', academicYearId: `y${level}`, semesterId: `y${level}s2`, collegeId: 'c', levelExceptionReason: null, ...over });
const RULES = [[2, 24], [3, 56], [4, 88]].map(([n, value]) => ({ key: `promotionHoursYear${n}`, scope: 'UNIVERSITY', scopeId: '', term: 'ALL', value, effectiveFrom: new Date('2026-01-01'), createdAt: new Date('2026-01-01') }));

// كل مقرر بثماني ساعات: passed = عدد المقررات الناجحة لكل طالب.
function setup(students: Array<ReturnType<typeof student>>, passed: Record<string, number>, studying: string[] = []) {
  const updateManyAndReturn = vi.fn(async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ id })));
  const tx = { student: { updateManyAndReturn }, studentDataChange: { createMany: vi.fn() }, auditLog: { create: vi.fn() } };
  const prisma = {
    student: { findMany: vi.fn().mockResolvedValue(students) },
    studyPlan: { findMany: vi.fn().mockResolvedValue([{ id: 'p', program: { id: 'pr', collegeId: 'c', department: null }, academicYears: levels }]) },
    academicSettingValue: { findMany: vi.fn().mockResolvedValue(RULES) },
    studyPlanCourse: { findMany: vi.fn().mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({ studyPlanId: 'p', courseId: `c${i}`, creditsInPlan: null, course: { credits: 8 } }))) },
    courseResult: { findMany: vi.fn().mockResolvedValue(Object.entries(passed).flatMap(([studentId, n]) => Array.from({ length: n }, (_, i) => ({ studentId, courseId: `c${i}` })))) },
    studentEnrollment: { findMany: vi.fn().mockResolvedValue(studying.map((studentId) => ({ studentId, semesterId: students.find((x) => x.id === studentId)!.semesterId }))) },
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  return { service: new LevelPromotionService(prisma), ...tx };
}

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
