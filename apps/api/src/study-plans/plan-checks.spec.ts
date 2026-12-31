import { describe, expect, it, vi } from 'vitest';
import { checkPlan, orderConflicts, reachesCourse } from './plan-checks.js';
import { StudyPlanCoursesService } from '../study-plan-courses/study-plan-courses.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const admin = { id: 'u1', role: 'SYSTEM_ADMIN' };
const levels = [1, 2].map((n) => ({ nameAr: `م${n}`, levelNumber: n, semesters: [1, 2, 3].map((s) => ({ id: `l${n}s${s}`, nameAr: `ف${s}`, semesterNumber: s })) }));
const course = (id: string, semesterId: string | null, needs: string[] = [], over: Record<string, unknown> = {}) => ({ courseId: id, nameAr: id, credits: 3, requirement: 'MANDATORY', semesterId, prerequisites: needs.map((n) => ({ courseId: n, nameAr: n })), ...over });

describe('plan checks', () => {
  it('a prerequisite must sit in an earlier semester; unplaced courses are not judged yet', () => {
    expect(orderConflicts(levels, [course('a', 'l1s1'), course('b', 'l1s2', ['a']), course('c', 'l2s1', ['a', 'b'])])).toEqual([]);
    expect(orderConflicts(levels, [course('a', 'l1s1'), course('b', 'l1s1', ['a'])])).toHaveLength(1);
    expect(orderConflicts(levels, [course('a', 'l2s1'), course('b', 'l1s3', ['a'])])).toMatchObject([{ courseId: 'b', prerequisiteId: 'a' }]);
    expect(orderConflicts(levels, [course('a', null), course('b', 'l1s1', ['a']), course('c', null, ['b'])])).toEqual([]);
  });

  it('warns about semester hours, a prerequisite outside the plan and too many mandatory hours, and blocks a semester below the minimum', () => {
    const limits = { 1: { min: 12, max: 18 }, 2: { min: 12, max: 18 }, 3: { min: null, max: 6 } };
    const result = checkPlan({ graduationCredits: 20, levels: [levels[0]], limits, courses: [course('a', 'l1s1', [], { credits: 20 }), course('b', 'l1s2', ['z']), course('c', 'l1s3', [], { credits: 7 })] });
    expect(result.blocking).toEqual([expect.stringContaining('الحد الأدنى المعتمد 12')]);
    expect(result.warnings.join('|')).toMatch(/الإجبارية \(30\).*«z» متطلب سابق.*الحد الأعلى المعتمد 18.*الحد الأعلى المعتمد 6/);
    expect(checkPlan({ graduationCredits: null, levels: [levels[0]], courses: [course('a', 'l1s1')] }).warnings[0]).toContain('ساعات التخرج غير محددة');
  });

  it('finds a loop in the chain', () => {
    const edges = new Map([['a', ['b']], ['b', ['c']], ['c', []]]);
    expect(reachesCourse(edges, 'a', 'c')).toBe(true);
    expect(reachesCourse(edges, 'c', 'a')).toBe(false);
  });
});

function poolDb(rows: any[], over: Record<string, any> = {}) {
  const prisma: any = {
    studyPlan: { findUnique: vi.fn().mockResolvedValue({ nameAr: 'خطة', status: 'DRAFT', versionNumber: 1, programId: 'prog' }) },
    course: { findMany: vi.fn().mockResolvedValue([{ id: 'a', requirement: 'MANDATORY' }, { id: 'b', requirement: 'ELECTIVE' }]) },
    semester: { findUnique: vi.fn().mockResolvedValue({ id: 's1', academicYearId: 'l1', academicYear: { studyPlanId: 'p1' } }) },
    studyPlanCourse: {
      findMany: vi.fn().mockResolvedValue(rows), findFirst: vi.fn().mockResolvedValue(null), createMany: vi.fn(async ({ data }: any) => ({ count: data.length })),
      update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 0 }), aggregate: vi.fn().mockResolvedValue({ _max: { priority: 4 } }),
    },
    ...over,
  };
  prisma.$transaction = vi.fn(async (work: (tx: unknown) => Promise<unknown>) => work(prisma));
  return prisma;
}

describe('adding courses to the plan, then placing them', () => {
  it('adds many courses without a semester and skips the ones already in the plan', async () => {
    const db = poolDb([{ courseId: 'b', semesterId: 's9', priority: 1 }, { courseId: 'x', semesterId: null, priority: 7 }]);
    const service = new StudyPlanCoursesService(db as PrismaService);
    expect(await service.addToPlan({ studyPlanId: 'p1', courseIds: ['a', 'b'], category: 'COLLEGE' }, admin)).toEqual({ added: 1, skipped: 1 });
    expect(db.studyPlanCourse.createMany.mock.calls[0][0].data).toEqual([{ studyPlanId: 'p1', courseId: 'a', priority: 8, requirement: 'MANDATORY', category: 'COLLEGE' }]);
    await expect(service.addToPlan({ studyPlanId: 'p1', courseIds: ['b'] }, admin)).rejects.toThrow('موجودة في الخطة');
  });

  it('moves the chosen courses to a semester of the same plan with the next priorities, or back to not placed', async () => {
    const rows = [{ id: 'pa', courseId: 'a', semesterId: null, course: { nameAr: 'أ' } }, { id: 'pb', courseId: 'b', semesterId: 's2', course: { nameAr: 'ب' } }];
    const db = poolDb(rows);
    const service = new StudyPlanCoursesService(db as PrismaService);
    expect(await service.place({ studyPlanId: 'p1', planCourseIds: ['pa', 'pb'], semesterId: 's1' }, admin)).toEqual({ moved: 2 });
    expect(db.studyPlanCourse.update.mock.calls.map(([call]: any) => call.data)).toEqual([{ academicYearId: 'l1', semesterId: 's1', priority: 5 }, { academicYearId: 'l1', semesterId: 's1', priority: 6 }]);
    const back = poolDb([rows[1]]);
    await new StudyPlanCoursesService(back as PrismaService).place({ studyPlanId: 'p1', planCourseIds: ['pb'], semesterId: null }, admin);
    expect(back.studyPlanCourse.update).toHaveBeenCalledWith({ where: { id: 'pb' }, data: { academicYearId: null, semesterId: null, priority: 5 } });
  });

  it('refuses a semester of another plan, a course already there, and an approved plan', async () => {
    const rows = [{ id: 'pa', courseId: 'a', semesterId: null, course: { nameAr: 'أ' } }];
    const input = { studyPlanId: 'p1', planCourseIds: ['pa'], semesterId: 's1' };
    const other = poolDb(rows, { semester: { findUnique: vi.fn().mockResolvedValue({ id: 's1', academicYearId: 'l1', academicYear: { studyPlanId: 'p2' } }) } });
    await expect(new StudyPlanCoursesService(other as PrismaService).place(input, admin)).rejects.toThrow('ليس من فصول هذه الخطة');
    const there = poolDb(rows);
    there.studyPlanCourse.findFirst.mockResolvedValue({ course: { nameAr: 'أ' } });
    await expect(new StudyPlanCoursesService(there as PrismaService).place(input, admin)).rejects.toThrow('موجود في هذا المكان');
    const locked = poolDb(rows);
    locked.studyPlan.findUnique.mockResolvedValue({ nameAr: 'خطة', status: 'APPROVED', versionNumber: 1, programId: 'prog' });
    await expect(new StudyPlanCoursesService(locked as PrismaService).place(input, admin)).rejects.toThrow();
    expect(locked.studyPlanCourse.update).not.toHaveBeenCalled();
  });
});
