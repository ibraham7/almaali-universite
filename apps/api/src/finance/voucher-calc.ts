export type VoucherKind = 'RECEIPT' | 'PAYMENT' | 'DUE' | 'ADVANCE';
export interface VoucherLike { kind: VoucherKind; amount: number; owedBy?: string | null }

export const round2 = (n: number) => Math.round(n * 100) / 100;

// أثر السند على رصيد الطرف. الموجب = الطرف مدين للجامعة، والسالب = الجامعة مدينة للطرف.
//  قبض: الطرف دفع لنا ← ينقص دَينه (−)
//  دفع: دفعنا للطرف ← ينقص ما علينا له (+)
//  سلفة: أعطيناه سلفة ← صار مديناً لنا (+)
//  مستحق: على الطرف (+) أو على الجامعة (−)
export function effect(v: VoucherLike): number {
  switch (v.kind) {
    case 'RECEIPT': return -v.amount;
    case 'PAYMENT': return v.amount;
    case 'ADVANCE': return v.amount;
    case 'DUE': return v.owedBy === 'UNIVERSITY' ? -v.amount : v.amount;
  }
}

export function statement<T extends VoucherLike>(rows: T[]) {
  let running = 0;
  const lines = rows.map((r) => { running = round2(running + effect(r)); return { ...r, effect: effect(r), balance: running }; });
  const sum = (k: VoucherKind, f?: (r: T) => boolean) => round2(rows.filter((r) => r.kind === k && (!f || f(r))).reduce((a, r) => a + r.amount, 0));
  return {
    lines,
    totals: { receipts: sum('RECEIPT'), payments: sum('PAYMENT'), advances: sum('ADVANCE'), duesOnParty: sum('DUE', (r) => r.owedBy !== 'UNIVERSITY'), duesOnUniversity: sum('DUE', (r) => r.owedBy === 'UNIVERSITY') },
    balance: running,
  };
}
