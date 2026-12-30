import { tApi } from '../i18n';
import { apiClient } from './client';

export interface ReqStep { dept: string; label: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; by: string | null; at: string | null; note: string | null }
export interface ReqRow { id: string; number: string; type: string; typeLabel: string; status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED'; data: { courses?: Array<{ id: string; code: string; name: string }>; kindLabel?: string }; note: string | null; createdAt: string; decidedAt: string | null; appliedNote: string | null; steps: ReqStep[]; studentName?: string; universityId?: string; program?: string }
export interface ReqType { type: string; label: string; help: string; kinds: Array<{ value: string; label: string }> | null; needsCourses: boolean; steps: Array<{ dept: string; label: string }> }
export interface CourseOpt { id: string; code: string; name: string; semester: string; score: number | null; passed: boolean | null }
export interface CourseOptions { failed: CourseOpt[]; taken: CourseOpt[]; active: CourseOpt[] }

export const STATUS_TEXT: Record<string, string> = { SUBMITTED: tApi('underReview2'), APPROVED: tApi('approved3'), REJECTED: tApi('rejected'), CANCELLED: tApi('cancelled') };
export const requestsApi = {
  types: async () => (await apiClient.get<ReqType[]>('/requests/types')).data,
  options: async () => (await apiClient.get<CourseOptions>('/requests/options')).data,
  mine: async () => (await apiClient.get<ReqRow[]>('/requests/mine')).data,
  create: async (body: object) => (await apiClient.post('/requests', body)).data,
  cancel: async (id: string) => (await apiClient.post(`/requests/${id}/cancel`)).data,
  list: async (params: object) => (await apiClient.get<{ myDepts: string[]; rows: ReqRow[] }>('/requests', { params })).data,
  decide: async (id: string, body: object) => (await apiClient.post<{ status: string; applied: string | null }>(`/requests/${id}/decide`, body)).data,
  form: async (id: string) => (await apiClient.get<ReqRow>(`/requests/${id}/form`)).data,
};
