import { tApi } from '../i18n';
import { apiClient } from './client';

export interface StudentUser {
  id: string;
  email: string;
  status: string;
  lastLoginAt?: string | null;

  role?: {
    code: string;
  } | null;
}

export interface StudentEnrollmentSummary {
  id: string;
  semesterId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentNumberHistoryItem {
  id: string;
  universityId: string;
  replacedByUniversityId: string;
  reason?: string | null;
  validFrom: string;
  validTo: string;
}

export interface StudentListItem {
  id: string;
  universityId: string;

  firstName: string;
  middleName?: string | null;
  familyName: string;
  meritNumber?: string | null;
  motherName?: string | null;
  nationalId?: string | null;
  applicationNumber?: string | null;
  birthPlace?: string | null;

  englishName?: string | null;
  dateOfBirth?: string | null;
  idOrPassport?: string | null;

  gender?: string | null;
  nationality?: string | null;

  universityEmail?: string | null;
  phone?: string | null;

  collegeId?: string | null;
  departmentId?: string | null;
  programId?: string | null;

  studyPlanId?: string | null;
  academicYearId?: string | null;
  semesterId?: string | null;

  status: string;
  deferredUntil?: string | null;

  advisorId?: string | null;

  admissionDate?: string | null;

  userId?: string | null;

  user?: StudentUser | null;

  enrollments: StudentEnrollmentSummary[];
  numberHistory?: StudentNumberHistoryItem[];
}

export interface StudentCourse {
  id: string;
  code: string;
  nameAr: string;
  nameEn?: string | null;
  credits: number;
}

export interface StudentSchedule {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
}

export interface StudentEnrollmentItem {
  id: string;

  course: StudentCourse;

  section: {
    id: string;
    sectionNumber: string;

    teacher?: {
      id: string;
      name: string;
    } | null;

    classroom?: {
      id: string;
      name: string;
    } | null;

    schedules: StudentSchedule[];
  };
}

export interface StudentEnrollmentDetails {
  id: string;
  semesterId: string;
  status: string;

  createdAt: string;
  updatedAt: string;

  items: StudentEnrollmentItem[];

  approvals: Array<{
    id: string;
    advisorId: string;
    status: string;
    note?: string | null;
  }>;
}

export interface StudentDetails
  extends Omit<
    StudentListItem,
    'enrollments'
  > {
  enrollments: StudentEnrollmentDetails[];
}

export interface StudentAcademicStatus {
  student: { universityId: string; currentLevel: string; status: string };
  studyPlan: string;
  // انتهت دراسته: السجل يعرض ما قدّمه فقط
  progress?: { hours: number; next: { level: string; hours: number } | null } | null;
  recordOnly: boolean;
  // سبب حجب الخطة أو علامات الفصل غير المسدَّد، فارغ إن لم يُحجب شيء
  locked?: string | null;
  marksHidden?: string | null;
  courses: Array<{
    id: string;
    courseId: string;
    code: string;
    nameAr: string;
    nameEn?: string | null;
    credits: number;
    academicYear: string;
    levelNumber: number;
    semester: string;
    status: 'PASSED' | 'FAILED' | 'REGISTERED' | 'FUTURE' | 'NOT_TAKEN';
    gradeLabel?: string | null;
    score?: number | null;
    resultSemester?: string | null;
    resultDate?: string | null;
    attempts: Array<{ id: string; score: number; gradeLabel: string; passed: boolean; date: string }>;
  }>;
}

export async function getMyAcademicStatus() {
  const response = await apiClient.get<StudentAcademicStatus>('/students/me/academic-status');
  return response.data;
}

export async function getStudents(params?: {
  search?: string;
  status?: string;
  accountStatus?: string;
}) {
  const response =
    await apiClient.get<
      StudentListItem[]
    >('/students', {
      params,
    });

  return response.data;
}

export async function getStudent(
  id: string,
) {
  const response =
    await apiClient.get<StudentDetails>(
      `/students/${id}`,
    );

  return response.data;
}

export interface StudentInput {
  universityId: string;
  firstName: string;
  familyName?: string;
  meritNumber?: string | null;
  middleName?: string | null;
  motherName?: string | null;
  nationalId?: string | null;
  applicationNumber?: string | null;
  birthPlace?: string | null;
  englishName?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  nationality?: string | null;
  idOrPassport?: string | null;
  universityEmail?: string | null;
  phone?: string | null;
  status?: string;
  collegeId?: string | null;
  departmentId?: string | null;
  programId?: string | null;
  studyPlanId?: string | null;
  academicYearId?: string | null;
  semesterId?: string | null;
  advisorId?: string | null;
  admissionDate?: string | null;
  levelReason?: string;
}

export async function createStudent(data: StudentInput) {
  const response = await apiClient.post<StudentListItem>('/students', data);
  return response.data;
}

export async function updateStudent(id: string, data: StudentInput) {
  const response = await apiClient.patch<StudentListItem>(`/students/${id}`, data);
  return response.data;
}

export async function getStudentAdvisors() {
  const response = await apiClient.get<Array<{ id: string; email: string }>>('/students/advisors');
  return response.data;
}

export interface ApproveRegistrationInput {
  studentIds: string[];
  collegeId: string;
  departmentId: string;
  programId: string;
  studyPlanId: string;
  academicYearId: string;
  semesterId: string;
  levelReason?: string;
}

export async function approveStudentRegistration(data: ApproveRegistrationInput) {
  const response = await apiClient.post<{ approved: number; skipped: Array<{ studentId: string; universityId: string; reason: string; code?: 'LEVEL_ABOVE' }> }>('/students/approve-registration', data);
  return response.data;
}

export async function transferStudentCollege(id: string, data: { collegeId: string; reason?: string; admissionYear?: number }) {
  const response = await apiClient.post<{ universityId: string; previousUniversityId: string; college: string }>(`/students/${id}/transfer-college`, data);
  return response.data;
}

// وضع التجريب: الحذف الجماعي مغلق افتراضياً ويُفعَّل من إعدادات السيرفر (ALLOW_TEST_DELETE).
export async function getStudentCapabilities() {
  const response = await apiClient.get<{ bulkDelete: boolean }>('/students/capabilities');
  return response.data;
}

export async function bulkDeleteStudents(studentIds: string[], confirm: string) {
  const response = await apiClient.post<{ deleted: number }>('/students/bulk-delete', { studentIds, confirm });
  return response.data;
}

// حالات الطالب الأكاديمية/الإدارية (منفصلة عن حالة حساب الدخول). الخادم يفرض الانتقالات، وهذا للعرض فقط.
export const STUDENT_STATUS_LABEL: Record<string, string> = {
  PENDING_REGISTRATION: tApi('registrationInProgress'),
  CONTINUING: tApi('continuing'),
  DEFERRED: tApi('deferred2'),
  WITHDRAWN: tApi('withdrawn'),
  DISMISSED: tApi('dismissed'),
  GRADUATED: tApi('graduated'),
  DEREGISTERED: tApi('enrollmentCancelled'),
};

export function studentStatusLabel(status?: string | null) {
  return (status && STUDENT_STATUS_LABEL[status]) || status || '—';
}

export function studentStatusColor(status?: string | null): 'default' | 'success' | 'warning' | 'error' | 'info' {
  switch (status) {
    case 'CONTINUING': return 'success';
    case 'PENDING_REGISTRATION': return 'warning';
    case 'DEFERRED': return 'info';
    case 'WITHDRAWN': case 'DISMISSED': case 'DEREGISTERED': return 'error';
    default: return 'default';
  }
}

// الانتقالات التي تعرضها النافذة (adminOnly: مدير النظام فقط). نفس جدول الخادم.
const STATUS_MOVES: Array<{ from: string; to: string; adminOnly?: boolean }> = [
  { from: 'PENDING_REGISTRATION', to: 'CONTINUING' }, { from: 'PENDING_REGISTRATION', to: 'WITHDRAWN' }, { from: 'PENDING_REGISTRATION', to: 'DEREGISTERED' },
  { from: 'CONTINUING', to: 'DEFERRED' }, { from: 'CONTINUING', to: 'WITHDRAWN' }, { from: 'CONTINUING', to: 'DISMISSED' }, { from: 'CONTINUING', to: 'DEREGISTERED' },
  { from: 'CONTINUING', to: 'GRADUATED', adminOnly: true },
  { from: 'DEFERRED', to: 'DEFERRED' }, { from: 'DEFERRED', to: 'CONTINUING' }, { from: 'DEFERRED', to: 'WITHDRAWN' },
  { from: 'DISMISSED', to: 'CONTINUING', adminOnly: true },
];

export function allowedStudentStatuses(from: string, role?: string) {
  return STATUS_MOVES.filter((move) => move.from === from && (!move.adminOnly || role === 'SYSTEM_ADMIN')).map((move) => move.to);
}

export async function changeStudentStatus(id: string, data: { status: string; reason: string; returnDate?: string }) {
  const response = await apiClient.post<{ id: string; status: string; deferredUntil: string | null }>(`/students/${id}/status`, data);
  return response.data;
}

export interface AutoApprovalRow {
  studentId: string; universityId: string; name: string; admissionYear: number | null;
  plan: { id: string; nameAr: string; versionNumber: number; cohortYear: number | null; cohortToYear: number | null } | null;
  level: string | null; semester: string | null; reason: string | null;
}

// اعتماد التسجيل تلقائيًا بالخطة المناسبة لبرنامج الطالب ودفعته. dryRun: معاينة بلا كتابة.
export async function approveStudentRegistrationAuto(studentIds: string[], dryRun: boolean) {
  const response = await apiClient.post<{ dryRun: boolean; approved: number; matched: number; rows: AutoApprovalRow[]; skipped: Array<{ studentId: string; universityId: string; reason: string }> }>(
    '/students/approve-registration-auto', { studentIds, dryRun });
  return response.data;
}

export type StudentLevelState = 'READY' | 'ABOVE';
export interface StudentLevelRow {
  id: string; universityId: string; name: string; status: string; collegeId: string | null; college: string | null; program: string | null;
  state: StudentLevelState; hours: number; required: number; currentLevel: string; targetLevel: string; exceptionReason: string | null; blocked: string | null;
}
export interface StudentLevels { rules: Array<{ hours: Record<string, number | null>; automatic: boolean; programs: string[] }>; rows: StudentLevelRow[] }
export interface StudentLevelsMoved { moved: number; outdated: number; skipped: Array<{ universityId: string; reason: string }> }

// ترفيع الطلاب حسب ساعات النجاح التراكمية، وتصحيح سنة من وُضع أعلى من ساعاته.
export async function getStudentLevels() {
  const response = await apiClient.get<StudentLevels>('/student-levels');
  return response.data;
}

export async function promoteStudents(studentIds: string[], semesterNumber: number) {
  const response = await apiClient.post<StudentLevelsMoved>('/student-levels/promote', { studentIds, semesterNumber });
  return response.data;
}

export async function correctStudentLevels(studentIds: string[], reason: string) {
  const response = await apiClient.post<StudentLevelsMoved>('/student-levels/correct', { studentIds, reason });
  return response.data;
}
