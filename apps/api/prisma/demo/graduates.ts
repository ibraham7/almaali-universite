// سجل المتخرجين التجريبيين: كل مقررات الخطة بعلامات، ومعها إعادة بعد رسوب وإعادة لتحسين العلامة. إضافة فقط.
import { MARK, type Store, type Tx } from './lib.js';

export async function completeGraduates(s: Store, tx: Tx) {
  const students = await tx.student.findMany({
    where: { id: { startsWith: MARK }, status: 'GRADUATED', studyPlanId: { not: null } }, orderBy: { universityId: 'asc' },
    select: { id: true, universityId: true, studyPlanId: true, results: { select: { courseId: true, semesterId: true, passed: true, createdAt: true } }, enrollments: { select: { id: true, semesterId: true } } },
  });
  const scale = await tx.gradeScale.findMany({ where: { isActive: true } }); const sections = new Map<string, { id: string; enrolledCount?: unknown }>(); const done: Array<{ no: string; added: number }> = [];
  const grade = (score: number) => scale.find((g) => score >= Number(g.minScore) && score <= Number(g.maxScore));
  for (const st of students) {
    const plan = await tx.studyPlanCourse.findMany({ where: { studyPlanId: st.studyPlanId!, status: 'ACTIVE' }, orderBy: { priority: 'asc' }, select: { courseId: true, semesterId: true } });
    const semesters = await tx.semester.findMany({ where: { academicYear: { studyPlanId: st.studyPlanId! } }, select: { id: true, semesterNumber: true, academicYear: { select: { levelNumber: true } } } });
    const find = (level: number, no: number) => semesters.find((x) => x.academicYear.levelNumber === level && x.semesterNumber === no);
    const enrollments = new Map(st.enrollments.map((e) => [e.semesterId, e.id])); let added = 0;
    // تاريخ علامات الفصل: كما في نتائج زملائه الموجودة، وإلا فالسنة الأخيرة انتهت قبل أسابيع.
    const dateOf = (sem: (typeof semesters)[number]) => st.results.find((r) => r.semesterId === sem.id)?.createdAt ?? s.at(sem.semesterNumber === 1 ? -70 : -20, 10, 0);
    const attempt = async (courseId: string, sem: (typeof semesters)[number], score: number) => {
      const g = grade(score); if (!g) throw new Error(`لا توجد درجة في سلم الدرجات للعلامة ${score}.`); const at = dateOf(sem);
      if (!enrollments.has(sem.id)) enrollments.set(sem.id, s.add('StudentEnrollment', { studentId: st.id, semesterId: sem.id, status: 'CONFIRMED', createdAt: new Date(at.getTime() - 60 * 86_400_000) }).id);
      const key = `${courseId}|${sem.id}`;
      const section = sections.get(key) ?? await tx.courseSection.findUnique({ where: { courseId_semesterId_sectionNumber: { courseId, semesterId: sem.id, sectionNumber: '97' } }, select: { id: true } }) ?? s.add('CourseSection', { sectionNumber: '97', courseId, semesterId: sem.id, maxCapacity: 40, enrolledCount: 0, status: 'CLOSED', createdAt: new Date(at.getTime() - 80 * 86_400_000) }); sections.set(key, section); if ('enrolledCount' in section) section.enrolledCount = Number(section.enrolledCount) + 1;
      const item = s.add('EnrollmentItem', { enrollmentId: enrollments.get(sem.id)!, courseId, sectionId: section.id, createdAt: new Date(at.getTime() - 60 * 86_400_000) });
      s.add('CourseResult', { enrollmentItemId: item.id, studentId: st.id, courseId, semesterId: sem.id, gradeScaleId: g.id, score, gradeLabel: g.label, gradePoint: g.gradePoint, passed: g.passed, createdAt: at }); added += 1;
    };
    const shown = { failed: false, improved: false };
    for (const row of plan) {
      const own = st.results.filter((r) => r.courseId === row.courseId); const sem = semesters.find((x) => x.id === row.semesterId); if (!sem || own.some((r) => r.passed)) continue;
      const level = sem.academicYear.levelNumber; const next = find(level + 1, sem.semesterNumber);
      if (own.length) { if (next) await attempt(row.courseId, next, s.int(66, 84)); continue; }
      if (level === 2 && next && !shown.failed) { shown.failed = true; await attempt(row.courseId, sem, 44); await attempt(row.courseId, next, 73); }
      else if (level === 3 && next && !shown.improved) { shown.improved = true; await attempt(row.courseId, sem, 63); await attempt(row.courseId, next, 86); }
      else await attempt(row.courseId, sem, s.int(68, 92));
    }
    if (added) done.push({ no: st.universityId, added });
  }
  return done;
}
