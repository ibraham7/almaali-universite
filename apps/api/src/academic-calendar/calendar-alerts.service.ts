import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { publishLive } from '../notifications/live-notifications.js';
import { studentGroupWhere } from '../registration-periods/student-group.js';
import { NOTIFYING, dedupeKey, fireWindow, isDue, renderTemplate, type Audience, type NotifyTiming } from './calendar.defs.js';
import { withRoles } from '../access-control/account-types.js';

const SWEEP_MS = Number(process.env.CALENDAR_SWEEP_MS) || 10 * 60 * 1000;
const STAFF_ROLES = ['REGISTRAR', 'ACADEMIC_AFFAIRS', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF'];
// الطلاب الذين تصلهم إشعارات المواعيد: المستمرون ومن هم قيد استكمال التسجيل.
const NOTIFIED_STUDENTS = ['CONTINUING', 'PENDING_REGISTRATION'];

export interface CalendarTarget { scope: string; scopeId: string; studentGroup?: string; semesterIds?: string[] }
export interface Recipient { key: string; userId: string | null; name: string; ref: string | null; audience: Audience; fail?: string }

const studentName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

// T028: مهمة دورية ترسل إشعارات المواعيد حسب قواعد الإشعار، وتسجّل كل إرسال (ناجح أو فاشل وسببه) في سجل الإشعارات.
@Injectable()
export class CalendarAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('CalendarAlerts');
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.CALENDAR_ALERTS === 'off') return;
    const run = () => this.sweep().catch((e: unknown) => this.logger.error(`تعذر إرسال إشعارات التقويم: ${e instanceof Error ? e.message : String(e)}`));
    setTimeout(run, 20_000).unref();
    this.timer = setInterval(run, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // المستلمون حسب الفئة ونطاق الموعد وفئة الطلاب (مستجدون/قدامى). من لا يمكن إيصال الإشعار له يُعاد مع سبب الفشل.
  async recipients(audience: Audience, t: CalendarTarget): Promise<Recipient[]> {
    const db = this.prisma;
    if (audience === 'STUDENTS') {
      const where: Record<string, unknown> = { status: { in: NOTIFIED_STUDENTS } };
      if (t.scope === 'COLLEGE') where.collegeId = t.scopeId;
      if (t.scope === 'PROGRAM') where.programId = t.scopeId;
      if (t.scope === 'COLLEGE_TYPE') where.college = { type: t.scopeId };
      if (t.studentGroup === 'NEW' || t.studentGroup === 'CONTINUING') where.AND = [studentGroupWhere(t.studentGroup, t.semesterIds ?? [])];
      const rows = await db.student.findMany({ where: where as never, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, userId: true, user: { select: { status: true } } } });
      return rows.map((s) => ({
        key: s.userId ?? `student:${s.id}`, userId: s.userId, name: studentName(s), ref: s.universityId, audience,
        fail: !s.userId ? 'لا يوجد حساب دخول للطالب على النظام' : s.user?.status !== 'ACTIVE' ? 'حساب الطالب غير مفعّل' : undefined,
      }));
    }
    if (audience === 'TEACHERS') {
      // موعد خاص بكلية/برنامج/تصنيف: المدرّسون الذين لهم شعب في فصول هذا الفصل الأكاديمي ضمن النطاق.
      const program = t.scope === 'PROGRAM' ? { id: t.scopeId } : t.scope === 'COLLEGE' ? { collegeId: t.scopeId } : t.scope === 'COLLEGE_TYPE' ? { college: { type: t.scopeId } } : null;
      const scoped = program ? (await db.semester.findMany({ where: { ...(t.semesterIds?.length ? { id: { in: t.semesterIds } } : {}), academicYear: { studyPlan: { program: program as never } } }, select: { id: true } })).map((x) => x.id) : null;
      const where = scoped ? { sections: { some: { semesterId: { in: scoped } } } } : {};
      const rows = await db.teacher.findMany({ where: where as never, select: { id: true, name: true, userId: true, user: { select: { status: true, username: true } } } });
      return rows.map((r) => ({
        key: r.userId ?? `teacher:${r.id}`, userId: r.userId, name: r.name, ref: r.user?.username ?? null, audience,
        fail: !r.userId ? 'لا يوجد حساب دخول للمدرّس على النظام' : r.user?.status !== 'ACTIVE' ? 'حساب المدرّس غير مفعّل' : undefined,
      }));
    }
    const where: Record<string, unknown> = { status: 'ACTIVE' };
    if (audience === 'ADVISORS') {
      Object.assign(where, withRoles(['ADVISOR']));
      if (t.scope === 'COLLEGE') where.OR = [{ advisorCollegeAssignments: { some: { collegeId: t.scopeId } } }, { advisorProgramAssignments: { some: { program: { collegeId: t.scopeId } } } }];
      if (t.scope === 'PROGRAM') where.OR = [{ advisorProgramAssignments: { some: { programId: t.scopeId } } }, { advisorCollegeAssignments: { some: { college: { programs: { some: { id: t.scopeId } } } } } }];
      if (t.scope === 'COLLEGE_TYPE') where.OR = [{ advisorCollegeAssignments: { some: { college: { type: t.scopeId } } } }, { advisorProgramAssignments: { some: { program: { college: { type: t.scopeId } } } } }];
    } else {
      Object.assign(where, withRoles(STAFF_ROLES));
    }
    const rows = await db.user.findMany({ where: where as never, select: { id: true, displayName: true, username: true } });
    return rows.map((u) => ({ key: u.id, userId: u.id, name: u.displayName || u.username || '', ref: u.username, audience }));
  }

  async sweep(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const rules = await this.prisma.calendarNotificationRule.findMany({ where: { isActive: true } });
      if (!rules.length) return 0;
      const horizon = new Date(now.getTime() + 61 * 86_400_000);
      const events = await this.prisma.calendarEvent.findMany({
        where: { isCancelled: false, startAt: { lte: horizon }, endAt: { gte: new Date(now.getTime() - 86_400_000) }, term: { status: { in: NOTIFYING } } },
        include: { term: { select: { nameAr: true, semesters: { select: { semesterId: true } } } } },
      });
      let sent = 0;
      for (const e of events) {
        for (const r of rules) {
          if (r.eventType && r.eventType !== e.type) continue;
          if (!isDue(r.timing as NotifyTiming, r.offsetDays, e.startAt, e.endAt, now)) continue;
          sent += await this.deliver(e, r, now);
        }
      }
      return sent;
    } finally {
      this.running = false;
    }
  }

  private async deliver(
    e: { id: string; termId: string; type: string; title: string; startAt: Date; endAt: Date; scope: string; scopeId: string; studentGroup: string; term: { nameAr: string; semesters: Array<{ semesterId: string }> } },
    r: { id: string; name: string; title: string; body: string | null; audiences: string[]; timing: string; offsetDays: number },
    now: Date,
  ): Promise<number> {
    const timing = r.timing as NotifyTiming;
    const key = dedupeKey(e.id, r.id, timing, e.startAt, e.endAt);
    const target: CalendarTarget = { scope: e.scope, scopeId: e.scopeId, studentGroup: e.studentGroup, semesterIds: e.term.semesters.map((s) => s.semesterId) };
    const byKey = new Map<string, Recipient>();
    for (const a of r.audiences as Audience[]) for (const x of await this.recipients(a, target)) if (!byKey.has(x.key)) byKey.set(x.key, x);
    if (!byKey.size) return 0;

    // {الأيام}: الأيام المتبقية فعليًا حتى البداية أو النهاية.
    const anchorAt = fireWindow(timing, 0, e.startAt, e.endAt).anchor;
    const daysLeft = Math.max(0, Math.ceil((anchorAt.getTime() - now.getTime()) / 86_400_000));
    const v = { title: e.title, term: e.term.nameAr, startAt: e.startAt, endAt: e.endAt, offsetDays: daysLeft };
    const title = renderTemplate(r.title, v);
    const body = r.body ? renderTemplate(r.body, v) : null;
    const base = { termId: e.termId, eventId: e.id, ruleId: r.id, ruleName: r.name, eventType: e.type as never, eventTitle: e.title, timing: timing as never, anchorAt, title, body, dedupeKey: key };

    const logged = new Map((await this.prisma.calendarNotificationLog.findMany({ where: { dedupeKey: key }, select: { id: true, recipientKey: true, status: true } })).map((l) => [l.recipientKey, l]));
    const all = [...byKey.values()];
    // يُعاد إرسال ما فشل سابقًا إن أصبح ممكنًا، ولا يُكرَّر ما نجح.
    const toSend = all.filter((x) => !x.fail && logged.get(x.key)?.status !== 'SENT');
    const toFail = all.filter((x) => x.fail && !logged.has(x.key));
    const logRow = (x: Recipient, status: 'SENT' | 'FAILED', extra: { failReason?: string | null; notificationId?: string | null }) => ({
      ...base, audience: x.audience, userId: x.userId, recipientKey: x.key, recipientName: x.name, recipientRef: x.ref, status, failReason: extra.failReason ?? null, notificationId: extra.notificationId ?? null,
    });

    if (toFail.length) await this.prisma.calendarNotificationLog.createMany({ data: toFail.map((x) => logRow(x, 'FAILED', { failReason: x.fail })), skipDuplicates: true });
    if (!toSend.length) return 0;

    try {
      let done = 0;
      await this.prisma.$transaction(async (tx) => {
        // قفل لكل (موعد، قاعدة، توقيت) يمنع نسختين من الخادم من إرسال الدفعة نفسها معًا.
        const [{ locked }] = await tx.$queryRawUnsafe<Array<{ locked: boolean }>>('SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked', key);
        if (!locked) return;
        const userIds = toSend.map((x) => x.userId!);
        const ids = new Map<string, string>();
        for (let i = 0; i < userIds.length; i += 1000) {
          const made = await tx.affairsNotification.createManyAndReturn({ data: userIds.slice(i, i + 1000).map((userId) => ({ userId, kind: 'CALENDAR', title, body, dedupeKey: key })), skipDuplicates: true, select: { id: true, userId: true } });
          made.forEach((n) => ids.set(n.userId, n.id));
        }
        const missing = userIds.filter((u) => !ids.has(u));
        if (missing.length) (await tx.affairsNotification.findMany({ where: { dedupeKey: key, userId: { in: missing } }, select: { id: true, userId: true } })).forEach((n) => ids.set(n.userId, n.id));
        const fresh = toSend.filter((x) => !logged.has(x.key));
        const retried = toSend.filter((x) => logged.has(x.key));
        if (fresh.length) await tx.calendarNotificationLog.createMany({ data: fresh.map((x) => logRow(x, 'SENT', { notificationId: ids.get(x.userId!) })), skipDuplicates: true });
        for (const x of retried) await tx.calendarNotificationLog.update({ where: { id: logged.get(x.key)!.id }, data: { status: 'SENT', failReason: null, notificationId: ids.get(x.userId!) ?? null, sentAt: new Date(), title, body } });
        await publishLive(tx, userIds, { kind: 'CALENDAR', title, body });
        done = userIds.length;
      }, { timeout: 120_000 });
      return done;
    } catch (err) {
      const reason = `تعذر الإرسال: ${err instanceof Error ? err.message.slice(0, 200) : String(err)}`;
      this.logger.error(reason);
      const fresh = toSend.filter((x) => !logged.has(x.key));
      await this.prisma.calendarNotificationLog.createMany({ data: fresh.map((x) => logRow(x, 'FAILED', { failReason: reason })), skipDuplicates: true }).catch(() => undefined);
      return 0;
    }
  }
}
