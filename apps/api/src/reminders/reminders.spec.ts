import { describe, expect, it } from 'vitest';
import { dhikrAt } from './reminders.module.js';

describe('dhikrAt', () => {
  const list = ['a', 'b', 'c']; const start = 600_000 * 300;
  it('يبقى عشر دقائق ثم ينتقل للتالي ويعيد الدورة', () => {
    expect([0, 599_999, 600_000, 1_200_000, 1_800_000].map((ms) => dhikrAt(list, start + ms))).toEqual(['a', 'a', 'b', 'c', 'a']);
  });
  it('لا شيء إن كانت القائمة فارغة', () => { expect(dhikrAt([])).toBeNull(); });
});
