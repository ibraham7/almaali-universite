import { apiClient } from './client';

export interface Slot { id: string; dayKey: string; order: number; label?: string; start?: string; end?: string }
export interface Room { id: string; name?: string; capacity: number; type?: string; features?: string[] }
export interface SchedEvent { id: string; title: string; audience: string[]; teachers?: string[]; size: number; duration?: number; roomType?: string; allowSplitRooms?: boolean; meta?: Record<string, unknown> }
export type ConstraintMode = 'hard' | 'soft' | 'off';
export type RelaxableKind = 'DAY_LIMIT' | 'GAP' | 'DAYS_BETWEEN' | 'UNAVAILABLE';
export interface Rules { minGapSlots?: number; maxPerDayAudience?: number; minDaysBetweenAudience?: number; dayOrder?: string[]; unavailable?: Record<string, string[]>; preferredDays?: Record<string, string[]>; modes?: Partial<Record<RelaxableKind, ConstraintMode>>; weights?: Record<string, number> }
export interface Problem { slots: Slot[]; rooms: Room[]; events: SchedEvent[]; rules?: Rules }
export interface Placement { eventId: string; slotId: string; roomIds: string[] }
export interface Violation { kind: string; eventIds: string[]; message: string }
export interface Report { hard: Violation[]; relaxed?: Violation[]; unplaced: Array<{ eventId: string; reason: string }>; metrics: { gaps: number; maxDayImbalance: number; roomWaste: number; teacherPeak: number; spreadPenalty: number }; score: number; cost: number; penalties?: { hard: number; unplaced: number; gaps: number; balance: number; roomWaste: number; teacherLoad: number; spread: number; preference: number; relaxed: number } }
export interface SolveResult { placements: Placement[]; report: Report; seed: number }
export interface ScenarioResult extends SolveResult { name: string; sameAs?: string }
export interface SavedScenario { id: string; kind: 'LECTURES' | 'EXAMS'; name: string; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; semesterId: string | null; report: Report; updatedAt: string }
export interface RoomRow { id: string; name: string; capacity: number | null; examCapacity: number | null; roomType: string | null; features: string[] }

export const schedulingApi = {
  fromActive: async () => (await apiClient.get<{ termLabel: string; problem: Problem; current: Placement[]; report: Report }>('/scheduling/lectures/from-active')).data,
  examsProblem: async (body: object) => (await apiClient.post<{ problem: Problem; report: Report }>('/scheduling/exams/problem', body)).data,
  semesters: async () => (await apiClient.get<Array<{ id: string; nameAr: string; academicYear: { nameAr: string } }>>('/scheduling/semesters')).data,
  scenarios: async (problem: Problem, locked: Placement[]) => (await apiClient.post<ScenarioResult[]>('/scheduling/scenarios', { problem, locked })).data,
  analyze: async (problem: Problem, placements: Placement[]) => (await apiClient.post<Report>('/scheduling/analyze', { problem, placements })).data,
  reschedule: async (problem: Problem, placements: Placement[], changeIds: string[]) => (await apiClient.post<SolveResult & { moved: string[] }>('/scheduling/reschedule', { problem, placements, changeIds })).data,
  list: async (kind: string) => (await apiClient.get<SavedScenario[]>('/scheduling/scenarios', { params: { kind } })).data,
  get: async (id: string) => (await apiClient.get<{ id: string; kind: string; name: string; status: string; semesterId: string | null; problem: Problem; placements: Placement[]; report: Report }>(`/scheduling/scenarios/${id}`)).data,
  save: async (body: object) => (await apiClient.post<{ id: string }>('/scheduling/scenarios/save', body)).data,
  update: async (id: string, body: object) => (await apiClient.patch(`/scheduling/scenarios/${id}`, body)).data,
  remove: async (id: string) => (await apiClient.delete(`/scheduling/scenarios/${id}`)).data,
  publishLectures: async (id: string, force: boolean) => (await apiClient.post<{ published: number }>(`/scheduling/scenarios/${id}/publish-lectures`, { force })).data,
  applyExams: async (id: string, force: boolean) => (await apiClient.post<{ created: number; updated: number; notified: number }>(`/scheduling/scenarios/${id}/apply-exams`, { force })).data,
  rooms: async () => (await apiClient.get<RoomRow[]>('/scheduling/rooms')).data,
  saveRoom: async (id: string | null, body: object) => (id ? (await apiClient.put(`/scheduling/rooms/${id}`, body)).data : (await apiClient.post('/scheduling/rooms', body)).data),
  notifyChange: async (body: object) => (await apiClient.post<{ notified: number }>('/scheduling/exams/notify-change', body)).data,
};
