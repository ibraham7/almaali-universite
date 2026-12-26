import { describe, expect, it } from 'vitest';
import { change, fillPoints, moduleOf, monthKeys, percent, vitals, weekKeys } from './central-calc.js';

const day = (d: string, upSeconds: number, firstAt = `${d}T00:00:00Z`, requests = 0, totalMs = 0) => ({ day: new Date(`${d}T00:00:00Z`), firstAt: new Date(firstAt), upSeconds, requests, totalMs });

describe('central dashboard calculations', () => {
  it('maps audit entities to modules', () => {
    expect(['HrPay', 'Finance', 'GradeSheet', 'GradeScale', 'StudentRequest', 'StudentEnrollment', 'CourseResult', 'Letter', 'User', 'SiteNews'].map(moduleOf)).toEqual(['hr', 'finance', 'exams', 'academic', 'affairs', 'academic', 'exams', 'letters', 'system', 'system']);
  });
  it('has no percentage without a base', () => {
    expect(percent(1, 0)).toBeNull(); expect(change(500, 9)).toBeNull(); expect(percent(2, 3)).toBe(66.7); expect(change(12, 10)).toBe(20);
  });
  it('measures availability from the first measurement', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    expect(vitals([], now).availability).toBeNull();
    expect(vitals([day('2026-12-26', 600, '2026-12-26T11:50:00Z')], now).availability).toBeNull();
    expect(vitals([day('2026-12-26', 36_000, '2026-12-26T02:00:00Z', 4, 200)], now)).toMatchObject({ availability: 100, responseMs: 50 });
  });
  it('counts a day without a record as downtime', () => {
    const now = new Date('2026-12-26T00:00:00Z');
    expect(vitals([day('2026-12-22', 86_400), day('2026-12-23', 86_400), day('2026-12-25', 86_400)], now).availability).toBe(75);
  });
  it('builds and fills periods', () => {
    expect(monthKeys(2026, 1, 3)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(weekKeys('2026-12-16', '2026-12-26')).toEqual(['2026-12-14', '2026-12-21']);
    expect(fillPoints(['a', 'b'], [{ key: 'b', operations: 2, users: 1 }])).toEqual([{ key: 'a', operations: 0, users: 0 }, { key: 'b', operations: 2, users: 1 }]);
  });
});
