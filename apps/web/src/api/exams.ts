import { tApi } from '../i18n';
import { apiClient } from './client';
import type { UserHit } from './access';

export type SheetStatus = 'DRAFT' | 'SUBMITTED' | 'DEPT_APPROVED' | 'DEAN_APPROVED' | 'FINAL_APPROVED' | 'PUBLISHED' | 'RETURNED';
export type EntryStatus = 'NORMAL' | 'ABSENT' | 'DEPRIVED' | 'POSTPONED' | 'WITHDRAWN';

export const SHEET_STATUS_LABELS: Record<SheetStatus, string> = {
  DRAFT: tApi('draft'), SUBMITTED: tApi('waitingForTheDepartmentHead'), DEPT_APPROVED: tApi('waitingForTheDean'), DEAN_APPROVED: tApi('waitingForTheExamsDepartment'), FINAL_APPROVED: tApi('approvedNotPublished'), PUBLISHED: tApi('published'), RETURNED: tApi('returnedForEditing'),
};
export const ENTRY_STATUS_LABELS: Record<EntryStatus, string> = { NORMAL: tApi('normal'), ABSENT: tApi('absent'), DEPRIVED: tApi('deprived'), POSTPONED: tApi('deferred'), WITHDRAWN: tApi('withdrawn') };
export const EVENT_LABELS: Record<string, string> = {
  CREATED: tApi('sheetCreated'), SUBMITTED: tApi('submittedForApproval'), APPROVED: tApi('approved2'), RETURNED: tApi('returnedForEditing2'), PUBLISHED: tApi('resultsPublished'), UNPUBLISHED: tApi('publicationWithdrawn'), SPECIAL_RESOLVED: tApi('specialCaseCompleted'), APPEAL_ACCEPTED: tApi('appealAccepted'),
};

export type StandingKind = 'GOOD' | 'PROBATION' | 'REVIEW' | 'UNDEFINED' | 'NONE';
export const STANDING_LABELS: Record<StandingKind, string> = { GOOD: tApi('inGoodAcademicStanding'), PROBATION: tApi('academicWarning'), REVIEW: tApi('needsADecisionWarningSemestersExceeded'), UNDEFINED: tApi('universityLimitsNotEntered'), NONE: tApi('noResults') };
export interface CourseStat { courseId: string; code: string; name: string; enrolled: number; published: number; passed: number; passRate: number | null; average: number | null; min: number | null; max: number | null; distribution: Record<string, number> }
export interface StandingRow { studentId: string; universityId: string; name: string; semesterGpa: number | null; cumGpa: number | null; semesterCredits: number; earnedCredits: number; standing: StandingKind; probationStreak: number }
export interface Transcript {
  student: { id: string; universityId: string; name: string; program: string | null };
  semesters: Array<{ semesterId: string; name: string; gpa: number | null; cumGpa: number | null; credits: number; earned: number; courses: Array<{ code: string; name: string; credits: number; score: number; label: string; gradePoint: number; passed: boolean }> }>;
  cumGpa: number | null; earnedCredits: number | null; standing: StandingKind | null; probationStreak: number; generatedAt: string;
  // للطالب نفسه: سبب حجب علامات الفصل غير المسدَّد، ومعه يُحجب المعدل والساعات
  marksHidden?: string | null;
}

export interface StudentProfile {
  personal: { name: string; englishName: string | null; universityId: string; motherName: string | null; birthPlace: string | null; dateOfBirth: string | null; gender: string | null; nationality: string | null; nationalId?: string | null; phone?: string | null; email?: string | null };
  academic: { status: string; college: string | null; department: string | null; program: string | null; plan: string | null; level: string | null; admissionDate: string | null; advisor: string | null };
  currentCourses: Array<{ code: string; name: string; credits: number; section: string; semester: string; teacher: string | null }>;
  transcript: Transcript;
}

export interface ExamType { id: string; code: string; nameAr: string; defaultMax: number | null; sortOrder: number; isActive: boolean }
export interface Component { id: string; nameAr: string; maxScore: number }
export interface SemesterOption { id: string; label: string }
export interface SheetRow {
  sectionId: string; sheetId: string | null; status: SheetStatus | null; courseCode: string; courseName: string; sectionNumber: string | number;
  teacherName: string | null; students: number; entered: number; entryDeadline: string | null; isMine: boolean;
}
export interface SheetList { rows: SheetRow[]; programName: string | null; canManage?: boolean }
export interface SheetEntry { id: string; universityId: string; name: string; status: EntryStatus; scores: Record<string, number | null>; total: number | null; complete: boolean; eligible: boolean; eligibilityReasons: string[] }
export interface SheetCaps {
  anyAccess: boolean; canEnter: boolean; canSubmit: boolean; canManage: boolean; canEditStructure: boolean; canApprove: boolean; approveLabel: string | null;
  canReturn: boolean; canPublish: boolean; canUnpublish: boolean; canResolveSpecial: boolean; deadlinePassed: boolean; isTeacher: boolean; lockedTerm?: string | null; calendarDeadline?: string | null;
}
export interface SheetEvent { id: string; action: string; from: SheetStatus | null; to: SheetStatus | null; note: string | null; by: string; at: string }
export interface SheetDetail {
  id: string; status: SheetStatus; returnNote: string | null; entryDeadline: string | null; publishedAt: string | null;
  course: { code: string; name: string; sectionNumber: string | number }; teacherName: string | null; programName: string | null; semesterLabel: string;
  components: Component[]; entries: SheetEntry[]; events: SheetEvent[]; caps: SheetCaps;
}
export interface TeacherRow { id: string; name: string; user: { id: string; name: string } | null }

export type AppealStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';
export const APPEAL_LABELS: Record<AppealStatus, string> = { SUBMITTED: tApi('submitted'), UNDER_REVIEW: tApi('underReview'), ACCEPTED: tApi('accepted'), REJECTED: tApi('rejected'), WITHDRAWN: tApi('withdrawn2') };
export interface MyResult { id: string; courseCode: string; courseName: string; semester: string; score: number; gradeLabel: string; passed: boolean; publishedAt: string | null; canAppeal: boolean; openAppealId: string | null; deadline: string | null }
export interface MyAppeal { id: string; courseName: string; status: AppealStatus; reason: string; oldScore: number; newScore: number | null; response: string | null; createdAt: string; decidedAt: string | null }
export interface AppealRow {
  id: string; status: AppealStatus; studentId: string; studentName: string; courseCode: string; courseName: string; semester: string; reason: string;
  oldScore: number; newScore: number | null; response: string | null; createdAt: string; decidedAt: string | null; canReview: boolean; canDecide: boolean;
}

export interface EligibilityRow { recorded: { held: number; absent: number; percent: number | null } | null; itemId: string; universityId: string; name: string; absencePercent: number | null; override: 'ALLOW' | 'DENY' | null; overrideReason: string | null; financialHold: boolean; financialReason: string | null; allowed: boolean; reasons: string[] }
export interface EligibilitySection { course: string; courseCode: string; sectionNumber: string | number; semester: string; threshold: number | null; caps: { canUpdate: boolean; canOverride: boolean; canHold: boolean }; rows: EligibilityRow[] }
export interface ExamCard { student: { universityId: string; name: string }; courses: Array<{ code: string; name: string; section: string; semester: string; allowed: boolean; reasons: string[]; exam: { title: string; date: string; startTime: string; endTime: string; room: string | null; seat: number | null } | null }>; allAllowed: boolean }

export interface Room { id: string; name: string; capacity: number | null }
export type SessionStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED';
export const SESSION_LABELS: Record<SessionStatus, string> = { DRAFT: tApi('draft'), PUBLISHED: tApi('published'), CANCELLED: tApi('cancelled') };
export interface ExamSessionRow { id: string; courseId: string; courseCode: string; courseName: string; teachers: string[]; title: string; date: string; startTime: string; endTime: string; status: SessionStatus; note: string | null; students: number; seated: number; rooms: Room[] }
export interface ScheduleList { caps: { canUpdate: boolean; canManage: boolean }; sessions: ExamSessionRow[]; unscheduled: Array<{ courseId: string; code: string; name: string; teachers: string[]; students: number }> }
export interface SessionForm { courseId?: string; semesterId?: string; title: string; date: string; startTime: string; endTime: string; roomIds: string[]; note?: string; allowStudentConflicts?: boolean }

export interface InvRoom { classroomId: string; name: string; seated: number; suggested: number; isMine: boolean; invigilators: Array<{ id: string; teacherId: string; name: string; role: 'HEAD' | 'INVIGILATOR' }> }
export interface InvigilationView { session: { id: string; title: string; course: string; date: string; startTime: string; endTime: string; status: SessionStatus }; canManage: boolean; recorded: number; rooms: InvRoom[]; teachers: Array<{ id: string; name: string }> }
export interface MyInvigilation { sessionId: string; classroomId: string; room: string; role: 'HEAD' | 'INVIGILATOR'; title: string; course: string; date: string; startTime: string; endTime: string; status: SessionStatus }
export type IncidentType = 'CHEATING' | 'ILLNESS' | 'DISRUPTION' | 'ID_ISSUE' | 'OTHER';
export const INCIDENT_LABELS: Record<IncidentType, string> = { CHEATING: tApi('cheating'), ILLNESS: tApi('healthCase'), DISRUPTION: tApi('breachOfRegulations'), ID_ISSUE: tApi('identityProblem'), OTHER: tApi('other') };
export interface RoomDay { session: { id: string; title: string; date: string; startTime: string; endTime: string; status: SessionStatus }; room: string; canRecord: boolean; canManage: boolean; students: Array<{ enrollmentItemId: string; seat: number; universityId: string; name: string; status: 'PRESENT' | 'ABSENT' | null }>; incidents: Array<{ id: string; type: IncidentType; description: string; enrollmentItemId: string | null; at: string }> }
export interface DaySummary { seated: number; present: number; absent: number; incidents: Array<{ id: string; type: IncidentType; classroomId: string | null; description: string; at: string }> }

export const examsApi = {
  invigilation: async (sessionId: string) => (await apiClient.get<InvigilationView>(`/exams/invigilation/session/${sessionId}`)).data,
  assignInvigilator: async (sessionId: string, body: { classroomId: string; teacherId: string; role: string }) => (await apiClient.post(`/exams/invigilation/session/${sessionId}/assign`, body)).data,
  unassignInvigilator: async (sessionId: string, assignmentId: string) => (await apiClient.post(`/exams/invigilation/session/${sessionId}/unassign`, { assignmentId })).data,
  myInvigilation: async () => (await apiClient.get<MyInvigilation[]>('/exams/invigilation/mine')).data,
  examDayRoom: async (sessionId: string, classroomId: string) => (await apiClient.get<RoomDay>(`/exams/exam-day/session/${sessionId}/room/${classroomId}`)).data,
  recordAttendance: async (sessionId: string, classroomId: string, entries: Array<{ enrollmentItemId: string; status: 'PRESENT' | 'ABSENT' }>) => (await apiClient.put(`/exams/exam-day/session/${sessionId}/attendance`, { classroomId, entries })).data,
  reportIncident: async (sessionId: string, body: { classroomId: string; type: IncidentType; description: string; enrollmentItemId?: string }) => (await apiClient.post(`/exams/exam-day/session/${sessionId}/incident`, body)).data,
  daySummary: async (sessionId: string) => (await apiClient.get<DaySummary>(`/exams/exam-day/session/${sessionId}/summary`)).data,
  rooms: async () => (await apiClient.get<Room[]>('/exams/rooms')).data,
  createRoom: async (name: string, capacity: number | null) => (await apiClient.post<Room>('/exams/rooms', { name, capacity })).data,
  updateRoom: async (id: string, name: string, capacity: number | null) => (await apiClient.patch<Room>(`/exams/rooms/${id}`, { name, capacity })).data,
  schedule: async (semesterId: string) => (await apiClient.get<ScheduleList>('/exams/schedule', { params: { semesterId } })).data,
  createSession: async (body: SessionForm) => (await apiClient.post<{ id: string; studentConflicts: number }>('/exams/schedule', body)).data,
  updateSession: async (id: string, body: SessionForm) => (await apiClient.put<{ id: string }>(`/exams/schedule/${id}`, body)).data,
  allocate: async (id: string) => (await apiClient.post<{ seated: number; excluded: number }>(`/exams/schedule/${id}/allocate`)).data,
  seating: async (id: string) => (await apiClient.get<{ title: string; rows: Array<{ room: string; seat: number; universityId: string; name: string }> }>(`/exams/schedule/${id}/seating`)).data,
  publishSession: async (id: string) => (await apiClient.post(`/exams/schedule/${id}/publish`)).data,
  unpublishSession: async (id: string) => (await apiClient.post(`/exams/schedule/${id}/unpublish`)).data,
  cancelSession: async (id: string) => (await apiClient.post(`/exams/schedule/${id}/cancel`)).data,
  eligibility: async (sectionId: string) => (await apiClient.get<EligibilitySection>(`/exams/eligibility/section/${sectionId}`)).data,
  adoptAbsence: async (sectionId: string) => (await apiClient.post<{ updated: number }>(`/exams/eligibility/section/${sectionId}/adopt-absence`)).data,
  setAbsence: async (itemId: string, absencePercent: number | null) => (await apiClient.put(`/exams/eligibility/${itemId}/absence`, { absencePercent })).data,
  setOverride: async (itemId: string, override: 'ALLOW' | 'DENY' | null, reason: string) => (await apiClient.put(`/exams/eligibility/${itemId}/override`, { override, reason })).data,
  setHold: async (itemId: string, active: boolean, reason?: string) => (await apiClient.put(`/exams/eligibility/${itemId}/hold`, { active, reason })).data,
  applyEligibility: async (sheetId: string) => (await apiClient.post<{ applied: number }>(`/exams/sheets/${sheetId}/apply-eligibility`)).data,
  examCard: async () => (await apiClient.get<ExamCard>('/student/exam-card')).data,
  myAppeals: async () => (await apiClient.get<{ windowDays: number; marksHidden?: string | null; results: MyResult[]; appeals: MyAppeal[] }>('/student/appeals')).data,
  submitAppeal: async (courseResultId: string, reason: string) => (await apiClient.post('/student/appeals', { courseResultId, reason })).data,
  withdrawAppeal: async (id: string) => (await apiClient.post(`/student/appeals/${id}/withdraw`)).data,
  appeals: async (status?: string) => (await apiClient.get<AppealRow[]>('/exams/appeals', { params: status ? { status } : {} })).data,
  reviewAppeal: async (id: string) => (await apiClient.post(`/exams/appeals/${id}/review`)).data,
  decideAppeal: async (id: string, body: { accept: boolean; newScore?: number; response: string }) => (await apiClient.post(`/exams/appeals/${id}/decide`, body)).data,
  resolveEntry: async (sheetId: string, entryId: string, scores: Record<string, number | null>, note: string) => (await apiClient.post<{ total: number; gradeLabel: string }>(`/exams/sheets/${sheetId}/entries/${entryId}/resolve`, { scores, note })).data,
  types: async () => (await apiClient.get<ExamType[]>('/exams/exam-types')).data,
  createType: async (body: { code: string; nameAr: string; defaultMax: number | null; sortOrder?: number }) => (await apiClient.post<ExamType>('/exams/exam-types', body)).data,
  updateType: async (id: string, body: Partial<Pick<ExamType, 'nameAr' | 'defaultMax' | 'sortOrder' | 'isActive'>>) => (await apiClient.patch<ExamType>(`/exams/exam-types/${id}`, body)).data,
  reportStats: async (semesterId: string) => (await apiClient.get<{ semesterName: string; rows: CourseStat[] }>(`/exams/reports/stats/${semesterId}`)).data,
  reportStanding: async (semesterId: string) => (await apiClient.get<{ semesterName: string; thresholdsSet: boolean; rows: StandingRow[] }>(`/exams/reports/standing/${semesterId}`)).data,
  reportStudents: async (q: string) => (await apiClient.get<Array<{ id: string; universityId: string; name: string }>>('/exams/reports/students', { params: { q } })).data,
  transcript: async (studentId: string) => (await apiClient.get<Transcript>(`/exams/reports/transcript/${studentId}`)).data,
  profile: async (studentId: string) => (await apiClient.get<StudentProfile>(`/exams/reports/profile/${studentId}`)).data,
  myProfile: async () => (await apiClient.get<StudentProfile>('/student/profile')).data,
  myTranscript: async () => (await apiClient.get<Transcript>('/student/transcript')).data,
  semesters: async (page: 'grades' | 'eligibility' | 'schedule' | 'invigilation' | 'reports') => (await apiClient.get<SemesterOption[]>('/exams/semesters', { params: { page } })).data,
  eligibilitySections: async (semesterId: string) => (await apiClient.get<Array<{ sectionId: string; courseName: string; sectionNumber: string }>>('/exams/eligibility/sections', { params: { semesterId } })).data,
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
  teacherAccounts: async (q?: string) => (await apiClient.get<UserHit[]>('/exams/teachers/accounts', { params: { q } })).data,
  teachers: async () => (await apiClient.get<TeacherRow[]>('/exams/teachers')).data,
  linkTeacher: async (id: string, userId: string | null) => (await apiClient.put(`/exams/teachers/${id}/user`, { userId })).data,
};
