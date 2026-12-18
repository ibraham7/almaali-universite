// مهلة فعلية من التقويم الجامعي لفصل خطة: نهاية موعد من نوع معيّن في الفصل الأكاديمي المفتوح المرتبط به،
// بالنطاق الأدق المطابق (برنامج ← كلية ← تصنيف كليات ← الجامعة). يُستخدم مثلًا لقفل إدخال العلامات عند انتهاء «رصد العلامات».

const RANK: Record<string, number> = { PROGRAM: 4, COLLEGE: 3, COLLEGE_TYPE: 2, UNIVERSITY: 1 };

export async function calendarDeadline(prisma: any, semesterId: string, type: string): Promise<{ endAt: Date; title: string } | null> {
  if (!semesterId || !prisma?.calendarEvent?.findMany) return null;
  const semester = await prisma.semester.findUnique({
    where: { id: semesterId },
    select: { academicYear: { select: { studyPlan: { select: { program: { select: { id: true, collegeId: true, college: { select: { type: true } } } } } } } } },
  });
  const program = semester?.academicYear?.studyPlan?.program;
  const events: Array<{ endAt: Date; title: string; scope: string; scopeId: string }> = await prisma.calendarEvent.findMany({
    where: { type, isCancelled: false, term: { status: { notIn: ['CLOSED', 'ARCHIVED', 'DRAFT'] }, semesters: { some: { semesterId } } } },
    select: { endAt: true, title: true, scope: true, scopeId: true },
  });
  const matches = events.filter((e) =>
    e.scope === 'UNIVERSITY'
    || (e.scope === 'PROGRAM' && e.scopeId === program?.id)
    || (e.scope === 'COLLEGE' && e.scopeId === program?.collegeId)
    || (e.scope === 'COLLEGE_TYPE' && e.scopeId === program?.college?.type));
  if (!matches.length) return null;
  const best = Math.max(...matches.map((e) => RANK[e.scope] ?? 0));
  const pick = matches.filter((e) => (RANK[e.scope] ?? 0) === best).sort((a, b) => b.endAt.getTime() - a.endAt.getTime())[0];
  return { endAt: pick.endAt, title: pick.title };
}
