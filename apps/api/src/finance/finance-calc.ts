import { tr } from '../i18n/index.js';
import { round2 } from './finance-account-calc.js';
// حسابات الدفعات (دوال صرفة قابلة للاختبار).
export interface InstallmentDef { number: number; minAmount: number; dueDate: string; requiredForRegistration: boolean }

export function validatePlan(list: InstallmentDef[]): string | null {
  if (!Array.isArray(list) || list.length < 1 || list.length > 4) return tr('finance:theNumberOfInstallmentsMustBeFrom');
  const seen = new Set<number>();
  let prevDue = '';
  const sorted = [...list].sort((a, b) => a.number - b.number);
  for (const d of sorted) {
    if (!Number.isInteger(d.number) || d.number < 1 || d.number > 4) return tr('finance:theInstallmentNumberMustBeFrom1');
    if (seen.has(d.number)) return tr('finance:installmentNumberNumberIsRepeated', { number: d.number });
    seen.add(d.number);
    // الدفعة الأخيرة هي المتبقي، فلا حدّ يُكتب لها.
    if ((d === sorted[0] || d !== sorted.at(-1)) && !(d.minAmount > 0)) return tr('finance:installmentNumberTheMinimumIsRequired', { number: d.number });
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

export const amountInRange = (amount: number, min: number, max: number | null) => amount >= min && (max === null || amount <= max);

// رسوم الطالب في الفصل بعد الإعفاءات، وما سدّده منها. total = null: لم تُعرف الرسوم بعد (لا تسجيل معتمد أو لا سعر ساعة).
export interface SemesterMoney { total: number | null; paid: number }
export interface InstallmentLimits { min: number; max: number | null; settled: boolean; blocked: 'EARLIER_FIRST' | 'FEES_UNKNOWN' | null }

// حدود مبلغ الدفعة لهذا الطالب: المالية تحدد الحد الأدنى فقط، والأعلى هو المتبقي من رسوم الفصل.
// الدفعة الأخيرة هي المتبقي كله بعد ما قبلها. من لم يبقَ عليه شيء لا تُطلب منه الدفعات الباقية.
export function installmentLimits(plan: Array<{ number: number; minAmount: number }>, number: number, paidNumbers: ReadonlySet<number>, money: SemesterMoney): InstallmentLimits {
  const numbers = plan.map((row) => row.number).sort((a, b) => a - b);
  const remaining = money.total === null ? null : Math.max(0, round2(money.total - money.paid));
  if (remaining === 0) return { min: 0, max: 0, settled: true, blocked: null };
  if (number === numbers.at(-1) && number !== numbers[0]) {
    const blocked = numbers.some((n) => n < number && !paidNumbers.has(n)) ? 'EARLIER_FIRST' : remaining === null ? 'FEES_UNKNOWN' : null;
    return { min: remaining ?? 0, max: remaining, settled: false, blocked };
  }
  const min = plan.find((row) => row.number === number)?.minAmount ?? 0;
  return { min: remaining === null ? min : Math.min(min, remaining), max: remaining, settled: false, blocked: null };
}

// التثبيت: كل الدفعات المشروطة بالتسجيل مسدّدة. لا خطة = لا قيد.
// الدفعة الأولى شرط للتسجيل دائماً، سواء عُلّمت في الخطة أو لا.
// والأخيرة ليست شرطاً أبداً: مبلغها يُعرف بعد اعتماد التسجيل، فاشتراطها يقفل الباب على الطالب. ما بينهما تحدده المالية.
export function withRegistrationRule<T extends { number: number; requiredForRegistration: boolean }>(plan: T[]): T[] {
  const numbers = plan.map((row) => row.number);
  const first = Math.min(...numbers); const last = Math.max(...numbers);
  return plan.map((row) => ({ ...row, requiredForRegistration: row.number === first || (row.number !== last && row.requiredForRegistration) }));
}

export function registrationCleared(installments: Array<{ requiredForRegistration: boolean; paid: boolean }>): boolean {
  return installments.filter((i) => i.requiredForRegistration).every((i) => i.paid);
}
