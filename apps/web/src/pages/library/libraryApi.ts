import type { Tint } from '../hr-admin/hrApi';

export interface LibItem { id: string; kind: string; title: string; author: string | null; publisher: string | null; year: number | null; isbn: string | null; category: string | null; callNumber: string | null; location: string | null; url: string | null; summary: string | null; copies: number; isDigital: boolean; isActive: boolean; onLoan: number; available: number; files: Array<{ id: string; fileName: string; sizeBytes: number }> }
export interface ItemPage { page: number; pages: number; total: number; categories: string[]; rows: LibItem[] }
export interface Loan { id: string; itemId: string; title: string; callNumber: string | null; borrower: string; borrowerNo: string | null; loanedOn: string; dueOn: string; closedOn: string | null; status: string; late: boolean; renewals: number; note: string | null; remindedOn: string | null }
export interface LoanPage { page: number; pages: number; total: number; rows: Loan[] }
export interface Policy { studentDays: number; staffDays: number; maxLoans: number; maxRenewals: number }
export const KIND: Record<string, string> = { BOOK: 'كتاب', REFERENCE: 'مرجع', PERIODICAL: 'دورية', THESIS: 'رسالة أو أطروحة', OTHER: 'أخرى' };
export const LOAN_STATE: Record<string, [string, Tint]> = { ACTIVE: ['معار', 'info'], LATE: ['متأخر', 'error'], RETURNED: ['أُعيد', 'success'], LOST: ['مفقود', 'default'] };
export const REQUEST_STATE: Record<string, [string, Tint]> = { PENDING: ['قيد المعالجة', 'info'], DONE: ['تمت الإعارة', 'success'], REJECTED: ['مرفوض', 'error'], CANCELLED: ['ملغى', 'default'] };
export const stateOf = (l: Loan) => (l.late ? 'LATE' : l.status);
