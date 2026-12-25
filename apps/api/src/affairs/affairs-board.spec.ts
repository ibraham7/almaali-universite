import { statusDelta, trendPoints } from './affairs-board.service.js';

const at = (s: string) => new Date(s);

describe('student affairs board', () => {
  it('computes the net change of a status, using the first change of each student', () => {
    const since = at('2026-12-01'); const old = at('2025-09-01');
    const changes = [
      { studentId: 'a', oldValue: 'CONTINUING', status: 'DEFERRED', joined: old },
      { studentId: 'b', oldValue: 'CONTINUING', status: 'CONTINUING', joined: old }, // أُجّل ثم عاد
      { studentId: 'b', oldValue: 'DEFERRED', status: 'CONTINUING', joined: old },
      { studentId: 'c', oldValue: 'PENDING_REGISTRATION', status: 'CONTINUING', joined: at('2026-12-10') }, // محسوب ضمن المنضمين
    ];
    expect(statusDelta('CONTINUING', since, 1, changes)).toBe(0);
    expect(statusDelta('DEFERRED', since, 0, changes)).toBe(1);
  });

  it('uses the last five started terms, and the current one until today', () => {
    const term = (y: number, m: number) => ({ nameAr: `ف${y}-${m}`, yearLabel: String(y), startDate: new Date(Date.UTC(y, m, 1)), endDate: new Date(Date.UTC(y, m + 3, 1)) });
    const now = at('2026-12-25T10:00:00Z');
    const { by, points } = trendPoints([term(2026, 10), term(2024, 1), term(2024, 8), term(2025, 1), term(2025, 8), term(2026, 1), term(2027, 1)], now);
    expect(by).toBe('term'); expect(points).toHaveLength(5);
    expect(points[0].label).toBe('ف2024-8'); expect(points[4]).toMatchObject({ current: true, until: now }); expect(points[3].current).toBe(false);
  });

  it('falls back to six months when there are not enough terms', () => {
    const { by, points } = trendPoints([], at('2026-02-10T00:00:00Z'));
    expect(by).toBe('month'); expect(points.map((p) => `${p.sub}/${p.label}`)).toEqual(['2025/09', '2025/10', '2025/11', '2025/12', '2026/01', '2026/02']);
  });
});
