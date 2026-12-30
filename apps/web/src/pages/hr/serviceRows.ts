import { tr } from './i18n';
import type { HrRow, HrType } from '../../api/hrRequests';
import type { LeaveRow } from '../hr-admin/hrApi';

// تقسيم الخدمات بحسب تصميم الجامعة: السلف والقروض والمصروفات والشراء مالية، والباقي (إجازات ومهام وعمل إضافي وعهد) موارد بشرية.
const FINANCE_TYPES = ['PURCHASE_ASSET', 'EXPENSE_REQUEST', 'MONTHLY_ADVANCE', 'LOAN'];
export const isFinance = (t: Pick<HrType, 'type'>) => FINANCE_TYPES.includes(t.type);

export type State = 'WAIT' | 'BACK' | 'OK' | 'NO' | 'OFF';
export interface LastRow { id: string; type: string; place: string; state: State; createdAt: string; updatedAt: string }
const STATE: Record<string, State> = { SUBMITTED: 'WAIT', RETURNED: 'BACK', APPROVED: 'OK', REJECTED: 'NO', CANCELLED: 'OFF' };
export const stateOf = (status: string): State => STATE[status] ?? 'WAIT';
const latest = (dates: Array<string | null | undefined>) => dates.filter((d): d is string => !!d).sort().at(-1)!;

// آخر ما قدّمه الموظف من الإجازات وباقي الطلبات، الأحدث أولاً. الجهة المعنية: المالية إن مرّ الطلب بها، وإلا الموارد البشرية.
export function lastRows(leaves: LeaveRow[], rows: HrRow[]): LastRow[] {
  return [
    ...leaves.map((r): LastRow => ({ id: r.id, type: r.type, place: tr('humanResources'), state: stateOf(r.status), createdAt: r.createdAt, updatedAt: latest([r.createdAt, ...r.history.map((h) => h.at)]) })),
    ...rows.map((r): LastRow => ({ id: r.id, type: r.typeLabel, place: r.steps.some((s) => s.dept === 'FINANCE') ? tr('financialAffairs') : tr('humanResources'), state: stateOf(r.status), createdAt: r.createdAt, updatedAt: latest([r.createdAt, r.decidedAt, ...r.steps.map((s) => s.at)]) })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
