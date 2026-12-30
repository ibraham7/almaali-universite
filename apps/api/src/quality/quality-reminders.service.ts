import { trLater } from '../i18n/index.js';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { day } from '../hr/hr-core.service.js';
import { daysBetween, PENDING_UNIT, reminderMessage, reminderStage, showDay } from './quality-calc.js';
import { K, LINK, QualityCoreService, type Tx } from './quality-core.service.js';
import { QualitySetupService } from './quality-setup.service.js';

const SWEEP_MS = Number(process.env.QUALITY_SWEEP_MS) || 30 * 60 * 1000; const LOCK_ID = 7_270_031;

// جولة دورية: تذكير قبل المواعيد وتنبيه عند التأخر، وقياس المؤشرات التلقائية. كل تنبيه يُرسل مرة واحدة لكل مرحلة وموعد.
@Injectable()
export class QualityRemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('QualityReminders'); private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService, private readonly setup: QualitySetupService) {}

  onModuleInit() {
    if (process.env.QUALITY_REMINDERS === 'off') return; const fail = (what: string) => (e: unknown) => this.logger.error(`${what}: ${e instanceof Error ? e.message : String(e)}`);
    const run = () => { void this.sweep().catch(fail('تعذر إرسال تذكيرات الجودة')); void this.setup.measure().catch(fail('تعذر قياس مؤشرات الجودة')); };
    setTimeout(run, 20_000).unref(); this.timer = setInterval(run, SWEEP_MS); this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async once(tx: Tx, key: string) { return (await tx.qaReminder.createMany({ data: [{ key }], skipDuplicates: true })).count > 0; }

  // `today` للاختبار. يعيد عدد التنبيهات.
  async sweep(today = this.core.today()): Promise<number> {
    const [cycleStaff, improveStaff, complaintStaff] = await Promise.all([this.core.holders(K.cycles), this.core.holders(K.improve), this.core.holders(K.complaints)]);
    return this.prisma.$transaction(async (tx) => {
      const [{ locked }] = await tx.$queryRaw<Array<{ locked: boolean }>>`SELECT pg_try_advisory_xact_lock(${LOCK_ID}) AS locked`; if (!locked) return 0; let sent = 0;
      const open = await tx.qaAssessment.findMany({ where: { status: { in: PENDING_UNIT }, cycle: { status: 'LAUNCHED' } }, include: { unit: true, cycle: { select: { title: true } } } });
      for (const x of open) {
        const due = day(x.dueOn)!; const stage = reminderStage(due, today); if (stage === null || !(await this.once(tx, `A:${x.id}:${due}:${stage}`))) continue; const left = daysBetween(today, due); const body = trLater('quality:titleLeftDueDue', { title: x.cycle.title, left: reminderMessage(left), due: showDay(due) });
        // من بيده التقييم الآن، والمدير أيضاً عند اقتراب الموعد أو التأخر.
        const to = x.status === 'UNIT_REVIEW' ? [x.unit.managerId] : left <= 1 ? [x.unit.officerId, x.unit.managerId] : [x.unit.officerId];
        await this.core.notify(tx, to, stage < 0 ? trLater('quality:theQualityAssessmentIsOverdue') : trLater('quality:theQualityAssessmentIsDueSoon'), body, `${LINK.unit}?a=${x.id}`); if (stage < 0) await this.core.notify(tx, cycleStaff, trLater('quality:aUnitIsLateWithItsAssessment'), trLater('common:namedText', { name: x.unit.nameAr, text: body }), `${LINK.office}?tab=cycles&a=${x.id}`); sent += 1;
      }
      const units = new Map((await tx.qaUnit.findMany()).map((u) => [u.id, u]));
      for (const x of await tx.qaAction.findMany({ where: { status: { in: ['PLANNED', 'IN_PROGRESS'] }, finding: { status: 'OPEN' } }, include: { finding: true } })) {
        const due = day(x.dueOn)!; const stage = reminderStage(due, today); if (stage === null || !(await this.once(tx, `P:${x.id}:${due}:${stage}`))) continue; const u = units.get(x.finding.unitId); const body = trLater('quality:titleWithReminder', { title: x.title, reminder: reminderMessage(daysBetween(today, due)) });
        await this.core.notify(tx, stage < 0 ? [x.ownerId, u?.managerId] : [x.ownerId], stage < 0 ? trLater('quality:anImprovementActionIsOverdue') : trLater('quality:anImprovementActionIsDueSoon'), body, `${LINK.unit}?tab=improve`); if (stage < 0) await this.core.notify(tx, improveStaff, trLater('quality:overdueImprovementAction'), trLater('common:namedText', { name: u?.nameAr ?? '', text: body }), `${LINK.office}?tab=improve`); sent += 1;
      }
      for (const c of await tx.qaComplaint.findMany({ where: { anonymous: true, status: 'NEW' }, select: { id: true, number: true } })) if (await this.once(tx, `C:${c.id}`)) { await this.core.notify(tx, complaintStaff, trLater('quality:anonymousComplaintOrSuggestion'), c.number, `${LINK.office}?tab=complaints&c=${c.id}`); sent += 1; }
      for (const s of await tx.qaComplaintStep.findMany({ where: { kind: 'INFO', complaint: { anonymous: true, status: { in: ['NEW', 'IN_REVIEW', 'REFERRED'] } } }, select: { id: true, complaint: { select: { id: true, number: true } } } })) if (await this.once(tx, `I:${s.id}`)) { await this.core.notify(tx, complaintStaff, trLater('quality:additionToAComplaint'), s.complaint.number, `${LINK.office}?tab=complaints&c=${s.complaint.id}`); sent += 1; }
      return sent;
    }, { timeout: 60_000 });
  }
}
