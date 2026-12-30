import { tApi } from '../i18n';
import { apiClient } from './client';

export type TermStatus = 'DRAFT' | 'PREPARING' | 'READY' | 'OPEN' | 'EXAMS' | 'GRADING' | 'CLOSED' | 'ARCHIVED';
export type Scope = 'UNIVERSITY' | 'COLLEGE_TYPE' | 'COLLEGE' | 'PROGRAM';
export type StudentGroup = 'ALL' | 'NEW' | 'CONTINUING';
export interface Option { id: string; label: string }
export interface Named { id: string; nameAr: string }
export interface Check { key: string; label: string; ok: boolean; detail?: string }

export interface CalendarOptions {
  semesters: Array<{ id: string; label: string; semesterNumber: number; programId: string; collegeId: string | null; superseded: boolean; activeTerms: Named[] }>;
  colleges: Array<Named & { type: string | null }>;
  programs: Array<Named & { collegeId: string | null }>;
  collegeTypes: Named[];
  jobRoles: Named[];
  eventTypes: Array<Option & { universityOnly: boolean }>;
  statuses: Option[];
  audiences: Option[];
  timings: Option[];
  terms: Option[];
  studentGroups: Option[];
}

export interface TermRow { id: string; nameAr: string; yearLabel: string; term: string; termLabel: string; startDate: string; endDate: string; status: TermStatus; statusLabel: string; semesters: number; events: number; closedAt: string | null; archivedAt: string | null }

export interface CalEvent {
  id: string; type: string; typeLabel: string; title: string; description: string | null; startAt: string; endAt: string;
  scope: Scope; scopeId: string; scopeLabel: string; studentGroup: StudentGroup; studentGroupLabel: string; isCancelled: boolean; cancelReason: string | null; originalEndAt: string | null; extendedCount: number;
  canUpdate: boolean; canCancel: boolean;
}

export interface TermDetail {
  id: string; nameAr: string; yearLabel: string; term: string; termLabel: string; startDate: string; endDate: string; note: string | null;
  status: TermStatus; statusLabel: string; closedAt: string | null; closeNote: string | null; archivedAt: string | null; hasArchive: boolean;
  steps: Option[];
  semesters: Array<{ id: string; label: string }>;
  events: CalEvent[];
  next: { id: TermStatus; label: string; checks: Check[] } | null;
  prev: { id: TermStatus; label: string } | null;
  can: { manage: boolean; createTypes: string[]; next: boolean; prev: boolean; close: boolean; reopen: boolean; archive: boolean };
  approval: { next: boolean; prev: boolean; close: boolean; reopen: boolean; archive: boolean };
  pending: PendingStage | null;
}

export interface PendingStage { id: string; action: string; actionLabel: string; toLabel: string; reason: string | null; requestedByName: string; requestedAt: string; mine: boolean; canDecide: boolean; canCancel: boolean }
export interface StageResult { status: TermStatus; executed?: boolean; requested?: boolean; approved?: boolean }
export interface StageLogRow {
  id: string; action: string; actionLabel: string; fromLabel: string; toLabel: string; reason: string | null; requiresApproval: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXECUTED'; statusLabel: string;
  requestedByName: string; requestedAt: string; decidedByName: string | null; decidedAt: string | null; decisionNote: string | null;
}
export interface StagePolicy { action: string; label: string; permission: string; performRoleIds: string[]; requiresApproval: boolean; approveRoleIds: string[] }

export interface Policy { type: string; label: string; createRoleIds: string[]; updateRoleIds: string[]; cancelRoleIds: string[] }
export interface Rule { id: string; name: string; eventType: string | null; eventTypeLabel: string; title: string; body: string | null; audiences: string[]; audienceLabels: string[]; timing: string; timingLabel: string; offsetDays: number; isActive: boolean }
export type RuleBody = Pick<Rule, 'name' | 'eventType' | 'title' | 'body' | 'audiences' | 'timing' | 'offsetDays' | 'isActive'>;
export interface EventBody { type?: string; title?: string; description?: string; startAt?: string; endAt?: string; scope?: Scope; scopeId?: string; studentGroup?: StudentGroup; reason?: string }

export interface ArchiveSnapshot {
  generatedAt: string;
  term: { nameAr: string; yearLabel: string; termLabel: string; startDate: string; endDate: string; closedAt: string | null; closeNote: string | null };
  semesters: string[];
  events: Array<{ type: string; title: string; startAt: string; endAt: string; scope: string; students?: string; cancelled: boolean }>;
  summary: { students: number; enrollments: number; enrollmentsByStatus: Record<string, number>; sections: number; sheetsByStatus: Record<string, number>; results: number; passed: number; failed: number };
  enrollments?: Array<{ semester: string; universityId: string; studentName: string; status: string; courses: string; credits: number }>;
  sections: Array<{ semester: string; courseCode: string; courseName: string; credits: number; section: string; teacher: string; students: number; capacity: number; sheetStatus: string | null }>;
  results: Array<{ semester: string; universityId: string; studentName: string; courseCode: string; courseName: string; credits: number; score: number; gradeLabel: string; gradePoint: number; passed: boolean }>;
}

export interface LogRow {
  id: string; sentAt: string; eventId: string; eventTitle: string; eventTypeLabel: string; ruleName: string | null; timingLabel: string; anchorAt: string | null; beforeChange: boolean;
  title: string; body: string | null; audience: string; audienceLabel: string; recipientName: string; recipientRef: string | null;
  status: 'SENT' | 'FAILED'; statusLabel: string; failReason: string | null; isRead: boolean | null; readAt: string | null; isTest: boolean;
}
export interface NotificationLog {
  summary: { total: number; sent: number; failed: number; read: number; unread: number };
  page: number; pageSize: number;
  events: Array<{ id: string; title: string; typeLabel: string; extendedCount: number }>;
  audiences: Option[];
  rows: LogRow[];
}
export interface LogQuery { eventId?: string; status?: string; read?: string; audience?: string; search?: string; page?: number }

export interface HistoryRow { id: string; action: string; at: string; by: string; details: Record<string, unknown> }

export const CALENDAR_ACTIONS: Record<string, string> = {
  CALENDAR_TERM_CREATED: tApi('termCreated'),
  CALENDAR_TERM_UPDATED: tApi('termDetailsEdited'),
  CALENDAR_TERM_SEMESTERS: tApi('semestersLinkedToTheTermEdited'),
  CALENDAR_TERM_STATUS: tApi('termStatusChanged'),
  CALENDAR_TERM_CLOSED: tApi('termAcademicallyClosed'),
  CALENDAR_TERM_REOPENED: tApi('closedTermReopened'),
  CALENDAR_TERM_ARCHIVED: tApi('termArchived'),
  CALENDAR_REGISTRATION_APPLIED: tApi('registrationPeriodsUnifiedFromTheCalendar'),
  CALENDAR_EVENT_CREATED: tApi('dateAddedToTheCalendar'),
  CALENDAR_EVENT_UPDATED: tApi('calendarDateEdited'),
  CALENDAR_EVENT_EXTENDED: tApi('calendarDateExtended'),
  CALENDAR_EVENT_CANCELLED: tApi('calendarDateCancelled'),
  CALENDAR_POLICIES_UPDATED: tApi('dateTypePermissionsEdited'),
  CALENDAR_RULE_CREATED: tApi('calendarNotificationRuleAdded'),
  CALENDAR_RULE_UPDATED: tApi('calendarNotificationRuleEdited'),
  CALENDAR_RULE_DELETED: tApi('calendarNotificationRuleDeleted'),
  CALENDAR_STAGE_REQUESTED: tApi('termStageActionRequested'),
  CALENDAR_STAGE_APPROVED: tApi('termStageRequestApproved'),
  CALENDAR_STAGE_REJECTED: tApi('termStageRequestRejected'),
  CALENDAR_STAGE_CANCELLED: tApi('termStageRequestWithdrawn'),
  CALENDAR_STAGE_POLICIES_UPDATED: tApi('stageAndApprovalPermissionsEdited'),
};

export const calendarApi = {
  options: async () => (await apiClient.get<CalendarOptions>('/calendar/options')).data,
  terms: async () => (await apiClient.get<TermRow[]>('/calendar/terms')).data,
  createTerm: async (body: { nameAr?: string; yearLabel: string; term: string; startDate: string; endDate: string; note?: string; autoLink: boolean }) => (await apiClient.post<{ id: string; linked: number }>('/calendar/terms', body)).data,
  term: async (id: string) => (await apiClient.get<TermDetail>(`/calendar/terms/${id}`)).data,
  updateTerm: async (id: string, body: { nameAr?: string; startDate?: string; endDate?: string; note?: string }) => (await apiClient.patch(`/calendar/terms/${id}`, body)).data,
  setSemesters: async (id: string, semesterIds: string[]) => (await apiClient.put<{ count: number }>(`/calendar/terms/${id}/semesters`, { semesterIds })).data,
  move: async (id: string, to: string, reason?: string) => (await apiClient.post<StageResult>(`/calendar/terms/${id}/status`, { to, reason })).data,
  moveBack: async (id: string, reason: string) => (await apiClient.post<StageResult>(`/calendar/terms/${id}/status`, { back: true, reason })).data,
  applyRegistration: async (id: string) => (await apiClient.post<{ updated: number; created: number; skipped: string[] }>(`/calendar/terms/${id}/apply-registration`)).data,
  closing: async (id: string) => (await apiClient.get<{ checks: Check[]; ready: boolean }>(`/calendar/terms/${id}/closing`)).data,
  close: async (id: string, note: string) => (await apiClient.post<StageResult>(`/calendar/terms/${id}/close`, { note })).data,
  reopen: async (id: string, reason: string) => (await apiClient.post<StageResult>(`/calendar/terms/${id}/reopen`, { reason })).data,
  archive: async (id: string) => (await apiClient.post<StageResult>(`/calendar/terms/${id}/archive`)).data,
  stageLog: async (id: string) => (await apiClient.get<StageLogRow[]>(`/calendar/terms/${id}/stages`)).data,
  approveStage: async (requestId: string, note: string) => (await apiClient.post<StageResult>(`/calendar/stage-requests/${requestId}/approve`, { note })).data,
  rejectStage: async (requestId: string, note: string) => (await apiClient.post(`/calendar/stage-requests/${requestId}/reject`, { note })).data,
  cancelStage: async (requestId: string) => (await apiClient.post(`/calendar/stage-requests/${requestId}/cancel`)).data,
  stagePolicies: async () => (await apiClient.get<StagePolicy[]>('/calendar/stage-policies')).data,
  saveStagePolicies: async (rows: StagePolicy[]) => (await apiClient.put<StagePolicy[]>('/calendar/stage-policies', { rows })).data,
  archiveData: async (id: string) => (await apiClient.get<ArchiveSnapshot>(`/calendar/terms/${id}/archive`)).data,
  notificationLog: async (id: string, q: LogQuery) => (await apiClient.get<NotificationLog>(`/calendar/terms/${id}/notification-log`, { params: Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined)) })).data,
  history: async (id: string) => (await apiClient.get<HistoryRow[]>(`/calendar/terms/${id}/history`)).data,
  createEvent: async (termId: string, body: EventBody) => (await apiClient.post(`/calendar/terms/${termId}/events`, body)).data,
  updateEvent: async (id: string, body: EventBody) => (await apiClient.patch<{ ok: boolean; extended: boolean }>(`/calendar/events/${id}`, body)).data,
  cancelEvent: async (id: string, reason: string) => (await apiClient.post(`/calendar/events/${id}/cancel`, { reason })).data,
  policies: async () => (await apiClient.get<Policy[]>('/calendar/policies')).data,
  savePolicies: async (rows: Policy[]) => (await apiClient.put<Policy[]>('/calendar/policies', { rows })).data,
  rules: async () => (await apiClient.get<Rule[]>('/calendar/rules')).data,
  createRule: async (body: RuleBody) => (await apiClient.post('/calendar/rules', body)).data,
  updateRule: async (id: string, body: Partial<RuleBody>) => (await apiClient.patch(`/calendar/rules/${id}`, body)).data,
  deleteRule: async (id: string) => (await apiClient.delete(`/calendar/rules/${id}`)).data,
  testRule: async (id: string) => (await apiClient.post<{ title: string; body: string | null }>(`/calendar/rules/${id}/test`)).data,
};
