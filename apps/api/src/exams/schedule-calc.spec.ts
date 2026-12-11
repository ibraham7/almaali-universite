import { describe, expect, it } from 'vitest';
import { allocateSeats, overlaps, suggestedInvigilators, validateSlot } from './schedule-calc.js';

describe('schedule-calc', () => {
  it('validateSlot', () => {
    expect(validateSlot('09:00', '11:00')).toBeNull();
    expect(validateSlot('11:00', '09:00')).not.toBeNull();
    expect(validateSlot('9:00', '11:00')).not.toBeNull();
    expect(validateSlot('09:00', '09:00')).not.toBeNull();
  });
  it('overlaps: تلامس الحدّ لا يعدّ تقاطعاً', () => {
    expect(overlaps('09:00', '11:00', '10:00', '12:00')).toBe(true);
    expect(overlaps('09:00', '11:00', '11:00', '13:00')).toBe(false);
    expect(overlaps('09:00', '11:00', '07:00', '09:00')).toBe(false);
    expect(overlaps('09:00', '12:00', '10:00', '11:00')).toBe(true);
  });
  it('allocateSeats يملأ القاعات بالتسلسل ويحسب النقص', () => {
    const r = allocateSeats(['a', 'b', 'c', 'd', 'e'], [{ id: 'r1', capacity: 2 }, { id: 'r2', capacity: 2 }]);
    expect(r.seats.map((s) => `${s.key}:${s.roomId}:${s.seat}`)).toEqual(['a:r1:1', 'b:r1:2', 'c:r2:1', 'd:r2:2']);
    expect(r.shortage).toBe(1);
    expect(allocateSeats([], [{ id: 'r', capacity: 5 }])).toEqual({ seats: [], shortage: 0 });
  });
  it('suggestedInvigilators', () => {
    expect(suggestedInvigilators(0)).toBe(0);
    expect(suggestedInvigilators(1)).toBe(1);
    expect(suggestedInvigilators(25)).toBe(1);
    expect(suggestedInvigilators(26)).toBe(2);
    expect(suggestedInvigilators(60, 20)).toBe(3);
  });
});
