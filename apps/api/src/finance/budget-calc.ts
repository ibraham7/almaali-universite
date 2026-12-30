import { tr } from '../i18n/index.js';
import { round2 } from './voucher-calc.js';

export interface PayrollInput { basic: number; allowances: number; taxRate: number; advanceRecovery?: number; otherDeductions?: number }

// الإجمالي = الأساسي + البدلات. الضريبة نسبة من الإجمالي. الصافي = الإجمالي − الضريبة − استقطاع السلف − الاستقطاعات الأخرى.
export function payrollLine(i: PayrollInput) {
  const gross = round2(i.basic + i.allowances);
  const tax = round2((gross * i.taxRate) / 100);
  const advanceRecovery = round2(i.advanceRecovery ?? 0);
  const otherDeductions = round2(i.otherDeductions ?? 0);
  const net = round2(gross - tax - advanceRecovery - otherDeductions);
  return { gross, tax, advanceRecovery, otherDeductions, net, error: net < 0 ? tr('finance:theDeductionsAreLargerThanTheSalary') : undefined };
}

export function budgetRow(planned: number, actual: number) {
  return { planned: round2(planned), actual: round2(actual), remaining: round2(planned - actual), pct: planned > 0 ? Math.round((actual / planned) * 1000) / 10 : null };
}

export interface FlowVoucher { kind: 'RECEIPT' | 'PAYMENT' | 'DUE' | 'ADVANCE'; amount: number; date: Date }

// التدفق النقدي الشهري: الداخل = سندات القبض، الخارج = سندات الدفع + السلف المصروفة. (المستحقات لا تحرّك النقد.)
export function cashFlow(vs: FlowVoucher[], year: number) {
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, inflow: 0, outflow: 0, net: 0, balance: 0 }));
  for (const v of vs) {
    if (v.date.getUTCFullYear() !== year) continue;
    const m = months[v.date.getUTCMonth()];
    if (v.kind === 'RECEIPT') m.inflow += v.amount;
    else if (v.kind === 'PAYMENT' || v.kind === 'ADVANCE') m.outflow += v.amount;
  }
  let run = 0;
  for (const m of months) { m.inflow = round2(m.inflow); m.outflow = round2(m.outflow); m.net = round2(m.inflow - m.outflow); run = round2(run + m.net); m.balance = run; }
  return { months, totals: { inflow: round2(months.reduce((a, m) => a + m.inflow, 0)), outflow: round2(months.reduce((a, m) => a + m.outflow, 0)) } };
}

export type BudgetHealth = 'OK' | 'NEAR' | 'OVER';
// حالة التنفيذ مقابل السقف: تجاوز إذا تعدى السقف، وقريب إذا بلغ نسبة التنبيه. بلا سقف (صفر) فأي صرف تجاوز.
export function budgetHealth(actual: number, ceiling: number, alertPercent: number): BudgetHealth {
  if (actual > ceiling + 0.0001) return 'OVER';
  if (ceiling > 0 && (actual / ceiling) * 100 >= alertPercent) return 'NEAR';
  return 'OK';
}
// مستوى التنبيه المسجَّل: 0 لا شيء، 1 اقترب، 2 تجاوز.
export const alertLevelOf = (h: BudgetHealth) => (h === 'OVER' ? 2 : h === 'NEAR' ? 1 : 0);
