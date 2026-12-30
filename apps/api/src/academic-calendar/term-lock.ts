import { tr } from '../i18n/index.js';
import { ConflictException } from '@nestjs/common';

// قفل بيانات الفصول المغلقة والمؤرشفة (T030/T031): بعد الإغلاق تصبح بيانات التسجيل والعلامات والنتائج للعرض فقط.
// فصل الخطة قد يُعاد ربطه بفصل أكاديمي جديد لاحقًا، لذلك يُحكم على السجل بتاريخ إنشائه:
// - سجل قائم أُنشئ قبل إغلاق فصل مرتبط ⇐ مقفل.
// - سجل جديد ⇐ مسموح فقط إن كان فصل الخطة مرتبطًا بفصل أكاديمي غير مغلق (أو غير مرتبط بأي فصل بعد).

const LOCKED = ['CLOSED', 'ARCHIVED'];

export async function semesterLock(prisma: any, semesterId: string, recordCreatedAt?: Date | null): Promise<string | null> {
  if (!semesterId || !prisma?.universityTermSemester?.findMany) return null;
  const links: Array<{ term: { nameAr: string; status: string; closedAt: Date | null } }> = await prisma.universityTermSemester.findMany({
    where: { semesterId },
    select: { term: { select: { nameAr: true, status: true, closedAt: true } } },
  });
  const locked = links.filter((l) => LOCKED.includes(l.term.status));
  if (!locked.length) return null;
  if (recordCreatedAt) {
    const hit = locked.find((l) => l.term.closedAt && recordCreatedAt.getTime() <= l.term.closedAt.getTime());
    return hit ? hit.term.nameAr : null;
  }
  return links.some((l) => !LOCKED.includes(l.term.status)) ? null : locked[0].term.nameAr;
}

export async function assertSemesterWritable(prisma: any, semesterId: string, recordCreatedAt?: Date | null) {
  const term = await semesterLock(prisma, semesterId, recordCreatedAt);
  if (term) throw new ConflictException(tr('academic:termIsAcademicallyClosedItsDataIs', { term }));
}

// فصل خطة مرتبط بفصل أكاديمي مفتوح فيه موعد تسجيل: مواعيد فترات تسجيله تُدار من التقويم الجامعي فقط.
export async function calendarManagedTerm(prisma: any, semesterId: string): Promise<string | null> {
  if (!semesterId || !prisma?.universityTermSemester?.findFirst) return null;
  const link = await prisma.universityTermSemester.findFirst({
    where: { semesterId, term: { status: { notIn: LOCKED }, events: { some: { type: 'REGISTRATION', isCancelled: false } } } },
    select: { term: { select: { nameAr: true } } },
  });
  return link?.term.nameAr ?? null;
}
