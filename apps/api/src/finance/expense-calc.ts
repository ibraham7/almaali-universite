export const EXPENSE_TYPES: Record<string, string> = { OPERATIONAL: 'تشغيلية', ADMINISTRATIVE: 'إدارية', MAINTENANCE: 'صيانة', PURCHASES: 'مشتريات', SALARIES: 'رواتب', OTHER: 'أخرى' };
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const remainingOf = (amount: number, paid: number) => Math.max(0, round2(amount - paid));
// متأخر: معتمد وغير مسدد بالكامل وتاريخ استحقاقه قبل اليوم.
export function isOverdue(status: string, dueDate: Date | null, remaining: number, now = new Date()) {
  if (!dueDate || status !== 'APPROVED' || remaining <= 0) return false;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return dueDate < today;
}
