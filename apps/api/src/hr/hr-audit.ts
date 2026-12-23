import type { Prisma } from '../generated/prisma/client.js';

// تصنيف عمليات سجل الموارد البشرية: النوع من آخر كلمة في رمز العملية، والوحدة من أوله.
export const AUDIT_KINDS: Record<string, string[]> = {
  ADD: ['CREATED', 'ADDED', 'IMPORTED', 'MARKED'],
  EDIT: ['UPDATED', 'LINKED', 'UNLINKED', 'CARRIED', 'ENDED', 'APPLIED', 'RENEWED'],
  DELETE: ['DELETED', 'CANCELLED'],
  APPROVE: ['APPROVED'],
  REJECT: ['REJECTED', 'RETURNED'],
};
export const AUDIT_UNITS: Record<string, string[]> = {
  STAFF: ['EMPLOYEE', 'EMPLOYEES', 'ACCOUNT', 'TEACHER', 'QUALIFICATION', 'RECORD', 'FILE'],
  DECISIONS: ['DECISION'],
  CONTRACTS: ['CONTRACT'],
  LOAD: ['LOAD'],
  LEAVES: ['LEAVE', 'BALANCE', 'BALANCES'],
  ATTENDANCE: ['ATTENDANCE', 'ABSENCE'],
  PAYROLL: ['SALARY', 'PAY_ITEM', 'PAY_RULES'],
  SETTINGS: ['LIST', 'LEAVE_TYPE', 'SCHEDULE', 'HOLIDAY'],
};
const split = (action: string) => { const w = action.replace(/^HR_/, '').split('_'); return { verb: w.pop() ?? '', noun: w.join('_') }; };
const find = (map: Record<string, string[]>, word: string) => Object.keys(map).find((k) => map[k].includes(word)) ?? null;
export const auditKind = (action: string) => find(AUDIT_KINDS, split(action).verb);
export const auditUnit = (action: string) => find(AUDIT_UNITS, split(action).noun);

// شرط البحث: كل رموز العمليات الممكنة من تقاطع النوع والوحدة. قيمة غير معروفة لا تُرجع شيئاً.
export function auditActionWhere(kind?: string, unit?: string): Prisma.AuditLogWhereInput | null {
  if (!kind && !unit) return null;
  const verbs = kind ? AUDIT_KINDS[kind] ?? [] : Object.values(AUDIT_KINDS).flat();
  const nouns = unit ? AUDIT_UNITS[unit] ?? [] : Object.values(AUDIT_UNITS).flat();
  return { action: { in: nouns.flatMap((n) => verbs.map((v) => `HR_${n}_${v}`)) } };
}
