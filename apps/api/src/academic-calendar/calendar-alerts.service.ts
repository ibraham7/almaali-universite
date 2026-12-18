import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { publishLive } from '../notifications/live-notifications.js';
import { NOTIFYING, dedupeKey, isDue, renderTemplate, type Audience, type NotifyTiming } from './calendar.defs.js';

const SWEEP_MS = Number(process.env.CALENDAR_SWEEP_MS) || 10 * 60 * 1000;
const LOCK_ID = 7_270_027;
const STAFF_ROLES = ['REGISTRAR', 'ACADEMIC_AFFAIRS', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF'];

interface Scope { scope: string; scopeId: string }

// T028: مهمة دورية ترسل إشعارات المواعيد حسب قواعد الإشعار. مفتاح فريد لكل (مستخدم، موعد، قاعدة، توقيت) فلا يتكرر الإشعار.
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

  // المستلمون حسب الفئة ونطاق الموعد (الجامعة، تصنيف كليات، كلية، برنامج).
  async recipients(tx: any, audience: Audience, s: Scope): Promise<string[]> {
    const active = { status: 'ACTIVE' };
    if (audience === 'STUDENTS') {
      const where: Record<string, unknown> = { userId: { not: null }, user: active };
      if (s.scope === 'COLLEGE') where.collegeId = s.scopeId;
      if (s.scope === 'PROGRAM') where.programId = s.scopeId;
      if (s.scope === 'COLLEGE_TYPE') where.college = { type: s.scopeId };
      const rows = await tx.student.findMany({ where, select: { userId: true } });
      return rows.map((r: { userId: string }) => r.userId);
    }
    if (audience === 'ADVISORS') {
      const where: Record<string, unknown> = { ...active, role: { code: 'ADVISOR' } };
      if (s.scope === 'COLLEGE') where.OR = [{ advisorCollegeAssignments: { some: { collegeId: s.scopeId } } }, { advisorProgramAssignments: { some: { program: { collegeId: s.scopeId } } } }];
      if (s.scope === 'PROGRAM') where.OR = [{ advisorProgramAssignments: { some: { programId: s.scopeId } } }, { advisorCollegeAssignments: { some: { college: { programs: { some: { id: s.scopeId } } } } } }];
      if (s.scope === 'COLLEGE_TYPE') where.OR = [{ advisorCollegeAssignments: { some: { college: { type: s.scopeId } } } }, { advisorProgramAssignments: { some: { program: { college: { type: s.scopeId } } } } }];
      const rows = await tx.user.findMany({ where, select: { id: true } });
      return rows.map((r: { id: string }) => r.id);
    }
    if (audience === 'TEACHERS') {
      const rows = await tx.teacher.findMany({ where: { userId: { not: null }, user: active }, select: { userId: true } });
      return rows.map((r: { userId: string }) => r.userId);
    }
    const rows = await tx.user.findMany({ where: { ...active, role: { code: { in: STAFF_ROLES } } }, select: { id: true } });
    return rows.map((r: { id: string }) => r.id);
  }

  async sweep(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      return await this.prisma.$transaction(async (tx: any) => {
        const [{ locked }] = await tx.$queryRawUnsafe('SELECT pg_try_advisory_xact_lock($1) AS locked', LOCK_ID);
        if (!locked) return 0;
        const rules = await tx.calendarNotificationRule.findMany({ where: { isActive: true } });
        if (!rules.length) return 0;
        const horizon = new Date(now.getTime() + 61 * 86_400_000);
        const events = await tx.calendarEvent.findMany({
          where: { isCancelled: false, startAt: { lte: horizon }, endAt: { gte: new Date(now.getTime() - 86_400_000) }, term: { status: { in: NOTIFYING } } },
          include: { term: { select: { nameAr: true } } },
        });
        let created = 0;
        for (const e of events) {
          for (const r of rules) {
            if (r.eventType && r.eventType !== e.type) continue;
            if (!isDue(r.timing as NotifyTiming, r.offsetDays, e.startAt, e.endAt, now)) continue;
            const users = new Set<string>();
            for (const a of r.audiences as Audience[]) (await this.recipients(tx, a, e)).forEach((u) => users.add(u));
            if (!users.size) continue;
            // {الأيام}: الأيام المتبقية فعليًا حتى البداية أو النهاية.
            const target = r.timing === 'BEFORE_END' || r.timing === 'AT_END' ? e.endAt : e.startAt;
            const daysLeft = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 86_400_000));
            const v = { title: e.title, term: e.term.nameAr, startAt: e.startAt, endAt: e.endAt, offsetDays: daysLeft };
            const title = renderTemplate(r.title, v);
            const body = r.body ? renderTemplate(r.body, v) : null;
            const key = dedupeKey(e.id, r.id, r.timing as NotifyTiming, e.startAt, e.endAt);
            const ids = [...users];
            const existing = new Set((await tx.affairsNotification.findMany({ where: { dedupeKey: key, userId: { in: ids } }, select: { userId: true } })).map((x: { userId: string }) => x.userId));
            const fresh = ids.filter((u) => !existing.has(u));
            if (!fresh.length) continue;
            for (let i = 0; i < fresh.length; i += 1000) {
              await tx.affairsNotification.createMany({ data: fresh.slice(i, i + 1000).map((userId) => ({ userId, kind: 'CALENDAR', title, body, dedupeKey: key })), skipDuplicates: true });
            }
            await publishLive(tx, fresh, { kind: 'CALENDAR', title, body });
            created += fresh.length;
          }
        }
        return created;
      }, { timeout: 120_000 });
    } finally {
      this.running = false;
    }
  }
}
