import { apiClient } from './client';

export interface Installment { number: number; minAmount: number; maxAmount: number; dueDate: string; requiredForRegistration: boolean }
export interface InstallmentStatus extends Installment { paid: boolean; paidAmount: number | null; paidAt: string | null; late: boolean; paymentId: string | null; receiptNo: string | null; state: 'PAID' | 'DUE' | 'OVERDUE' }
export interface Clearance { hasPlan: boolean; installments: InstallmentStatus[]; registrationCleared: boolean; message: string | null; semester?: string | null }
export interface FinSemester { id: string; nameAr: string; yearName: string; planName: string | null; programId: string | null; programName: string | null; collegeName: string | null; departmentName: string | null; hasPlan: boolean }
export const semLabel = (s: FinSemester) => [s.collegeName, s.departmentName, s.programName, s.yearName, s.nameAr].filter(Boolean).join(' — ');
export interface Receipt { id: string; receiptNo: string | null; status: string; studentName: string; universityId: string; program: string; semester: string; installmentNo: number; amount: number; paidAt: string; late: boolean; note: string | null; recordedBy: string }
export interface PayRow { id: string; universityId: string; name: string; status: string; cleared: boolean; installments: Array<{ number: number; paid: boolean; amount: number | null; late: boolean; paymentId: string | null }> }
export interface PayList { plan: Installment[]; total: number; rows: PayRow[]; summary: Array<{ number: number; paid: number; total: number }> }
export interface RecordBody { studentId?: string; universityId?: string; semesterId: string; installmentNo: number; amount: number; paidAt?: string; receiptNo?: string; note?: string; allowLate?: boolean; method?: string; cashboxId?: string }

export const financeApi = {
  semesters: async () => (await apiClient.get<FinSemester[]>('/finance/semesters')).data,
  plan: async (semesterId: string) => (await apiClient.get<Installment[]>(`/finance/plan/${semesterId}`)).data,
  savePlan: async (semesterIds: string[], installments: Installment[]) => (await apiClient.put<{ semesters: number }>('/finance/plan', { semesterIds, installments })).data,
  list: async (params: { semesterId: string; installmentNo?: number; status?: string; search?: string }) => (await apiClient.get<PayList>('/finance/payments', { params })).data,
  record: async (body: RecordBody) => (await apiClient.post<{ id: string; late: boolean }>('/finance/payments', body)).data,
  voidPayment: async (id: string, reason: string) => (await apiClient.post(`/finance/payments/${id}/void`, { reason })).data,
  receipt: async (id: string) => (await apiClient.get<Receipt>(`/finance/payments/${id}/receipt`)).data,
  mine: async () => (await apiClient.get<Clearance>('/finance/mine')).data,
};

export type PriceScope = 'UNIVERSITY' | 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM';
export interface PriceRow { id: string; scopeType: PriceScope; scopeId: string | null; scopeName: string; levelNumber: number | null; pricePerHour: number; effectiveFrom: string; note: string | null; cancelled: boolean; cancelReason: string | null; createdBy: string; createdAt: string; cancelledBy: string; isCurrent: boolean; isFuture: boolean }
export interface PriceOptions { colleges: Array<{ id: string; nameAr: string }>; departments: Array<{ id: string; nameAr: string; collegeId: string }>; programs: Array<{ id: string; nameAr: string; departmentId: string | null; collegeId: string | null }> }
export interface AccountSemester { semesterId: string; semester: string; due: number; adjusted: number; paid: number; balance: number; installments: InstallmentStatus[]; registrationCleared: boolean;
  charges: Array<{ id: string; kind: string; description: string; credits: number | null; unitPrice: number | null; amount: number; status: string; voidReason: string | null; createdAt: string }>;
  adjustments: Array<{ id: string; type: string; amount: number; percent: number | null; reason: string; approvedByBody: string; approvalRef: string | null; approvedAt: string; status: string; decisionNote: string | null }>;
  payments: Array<{ id: string; installmentNo: number; amount: number; paidAt: string; method: string; receiptNo: string | null; late: boolean; status: string; voidReason: string | null }> }
export interface Account { student: { id: string; universityId: string; name: string; status: string }; totals: { due: number; adjusted: number; paid: number; balance: number }; semesters: AccountSemester[]; generatedAt: string }
export interface AdjustmentRow { id: string; studentId: string; universityId: string; studentName: string; semester: string; type: string; amount: number; percent: number | null; reason: string; approvedByBody: string; approvalRef: string | null; approvedAt: string; status: string; requestedBy: string; decidedBy: string; decisionNote: string | null; createdAt: string }
export interface Cashbox { id: string; name: string; isActive: boolean }
export interface DistRow { id: string; name: string; due: number; adjusted: number; collected: number; balance: number }
export interface Summary { totals: { due: number; collected: number; adjusted: number; outstanding: number; overdue: number; overdueStudents: number }; bySemester: DistRow[]; byCollege: DistRow[]; byDepartment: DistRow[]; byProgram: DistRow[] }
export interface CollectionReport { count: number; total: number; voided: number; byMethod: Array<{ method: string; total: number }>; rows: Array<{ id: string; receiptNo: string | null; paidAt: string; universityId: string; studentName: string; semester: string; installmentNo: number; amount: number; method: string; cashbox: string; status: string; late: boolean }> }
export interface CashboxReport { rows: Array<{ cashbox: string; day: string; received: number; voided: number; count: number }>; totals: Array<{ cashbox: string; received: number }> }

export const PAY_METHODS: Record<string, string> = { CASH: 'نقداً', BANK_TRANSFER: 'حوالة مصرفية', CHEQUE: 'شيك', CARD: 'بطاقة' };
export const ADJ_TYPES: Record<string, string> = { EXEMPTION_FULL: 'إعفاء كلي', EXEMPTION_PARTIAL: 'إعفاء جزئي', DISCOUNT: 'تخفيض', SETTLEMENT: 'تسوية' };
export const ADJ_STATUS: Record<string, string> = { PENDING: 'بانتظار الاعتماد', APPLIED: 'معتمد ومطبّق', REJECTED: 'مرفوض', VOIDED: 'ملغى' };

export const financeFileApi = {
  priceOptions: async () => (await apiClient.get<PriceOptions>('/finance/prices/options')).data,
  prices: async () => (await apiClient.get<PriceRow[]>('/finance/prices')).data,
  createPrice: async (b: { scopeType: PriceScope; scopeId?: string | null; levelNumber?: number | null; pricePerHour: number; effectiveFrom: string; note?: string }) => (await apiClient.post('/finance/prices', b)).data,
  cancelPrice: async (id: string, reason: string) => (await apiClient.post(`/finance/prices/${id}/cancel`, { reason })).data,
  searchStudents: async (q: string) => (await apiClient.get<Array<{ id: string; universityId: string; name: string; semesterId: string | null }>>('/finance/students/search', { params: { q } })).data,
  account: async (studentId: string) => (await apiClient.get<Account>(`/finance/account/${studentId}`)).data,
  accountMine: async () => (await apiClient.get<Account>('/finance/account/mine')).data,
  tuition: async (studentId: string, semesterId: string) => (await apiClient.post<{ amount: number; credits: number; unchanged: boolean }>('/finance/charges/tuition', { studentId, semesterId })).data,
  tuitionBulk: async (semesterId: string) => (await apiClient.post<{ total: number; generated: number; failedCount: number; failed: Array<{ universityId: string; error: string }> }>('/finance/charges/tuition-bulk', { semesterId })).data,
  addCharge: async (b: { studentId: string; semesterId: string; kind: string; description: string; amount: number }) => (await apiClient.post('/finance/charges', b)).data,
  voidCharge: async (id: string, reason: string) => (await apiClient.post(`/finance/charges/${id}/void`, { reason })).data,
  adjustments: async (status?: string) => (await apiClient.get<AdjustmentRow[]>('/finance/adjustments', { params: { status } })).data,
  requestAdjustment: async (b: object) => (await apiClient.post<{ id: string; amount: number }>('/finance/adjustments', b)).data,
  decideAdjustment: async (id: string, approve: boolean, note?: string) => (await apiClient.post(`/finance/adjustments/${id}/decide`, { approve, note })).data,
  voidAdjustment: async (id: string, reason: string) => (await apiClient.post(`/finance/adjustments/${id}/void`, { reason })).data,
  cashboxes: async () => (await apiClient.get<Cashbox[]>('/finance/cashboxes')).data,
  createCashbox: async (name: string) => (await apiClient.post('/finance/cashboxes', { name })).data,
  toggleCashbox: async (id: string) => (await apiClient.post(`/finance/cashboxes/${id}/toggle`)).data,
  summary: async (params: { semesterId?: string; collegeId?: string }) => (await apiClient.get<Summary>('/finance/reports/summary', { params })).data,
  collection: async (params: { from?: string; to?: string; cashboxId?: string; method?: string; semesterId?: string }) => (await apiClient.get<CollectionReport>('/finance/reports/collection', { params })).data,
  cashboxReport: async (params: { from?: string; to?: string }) => (await apiClient.get<CashboxReport>('/finance/reports/cashboxes', { params })).data,
};
