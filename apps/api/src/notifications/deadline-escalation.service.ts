import { storeTexts, trLater, trTermLater, type Text } from '../i18n/index.js';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OPEN_STATUSES } from '../affairs/affairs.rules.js';
import { managerRecipients } from '../affairs/affairs-notifications.js';
import { advisorsOfCollege } from '../affairs/advisor-scope.js';
import { publishLive } from './live-notifications.js';
import { LEVEL_TITLE, ESCALATION_SETTING_KEY, dedupeKeyFor, levelFor, resolveConfig, type EscalationConfig, type EscalationLevel } from './deadline-escalation.js';
import { withRoles } from '../access-control/account-types.js';

const SWEEP_MS = Number(process.env.DEADLINE_SWEEP_MS) || 10 * 60 * 1000;
// قفل استشاري واحد لكل النسخ: لو اشتغلت نسختان معًا تنفّذ واحدة فقط.
const LOCK_ID = 7_270_011;

// مهمة دورية تصعّد تنبيهات المهل (موعد الطلب وموعد الإحالة). idempotent: مفتاح فريد (المستخدم، الكيان، المستوى).
@Injectable()
export class DeadlineEscalationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DeadlineEscalation');
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.DEADLINE_ESCALATION === 'off') return;
    const run = () => this.sweep().catch((e: unknown) => this.logger.error(`تعذر تصعيد المهل: ${e instanceof Error ? e.message : String(e)}`));
    setTimeout(run, 15_000).unref();
    this.timer = setInterval(run, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async config(): Promise<EscalationConfig> {
    const row = await this.prisma.affairsSetting.findUnique({ where: { key: ESCALATION_SETTING_KEY } });
    return resolveConfig(row?.value);
  }

  // يعيد عدد الإشعارات المنشأة. `now` للاختبار.
  async sweep(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const cfg = await this.config();
      return await this.prisma.$transaction(async (tx: any) => {
        const [{ locked }] = await tx.$queryRawUnsafe('SELECT pg_try_advisory_xact_lock($1) AS locked', LOCK_ID);
        if (!locked) return 0;
        let created = 0;
        const requests = await tx.studentRequest.findMany({
          where: { status: { in: OPEN_STATUSES }, dueAt: { not: null } },
          select: { id: true, number: true, createdAt: true, dueAt: true, assignedStaff: { select: { userId: true, isActive: true } }, service: { select: { nameAr: true } } },
        });
        let managers: string[] | null = null;
        const getManagers = async () => (managers ??= await managerRecipients(tx));
        for (const r of requests) {
          const level = levelFor(r.createdAt, r.dueAt, now, cfg);
          if (!level) continue;
          const owner = r.assignedStaff?.isActive ? [r.assignedStaff.userId] : [];
          const recipients = await this.recipientsFor(tx, level, owner, getManagers);
          created += await this.send(tx, recipients, level, 'REQ', r.id, {
            title: trLater('system:deadlineOfRequest', { level: trTermLater(LEVEL_TITLE[level]), number: r.number }),
            body: trLater('system:serviceDueOn', { service: r.service?.nameAr ?? trLater('system:request'), date: r.dueAt.toISOString().slice(0, 10) }),
            requestId: r.id,
          });
        }
        const referrals = await tx.requestReferral.findMany({
          where: { status: 'PENDING', dueAt: { not: null }, request: { status: { in: OPEN_STATUSES } } },
          select: { id: true, requestId: true, createdAt: true, dueAt: true, referredByUserId: true, advisorUserId: true, collegeId: true, request: { select: { number: true } } },
        });
        for (const f of referrals) {
          const level = levelFor(f.createdAt, f.dueAt, now, cfg);
          if (!level) continue;
          // صاحب المهمة: من أُحيلت إليه (مشرف محدد أو مشرفو الكلية)، ومعه من أحال ليتابع.
          const holders = f.advisorUserId ? [f.advisorUserId] : f.collegeId ? await advisorsOfCollege(tx, f.collegeId) : [];
          const owner = [...holders, ...(f.referredByUserId ? [f.referredByUserId] : [])];
          const recipients = await this.recipientsFor(tx, level, owner, getManagers);
          created += await this.send(tx, recipients, level, 'REF', f.id, {
            title: trLater('system:deadlineOfReferral', { level: trTermLater(LEVEL_TITLE[level]), number: f.request.number }),
            body: trLater('system:dueOn', { date: f.dueAt.toISOString().slice(0, 10) }),
            requestId: f.requestId,
          });
        }
        return created;
      }, { timeout: 60_000 });
    } finally {
      this.running = false;
    }
  }

  // تنبيه وعاجل: صاحب المهمة. حان الموعد ومتأخر: ومعه مدير الوحدة. متأخر جدًا: المدير ومدير النظام.
  private async recipientsFor(tx: any, level: EscalationLevel, owner: string[], getManagers: () => Promise<string[]>): Promise<string[]> {
    if (level === 'WARN' || level === 'URGENT') return owner.length ? owner : getManagers();
    if (level === 'DUE' || level === 'OVERDUE') return [...owner, ...(await getManagers())];
    const admins = await tx.user.findMany({ where: { ...withRoles(['SYSTEM_ADMIN']), status: 'ACTIVE' }, select: { id: true } });
    return [...(await getManagers()), ...admins.map((a: { id: string }) => a.id)];
  }

  private async send(tx: any, userIds: string[], level: EscalationLevel, entity: 'REQ' | 'REF', id: string, msg: { title: Text; body: Text; requestId: string }): Promise<number> {
    const unique = [...new Set(userIds)];
    if (!unique.length) return 0;
    const dedupeKey = dedupeKeyFor(entity, id, level);
    // من وصله هذا المستوى من قبل يُستثنى. الفهرس الفريد يحمي أيضًا لو تسابقت نسختان.
    const already = new Set((await tx.affairsNotification.findMany({ where: { dedupeKey, userId: { in: unique } }, select: { userId: true } })).map((x: { userId: string }) => x.userId));
    const fresh = unique.filter((u) => !already.has(u));
    if (!fresh.length) return 0;
    const kind = `DEADLINE_${level}`;
    const texts = storeTexts(msg.title, msg.body);
    await tx.affairsNotification.createMany({ data: fresh.map((userId) => ({ userId, kind, ...texts, requestId: msg.requestId, level, dedupeKey })), skipDuplicates: true });
    await publishLive(tx, fresh, { kind, ...texts, requestId: msg.requestId, level });
    return fresh.length;
  }
}
