import { apiClient } from '../../api/client';
import { query, type Hit, type Tint } from '../hr-admin/hrApi';

export interface LibFile { id: string; fileName: string; sizeBytes: number }
export interface LibItem { id: string; kind: string; title: string; author: string | null; publisher: string | null; keywords: string | null; year: number | null; isbn: string | null; categoryId: string | null; category: string | null; callNumber: string | null; location: string | null; url: string | null; summary: string | null; isDigital: boolean; access: string; lendable: boolean; isActive: boolean; copies: number; available: number; onLoan: number; held: number; damaged: number; missing: number; locked: boolean; cover: string | null; files: LibFile[] }
export interface Copy { id: string; no: string; barcode: string | null; status: string; shelf: string | null; ownShelf: string | null; note: string | null; seenOn: string | null; due?: string | null; holder?: string | null }
export interface ItemDetail extends LibItem { waiting: number; loans?: number; copyList: Copy[] }
export interface Page<T> { page: number; pages: number; total: number; rows: T[] }
export type ItemPage = Page<LibItem>;
export interface Category { id: string; nameAr: string; code: string | null; parentId: string | null; items: number; children: Category[] }
export interface Options { categories: Category[]; authors: string[]; publishers: string[]; keywords: string[]; shelves: string[] }
export interface Loan { id: string; itemId: string; title: string; callNumber: string | null; copy: string | null; ref: string; borrower: string; borrowerNo: string | null; borrowerType: string; loanedOn: string; dueOn: string; closedOn: string | null; status: string; late: boolean; lateDays: number; renewals: number; note: string | null; remindedOn: string | null; issuedBy: string | null; asked?: boolean }
export type LoanPage = Page<Loan>;
export interface Policy { studentDays: number; facultyDays: number; staffDays: number; maxLoans: number; facultyMax: number; staffMax: number; maxRenewals: number; selfRenew: boolean; holdDays: number; finesOn: boolean; finePerDay: number; blockFines: boolean }
export interface Notice { id: string; kind: string; title: string; body: string | null; onDate: string; atTime: string | null; place: string | null; audience: string; isActive: boolean; by: string | null }

export const KIND: Record<string, string> = { BOOK: 'كتاب', REFERENCE: 'مرجع', THESIS: 'رسالة أو أطروحة', RESEARCH: 'بحث', PERIODICAL: 'دورية', OTHER: 'أخرى' };
export const MEMBER: Record<string, string> = { STUDENT: 'طالب', FACULTY: 'عضو هيئة تدريسية', STAFF: 'موظف' };
export const LOAN_STATE: Record<string, [string, Tint]> = { ACTIVE: ['معار', 'info'], LATE: ['متأخر', 'error'], RETURNED: ['أُعيد', 'success'], LOST: ['مفقود', 'default'] };
export const REQUEST_KIND: Record<string, string> = { BORROW: 'حجز كتاب', RENEW: 'تمديد', DIGITAL: 'مادة رقمية' };
export const REQUEST_STATE: Record<string, [string, Tint]> = { PENDING: ['قيد المعالجة', 'info'], READY: ['جاهز للاستلام', 'warning'], DONE: ['نُفّذ', 'success'], REJECTED: ['مرفوض', 'error'], CANCELLED: ['ملغى', 'default'], EXPIRED: ['انتهت مدته', 'default'] };
export const COPY_STATE: Record<string, [string, Tint]> = { AVAILABLE: ['متاحة', 'success'], LOANED: ['معارة', 'info'], HELD: ['محجوزة', 'warning'], DAMAGED: ['تالفة', 'error'], MISSING: ['مفقودة', 'error'], WITHDRAWN: ['مسحوبة', 'default'] };
export const MOVE: Record<string, string> = { ADDED: 'إضافة للمكتبة', LOANED: 'إعارة', RETURNED: 'إرجاع', RENEWED: 'تمديد', HELD: 'حفظ لحجز', HOLD_ENDED: 'انتهاء الحجز', MOVED: 'نقل من رف إلى رف', DAMAGED: 'تسجيل تلف', MISSING: 'تسجيل فقدان', FOUND: 'العثور عليها', REPAIRED: 'عودة للاستعمال', WITHDRAWN: 'سحب من الاستعمال', COUNTED: 'جرد' };
export const FINE: Record<string, string> = { LATE: 'تأخير', LOST: 'فقدان', DAMAGED: 'تلف' };
export const FINE_STATE: Record<string, [string, Tint]> = { UNPAID: ['غير مسدَّدة', 'error'], PAID: ['مسدَّدة', 'success'], WAIVED: ['معفاة', 'default'] };
export const stateOf = (l: Pick<Loan, 'late' | 'status'>) => (l.late ? 'LATE' : l.status);
export const pairs = (m: Record<string, string | [string, Tint]>): Array<[string, string]> => Object.entries(m).map(([k, v]) => [k, typeof v === 'string' ? v : v[0]]);

const hitOf = (i: LibItem): Hit => ({ id: i.id, name: i.title, hint: `${i.author ?? KIND[i.kind]} — متاح ${i.available} من ${i.copies}` });
export const findBorrower = async (q: string) => (await apiClient.get<Hit[]>(`/library/borrowers${query({ q })}`)).data;
export const findBook = async (q: string) => (await apiClient.get<ItemPage>(`/library/items${query({ search: q, digital: '0', status: 'ACTIVE' })}`)).data.rows.filter((i) => i.lendable).map(hitOf);

export type Filters = Record<'search' | 'title' | 'author' | 'publisher' | 'keyword' | 'isbn' | 'shelf' | 'kind' | 'category' | 'digital' | 'yearFrom' | 'yearTo' | 'available' | 'sort', string> & { page: number };
export const NO_FILTERS: Filters = { search: '', title: '', author: '', publisher: '', keyword: '', isbn: '', shelf: '', kind: '', category: '', digital: '', yearFrom: '', yearTo: '', available: '', sort: '', page: 1 };
export const categoryChoices = (o?: Options | null): Array<[string, string]> => (o?.categories ?? []).flatMap((c) => [[c.id, c.nameAr] as [string, string], ...c.children.map((x) => [x.id, `${c.nameAr} — ${x.nameAr}`] as [string, string])]);
export const describe = (i: LibItem) => [KIND[i.kind], i.author, i.publisher, i.year].filter(Boolean).join(' — ');
