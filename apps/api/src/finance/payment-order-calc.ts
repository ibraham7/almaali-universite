export type OrderStatus = 'PENDING' | 'ACTIVATED' | 'PAID' | 'REJECTED' | 'VOIDED';
export const ORDER_KINDS: Record<string, string> = { NEWBORN_GRANT: 'منحة مولود جديد', EID_GRANT: 'عيدية', WORKLOAD_GRANT: 'منحة عن عبء أعمال', BONUS: 'مكافأة' };

// انتقالات الحالة المسموحة، ومن يملكها.
export const TRANSITIONS: Record<string, { from: OrderStatus[]; to: OrderStatus }> = {
  activate: { from: ['PENDING'], to: 'ACTIVATED' },
  reject: { from: ['PENDING'], to: 'REJECTED' },
  pay: { from: ['ACTIVATED'], to: 'PAID' },
  void: { from: ['PENDING', 'ACTIVATED'], to: 'VOIDED' },
};

export function nextStatus(action: string, current: OrderStatus): OrderStatus | null {
  const t = TRANSITIONS[action];
  return t && t.from.includes(current) ? t.to : null;
}
