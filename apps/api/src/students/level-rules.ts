import { defOf } from '../academic-settings/academic-settings.defs.js';
import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { effectiveCredits } from '../study-plans/plan-course-rules.js';

// سنة الطالب تُستحق بساعات النجاح التراكمية: لكل سنة حدّ في الإعدادات الأكاديمية (مثال: 24 للثانية، 56 للثالثة، 88 للرابعة).
// سنة بلا حدّ محدد لا تُحسب: لا يُرفَّع إليها أحد تلقائياً، ولا يُعدّ من فيها مخالفاً.

export const LEVEL_SETTING: Record<number, string> = { 2: 'promotionHoursYear2', 3: 'promotionHoursYear3', 4: 'promotionHoursYear4', 5: 'promotionHoursYear5', 6: 'promotionHoursYear6' };
export type LevelRule = Record<number, number | null>;
export interface LevelStanding { level: number; next: { level: number; hours: number } | null }

// أعلى سنة حقّقت الساعات حدّها وحدّ كل ما قبلها، والحدّ التالي إن وُجد.
export function earnedLevel(hours: number, rule: LevelRule, maxLevel: number): LevelStanding {
  let level = 1;
  while (level < maxLevel && rule[level + 1] != null && hours >= rule[level + 1]!) level += 1;
  const next = level < maxLevel ? rule[level + 1] ?? null : null;
  return { level, next: next === null ? null : { level: level + 1, hours: next } };
}

export type LevelState = 'READY' | 'ABOVE' | 'OK';
export function levelState(current: number, earned: LevelStanding): LevelState {
  if (current < earned.level) return 'READY';
  return current > earned.level && earned.next ? 'ABOVE' : 'OK';
}

export interface ProgramRef { programId: string; collegeId: string | null }

// حدود الترفيع السارية اليوم لكل برنامج.
export async function levelRules(prisma: PrismaService, programs: ProgramRef[]): Promise<Map<string, LevelRule>> {
  const values = await new AcademicSettingsService(prisma).resolveMany<number>(Object.values(LEVEL_SETTING), programs);
  return new Map(programs.map((program, index) => [program.programId, Object.fromEntries(Object.entries(LEVEL_SETTING).map(([level, key]) => [level, values[index][key] ?? null]))]));
}

// البرامج التي يُرفَّع طلابها تلقائياً. التلقائي هو الأصل ما لم يُعتمد إيقافه من الإعدادات الأكاديمية.
export const AUTOMATIC_SETTING = 'automaticPromotion';
export async function automaticPrograms(prisma: PrismaService, programs: ProgramRef[]): Promise<Set<string>> {
  const values = await new AcademicSettingsService(prisma).resolveMany<boolean>([AUTOMATIC_SETTING], programs);
  return new Set(programs.filter((_, index) => values[index][AUTOMATIC_SETTING] ?? defOf(AUTOMATIC_SETTING)!.whenUnset).map((program) => program.programId));
}

export interface PlanStudent { id: string; studyPlanId: string }

// ساعات النجاح لكل طالب: كل مقرر من خطته نجح فيه يُحسب مرة واحدة وبساعاته في الخطة.
export async function passedHours(prisma: PrismaService, students: PlanStudent[]): Promise<Map<string, number>> {
  const planIds = [...new Set(students.map((student) => student.studyPlanId))];
  const hours = new Map(students.map((student) => [student.id, 0]));
  if (!planIds.length) return hours;
  const [planCourses, passed] = await Promise.all([
    prisma.studyPlanCourse.findMany({ where: { studyPlanId: { in: planIds }, status: 'ACTIVE' }, select: { studyPlanId: true, courseId: true, creditsInPlan: true, course: { select: { credits: true } } } }),
    prisma.courseResult.findMany({ where: { passed: true, studentId: { in: students.map((student) => student.id) } }, distinct: ['studentId', 'courseId'], select: { studentId: true, courseId: true } }),
  ]);
  const credits = new Map(planCourses.map((row) => [`${row.studyPlanId}|${row.courseId}`, effectiveCredits(row)]));
  const planOf = new Map(students.map((student) => [student.id, student.studyPlanId]));
  for (const row of passed) hours.set(row.studentId, (hours.get(row.studentId) ?? 0) + (credits.get(`${planOf.get(row.studentId)}|${row.courseId}`) ?? 0));
  return hours;
}

export interface PlanLevels { programId: string; collegeId: string | null; levels: Array<{ id: string; levelNumber: number; nameAr: string; semesters: Array<{ id: string; semesterNumber: number; nameAr: string }> }> }

export async function planLevels(prisma: PrismaService, planIds: string[]): Promise<Map<string, PlanLevels>> {
  const plans = await prisma.studyPlan.findMany({
    where: { id: { in: planIds } },
    select: {
      id: true, program: { select: { id: true, collegeId: true, department: { select: { collegeId: true } } } },
      academicYears: { orderBy: { levelNumber: 'asc' }, select: { id: true, levelNumber: true, nameAr: true, semesters: { orderBy: { semesterNumber: 'asc' }, select: { id: true, semesterNumber: true, nameAr: true } } } },
    },
  });
  return new Map(plans.map((plan) => [plan.id, { programId: plan.program.id, collegeId: plan.program.collegeId ?? plan.program.department?.collegeId ?? null, levels: plan.academicYears }]));
}

export interface LevelFacts { hours: number; rule: LevelRule; plan: PlanLevels; earned: LevelStanding }

// ساعات كل طالب والسنة التي يستحقها في خطته.
export async function levelFacts(prisma: PrismaService, students: PlanStudent[]): Promise<Map<string, LevelFacts>> {
  const plans = await planLevels(prisma, [...new Set(students.map((student) => student.studyPlanId))]);
  const programs = [...new Map([...plans.values()].map((plan) => [plan.programId, { programId: plan.programId, collegeId: plan.collegeId }])).values()];
  const [rules, hours] = await Promise.all([levelRules(prisma, programs), passedHours(prisma, students)]);
  const facts = new Map<string, LevelFacts>();
  for (const student of students) {
    const plan = plans.get(student.studyPlanId);
    if (!plan?.levels.length) continue;
    const rule = rules.get(plan.programId) ?? {}; const own = hours.get(student.id) ?? 0;
    facts.set(student.id, { hours: own, rule, plan, earned: earnedLevel(own, rule, plan.levels[plan.levels.length - 1].levelNumber) });
  }
  return facts;
}

// وضع الطالب في سنة أعلى من ساعاته: تفاصيل المخالفة، أو null إن كان مسموحاً.
export async function aboveEarned(prisma: PrismaService, students: PlanStudent[], academicYearId: string) {
  const facts = await levelFacts(prisma, students);
  const found = new Map<string, { level: string; hours: number; required: number }>();
  for (const [id, fact] of facts) {
    const target = fact.plan.levels.find((level) => level.id === academicYearId);
    if (!target || levelState(target.levelNumber, fact.earned) !== 'ABOVE') continue;
    // إن لم يكن لسنة الوجهة نفسها حدّ فأول حدّ لم يتحقق هو السبب.
    found.set(id, { level: target.nameAr, hours: fact.hours, required: fact.rule[target.levelNumber] ?? fact.earned.next!.hours });
  }
  return found;
}
