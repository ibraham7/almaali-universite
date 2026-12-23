import { apiClient } from './client';

export interface HrField { key: string; label: string; type: 'date' | 'time' | 'number' | 'money' | 'select' | 'text'; required?: boolean; options?: Array<{ value: string; label: string }> | null }
export interface HrStep { dept: string; label: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; by: string | null; at: string | null; note: string | null }
export interface HrType { type: string; label: string; help: string; fields: HrField[]; amountLabel: string | null; steps: Array<{ dept: string; label: string }> }
export interface HrRow { id: string; number: string; type: string; typeLabel: string; employee: string; status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED'; data: Record<string, string | number>; note: string | null; amount: number | null; amountLabel: string | null; createdAt: string; decidedAt: string | null; appliedNote: string | null; fields: HrField[]; steps: HrStep[] }

export const hrApi = {
  types: async () => (await apiClient.get<HrType[]>('/hr-requests/types')).data,
  mine: async () => (await apiClient.get<HrRow[]>('/hr-requests/mine')).data,
  create: async (body: object) => (await apiClient.post('/hr-requests', body)).data,
  cancel: async (id: string) => (await apiClient.post(`/hr-requests/${id}/cancel`)).data,
  list: async (params: object) => (await apiClient.get<{ myDepts: string[]; rows: HrRow[] }>('/hr-requests', { params })).data,
  decide: async (id: string, body: object) => (await apiClient.post<{ status: string; applied: string | null }>(`/hr-requests/${id}/decide`, body)).data,
  form: async (id: string) => (await apiClient.get<HrRow>(`/hr-requests/${id}/form`)).data,
};
