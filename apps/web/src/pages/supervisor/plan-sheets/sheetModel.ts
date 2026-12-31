import { tr } from '../i18n';
import { ARROW, tTerm } from '../../../i18n';
import { cohortRangeLabel, planRows, quotasTotal, type PlanCategory, type PlanStructure, type PlanStructureCourse } from '../../../api/studyPlan';

// نموذج واحد للأوراق الثلاث (نسب المتطلبات، قائمة المقررات، الخطة الاسترشادية): منه تُرسم الشاشة والطباعة وملف Excel، فلا تختلف.
export type SheetCategory = PlanCategory | 'UNSPECIFIED';
export interface SheetCourse { courseId: string; name: string; credits: number; category: SheetCategory; requirement: string; prerequisites: Array<{ courseId: string; name: string }>; place: string }
export interface SheetQuota { category: PlanCategory; requirement: string; required: number | null; offered: number; courses: number; percent: number | null; missing: number }
export interface SheetGroup { category: SheetCategory; requirement: string; title: string; courses: SheetCourse[] }
export interface SheetSemester { id: string; name: string; courses: SheetCourse[]; mandatory: number; total: number; byCategory: Record<SheetCategory, number> }
export interface SheetLevel { id: string; name: string; semesters: SheetSemester[]; emptySummer: string[] }

const CATEGORIES: PlanCategory[] = ['UNIVERSITY', 'COLLEGE', 'PROGRAM'];
const REQUIREMENTS = ['MANDATORY', 'ELECTIVE'];
export const categoryName = (category: SheetCategory) => ({ UNIVERSITY: tr('sheetUniversity'), COLLEGE: tr('sheetCollege'), PROGRAM: tr('sheetProgram'), UNSPECIFIED: tr('notSpecified') })[category];
export const categoryRequirements = (category: SheetCategory) => ({ UNIVERSITY: tr('sheetUniversityRequirements'), COLLEGE: tr('sheetCollegeRequirements'), PROGRAM: tr('sheetProgramRequirements'), UNSPECIFIED: tr('notSpecified') })[category];
export const requirementName = (requirement: string) => (requirement === 'MANDATORY' ? tr('mandatory') : tr('elective'));
export const percentText = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`);

const sum = (rows: Array<{ credits: number }>) => rows.reduce((total, row) => total + row.credits, 0);

export function buildSheets(structure: PlanStructure) {
  const places = new Map(planRows(structure).map(({ course, level, semester }) => [course.id, level && semester ? `${tTerm(level.nameAr)} ${ARROW} ${tTerm(semester.nameAr)}` : tr('notPlacedYet')]));
  const convert = (course: PlanStructureCourse): SheetCourse => ({
    courseId: course.courseId, name: tTerm(course.nameAr), credits: course.credits, category: course.category ?? 'UNSPECIFIED', requirement: course.requirement,
    prerequisites: course.prerequisites.map((item) => ({ courseId: item.courseId, name: tTerm(item.nameAr) })), place: places.get(course.id) ?? '',
  });
  const courses = planRows(structure).map(({ course }) => convert(course));

  const hasQuotas = quotasTotal(structure.quotas) > 0;
  const total = hasQuotas ? quotasTotal(structure.quotas) : structure.graduationCredits;
  const quotas: SheetQuota[] = structure.quotas.map((item) => {
    // خطة بلا ساعات محددة: الإجباري كله مطلوب، والمطلوب من الاختياري غير معروف.
    const required = hasQuotas ? item.required : item.requirement === 'MANDATORY' ? item.offered : null;
    return { category: item.category, requirement: item.requirement, required, offered: item.offered, courses: item.courses, percent: hasQuotas && total ? item.required / total : null, missing: Math.max(0, (required ?? 0) - item.offered) };
  });

  const groups: SheetGroup[] = [...CATEGORIES, 'UNSPECIFIED' as const].flatMap((category) => REQUIREMENTS.map((requirement) => {
    const own = courses.filter((course) => course.category === category && course.requirement === requirement);
    const required = quotas.find((item) => item.category === category && item.requirement === requirement)?.required ?? null;
    const title = requirement === 'MANDATORY' ? tr('mandatoryGroupTitle', { count: required ?? sum(own) }) : required === null ? tr('electiveGroupTitleOpen', { offered: sum(own) }) : tr('electiveGroupTitle', { count: required, offered: sum(own) });
    return { category, requirement, title, courses: own };
  })).filter((group) => group.courses.length > 0);

  const levels: SheetLevel[] = structure.levels.map((level) => {
    // الفصل الصيفي بلا مقررات يُذكر بسطر بدل جدول فارغ.
    const empty = level.semesters.filter((semester) => semester.semesterNumber > 2 && semester.courses.length === 0);
    return {
      id: level.id, name: tTerm(level.nameAr), emptySummer: empty.map((semester) => tTerm(semester.nameAr)),
      semesters: level.semesters.filter((semester) => !empty.includes(semester)).map((semester) => {
        const own = semester.courses.map(convert);
        const by = (category: SheetCategory) => sum(own.filter((course) => course.category === category));
        return { id: semester.id, name: tTerm(semester.nameAr), courses: own, mandatory: sum(own.filter((course) => course.requirement === 'MANDATORY')), total: sum(own), byCategory: { UNIVERSITY: by('UNIVERSITY'), COLLEGE: by('COLLEGE'), PROGRAM: by('PROGRAM'), UNSPECIFIED: by('UNSPECIFIED') } };
      }),
    };
  });

  const college = tTerm(structure.program.college?.nameAr ?? structure.program.department?.college?.nameAr ?? '');
  const department = tTerm(structure.program.department?.nameAr ?? '');
  return {
    title: tr('sheetPlanTitle', { college }).trim(),
    subtitle: [department, tTerm(structure.program.nameAr)].filter(Boolean).join(' — '),
    info: [tTerm(structure.nameAr), tr('sheetVersion', { version: structure.versionNumber }), cohortRangeLabel(structure.cohortYear, structure.cohortToYear), structure.approvedAt ? tr('sheetApprovedOn', { date: structure.approvedAt.slice(0, 10) }) : ''].filter(Boolean).join(' · '),
    draft: structure.status === 'DRAFT', hasQuotas, total, quotas, groups, levels, courses,
    unplaced: structure.unplaced.map(convert),
    file: [tr('sheetFileName'), college, department].filter(Boolean).join(' - '),
  };
}
export type PlanSheets = ReturnType<typeof buildSheets>;
export const SHEET_NAMES = [tr('sheetRequirements'), tr('sheetCourses'), tr('sheetGuide')];
