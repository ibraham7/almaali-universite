import { describe, expect, it } from 'vitest';
import { localToday, overlaps, tally } from './attendance-calc.js';

describe('حساب نسبة الغياب', () => {
  it('يحسب الغياب بلا عذر فقط من المحاضرات المسجَّلة', () => {
    expect(tally(['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'])).toEqual({ held: 4, present: 1, late: 1, absent: 1, excused: 1, percent: 25 });
    expect(tally(['ABSENT', 'PRESENT', 'PRESENT']).percent).toBe(33.33);
  });
  it('بلا محاضرات مسجَّلة لا توجد نسبة', () => expect(tally([]).percent).toBeNull());
  it('يكشف تداخل الأوقات دون اعتبار التلاصق تداخلاً', () => {
    expect(overlaps({ startTime: '08:00', endTime: '09:30' }, { startTime: '09:00', endTime: '10:00' })).toBe(true);
    expect(overlaps({ startTime: '08:00', endTime: '09:30' }, { startTime: '09:30', endTime: '11:00' })).toBe(false);
  });
  it('اليوم بتوقيت دمشق', () => expect(localToday(new Date('2026-12-21T22:30:00Z'))).toBe('2026-12-22'));
});
