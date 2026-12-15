import { apiClient } from './client';

export interface Installment { number: number; minAmount: number; maxAmount: number; dueDate: string; requiredForRegistration: boolean }
export interface InstallmentStatus extends Installment { paid: boolean; paidAmount: number | null; paidAt: string | null; late: boolean; paymentId: string | null; receiptNo: string | null; state: 'PAID' | 'DUE' | 'OVERDUE' }
export interface Clearance { hasPlan: boolean; installments: InstallmentStatus[]; registrationCleared: boolean; message: string | null; semester?: string | null }
export interface FinSemester { id: string; nameAr: string; yearName: string; planName: string | null; programId: string | null; programName: string | null; hasPlan: boolean }
export interface Receipt { id: string; receiptNo: string | null; status: string; studentName: string; universityId: string; program: string; semester: string; installmentNo: number; amount: number; paidAt: string; late: boolean; note: string | null; recordedBy: string }
export interface PayRow { id: string; universityId: string; name: string; status: string; cleared: boolean; installments: Array<{ number: number; paid: boolean; amount: number | null; late: boolean; paymentId: string | null }> }
export interface PayList { plan: Installment[]; total: number; rows: PayRow[]; summary: Array<{ number: number; paid: number; total: number }> }
export interface RecordBody { studentId?: string; universityId?: string; semesterId: string; installmentNo: number; amount: number; paidAt?: string; receiptNo?: string; note?: string; allowLate?: boolean }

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
