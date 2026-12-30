import { tr, trTerm } from '../i18n/index.js';
import type { Field } from './hr-defs.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/; const TIME = /^\d{2}:\d{2}$/;

// تحقق من حقول النموذج وإرجاع قيم نظيفة (أو رسالة خطأ).
export function cleanFields(fields: Field[], raw: Record<string, unknown>): { data?: Record<string, string>; error?: string } {
  const data: Record<string, string> = {};
  for (const f of fields) {
    const v = raw?.[f.key] == null ? '' : String(raw[f.key]).trim();
    if (!v) { if (f.required) return { error: tr('hr:theFieldLabelIsRequired', { label: trTerm(f.label) }) }; continue; }
    if (f.type === 'date' && (!DATE.test(v) || Number.isNaN(Date.parse(v)))) return { error: tr('hr:labelIsNotAValidDate', { label: trTerm(f.label) }) };
    if (f.type === 'time' && !TIME.test(v)) return { error: tr('hr:labelIsNotAValidTime', { label: trTerm(f.label) }) };
    if (f.type === 'money' && !(Number.isFinite(Number(v)) && (f.zero ? Number(v) >= 0 : Number(v) > 0) && Number(v) < 1e10)) return { error: tr('hr:labelIsNotAValidAmount', { label: trTerm(f.label) }) };
    if (f.type === 'number' && !(Number(v) > 0 && Number(v) < 1000)) return { error: tr('hr:labelIsNotAValidNumber', { label: trTerm(f.label) }) };
    if (f.type === 'select' && !f.options?.some((o) => o.value === v)) return { error: tr('hr:labelIsNotAnAllowedValue', { label: trTerm(f.label) }) };
    data[f.key] = v.slice(0, 500);
  }
  return { data };
}

// عدد أيام الإجازة شاملاً الطرفين.
export function leaveDays(from: string, to: string): number {
  const d = (Date.parse(to) - Date.parse(from)) / 86400000;
  return Math.floor(d) + 1;
}

// هل يمكن البتّ في بند هذه الجهة؟ التسلسل: كل البنود السابقة يجب أن تكون موافَقاً عليها.
export function canDecide(order: string[], statuses: Record<string, string>, dept: string): boolean {
  const i = order.indexOf(dept);
  if (i < 0) return false;
  return order.slice(0, i).every((d) => statuses[d] === 'APPROVED');
}

// تفنيد العهدة: المستلم = المصروف + المُرجَع + العجز (على الموظف)، أو المصروف > المستلم فيكون الفرق مستحقاً له.
export function settleCustody(custody: number, spent: number, returned: number): { shortage: number; overspend: number; error?: string } {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  if (spent > custody) {
    if (returned > 0) return { shortage: 0, overspend: 0, error: tr('hr:anAmountCannotBeReturnedWhenThe') };
    return { shortage: 0, overspend: r2(spent - custody) };
  }
  if (spent + returned > custody + 0.001) return { shortage: 0, overspend: 0, error: tr('hr:theExpensesPlusTheReturnedAmountAre') };
  return { shortage: r2(custody - spent - returned), overspend: 0 };
}
