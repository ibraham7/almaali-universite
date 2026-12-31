import { ARROW, tApi, tTerm } from '../i18n';
import { apiClient } from './client';

export type CourseRequirement =
  | 'MANDATORY'
  | 'ELECTIVE';

export interface StudyPlan {
  id: string;
  programId: string;
  nameAr: string;
  nameEn?: string | null;
  // إصدارات الخطة: المعتمدة والإصدار القديم مقفلان للتعديل.
  status?: 'DRAFT' | 'APPROVED' | 'SUPERSEDED';
  versionNumber?: number;
  cohortYear?: number | null;
  cohortToYear?: number | null;
  program?: {
    nameAr: string;
    college?: { nameAr: string } | null;
    department?: { nameAr: string; college?: { nameAr: string } | null } | null;
  } | null;
}

// مدى دفعات الخطة: عامة، دفعة واحدة، مدى مغلق، أو «سارية» (بلا نهاية).
export function cohortRangeLabel(from?: number | null, to?: number | null) {
  if (!from) return tApi('allCohorts');
  if (!to) return tApi('fromCohortInForce', { from });
  return from === to ? tApi('cohort', { from }) : tApi('fromCohortTo', { from, to });
}

// صيغة مختصرة للجداول: «كل الدفعات» / «2023 – الآن» / «2019 – 2021» / «2026».
export function cohortShortLabel(from?: number | null, to?: number | null) {
  if (!from) return tApi('allCohorts');
  if (!to) return tApi('present', { from });
  return from === to ? String(from) : `${from} – ${to}`;
}

// "الكلية ← القسم ← البرنامج" for a plan's program (used to pick a program in a drop-down).
export function studyPlanProgramLabel(plan: StudyPlan) {
  const college = plan.program?.college?.nameAr ?? plan.program?.department?.college?.nameAr;
  return [college, plan.program?.department?.nameAr, tTerm(plan.program?.nameAr)].filter(Boolean).join(` ${ARROW} `);
}

// Imported plans share the same name, so the program and college are needed to tell them apart.
export function studyPlanLabel(plan: StudyPlan) {
  const where = studyPlanProgramLabel(plan);
  return where ? `${where} — ${plan.nameAr}` : plan.nameAr;
}

export interface AcademicLevel {
  id: string;
  studyPlanId: string;
  nameAr: string;
  nameEn?: string | null;
  levelNumber: number;
}

export interface Semester {
  id: string;
  academicYearId: string;
  nameAr: string;
  nameEn?: string | null;
  semesterNumber: number;
}

export interface PrerequisiteCourse {
  id: string;
  code: string;
  nameAr: string;
  nameEn?: string | null;
}

export interface CoursePrerequisite {
  prerequisiteId: string;
  prerequisite: PrerequisiteCourse;
}

export interface Course {
  id: string;
  code: string;
  nameAr: string;
  nameEn?: string | null;
  credits: number;
  ects?: number | null;
  type: string;
  requirement: CourseRequirement;
  status: string;
  description?: string | null;
  prerequisites?: CoursePrerequisite[];
}

export interface PlanCourse {
  id: string;
  studyPlanId: string;
  academicYearId: string;
  semesterId: string;
  courseId: string;
  priority: number;
  requirement: CourseRequirement;
  course: Course;
  academicYear: AcademicLevel;
  semester: Semester;
}

interface StudyPlansResponse {
  success?: boolean;
  studyPlans?: StudyPlan[];
  plans?: StudyPlan[];
}

interface AcademicLevelsResponse {
  success?: boolean;
  academicYears?: AcademicLevel[];
  years?: AcademicLevel[];
}

interface SemestersResponse {
  success?: boolean;
  semesters?: Semester[];
}

interface CoursesResponse {
  success: boolean;
  count: number;
  courses: Course[];
}

interface PlanCoursesResponse {
  success: boolean;
  count: number;
  courses: PlanCourse[];
  errors?: string[];
}

interface MutationResponse {
  success: boolean;
  errors?: string[];
  message?: string;
  planCourse?: PlanCourse;
}

export interface PrerequisiteMutationResponse {
  success: boolean;
  errors?: string[];
  message?: string;
  prerequisite?: CoursePrerequisite;
  removedPrerequisite?: PrerequisiteCourse;
}

export async function getStudyPlans() {
  const { data } =
    await apiClient.get<
      StudyPlan[] | StudyPlansResponse
    >('/study-plans');

  if (Array.isArray(data)) {
    return data;
  }

  return data.studyPlans ?? data.plans ?? [];
}

export async function getAcademicLevels(
  studyPlanId: string,
) {
  const { data } =
    await apiClient.get<
      AcademicLevel[] | AcademicLevelsResponse
    >(
      `/academic-years/study-plan/${studyPlanId}`,
    );

  if (Array.isArray(data)) {
    return data;
  }

  return (
    data.academicYears ??
    data.years ??
    []
  );
}

export async function getSemesters(
  academicYearId: string,
) {
  const { data } =
    await apiClient.get<
      Semester[] | SemestersResponse
    >(
      `/semesters/academic-year/${academicYearId}`,
    );

  if (Array.isArray(data)) {
    return data;
  }

  return data.semesters ?? [];
}

export async function getCourses() {
  const { data } =
    await apiClient.get<CoursesResponse>(
      '/courses',
    );

  return data.courses;
}

export async function getPlanCourses(
  studyPlanId: string,
  academicYearId: string,
  semesterId: string,
) {
  const { data } =
    await apiClient.get<PlanCoursesResponse>(
      '/study-plan-courses',
      {
        params: {
          studyPlanId,
          academicYearId,
          semesterId,
        },
      },
    );

  return data;
}

export type PlanCategory = 'UNIVERSITY' | 'COLLEGE' | 'PROGRAM';

// نوع المتطلب داخل الخطة (جامعة / كلية / قسم-برنامج).
export const PLAN_CATEGORY_LABEL: Record<PlanCategory, string> = {
  UNIVERSITY: tApi('universityRequirement'),
  COLLEGE: tApi('collegeRequirement'),
  PROGRAM: tApi('departmentRequirement'),
};

export async function addCourseToPlan(input: {
  studyPlanId: string;
  academicYearId: string;
  semesterId: string;
  courseId: string;
  priority: number;
  requirement: CourseRequirement;
  category?: PlanCategory;
  creditsInPlan?: number;
  prerequisiteCourseIds?: string[];
}) {
  const { data } =
    await apiClient.post<MutationResponse>(
      '/study-plan-courses',
      input,
    );

  return data;
}

// إضافة مقررات إلى الخطة قبل توزيعها على الفصول.
export async function addCoursesToPlan(input: { studyPlanId: string; courseIds: string[]; category?: PlanCategory; requirement?: CourseRequirement }) {
  const { data } = await apiClient.post<{ added: number; skipped: number }>('/study-plan-courses/pool', input);
  return data;
}

// نقل مقررات إلى فصل، أو إعادتها إلى غير الموزَّع (semesterId = null).
export async function placePlanCourses(input: { studyPlanId: string; planCourseIds: string[]; semesterId: string | null }) {
  const { data } = await apiClient.post<{ moved: number }>('/study-plan-courses/place', input);
  return data;
}

// إزالة مقرر من الخطة (حالة REMOVED بسبب إلزامي، بدون حذف نهائي)
export async function removePlanCourse(id: string, reason: string) {
  const { data } = await apiClient.post<{ success: boolean; message: string }>(
    `/study-plan-courses/${id}/remove`,
    { reason },
  );

  return data;
}

export async function reorderPlanCourses(input: {
  studyPlanId: string;
  academicYearId: string;
  items: {
    id: string;
    priority: number;
  }[];
}) {
  const { data } =
    await apiClient.post<PlanCoursesResponse>(
      '/study-plan-courses/reorder',
      input,
    );

  return data;
}

export async function addCoursePrerequisite(input: {
  courseId: string;
  prerequisiteId: string;
}) {
  const { data } =
    await apiClient.post<PrerequisiteMutationResponse>(
      '/courses/prerequisites',
      input,
    );

  return data;
}

export async function addCoursePrerequisites(input: {
  courseId: string;
  prerequisiteIds: string[];
}) {
  const { data } = await apiClient.post<PrerequisiteMutationResponse>(
    `/courses/${input.courseId}/prerequisites/bulk`,
    { prerequisiteIds: input.prerequisiteIds },
  );
  return data;
}

// تعديل خصائص مقرر داخل مسودة الخطة. null يمسح القيمة.
export async function updatePlanCourse(id: string, input: {
  requirement?: CourseRequirement;
  category?: PlanCategory | null;
  creditsInPlan?: number | null;
  prerequisiteCourseIds?: string[];
}) {
  const { data } = await apiClient.patch(`/study-plan-courses/${id}`, input);
  return data;
}

export interface PlanStructureCourse {
  id: string;
  courseId: string;
  code: string;
  nameAr: string;
  priority: number;
  requirement: CourseRequirement;
  category: PlanCategory | null;
  credits: number;
  courseCredits: number;
  creditsInPlan: number | null;
  prerequisites: Array<{ courseId: string; code?: string; nameAr: string }>;
}

// ساعات المتطلبات لكل نوع: المطلوب من الطالب (required) والمطروح في الخطة (offered). مجموع مطلوب = 0 يعني غير محددة.
export interface PlanQuota { category: PlanCategory; requirement: CourseRequirement; required: number; offered: number; courses: number }
export const quotaKey = (category: PlanCategory, requirement: string) => `${category}-${requirement}`;
export const quotasTotal = (quotas: PlanQuota[]) => quotas.reduce((sum, item) => sum + item.required, 0);

export interface PlanStructure {
  id: string;
  programId: string;
  program: { nameAr: string; college: { nameAr: string } | null; department: { nameAr: string; college: { nameAr: string } | null } | null };
  approvedAt: string | null;
  quotas: PlanQuota[];
  nameAr: string;
  nameEn?: string | null;
  status: 'DRAFT' | 'APPROVED' | 'SUPERSEDED';
  versionNumber: number;
  cohortYear: number | null;
  cohortToYear: number | null;
  effectiveFrom: string | null;
  graduationCredits: number | null;
  levels: Array<{
    id: string;
    nameAr: string;
    levelNumber: number;
    semesters: Array<{ id: string; nameAr: string; semesterNumber: number; credits: number; minCredits: number | null; courses: PlanStructureCourse[] }>;
  }>;
  // مقررات في الخطة لم توزَّع على فصل بعد.
  unplaced: PlanStructureCourse[];
  // قيود الخادم: blocking يمنع الاعتماد، وwarnings تنبيه.
  checks: { blocking: string[]; warnings: string[]; conflicts: Array<{ courseId: string; nameAr: string; prerequisiteId: string; prerequisiteNameAr: string }> };
  totals: { courses: number; credits: number; byCategory: Record<PlanCategory | 'UNSPECIFIED', number> };
  // ضوابط توزيع الساعات (تحذير فقط). null إن تعذّرت قراءة الإعدادات.
  distribution?: PlanDistribution | null;
}

export interface PlanRow {
  course: PlanStructureCourse;
  level: PlanStructure['levels'][number] | null;
  semester: PlanStructure['levels'][number]['semesters'][number] | null;
}

// كل مقررات الخطة في قائمة واحدة: غير الموزَّعة أولاً ثم حسب الفصول.
export function planRows(structure: PlanStructure): PlanRow[] {
  return [
    ...structure.unplaced.map((course) => ({ course, level: null, semester: null })),
    ...structure.levels.flatMap((level) => level.semesters.flatMap((semester) => semester.courses.map((course) => ({ course, level, semester })))),
  ];
}

export interface PlanDistribution {
  total: number;
  percent: Record<PlanCategory | 'UNSPECIFIED', number>;
  majorRange: { min: number | null; max: number | null };
  limits: { universityMaxPercent: number | null; collegeMinPercent: number | null; collegeMaxPercent: number | null };
  configured: boolean;
  warnings: string[];
}

// هيكل الخطة كاملًا (مستويات ← فصول ← مقررات بخصائصها ومجاميع الساعات).
export async function getPlanStructure(id: string) {
  const { data } = await apiClient.get<PlanStructure>(`/study-plans/${id}/structure`);
  return data;
}
