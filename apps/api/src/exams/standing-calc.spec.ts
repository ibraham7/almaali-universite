import { describe, expect, it } from 'vitest';
import { gpaOf, latestPerCourse, standingOf, summarize, type ResultRow } from './standing-calc.js';

const r = (courseId: string, credits: number, gradePoint: number, order: number, passed = true, at = 0): ResultRow => ({ courseId, credits, gradePoint, passed, semesterOrder: order, semesterId: `s${order}`, at });

describe('standing-calc', () => {
  it('gpaOf مرجّح بالساعات', () => {
    expect(gpaOf([{ credits: 3, gradePoint: 4 }, { credits: 1, gradePoint: 2 }])).toBe(3.5);
    expect(gpaOf([])).toBeNull();
  });
  it('latestPerCourse: عند الإعادة تُحتسب أعلى علامة', () => {
    const rows = latestPerCourse([r('a', 3, 1, 1, false), r('a', 3, 3, 2), r('b', 3, 2, 1), r('b', 3, 1, 2)]);
    expect(rows.find((x) => x.courseId === 'a')?.gradePoint).toBe(3);
    expect(rows.find((x) => x.courseId === 'b')?.gradePoint).toBe(2);
    expect(rows).toHaveLength(2);
  });
  it('summarize: المعدل التراكمي يتغيّر مع الفصول', () => {
    const s = summarize([r('a', 3, 1, 1, false), r('b', 3, 3, 1), r('a', 3, 3, 2)]);
    expect(s.map((x) => x.cumGpa)).toEqual([2, 3]);
    expect(s[1].gpa).toBe(3);
  });
  it('standingOf', () => {
    const t = { minGpaGood: 2, probationGpa: 2, maxProbationSemesters: 1 };
    const mk = (g: number[]) => g.map((x, i) => ({ semesterId: `s${i}`, order: i, gpa: x, cumGpa: x, credits: 3, earned: 3 }));
    expect(standingOf(mk([2.5]), t).standing).toBe('GOOD');
    expect(standingOf(mk([1.5]), t)).toEqual({ standing: 'PROBATION', probationStreak: 1 });
    expect(standingOf(mk([1.5, 1.4]), t)).toEqual({ standing: 'REVIEW', probationStreak: 2 });
    expect(standingOf(mk([1.5, 2.5]), t).standing).toBe('GOOD');
    expect(standingOf(mk([2.5]), { minGpaGood: null, probationGpa: null, maxProbationSemesters: null }).standing).toBe('UNDEFINED');
    expect(standingOf([], t).standing).toBe('NONE');
  });
});
