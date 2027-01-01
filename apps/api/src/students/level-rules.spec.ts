import { describe, expect, it, vi } from 'vitest';
import { aboveEarned, earnedLevel, levelState } from './level-rules.js';

const RULE = { 2: 24, 3: 56, 4: 88, 5: null, 6: null };

describe('ترفيع السنوات حسب ساعات النجاح التراكمية', () => {
  it('24 للثانية و56 للثالثة و88 للرابعة', () => {
    const level = (hours: number) => earnedLevel(hours, RULE, 4).level;
    expect([0, 23, 24, 55, 56, 87, 88, 140].map(level)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(earnedLevel(30, RULE, 4).next).toEqual({ level: 3, hours: 56 });
    expect(earnedLevel(90, RULE, 4).next).toBeNull();
  });

  it('لا تتجاوز سنة بلا حد محدد، ولا يُعدّ من فيها مخالفاً', () => {
    const none = earnedLevel(200, {}, 4);
    expect(none).toEqual({ level: 1, next: null });
    expect(levelState(3, none)).toBe('OK');
    expect(levelState(5, earnedLevel(100, RULE, 5))).toBe('OK');
  });

  it('حالة الطالب: مستحق، أعلى من ساعاته، سليم', () => {
    expect(levelState(1, earnedLevel(24, RULE, 4))).toBe('READY');
    expect(levelState(3, earnedLevel(0, RULE, 4))).toBe('ABOVE');
    expect(levelState(2, earnedLevel(40, RULE, 4))).toBe('OK');
  });

  it('المقرر خارج الخطة لا يُحسب، وساعات الخطة تغلب ساعات المقرر', async () => {
    const levels = [1, 2, 3, 4].map((n) => ({ id: `y${n}`, levelNumber: n, nameAr: `س${n}`, semesters: [] }));
    const prisma = {
      studyPlan: { findMany: vi.fn().mockResolvedValue([{ id: 'p', program: { id: 'pr', collegeId: 'c', department: null }, academicYears: levels }]) },
      academicSettingValue: { findMany: vi.fn().mockResolvedValue([[2, 24], [3, 56], [4, 88]].map(([n, value]) => ({ key: `promotionHoursYear${n}`, scope: 'UNIVERSITY', scopeId: '', term: 'ALL', value, effectiveFrom: new Date('2026-01-01'), createdAt: new Date('2026-01-01') }))) },
      studyPlanCourse: { findMany: vi.fn().mockResolvedValue([{ studyPlanId: 'p', courseId: 'a', creditsInPlan: 20, course: { credits: 3 } }, { studyPlanId: 'p', courseId: 'b', creditsInPlan: null, course: { credits: 4 } }]) },
      courseResult: { findMany: vi.fn().mockResolvedValue(['a', 'b', 'outside'].map((courseId) => ({ studentId: 's', courseId }))) },
    };
    const db = prisma as unknown as Parameters<typeof aboveEarned>[0];
    expect((await aboveEarned(db, [{ id: 's', studyPlanId: 'p' }], 'y2')).size).toBe(0);
    expect((await aboveEarned(db, [{ id: 's', studyPlanId: 'p' }], 'y3')).get('s')).toEqual({ level: 'س3', hours: 24, required: 56 });
  });
});
