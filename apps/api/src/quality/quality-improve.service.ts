import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { dateNeed, day, need, numOrNull, text } from '../hr/hr-core.service.js';
import { K, LINK, OFFICE, QualityCoreService, type Body } from './quality-core.service.js';
import { showDay } from './quality-calc.js';

const OPEN = ['PLANNED', 'IN_PROGRESS']; const WAITING = [...OPEN, 'DONE'];
const FULL = { finding: true } as const;

// التحسين المستمر: ملاحظة أو فجوة ← خطة تحسين ← تنفيذ ← تحقق المكتب من الفاعلية ← إغلاق.

@Injectable()
export class QualityImproveService {
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService) {}

  async rows(a: Actor, where: Prisma.QaFindingWhereInput, take = 300) {
    const today = this.core.today(); const keys = await this.core.keys(a);
    const [rows, units] = await Promise.all([this.prisma.qaFinding.findMany({ where, include: { actions: { orderBy: { createdAt: 'asc' } } }, orderBy: [{ status: 'desc' }, { createdAt: 'desc' }], take }), this.prisma.qaUnit.findMany()]); const by = new Map(units.map((u) => [u.id, u]));
    const docs = await this.prisma.qaDocument.findMany({ where: { actionId: { in: rows.flatMap((r) => r.actions.map((x) => x.id)) } }, select: { id: true, actionId: true, title: true, status: true } });
    return rows.map((f) => {
      const u = by.get(f.unitId); const side = u ? this.core.sideOf(a, u) : null; const improve = keys.has(K.improve); const open = f.status === 'OPEN';
      return {
        id: f.id, number: f.number, unitId: f.unitId, unit: u?.nameAr ?? '', kind: f.kind, severity: f.severity, title: f.title, description: f.description, status: f.status, by: f.createdByName, on: day(f.createdAt), closedOn: day(f.closedAt), assessmentId: f.assessmentId,
        can: { edit: improve && open, plan: open && (improve || Boolean(side)), close: improve && open && !f.actions.some((x) => WAITING.includes(x.status)) },
        actions: f.actions.map((x) => { const mine = x.ownerId === a.id; const dueOn = day(x.dueOn)!; return { id: x.id, title: x.title, ownerId: x.ownerId, owner: x.ownerName, dueOn, status: x.status, progress: x.progress, late: OPEN.includes(x.status) && dueOn < today, result: x.result, doneOn: day(x.doneAt), verifiedBy: x.verifiedByName, verifiedOn: day(x.verifiedAt), verifyNote: x.verifyNote, docs: docs.filter((d) => d.actionId === x.id).map((d) => ({ id: d.id, title: d.title, status: d.status })), can: { edit: open && OPEN.includes(x.status) && (improve || Boolean(side)), progress: open && OPEN.includes(x.status) && (mine || Boolean(side) || improve), verify: open && x.status === 'DONE' && improve && !side && !mine } }; }),
      };
    });
  }
  async list(a: Actor, q: Record<string, string | undefined>) {
    await this.core.need(a, ...OFFICE);
    return this.rows(a, { ...(q.unit ? { unitId: q.unit } : {}), ...(['OPEN', 'CLOSED'].includes(q.status ?? '') ? { status: q.status } : {}), ...(['HIGH', 'MEDIUM', 'LOW'].includes(q.severity ?? '') ? { severity: q.severity } : {}) });
  }

  async saveFinding(a: Actor, b: Body, id?: string) {
    await this.core.need(a, K.improve); const old = id ? await this.prisma.qaFinding.findUnique({ where: { id } }) : null; if (id && !old) throw new NotFoundException(tr('quality:theFindingDoesNotExist')); if (old && old.status !== 'OPEN') throw new ConflictException(tr('quality:theFindingIsClosedSoItCannot'));
    const unit = await this.core.unit(old?.unitId ?? need(b.unitId, 'الوحدة', 60)); const data = { title: need(b.title, 'عنوان الملاحظة', 300), description: text(b.description, 2000), kind: b.kind === 'GAP' ? 'GAP' : 'OBSERVATION', severity: ['HIGH', 'MEDIUM', 'LOW'].includes(String(b.severity)) ? String(b.severity) : 'MEDIUM' }; const by = await this.core.nameOf(a.id);
    return this.prisma.$transaction(async (tx) => {
      const f = id ? await tx.qaFinding.update({ where: { id }, data }) : await tx.qaFinding.create({ data: { ...data, number: await this.core.number(tx, 'qaFinding', 'QF'), unitId: unit.id, createdByName: by } });
      if (!id) await this.core.notify(tx, [unit.officerId, unit.managerId], trLater('quality:aNewQualityFindingForYourUnit'), data.title, `${LINK.unit}?tab=improve`); await this.core.log(tx, a, id ? 'QA_FINDING_UPDATED' : 'QA_FINDING_CREATED', 'QaFinding', f.id, { number: f.number, title: data.title, 'الوحدة': unit.nameAr }); return { id: f.id };
    });
  }
  async closeFinding(a: Actor, id: string, b: Body) {
    await this.core.need(a, K.improve); const f = await this.prisma.qaFinding.findUnique({ where: { id }, include: { actions: true } }); if (!f) throw new NotFoundException(tr('quality:theFindingDoesNotExist')); if (f.actions.some((x) => WAITING.includes(x.status))) throw new ConflictException(tr('quality:someActionsAreNotCompleteOrTheir')); const note = need(b.note, 'سبب الإغلاق', 500);
    await this.prisma.$transaction(async (tx) => { if (!(await tx.qaFinding.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: new Date() } })).count) throw new ConflictException(tr('quality:alreadyClosed')); await this.core.log(tx, a, 'QA_FINDING_CLOSED', 'QaFinding', id, { number: f.number, title: f.title, 'السبب': note }); }); return { ok: true };
  }

  // إجراءات الخطة تضعها الوحدة نفسها أو المكتب.
  async saveAction(a: Actor, findingId: string, b: Body, id?: string) {
    const f = await this.prisma.qaFinding.findUnique({ where: { id: findingId } }); if (!f) throw new NotFoundException(tr('quality:theFindingDoesNotExist')); const unit = await this.core.unit(f.unitId); if (!this.core.sideOf(a, unit) && !(await this.core.can(a, K.improve))) throw new ForbiddenException(tr('quality:thePlanIsSetByTheUnit')); if (f.status !== 'OPEN') throw new ConflictException(tr('quality:theFindingIsClosed'));
    const old = id ? await this.prisma.qaAction.findFirst({ where: { id, findingId } }) : null; if (id && !old) throw new NotFoundException(tr('common:theActionDoesNotExist')); if (old && !OPEN.includes(old.status)) throw new ConflictException(tr('quality:theActionIsCompleteSoItCannot'));
    const ownerId = need(b.ownerId, 'المسؤول عن التنفيذ', 60); if (!(await this.prisma.user.count({ where: { id: ownerId, status: 'ACTIVE', role: { code: { not: 'STUDENT' } } } }))) throw new BadRequestException(tr('quality:chooseAnActiveEmployeeAccount')); const ownerName = await this.core.nameOf(ownerId);
    const dueOn = dateNeed(b.dueOn, 'موعد الإنجاز'); if (day(dueOn)! < this.core.today() && day(dueOn) !== day(old?.dueOn)) throw new BadRequestException(tr('quality:theCompletionDateHasPassed')); const data = { title: need(b.title, 'الإجراء', 400), ownerId, ownerName, dueOn };
    return this.prisma.$transaction(async (tx) => {
      const x = id ? await tx.qaAction.update({ where: { id }, data }) : await tx.qaAction.create({ data: { ...data, findingId } }); if (ownerId !== old?.ownerId && ownerId !== a.id) await this.core.notify(tx, [ownerId], trLater('quality:anImprovementActionHasBeenAssignedTo'), trLater('quality:titleDueV1', { title: data.title, v1: showDay(day(dueOn)) }), `${LINK.unit}?tab=improve`);
      await this.core.log(tx, a, id ? 'QA_ACTION_UPDATED' : 'QA_ACTION_CREATED', 'QaAction', x.id, { number: f.number, title: data.title, 'المسؤول': ownerName, 'الموعد': day(dueOn), ...(old && day(old.dueOn) !== day(dueOn) ? { 'الموعد السابق': day(old.dueOn) } : {}) }); return { id: x.id };
    });
  }
  private async action(id: string) { const x = await this.prisma.qaAction.findUnique({ where: { id }, include: FULL }); if (!x) throw new NotFoundException(tr('common:theActionDoesNotExist')); return { x, unit: await this.core.unit(x.finding.unitId) }; }
  async progress(a: Actor, id: string, b: Body) {
    const { x, unit } = await this.action(id); if (x.ownerId !== a.id && !this.core.sideOf(a, unit) && !(await this.core.can(a, K.improve))) throw new ForbiddenException(tr('quality:thisActionBelongsToSomeoneElse'));
    const done = Boolean(b.done); const progress = done ? 100 : Math.round(numOrNull(b.progress, 'نسبة الإنجاز', 0, 100) ?? 0); const result = done ? need(b.result, 'نتيجة التنفيذ', 2000) : text(b.result, 2000) ?? x.result; const office = done ? await this.core.holders(K.improve) : [];
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.qaAction.updateMany({ where: { id, status: { in: OPEN }, finding: { status: 'OPEN' } }, data: { progress, result, status: done ? 'DONE' : progress ? 'IN_PROGRESS' : 'PLANNED', doneAt: done ? new Date() : null } })).count) throw new ConflictException(tr('quality:theActionIsNotInProgress'));
      if (done) await this.core.notify(tx, office, trLater('quality:anImprovementActionIsReadyForVerification'), `${unit.nameAr}: ${x.title}`, `${LINK.office}?tab=improve`); await this.core.log(tx, a, done ? 'QA_ACTION_DONE' : 'QA_ACTION_PROGRESS', 'QaAction', id, { number: x.finding.number, title: x.title, 'نسبة الإنجاز': `${progress}%` });
    }); return { ok: true };
  }
  // إن ثبتت الفاعلية ولم يبقَ إجراء معلّق أُغلقت الملاحظة تلقائياً، وإلا بقيت مفتوحة لإجراء جديد.
  async verify(a: Actor, id: string, b: Body) {
    await this.core.need(a, K.improve); const { x, unit } = await this.action(id); if (x.ownerId === a.id || this.core.sideOf(a, unit)) throw new ForbiddenException(tr('quality:youCannotVerifyAnActionThatYou')); const ok = Boolean(b.effective); const note = need(b.note, 'نتيجة التحقق', 1000); const by = await this.core.nameOf(a.id);
    return this.prisma.$transaction(async (tx) => {
      if (!(await tx.qaAction.updateMany({ where: { id, status: 'DONE' }, data: { status: ok ? 'EFFECTIVE' : 'INEFFECTIVE', verifiedByName: by, verifiedAt: new Date(), verifyNote: note } })).count) throw new ConflictException(tr('quality:theActionIsNotWaitingForVerification'));
      const closed = ok && !(await tx.qaAction.count({ where: { findingId: x.findingId, status: { in: WAITING } } })); if (closed) await tx.qaFinding.update({ where: { id: x.findingId }, data: { status: 'CLOSED', closedAt: new Date() } });
      await this.core.notify(tx, [x.ownerId, unit.officerId, unit.managerId], ok ? trLater('quality:theImprovementActionProvedEffective') : trLater('quality:theImprovementActionDidNotReachIts'), `${x.title}: ${note}`, `${LINK.unit}?tab=improve`); await this.core.log(tx, a, 'QA_ACTION_VERIFIED', 'QaAction', id, { number: x.finding.number, title: x.title, 'النتيجة': ok ? 'فعّال' : 'غير فعّال', ...(closed ? { 'الملاحظة': 'أُغلقت' } : {}) }); return { closed };
    });
  }
  async removeAction(a: Actor, id: string) {
    const { x, unit } = await this.action(id); if (!this.core.sideOf(a, unit) && !(await this.core.can(a, K.improve))) throw new ForbiddenException(tr('quality:thisActionBelongsToAnotherUnit')); if (await this.prisma.qaDocument.count({ where: { actionId: id } })) throw new ConflictException(tr('quality:theActionHasAttachedDocumentsSoIt'));
    await this.prisma.$transaction(async (tx) => { if (!(await tx.qaAction.deleteMany({ where: { id, status: 'PLANNED' } })).count) throw new ConflictException(tr('quality:theActionHasStartedSoItCannot')); await this.core.log(tx, a, 'QA_ACTION_DELETED', 'QaAction', id, { number: x.finding.number, title: x.title }); }); return { ok: true };
  }
}
