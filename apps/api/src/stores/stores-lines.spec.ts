import { describe, expect, it } from 'vitest';
import { parseLines } from './stores.service.js';

describe('parseLines', () => {
  it('accepts valid lines', () => expect(parseLines([{ itemId: 'a', qty: 1.5 }, { itemId: 'b', qty: '2' }])).toEqual([{ itemId: 'a', qty: 1.5 }, { itemId: 'b', qty: 2 }]));
  it('rejects bad quantities and duplicates', () => {
    for (const qty of [0, -1, 1.234, null, 'x']) expect(() => parseLines([{ itemId: 'a', qty }])).toThrow();
    expect(() => parseLines([{ itemId: 'a', qty: 1 }, { itemId: 'a', qty: 1 }])).toThrow(); expect(() => parseLines([])).toThrow();
  });
  it('stocktake accepts zero', () => expect(parseLines([{ itemId: 'a', qty: 0 }], true)[0].qty).toBe(0));
});
