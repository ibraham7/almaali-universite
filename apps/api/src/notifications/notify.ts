import { storeTexts, type Text } from '../i18n/index.js';
import { Logger } from '@nestjs/common';
import { publishLive } from './live-notifications.js';
import { withRoles } from '../access-control/account-types.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

// إشعارات داخل النظام لكل الأدوار. تُكتب الصفوف ثم يُبث الإشعار لحظيًا (pg_notify) في نفس المعاملة،
// فلا يصل إشعار عن إجراء لم يكتمل. `tx` هو عميل Prisma أو عميل المعاملة.

export interface NotificationInput {
  kind: string;
  title: Text;
  body?: Text | null;
  // طلب شؤون الطلاب (يفتحه الجرس حسب الدور)
  requestId?: string | null;
  // صفحة الإشعار لباقي الوحدات، مسار داخلي يبدأ بـ «/»
  link?: string | null;
}

export async function notifyUsers(tx: any, userIds: (string | null | undefined)[], input: NotificationInput) {
  const unique = [...new Set(userIds.filter((x): x is string => !!x))];
  if (unique.length === 0) return;
  const link = input.link && input.link.startsWith('/') ? input.link : null;
  const texts = storeTexts(input.title, input.body);
  await tx.affairsNotification.createMany({
    data: unique.map((userId) => ({ userId, kind: input.kind, ...texts, requestId: input.requestId ?? null, link })),
  });
  await publishLive(tx, unique, { ...input, ...texts, link });
}

// المستخدمون النشطون بأدوار معيّنة (مثلًا: المسجّل ومدير النظام لتذاكر الدعم).
export async function activeUsersWithRoles(tx: any, roles: string[], exceptUserId?: string | null): Promise<string[]> {
  const users = await tx.user.findMany({ where: { status: 'ACTIVE', ...withRoles(roles) }, select: { id: true } });
  return users.map((u: { id: string }) => u.id).filter((id: string) => id !== exceptUserId);
}

const logger = new Logger('Notifications');

// للإشعار بعد إجراء اكتمل خارج معاملة: فشل الإشعار لا يُفشل الإجراء نفسه، يُسجَّل فقط.
export async function notifyAfter(tx: any, userIds: (string | null | undefined)[], input: NotificationInput | (() => Promise<NotificationInput | null>)) {
  try {
    const resolved = typeof input === 'function' ? await input() : input;
    if (resolved) await notifyUsers(tx, userIds, resolved);
  } catch (error) {
    logger.warn(`تعذر إرسال إشعار ${typeof input === 'function' ? '' : input.kind}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// إشعار يصل المستخدم مرة واحدة لكل مفتاح مهما تكرر الإرسال. يعيد عدد من وصلهم الآن.
export async function notifyOnce(prisma: PrismaService, userIds: string[], input: NotificationInput & { dedupeKey: string }): Promise<number> {
  if (!userIds.length) return 0;
  const texts = storeTexts(input.title, input.body);
  const row = { kind: input.kind, ...texts, link: input.link ?? null, dedupeKey: input.dedupeKey };
  return prisma.$transaction(async (tx) => {
    const made = await tx.affairsNotification.createManyAndReturn({ data: [...new Set(userIds)].map((userId) => ({ userId, ...row, i18n: texts.i18n as unknown as Prisma.InputJsonValue })), skipDuplicates: true, select: { userId: true } });
    if (made.length) await publishLive(tx, made.map((item) => item.userId), { ...row, requestId: null });
    return made.length;
  });
}

// اسم الطالب للعرض في نص الإشعار: «الاسم (الرقم الجامعي)».
export function studentLabel(student: { fullName?: string | null; firstName?: string | null; middleName?: string | null; familyName?: string | null; universityId?: string | null } | null | undefined) {
  if (!student) return 'طالب';
  const name = student.fullName || [student.firstName, student.middleName, student.familyName].filter(Boolean).join(' ') || 'طالب';
  return student.universityId ? `${name} (${student.universityId})` : name;
}

// روابط صفحات الإشعار حسب الجهة المستلمة.
export const LINKS = {
  studentRegistration: '/student/registration',
  studentAcademicStatus: '/student/academic-status',
  advisorRegistrations: '/advisor/registrations',
  supportTickets: '/support-tickets',
  academicDecisions: '/academic-decisions',
} as const;
