import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

// الحد الأدنى لساعات الطالب في الفصل: من الإعدادات الأكاديمية أولاً (للفصلين الأول والثاني)، وإلا ما كُتب في فترة التسجيل.
// يُقرأ لحظة الحاجة، فأي تعديل على الإعداد يسري فوراً دون تعديل فترات التسجيل.

export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 500;

const TERM: Record<number, 'FIRST' | 'SECOND'> = { 1: 'FIRST', 2: 'SECOND' };

// قيمة الإعداد للفصل، أو null إن لم تُحدَّد (أو كان الفصل صيفياً لا حد أدنى له في الإعدادات).
export async function minCreditsSetting(prisma: PrismaService, semesterId: string, date?: Date): Promise<number | null> {
  const semester = await prisma.semester.findUnique({
    where: { id: semesterId },
    select: { semesterNumber: true, academicYear: { select: { studyPlan: { select: { program: { select: { id: true, collegeId: true, department: { select: { collegeId: true } } } } } } } } },
  });
  const term = semester ? TERM[semester.semesterNumber] : undefined;
  if (!semester || !term) return null;
  const program = semester.academicYear.studyPlan.program;
  return new AcademicSettingsService(prisma).resolve<number>('minCreditsPerSemester', { programId: program.id, collegeId: program.collegeId ?? program.department?.collegeId ?? null, term, date });
}

export async function minCreditsFor(prisma: PrismaService, semesterId: string, periodMin: number | null | undefined, date?: Date): Promise<number> {
  return (await minCreditsSetting(prisma, semesterId, date)) ?? periodMin ?? 0;
}

// سبب صالح بعد التنظيف، أو null إن كان فارغاً أو أقصر من أن يُفهم.
export function cleanReason(reason: unknown): string | null {
  const text = typeof reason === 'string' ? reason.trim().slice(0, MAX_REASON_LENGTH) : '';
  return text.length >= MIN_REASON_LENGTH ? text : null;
}
