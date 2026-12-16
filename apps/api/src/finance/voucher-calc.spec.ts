import { effect, statement } from './voucher-calc';

describe('voucher statement', () => {
  it('signs each kind from the university point of view', () => {
    expect(effect({ kind: 'RECEIPT', amount: 100 })).toBe(-100);
    expect(effect({ kind: 'PAYMENT', amount: 100 })).toBe(100);
    expect(effect({ kind: 'ADVANCE', amount: 100 })).toBe(100);
    expect(effect({ kind: 'DUE', amount: 100, owedBy: 'PARTY' })).toBe(100);
    expect(effect({ kind: 'DUE', amount: 100, owedBy: 'UNIVERSITY' })).toBe(-100);
  });
  it('employee: salary due then paid nets to zero; advance is repaid by receipt', () => {
    const s = statement([
      { kind: 'DUE' as const, amount: 1000, owedBy: 'UNIVERSITY' },
      { kind: 'PAYMENT' as const, amount: 1000 },
      { kind: 'ADVANCE' as const, amount: 300 },
      { kind: 'RECEIPT' as const, amount: 100 },
    ]);
    expect(s.balance).toBe(200);
    expect(s.totals).toEqual({ receipts: 100, payments: 1000, advances: 300, duesOnParty: 0, duesOnUniversity: 1000 });
    expect(s.lines.map((l) => l.balance)).toEqual([-1000, 0, 300, 200]);
  });
});
