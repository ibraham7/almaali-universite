import { describe, expect, it } from 'vitest';
import { bookValue } from './asset-calc.js';

describe('bookValue', () => {
  it('depreciates straight-line', () => {
    expect(bookValue(1200, new Date('2026-01-15'), 1, new Date('2026-07-01'))).toEqual({ depreciation: 600, book: 600 });
  });
  it('floors at zero and skips when no life', () => {
    expect(bookValue(1000, new Date('2020-01-01'), 2, new Date('2027-01-01')).book).toBe(0);
    expect(bookValue(1000, new Date('2020-01-01'), null, new Date('2027-01-01'))).toEqual({ depreciation: 0, book: 1000 });
  });
});
