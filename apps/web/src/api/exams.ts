import { apiClient } from './client';

export type SheetStatus = 'DRAFT' | 'SUBMITTED' | 'DEPT_APPROVED' | 'DEAN_APPROVED' | 'FINAL_APPROVED' | 'PUBLISHED' | 'RETURNED';
export type EntryStatus = 'NORMAL' | 'ABSENT' | 'DEPRIVED' | 'POSTPONED' | 'WITHDRAWN';

export const SHEET_STATUS_LABELS: Record<SheetStatus, string> = {
  DRAFT: 'مسودة', SUBMITTED: 'بانتظار رئيس القسم', DEPT_APPROVED: 'بانتظار العميد', DEAN_APPROVED: 'بانتظار قسم الامتحانات', FINAL_APPROVED: 'معتمد (غير منشور)', PUBLISHED: 'منشور', RETURNED: 'مُعاد للتعديل',
};
export const ENTRY_STATUS_LABELS: Record<EntryStatus, string> = { NORMAL: 'عادي', ABSENT: 'غائب', DEPRIVED: 'محروم', POSTPONED: 'مؤجّل', WITHDRAWN: 'منسحب' };
export const EVENT_LABELS: Record<string, string> = {
  CREATED: 'إنشاء الكشف', SUBMITTED: 'رفع للاعتماد', APPROVED: 'اعتماد', RETURNED: 'إعادة للتعديل', PUBLISHED: 'نشر النتائج', UNPUBLISHED: 'سحب النشر',
};

export interface ExamType { id: string; code: string; nameAr: string; defaultMax: number | null; sortOrder: number; isActive: boolean }
export interface Component { id: string; nameAr: string; maxScore: number }
export interface SemesterOption { id: string; label: string }
export interface SheetRow {
  sectionId: string; sheetId: string | null; status: SheetStatus | null; courseCode: string; courseName: string; sectionNumber: string | number;
  teacherName: string | null; students: number; entered: number; entryDeadline: string | null; isMine: boolean;
}
export interface SheetList { rows: SheetRow[]; programName: string | null; canManage?: boolean }
export interface SheetEntry { id: string; universityId: string; name: string; status: EntryStatus; scores: Record<string, number | null>; total: number | null; complete: boolean }
export interface SheetCaps {
  anyAccess: boolean; canEnter: boolean; canSubmit: boolean; canManage: boolean; canEditStructure: boolean; canApprove: boolean; approveLabel: string | null;
  canReturn: boolean; canPublish: boolean; canUnpublish: boolean; deadlinePassed: boolean; isTeacher: boolean;
}
export interface SheetEvent { id: string; action: string; from: SheetStatus | null; to: SheetStatus | null; note: string | null; by: string; at: string }
export interface SheetDetail {
  id: string; status: SheetStatus; returnNote: string | null; entryDeadline: string | null; publishedAt: string | null;
  course: { code: string; name: string; sectionNumber: string | number }; teacherName: string | null; programName: string | null; semesterLabel: string;
  components: Component[]; entries: SheetEntry[]; events: SheetEvent[]; caps: SheetCaps;
}
export interface TeacherRow { id: string; name: string; user: { id: string; name: string } | null }

export const examsApi = {
  types: async () => (await apiClient.get<ExamType[]>('/exams/exam-types')).data,
  createType: async (body: { code: string; nameAr: string; defaultMax: number | null; sortOrder?: number }) => (await apiClient.post<ExamType>('/exams/exam-types', body)).data,
  updateType: async (id: string, body: Partial<Pick<ExamType, 'nameAr' | 'defaultMax' | 'sortOrder' | 'isActive'>>) => (await apiClient.patch<ExamType>(`/exams/exam-types/${id}`, body)).data,
  semesters: async () => (await apiClient.get<SemesterOption[]>('/exams/semesters')).data,
  list: async (semesterId: string) => (await apiClient.get<SheetList>('/exams/sheets', { params: { semesterId } })).data,
  create: async (sectionId: string) => (await apiClient.post<{ id: string }>('/exams/sheets', { sectionId })).data,
  bulk: async (semesterId: string) => (await apiClient.post<{ created: number; skipped: number }>('/exams/sheets/bulk', { semesterId })).data,
  detail: async (id: string) => (await apiClient.get<SheetDetail>(`/exams/sheets/${id}`)).data,
  saveEntries: async (id: string, entries: Array<{ id: string; status?: EntryStatus; scores?: Record<string, number | null> }>) => (await apiClient.put<{ saved: number }>(`/exams/sheets/${id}/entries`, { entries })).data,
  setComponents: async (id: string, components: Array<{ id?: string; nameAr: string; maxScore: number }>) => (await apiClient.put(`/exams/sheets/${id}/components`, { components })).data,
  setDeadline: async (id: string, entryDeadline: string | null) => (await apiClient.put(`/exams/sheets/${id}/deadline`, { entryDeadline })).data,
  submit: async (id: string) => (await apiClient.post(`/exams/sheets/${id}/submit`)).data,
  approve: async (id: string) => (await apiClient.post(`/exams/sheets/${id}/approve`)).data,
  returnSheet: async (id: string, note: string) => (await apiClient.post(`/exams/sheets/${id}/return`, { note })).data,
  publish: async (id: string) => (await apiClient.post<{ results: number }>(`/exams/sheets/${id}/publish`)).data,
  unpublish: async (id: string, note: string) => (await apiClient.post<{ removed: number }>(`/exams/sheets/${id}/unpublish`, { note })).data,
  teachers: async () => (await apiClient.get<TeacherRow[]>('/exams/teachers')).data,
  linkTeacher: async (id: string, userId: string | null) => (await apiClient.put(`/exams/teachers/${id}/user`, { userId })).data,
};
