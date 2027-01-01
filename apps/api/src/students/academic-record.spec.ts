import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { StudentsService } from './students.service.js';

// قواعد الترفيع لها اختباراتها الخاصة (level-rules.spec).
vi.mock('./level-rules.js', () => ({ aboveEarned: vi.fn().mockResolvedValue(new Map()), levelFacts: vi.fn().mockResolvedValue(new Map()) }));

const level = (n: number) => ({ nameAr: `سنة ${n}`, levelNumber: n });
const planCourse = (id: string, n: number) => ({ id: `pc-${id}`, courseId: id, course: { code: id, nameAr: id, nameEn: null, credits: 3 }, academicYearId: `y${n}`, semesterId: `s${n}`, academicYear: level(n), semester: { nameAr: 'الفصل الأول' } });
const result = (id: string, courseId: string, score: number, date: string) => ({ id, courseId, score, gradeLabel: score >= 60 ? 'مقبول' : 'راسب', passed: score >= 60, createdAt: new Date(date), course: { code: courseId, nameAr: courseId, nameEn: null, credits: 3 }, semester: { nameAr: 'الفصل الأول', academicYear: level(1) } });

function serviceFor(status: string) {
  // كما تعيدها القاعدة: الأحدث أولاً.
  const results = [result('r3', 'a', 70, '2025-02-01'), result('r2', 'old', 80, '2024-06-01'), result('r1', 'a', 40, '2024-02-01')];
  return new StudentsService({
    student: { findUnique: vi.fn().mockResolvedValue({ id: 's', universityId: '1', studyPlanId: 'p', academicYearId: 'y2', status }) },
    studyPlan: { findUnique: vi.fn().mockResolvedValue({ nameAr: 'خطة', planCourses: [planCourse('a', 1), planCourse('b', 2), planCourse('c', 3)] }) },
    academicYear: { findUnique: vi.fn().mockResolvedValue({ id: 'y2', studyPlanId: 'p', levelNumber: 2, nameAr: 'سنة 2' }) },
    courseResult: { findMany: vi.fn().mockResolvedValue(results) },
    studentEnrollment: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService);
}

describe('student academic record', () => {
  it('shows a graduate only the courses taken, with every attempt in order', async () => {
    const record = await serviceFor('GRADUATED').getMyAcademicStatus('u');
    expect(record.recordOnly).toBe(true);
    expect(record.courses.map((x) => [x.courseId, x.status, x.score])).toEqual([['a', 'PASSED', 70], ['old', 'PASSED', 80]]);
    expect(record.courses[0].attempts.map((x) => [x.score, x.passed])).toEqual([[40, false], [70, true]]);
  });

  it('keeps the whole plan for a continuing student', async () => {
    const record = await serviceFor('CONTINUING').getMyAcademicStatus('u');
    expect(record.recordOnly).toBe(false);
    expect(record.courses.map((x) => [x.courseId, x.status])).toEqual([['a', 'PASSED'], ['b', 'NOT_TAKEN'], ['c', 'FUTURE'], ['old', 'PASSED']]);
  });
});
