import { apiClient } from './client';

export interface TimetableEntry { id: string; groupLabel: string; yearLevel: number; track: string | null; courseName: string; teacherNames: string[]; roomName: string | null; day: string; slot: number; startTime: string; endTime: string }
export interface MyTimetable { termLabel: string | null; student: { id: string } | null; teacher: { id: string; name: string } | null; studentEntries: TimetableEntry[]; teacherEntries: TimetableEntry[]; note: string | null }
export interface TimetableMeta { batch: { id: string; termLabel: string; createdAt: string; lectures: number } | null; groups: Array<{ label: string; years: Array<{ yearLevel: number; track: string | null }> }>; teachers: Array<{ key: string; name: string; lectures: number }> }
export interface ImportGroup { label: string; lectures: number; years: number[]; suggestion: { collegeId: string; departmentId: string | null; text: string } | null }
export interface ImportPreview {
  totalLectures: number; groups: ImportGroup[];
  colleges: Array<{ id: string; nameAr: string }>; departments: Array<{ id: string; nameAr: string; collegeId: string }>;
  teachers: { total: number; matched: number; unmatched: string[] };
  times: Array<{ day: string; slot: number; startTime: string; endTime: string; raw: string[]; groups: number }>;
  warnings: Array<{ row: number; message: string }>;
}
export interface GroupMapping { collegeId?: string | null; departmentId?: string | null }
export interface ImportResult { batchId: string; termLabel: string; imported: number; unmappedGroups: string[]; warnings: number }

const formOf = (file: File, options?: object) => {
  const form = new FormData();
  form.append('file', file);
  if (options) form.append('options', JSON.stringify(options));
  return form;
};
const headers = { 'Content-Type': 'multipart/form-data' };

export const timetableApi = {
  mine: async () => (await apiClient.get<MyTimetable>('/timetable/mine')).data,
  meta: async () => (await apiClient.get<TimetableMeta>('/timetable/meta')).data,
  browse: async (params: { group?: string; year?: number; track?: string | null; teacher?: string }) =>
    (await apiClient.get<{ termLabel: string | null; entries: TimetableEntry[] }>('/timetable/browse', { params: { group: params.group, year: params.year, track: params.track ?? undefined, teacher: params.teacher } })).data,
  preview: async (file: File) => (await apiClient.post<ImportPreview>('/timetable/import/preview', formOf(file), { headers })).data,
  confirm: async (file: File, options: { termLabel: string; mappings: Record<string, GroupMapping>; createTeachers: boolean }) =>
    (await apiClient.post<ImportResult>('/timetable/import/confirm', formOf(file, options), { headers })).data,
};
