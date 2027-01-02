import { apiClient } from './client';

export type ExceptionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface StudentPaymentState {
  student: { universityId: string; name: string; status: string };
  unpaid: Array<{ number: number; dueDate: string; overdue: boolean }>;
  special: boolean;
  exception: { status: ExceptionStatus; reason: string; decisionNote: string | null; createdAt: string; decidedAt: string | null; currentSemester: boolean } | null;
  canRequest: boolean;
}
export interface ExceptionRow {
  id: string; status: ExceptionStatus; reason: string; decisionNote: string | null; createdAt: string; decidedAt: string | null;
  universityId: string; name: string; year: string; semester: string; requestedBy: string; decidedBy: string | null;
}

export interface UnpaidStudent { universityId: string; name: string; status: string; number: number; dueDate: string; overdue: boolean; exception: ExceptionStatus | null }

export const paymentExceptionsApi = {
  // طلاب المشرف الذين لم يسدّدوا الدفعة الأولى.
  unpaid: async () => (await apiClient.get<{ total: number; rows: UnpaidStudent[] }>('/payment-exceptions/unpaid')).data,
  student: async (universityId: string) => (await apiClient.get<StudentPaymentState>(`/payment-exceptions/student/${encodeURIComponent(universityId.trim())}`)).data,
  request: async (universityId: string, reason: string) => (await apiClient.post<{ id: string }>('/payment-exceptions', { universityId, reason })).data,
  list: async (status?: ExceptionStatus) => (await apiClient.get<{ canDecide: boolean; rows: ExceptionRow[] }>('/payment-exceptions', { params: { status } })).data,
  decide: async (id: string, approve: boolean, note?: string) => (await apiClient.post<{ status: ExceptionStatus; activated: boolean; reason: string | null }>(`/payment-exceptions/${id}/decide`, { approve, note })).data,
};
