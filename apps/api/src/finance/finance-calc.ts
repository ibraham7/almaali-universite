import { tr } from '../i18n/index.js';
// حسابات الدفعات (دوال صرفة قابلة للاختبار).
export interface InstallmentDef { number: number; minAmount: number; maxAmount: number; dueDate: string; requiredForRegistration: boolean }

export function validatePlan(list: InstallmentDef[]): string | null {
  if (!Array.isArray(list) || list.length < 1 || list.length > 4) return tr('finance:theNumberOfInstallmentsMustBeFrom');
  const seen = new Set<number>();
  let prevDue = '';
  const sorted = [...list].sort((a, b) => a.number - b.number);
  for (const d of sorted) {
    if (!Number.isInteger(d.number) || d.number < 1 || d.number > 4) return tr('finance:theInstallmentNumberMustBeFrom1');
    if (seen.has(d.number)) return tr('finance:installmentNumberNumberIsRepeated', { number: d.number });
    seen.add(d.number);
    if (!(d.minAmount >= 0) || !(d.maxAmount > 0)) return tr('finance:installmentNumberTheAmountLimitsMustBe', { number: d.number });
    if (d.minAmount > d.maxAmount) return tr('finance:installmentNumberTheMinimumIsGreaterThan', { number: d.number });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dueDate)) return tr('finance:installmentNumberTheDeadlineIsRequiredYyyy', { number: d.number });
    if (prevDue && d.dueDate < prevDue) return tr('finance:installmentNumberItsDeadlineIsBeforeThe', { number: d.number });
    prevDue = d.dueDate;
  }
  return null;
}

export type InstallmentState = 'PAID' | 'DUE' | 'OVERDUE';

// حالة دفعة: مسدّدة، أو مستحقة (الموعد لم ينتهِ)، أو متأخرة (انتهى الموعد الأقصى بلا سداد).
export function installmentState(paid: boolean, dueDate: string, today: string): InstallmentState {
  if (paid) return 'PAID';
  return today > dueDate ? 'OVERDUE' : 'DUE';
}

export const amountInRange = (amount: number, min: number, max: number) => amount >= min && amount <= max;

// التثبيت: كل الدفعات المشروطة بالتسجيل مسدّدة. لا خطة أو لا دفعة مشروطة = لا قيد (متوافق مع الوضع قبل تفعيل الدفعات).
// الدفعة الأولى شرط للتسجيل دائماً، سواء عُلّمت في الخطة أو لا. ما بعدها تحدده المالية.
export function withFirstRequired<T extends { number: number; requiredForRegistration: boolean }>(plan: T[]): T[] {
  const first = Math.min(...plan.map((row) => row.number));
  return plan.map((row) => (row.number === first ? { ...row, requiredForRegistration: true } : row));
}

export function registrationCleared(installments: Array<{ requiredForRegistration: boolean; paid: boolean }>): boolean {
  return installments.filter((i) => i.requiredForRegistration).every((i) => i.paid);
}
