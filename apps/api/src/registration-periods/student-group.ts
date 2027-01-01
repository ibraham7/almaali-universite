// فئة الطالب لمواعيد التسجيل: «مستجد» إن لم يكن له تسجيل في فصل آخر ولا نتائج سابقة، وإلا «قديم».
// فترة التسجيل بفئة «الجميع» تخص الفئتين، وفترة «المستجدين»/«القدامى» تخص فئتها فقط.

export type StudentGroup = 'ALL' | 'NEW' | 'CONTINUING';
export const STUDENT_GROUPS: StudentGroup[] = ['ALL', 'NEW', 'CONTINUING'];
export const STUDENT_GROUP_LABEL: Record<StudentGroup, string> = { ALL: 'جميع الطلاب', NEW: 'الطلاب المستجدون', CONTINUING: 'الطلاب القدامى' };

const COUNTED = ['PENDING', 'APPROVED', 'CONFIRMED', 'DROPPED'];

type Db = {
  studentEnrollment: { count(args: unknown): Promise<number> };
  courseResult: { count(args: unknown): Promise<number> };
  universityTermSemester: { findMany(args: unknown): Promise<Array<{ semesterId: string }>> };
};

// فصول الخطط التابعة لنفس الفصل الأكاديمي المفتوح (الطالب قد يسجّل من أكثر من مستوى في الفصل نفسه).
export async function sameTermSemesters(prisma: Db, semesterId: string): Promise<string[]> {
  const rows = await prisma.universityTermSemester.findMany({
    where: { term: { status: { notIn: ['CLOSED', 'ARCHIVED'] }, semesters: { some: { semesterId } } } },
    select: { semesterId: true },
  });
  return [...new Set([semesterId, ...rows.map((r) => r.semesterId)])];
}

export async function studentGroupOf(prisma: Db, studentId: string, semesterId?: string | null): Promise<'NEW' | 'CONTINUING'> {
  const current = semesterId ? await sameTermSemesters(prisma, semesterId) : [];
  const [enrollments, results] = await Promise.all([
    prisma.studentEnrollment.count({ where: { studentId, status: { in: COUNTED }, ...(current.length ? { semesterId: { notIn: current } } : {}) } }),
    prisma.courseResult.count({ where: { studentId } }),
  ]);
  return enrollments || results ? 'CONTINUING' : 'NEW';
}

// شرط Prisma لفترات التسجيل التي تخص الطالب.
export const periodGroupWhere = (group: 'NEW' | 'CONTINUING') => ({ studentGroup: { in: ['ALL', group] as StudentGroup[] } });

// شرط Prisma للطلاب حسب الفئة (للإشعارات). semesterIds: فصول الفصل الأكاديمي الحالي التي لا تُحتسب «سابقة».
export function studentGroupWhere(group: 'NEW' | 'CONTINUING', semesterIds: string[]) {
  const prior = { status: { in: COUNTED }, ...(semesterIds.length ? { semesterId: { notIn: semesterIds } } : {}) };
  return group === 'NEW'
    ? { enrollments: { none: prior }, results: { none: {} } }
    : { OR: [{ enrollments: { some: prior } }, { results: { some: {} } }] };
}
