import { tr } from '../i18n/index.js';
import { quotaProblems, quotaRows, type QuotaInput } from './plan-quotas.js';

// قيود الخطة قبل الاعتماد. قواعد نقية بلا قاعدة بيانات: blocking يمنع الاعتماد، وwarnings تنبيه فقط.
export interface CheckCourse {
  courseId: string; nameAr: string; credits: number; requirement: string; category?: string | null; semesterId: string | null;
  prerequisites: Array<{ courseId: string; nameAr: string }>;
}
export interface CheckLevel { nameAr: string; levelNumber: number; semesters: Array<{ id: string; nameAr: string; semesterNumber: number }> }
// حدود الساعات المعتمدة حسب رقم الفصل: 1 و2 إلزاميان، و3 صيفي.
export type CreditLimits = Record<1 | 2 | 3, { min: number | null; max: number | null }>;
export interface OrderConflict { courseId: string; nameAr: string; prerequisiteId: string; prerequisiteNameAr: string }

// المتطلب السابق يجب أن يكون في فصل أبكر من المقرر. غير الموزَّع لا يُحكم عليه بعد.
export function orderConflicts(levels: CheckLevel[], courses: CheckCourse[]): OrderConflict[] {
  const order = new Map(levels.flatMap((level) => level.semesters.map((semester) => [semester.id, level.levelNumber * 100 + semester.semesterNumber] as const)));
  const at = new Map<string, number>();
  for (const course of courses) {
    const place = course.semesterId ? order.get(course.semesterId) : undefined;
    if (place !== undefined) at.set(course.courseId, Math.min(place, at.get(course.courseId) ?? place));
  }
  return courses.flatMap((course) => {
    const place = course.semesterId ? order.get(course.semesterId) : undefined;
    if (place === undefined) return [];
    return course.prerequisites
      .filter((item) => (at.get(item.courseId) ?? -1) >= place)
      .map((item) => ({ courseId: course.courseId, nameAr: course.nameAr, prerequisiteId: item.courseId, prerequisiteNameAr: item.nameAr }));
  });
}

// هل يعود المقرر إلى نفسه عبر سلسلة المتطلبات؟
export function reachesCourse(edges: Map<string, string[]>, start: string, goal: string) {
  const stack = [start];
  const seen = new Set<string>();
  while (stack.length) {
    const node = stack.pop()!;
    if (node === goal) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    stack.push(...(edges.get(node) ?? []));
  }
  return false;
}

export function checkPlan(plan: { graduationCredits: number | null; levels: CheckLevel[]; courses: CheckCourse[]; limits?: CreditLimits | null; quotas?: QuotaInput[] }) {
  const { levels, courses, graduationCredits, limits } = plan;
  const blocking: string[] = [];
  const warnings: string[] = [];
  const sum = (rows: CheckCourse[]) => rows.reduce((total, row) => total + row.credits, 0);

  if (levels.length === 0) blocking.push(tr('academic:addAtLeastOneLevel'));
  for (const level of levels) if (level.semesters.length === 0) blocking.push(tr('academic:theLevelNamearHasNoSemesters', { nameAr: level.nameAr }));
  if (courses.length === 0) blocking.push(tr('academic:addAtLeastOneCourse'));
  const unplaced = courses.filter((course) => !course.semesterId).length;
  if (unplaced > 0) blocking.push(tr('academic:planCoursesNotPlaced', { count: unplaced }));
  const conflicts = orderConflicts(levels, courses);
  for (const item of conflicts) blocking.push(tr('academic:planPrerequisiteNotEarlier', { course: item.nameAr, prerequisite: item.prerequisiteNameAr }));

  const total = sum(courses);
  const mandatory = sum(courses.filter((course) => course.requirement === 'MANDATORY'));
  if (!graduationCredits) warnings.push(tr('academic:planGraduationHoursNotSet'));
  else if (courses.length > 0) {
    if (total < graduationCredits) blocking.push(tr('academic:planHoursBelowGraduation', { total, graduation: graduationCredits }));
    if (mandatory > graduationCredits) warnings.push(tr('academic:planMandatoryAboveGraduation', { mandatory, graduation: graduationCredits }));
  }

  const typed = courses.map((course) => ({ ...course, category: course.category ?? null }));
  if (courses.length > 0) blocking.push(...quotaProblems(quotaRows(plan.quotas ?? [], typed), graduationCredits, typed.filter((course) => !course.category).length));

  const inPlan = new Set(courses.map((course) => course.courseId));
  for (const course of courses) for (const item of course.prerequisites) {
    if (!inPlan.has(item.courseId)) warnings.push(tr('academic:planPrerequisiteOutside', { course: course.nameAr, prerequisite: item.nameAr }));
  }

  for (const level of levels) for (const semester of level.semesters) {
    const rows = courses.filter((course) => course.semesterId === semester.id);
    const name = { semester: semester.nameAr, level: level.nameAr };
    // الفصل الصيفي اختياري، فخلوّه من المقررات طبيعي.
    if (rows.length === 0) { if (semester.semesterNumber <= 2) warnings.push(tr('academic:planSemesterEmpty', name)); continue; }
    const { min, max } = limits?.[Math.min(semester.semesterNumber, 3) as 1 | 2 | 3] ?? { min: null, max: null };
    const required = sum(rows.filter((row) => row.requirement === 'MANDATORY'));
    if (max && required > max) warnings.push(tr('academic:planSemesterAboveMax', { ...name, hours: required, max }));
    // فصل ساعاته أقل من الحد الأدنى لا يستطيع أي طالب تحقيق الحد فيه، فيمنع الاعتماد.
    if (min && sum(rows) < min) blocking.push(tr('academic:planSemesterBelowMin', { ...name, hours: sum(rows), min }));
  }
  return { blocking, warnings, conflicts };
}
