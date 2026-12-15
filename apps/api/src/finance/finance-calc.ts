// حسابات الدفعات (دوال صرفة قابلة للاختبار).
export interface InstallmentDef { number: number; minAmount: number; maxAmount: number; dueDate: string; requiredForRegistration: boolean }

export function validatePlan(list: InstallmentDef[]): string | null {
  if (!Array.isArray(list) || list.length < 1 || list.length > 4) return 'عدد الدفعات من 1 إلى 4 (المعتاد دفعتان).';
  const seen = new Set<number>();
  let prevDue = '';
  const sorted = [...list].sort((a, b) => a.number - b.number);
  for (const d of sorted) {
    if (!Number.isInteger(d.number) || d.number < 1 || d.number > 4) return 'رقم الدفعة من 1 إلى 4.';
    if (seen.has(d.number)) return `الدفعة رقم ${d.number} مكررة.`;
    seen.add(d.number);
    if (!(d.minAmount >= 0) || !(d.maxAmount > 0)) return `الدفعة ${d.number}: حدّا المبلغ يجب أن يكونا موجبين.`;
    if (d.minAmount > d.maxAmount) return `الدفعة ${d.number}: الحد الأدنى أكبر من الحد الأقصى.`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dueDate)) return `الدفعة ${d.number}: الموعد الأقصى مطلوب (YYYY-MM-DD).`;
    if (prevDue && d.dueDate < prevDue) return `الدفعة ${d.number}: موعدها الأقصى قبل موعد الدفعة السابقة.`;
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
export function registrationCleared(installments: Array<{ requiredForRegistration: boolean; paid: boolean }>): boolean {
  return installments.filter((i) => i.requiredForRegistration).every((i) => i.paid);
}
