import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { dateNeed, day, need, text } from '../hr/hr-core.service.js';
import { EDITABLE, isLate, isRating, missing, onTime, scoreOf, showDay } from './quality-calc.js';
import { K, LINK, OFFICE, QualityCoreService, type Body, type Tx } from './quality-core.service.js';
import { METRICS, QualityMetricsService } from './quality-metrics.service.js';

const FULL = { unit: true, cycle: true, extensions: { orderBy: { createdAt: 'asc' as const } }, answers: true };
type Full = Prisma.QaAssessmentGetPayload<{ include: typeof FULL }>;
const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);
export interface DocRow { id: string; number: string; title: string; requirementId: string | null; status: string; version: number; versionId: string; fileName: string }

// دورات التقييم واستجابات الوحدات: إطلاق ← استكمال ← مراجعة المدير ← مراجعة المكتب ← اعتماد.
@Injectable()
export class QualityCyclesService {
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService, private readonly metrics: QualityMetricsService) {}

  /* ---------- الدورات ---------- */
  async list(a: Actor) {
    await this.core.need(a, ...OFFICE); const today = this.core.today();
    const rows = await this.prisma.qaCycle.findMany({ include: { assessments: { select: { status: true, dueOn: true, score: true } }, _count: { select: { requirements: true } } }, orderBy: { createdAt: 'desc' } });
    return rows.map((c) => {
      const scores = c.assessments.map((x) => x.score).filter((x): x is number => x !== null);
      return { ...this.head(c), requirements: c._count.requirements, units: c.assessments.length, approved: c.assessments.filter((x) => x.status === 'APPROVED').length, late: c.status === 'LAUNCHED' ? c.assessments.filter((x) => isLate({ status: x.status, dueOn: day(x.dueOn)! }, today)).length : 0, score: scores.length ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 10) / 10 : null };
    });
  }
  private head(c: Prisma.QaCycleGetPayload<object>) {
    return { id: c.id, number: c.number, title: c.title, coverage: c.coverage, kind: c.kind, reason: c.reason, periodFrom: day(c.periodFrom)!, periodTo: day(c.periodTo)!, dueOn: day(c.dueOn)!, status: c.status, unitIds: c.unitIds, standardIds: c.standardIds, createdBy: c.createdByName, launchedOn: day(c.launchedAt), closedOn: day(c.closedAt), closeNote: c.closeNote };
  }
  async get(a: Actor, id: string) {
    await this.core.need(a, ...OFFICE); const today = this.core.today();
    const c = await this.prisma.qaCycle.findUnique({ where: { id }, include: { requirements: { orderBy: { position: 'asc' } }, assessments: { include: { unit: true, answers: true, _count: { select: { extensions: true } } } } } }); if (!c) throw new NotFoundException(tr('quality:theCycleDoesNotExist'));
    const names = await this.core.names(c.assessments.flatMap((x) => [x.unit.officerId, x.unit.managerId])); const docs = await this.docs(c.assessments.map((x) => x.id));
    const rows = c.assessments.sort((x, y) => x.unit.position - y.unit.position || x.unit.nameAr.localeCompare(y.unit.nameAr, 'ar')).map((x) => {
      const mine = docs.get(x.id) ?? []; const ready = c.requirements.filter((r) => { const n = x.answers.find((q) => q.requirementId === r.id); return !missing(r, n ? { text: n.text, selfRating: n.selfRating, docs: mine.filter((d) => d.requirementId === r.id && d.status !== 'REJECTED').length } : undefined); }).length;
      const dueOn = day(x.dueOn)!; return { id: x.id, unit: x.unit.nameAr, officer: names.get(x.unit.officerId ?? '') ?? null, manager: names.get(x.unit.managerId ?? '') ?? null, status: x.status, dueOn, originalDueOn: day(x.originalDueOn), late: c.status === 'LAUNCHED' && isLate({ status: x.status, dueOn }, today), onTime: onTime({ dueOn, firstOnTime: x.firstOnTime }, today), extensions: x._count.extensions, ready, score: x.score };
    });
    return { ...this.head(c), requirements: c.requirements.map((r) => ({ id: r.id, code: r.code, standard: r.standard, axis: r.axis, title: r.title, weight: r.weight, evidenceRequired: r.evidenceRequired })), rows };
  }

  // المتطلبات المشمولة: المختار وما يتفرّع عنه، والموقوف (أو ما فوقه موقوف) لا يدخل.
  private async pickRequirements(ids: string[] | null) {
    const all = await this.prisma.qaStandard.findMany({ where: { isActive: true }, orderBy: [{ position: 'asc' }, { code: 'asc' }] }); const by = new Map(all.map((s) => [s.id, s])); const chosen = new Set(ids ?? []);
    const order = (id: string): number[] => { const s = by.get(id)!; return [...(s.parentId ? order(s.parentId) : []), s.position]; };
    const out = all.filter((s) => s.level === 3).flatMap((r) => { const axis = by.get(r.parentId ?? ''); const std = by.get(axis?.parentId ?? ''); return axis && std && (ids === null || [r.id, axis.id, std.id].some((x) => chosen.has(x))) ? [{ r, axis, std, at: order(r.id) }] : []; });
    return out.sort((x, y) => { for (let i = 0; i < 3; i += 1) if (x.at[i] !== y.at[i]) return x.at[i] - y.at[i]; return 0; });
  }
  private async pickUnits(c: { coverage: string; unitIds: string[] }) { return this.prisma.qaUnit.findMany({ where: { isActive: true, ...(c.coverage === 'FULL' ? {} : { id: { in: c.unitIds } }) } }); }

  async save(a: Actor, b: Body, id?: string) {
    await this.core.need(a, K.cycles);
    const old = id ? await this.prisma.qaCycle.findUnique({ where: { id } }) : null; if (id && !old) throw new NotFoundException(tr('quality:theCycleDoesNotExist')); if (old && old.status !== 'DRAFT') throw new ConflictException(tr('quality:theCycleHasBeenLaunchedSoIt'));
    const coverage = b.coverage === 'CUSTOM' ? 'CUSTOM' : 'FULL'; const kind = b.kind === 'EXCEPTIONAL' ? 'EXCEPTIONAL' : 'PERIODIC';
    const periodFrom = dateNeed(b.periodFrom, 'بداية فترة التقييم'); const periodTo = dateNeed(b.periodTo, 'نهاية فترة التقييم'); if (periodTo < periodFrom) throw new BadRequestException(tr('quality:thePeriodEndsBeforeItStarts'));
    const dueOn = dateNeed(b.dueOn, 'الموعد النهائي'); const unitIds = coverage === 'CUSTOM' ? list(b.unitIds) : []; const standardIds = coverage === 'CUSTOM' ? list(b.standardIds) : [];
    if (coverage === 'CUSTOM' && (!unitIds.length || !standardIds.length)) throw new BadRequestException(tr('quality:chooseTheUnitsAndStandardsCovered'));
    const data = { title: need(b.title, 'عنوان الدورة', 200), coverage, kind, reason: kind === 'EXCEPTIONAL' ? need(b.reason, 'سبب التقييم الاستثنائي', 500) : null, periodFrom, periodTo, dueOn, unitIds, standardIds }; const by = await this.core.nameOf(a.id);
    return this.prisma.$transaction(async (tx) => {
      const c = id ? await tx.qaCycle.update({ where: { id }, data }) : await tx.qaCycle.create({ data: { ...data, number: await this.core.number(tx, 'qaCycle', 'QE'), createdByName: by } });
      await this.core.log(tx, a, id ? 'QA_CYCLE_UPDATED' : 'QA_CYCLE_CREATED', 'QaCycle', c.id, { number: c.number, title: c.title }); return { id: c.id };
    });
  }
  async remove(a: Actor, id: string) {
    await this.core.need(a, K.cycles); const c = await this.prisma.qaCycle.findUnique({ where: { id } }); if (!c) throw new NotFoundException(tr('quality:theCycleDoesNotExist'));
    await this.prisma.$transaction(async (tx) => { if (!(await tx.qaCycle.deleteMany({ where: { id, status: 'DRAFT' } })).count) throw new ConflictException(tr('quality:theCycleHasBeenLaunchedSoIt2')); await this.core.log(tx, a, 'QA_CYCLE_DELETED', 'QaCycle', id, { number: c.number, title: c.title }); }); return { ok: true };
  }
  async launch(a: Actor, id: string, check = false) {
    await this.core.need(a, K.cycles); const c = await this.prisma.qaCycle.findUnique({ where: { id } }); if (!c) throw new NotFoundException(tr('quality:theCycleDoesNotExist'));
    if (day(c.dueOn)! < this.core.today()) throw new BadRequestException(tr('quality:theDeadlineHasPassedChangeItBefore'));
    const [reqs, units] = await Promise.all([this.pickRequirements(c.coverage === 'FULL' ? null : c.standardIds), this.pickUnits(c)]);
    if (!reqs.length) throw new BadRequestException(tr('quality:thereAreNoActiveRequirementsInThe')); if (!units.length) throw new BadRequestException(tr('quality:thereAreNoActiveUnitsCovered'));
    const names = await this.core.names(units.flatMap((u) => [u.officerId, u.managerId])); const lacking = units.filter((u) => !names.has(u.officerId ?? '') || !names.has(u.managerId ?? ''));
    if (lacking.length) throw new BadRequestException(tr('quality:assignAQualityOfficerAndAManager', { v0: lacking.map((u) => u.nameAr).join(tr('common:listSeparator')) }));
    if (check) return { units: units.length, requirements: reqs.length };
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.qaCycle.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'LAUNCHED', launchedAt: new Date() } })).count) throw new ConflictException(tr('quality:thisCycleHasAlreadyBeenLaunched'));
      await tx.qaRequirement.createMany({ data: reqs.map(({ r, axis, std }, i) => ({ cycleId: id, standardId: r.id, code: r.code, standard: std.title, axis: axis.title, title: r.title, evidence: r.evidence, evidenceRequired: r.evidenceRequired, metric: r.metric, weight: r.weight, position: i })) });
      await tx.qaAssessment.createMany({ data: units.map((u) => ({ cycleId: id, unitId: u.id, dueOn: c.dueOn, originalDueOn: c.dueOn })) });
      await this.core.notify(tx, units.map((u) => u.officerId), trLater('quality:aNewQualityAssessmentForYourUnit'), trLater('quality:titleDeadlineV1', { title: c.title, v1: showDay(day(c.dueOn)) }), LINK.unit); await this.core.notify(tx, units.map((u) => u.managerId), trLater('quality:aQualityAssessmentHasStartedForYour'), trLater('quality:titleTheQualityOfficerCompletesItThen', { title: c.title }), LINK.unit);
      await this.core.log(tx, a, 'QA_CYCLE_LAUNCHED', 'QaCycle', id, { number: c.number, title: c.title, 'عدد الوحدات': units.length, 'عدد المتطلبات': reqs.length });
    }); return { units: units.length, requirements: reqs.length };
  }
  async close(a: Actor, id: string, b: Body) {
    await this.core.need(a, K.cycles); const c = await this.prisma.qaCycle.findUnique({ where: { id }, include: { assessments: { select: { status: true } } } }); if (!c) throw new NotFoundException(tr('quality:theCycleDoesNotExist'));
    const left = c.assessments.filter((x) => x.status !== 'APPROVED').length; const note = left ? need(b.note, tr('quality:reasonForClosingEarly', { count: left }), 500) : text(b.note, 500);
    await this.prisma.$transaction(async (tx) => { if (!(await tx.qaCycle.updateMany({ where: { id, status: 'LAUNCHED' }, data: { status: 'CLOSED', closedAt: new Date(), closeNote: note } })).count) throw new ConflictException(tr('quality:onlyARunningCycleCanBeClosed')); await this.core.log(tx, a, 'QA_CYCLE_CLOSED', 'QaCycle', id, { number: c.number, title: c.title, 'وحدات لم تكتمل': left, ...(note ? { 'السبب': note } : {}) }); }); return { ok: true };
  }

  /* ---------- تقييم وحدة ---------- */
  async docs(assessmentIds: string[]) {
    const rows = await this.prisma.qaDocument.findMany({ where: { assessmentId: { in: assessmentIds } }, include: { versions: { orderBy: { version: 'desc' }, take: 1, select: { id: true, version: true, fileName: true } } }, orderBy: { createdAt: 'asc' } });
    const out = new Map<string, DocRow[]>(); for (const d of rows) { const v = d.versions[0]; if (!v) continue; const row = { id: d.id, number: d.number, title: d.title, requirementId: d.requirementId, status: d.status, version: v.version, versionId: v.id, fileName: v.fileName }; const own = out.get(d.assessmentId!); if (own) own.push(row); else out.set(d.assessmentId!, [row]); } return out;
  }
  async open(a: Actor, id: string) {
    const x = await this.prisma.qaAssessment.findUnique({ where: { id }, include: FULL }); if (!x) throw new NotFoundException(tr('quality:theAssessmentDoesNotExist'));
    const side = this.core.sideOf(a, x.unit); const keys = await this.core.keys(a); const office = OFFICE.some((k) => keys.has(k)); if (!side && !office) throw new ForbiddenException(tr('quality:thisAssessmentBelongsToAnotherUnit'));
    return { x, side, keys, office, live: x.cycle.status === 'LAUNCHED' };
  }
  async detail(a: Actor, id: string) {
    const { x, side, keys, office, live } = await this.open(a, id); const [reqs, docMap, names] = await Promise.all([this.prisma.qaRequirement.findMany({ where: { cycleId: x.cycleId }, orderBy: { position: 'asc' } }), this.docs([id]), this.core.names([x.unit.officerId, x.unit.managerId])]);
    const docs = docMap.get(id) ?? []; const period = { from: day(x.cycle.periodFrom)!, to: day(x.cycle.periodTo)! }; const frozen = x.snapshot as { values?: Record<string, number | null> } | null;
    const values = frozen?.values ?? (reqs.some((r) => r.metric) || x.unit.moduleKey || x.unit.collegeId ? await this.metrics.values(x.unit, period) : {}); const today = this.core.today(); const dueOn = day(x.dueOn)!;
    // تقدير المكتب وملاحظاته لا تظهر للوحدة قبل أن يعيد التقييم أو يعتمده.
    const seen = (office && !side) || ['RETURNED', 'APPROVED'].includes(x.status) || (x.status === 'UNIT_REVIEW' && !!x.firstSubmitAt); const own = side !== null; const s = x.status;
    const items = reqs.map((r) => {
      const n = x.answers.find((q) => q.requirementId === r.id); const files = docs.filter((d) => d.requirementId === r.id); const value = r.metric ? values[r.metric] ?? null : null;
      return { id: r.id, code: r.code, standard: r.standard, axis: r.axis, title: r.title, evidence: r.evidence, evidenceRequired: r.evidenceRequired, weight: r.weight, metric: r.metric ? { label: METRICS[r.metric]?.label ?? '', suffix: METRICS[r.metric]?.suffix ?? '', empty: METRICS[r.metric]?.empty ?? null, value } : null, text: n?.text ?? null, selfRating: n?.selfRating ?? null, rating: seen ? n?.rating ?? null : null, reviewNote: seen ? n?.reviewNote ?? null : null, docs: files, missing: missing(r, n ? { text: n.text, selfRating: n.selfRating, docs: files.filter((d) => d.status !== 'REJECTED').length } : undefined) };
    });
    return {
      id: x.id, cycle: { id: x.cycleId, number: x.cycle.number, title: x.cycle.title, status: x.cycle.status, periodFrom: period.from, periodTo: period.to }, unit: x.unit.nameAr, officer: names.get(x.unit.officerId ?? '') ?? null, manager: names.get(x.unit.managerId ?? '') ?? null, side,
      status: s, dueOn, originalDueOn: day(x.originalDueOn), late: live && isLate({ status: s, dueOn }, today), note: x.note, score: x.score, draftScore: seen ? scoreOf(items) : null, submittedOn: day(x.submittedAt), reviewedBy: x.reviewedByName, reviewedOn: day(x.reviewedAt), approvedBy: x.approvedByName, approvedOn: day(x.approvedAt),
      data: Object.entries(values).map(([k, value]) => ({ key: k, label: METRICS[k]?.label ?? '', suffix: METRICS[k]?.suffix ?? '', empty: METRICS[k]?.empty ?? null, value })), extensions: x.extensions.map((e) => ({ id: e.id, from: day(e.fromDay), to: day(e.toDay), reason: e.reason, by: e.byName, on: day(e.createdAt), overdue: day(e.createdAt)! > day(e.fromDay)! })), items,
      // بانتظار اعتماد لا يملكه أحد سوى من راجعه أو يتبع الوحدة.
      noApprover: live && s === 'REVIEWED' && !(await this.approvers(x, x.reviewedById)).length,
      can: {
        edit: live && side === 'OFFICER' && EDITABLE.includes(s), manager: live && side === 'MANAGER' && s === 'UNIT_REVIEW', rate: live && !own && s === 'SUBMITTED' && keys.has(K.review),
        approve: live && !own && s === 'REVIEWED' && keys.has(K.approve) && x.reviewedById !== a.id, unreview: live && !own && s === 'REVIEWED' && (keys.has(K.approve) || (keys.has(K.review) && x.reviewedById === a.id)), extend: live && s !== 'APPROVED' && keys.has(K.cycles),
        ownReview: s === 'REVIEWED' && keys.has(K.approve) && x.reviewedById === a.id,
      },
    };
  }

  private guard(live: boolean) { if (!live) throw new ConflictException(tr('quality:theAssessmentCycleIsClosed')); }
  // ينقل الحالة فقط إن لم يغيّرها أحد في هذه اللحظة.
  private async move(tx: Tx, id: string, from: string[], data: Prisma.QaAssessmentUpdateManyMutationInput) { if (!(await tx.qaAssessment.updateMany({ where: { id, status: { in: from } }, data })).count) throw new ConflictException(tr('quality:theAssessmentStatusHasChangedRefreshThe')); }
  private what(x: Full) { return { title: `${x.unit.nameAr} — ${x.cycle.title}`, number: x.cycle.number }; }

  async saveAnswers(a: Actor, id: string, b: Body) {
    const { x, side, live } = await this.open(a, id); this.guard(live); if (side !== 'OFFICER') throw new ForbiddenException(tr('quality:completionIsForTheUnitsQualityOfficer')); if (!EDITABLE.includes(x.status)) throw new ConflictException(tr('quality:theAssessmentIsNotBeingCompleted'));
    const rows = Array.isArray(b.answers) ? (b.answers as Body[]) : []; const ids = new Set((await this.prisma.qaRequirement.findMany({ where: { cycleId: x.cycleId }, select: { id: true } })).map((r) => r.id));
    const data = rows.map((r) => { const requirementId = String(r.requirementId ?? ''); if (!ids.has(requirementId)) throw new BadRequestException(tr('quality:aRequirementIsNotPartOfThis')); if (r.selfRating && !isRating(r.selfRating)) throw new BadRequestException(tr('quality:theRatingIsNotValid')); return { requirementId, text: text(r.text, 4000), selfRating: (r.selfRating as string) || null }; });
    await this.prisma.$transaction(async (tx) => {
      await this.move(tx, id, EDITABLE, { updatedAt: new Date() });
      for (const { requirementId, ...d } of data) await tx.qaAnswer.upsert({ where: { assessmentId_requirementId: { assessmentId: id, requirementId } }, update: d, create: { assessmentId: id, requirementId, ...d } });
      await this.core.log(tx, a, 'QA_ANSWERS_SAVED', 'QaAssessment', id, { ...this.what(x), 'عدد المتطلبات': data.length });
    }); return { ok: true };
  }
  private async complete(x: Full) {
    const [reqs, docs] = await Promise.all([this.prisma.qaRequirement.findMany({ where: { cycleId: x.cycleId }, orderBy: { position: 'asc' } }), this.docs([x.id])]); const own = docs.get(x.id) ?? [];
    const lacking = reqs.flatMap((r) => { const n = x.answers.find((q) => q.requirementId === r.id); const m = missing(r, n ? { text: n.text, selfRating: n.selfRating, docs: own.filter((d) => d.requirementId === r.id && d.status !== 'REJECTED').length } : undefined); return m ? [`${r.code}: ${m}`] : []; });
    if (lacking.length) throw new BadRequestException(tr('quality:incompleteRequirementsRemainingLengthV1V2', { length: lacking.length, v1: lacking.slice(0, 4).join(tr('common:listSeparator')), v2: lacking.length > 4 ? '…' : '' }));
    return { reqs, docs: own };
  }
  private async approvers(x: Full, reviewer: string | null) { return (await this.core.holders(K.approve)).filter((u) => u !== reviewer && u !== x.unit.officerId && u !== x.unit.managerId); }
  // check: فحص النواقص فقط قبل أن تسأل الصفحة عن التأكيد.
  async forward(a: Actor, id: string, check = false) {
    const { x, side, live } = await this.open(a, id); this.guard(live); if (side !== 'OFFICER') throw new ForbiddenException(tr('quality:submissionIsForTheUnitsQualityOfficer')); if (!(await this.core.names([x.unit.managerId])).size) throw new BadRequestException(tr('quality:noManagerIsAssignedToThisUnit2')); if (!EDITABLE.includes(x.status)) throw new ConflictException(tr('quality:theAssessmentIsNotBeingCompleted')); await this.complete(x); if (check) return { ok: true };
    await this.prisma.$transaction(async (tx) => { await this.move(tx, id, EDITABLE, { status: 'UNIT_REVIEW' }); await this.core.notify(tx, [x.unit.managerId], trLater('quality:anAssessmentIsReadyForYourReview'), this.what(x).title, `${LINK.unit}?a=${id}`); await this.core.log(tx, a, 'QA_SENT_TO_MANAGER', 'QaAssessment', id, this.what(x)); }); return { ok: true };
  }
  async managerDecide(a: Actor, id: string, b: Body) {
    const { x, side, live } = await this.open(a, id); this.guard(live); if (side !== 'MANAGER') throw new ForbiddenException(tr('quality:thisStepIsForTheUnitManager')); const submit = Boolean(b.submit); const link = `${LINK.unit}?a=${id}`;
    if (!submit) {
      const note = need(b.note, 'سبب الإعادة', 1000);
      await this.prisma.$transaction(async (tx) => { await this.move(tx, id, ['UNIT_REVIEW'], { status: x.firstSubmitAt ? 'RETURNED' : 'OPEN', note }); await this.core.notify(tx, [x.unit.officerId], trLater('quality:theUnitManagerReturnedTheAssessmentTo'), note, link); await this.core.log(tx, a, 'QA_MANAGER_RETURNED', 'QaAssessment', id, { ...this.what(x), 'السبب': note }); }); return { ok: true };
    }
    if (x.status !== 'UNIT_REVIEW') throw new ConflictException(tr('quality:theAssessmentStatusHasChangedRefreshThe')); await this.complete(x); if (b.check) return { ok: true }; const now = new Date(); const inTime = this.core.today() <= day(x.dueOn)!; const office = await this.core.holders(K.review);
    await this.prisma.$transaction(async (tx) => {
      await this.move(tx, id, ['UNIT_REVIEW'], { status: 'SUBMITTED', submittedAt: now, note: null, ...(x.firstSubmitAt ? {} : { firstSubmitAt: now, firstOnTime: x.firstOnTime ?? inTime }) });
      await this.core.notify(tx, office, trLater('quality:anAssessmentHasArrivedForReview'), this.what(x).title, `${LINK.office}?tab=cycles&a=${id}`); await this.core.log(tx, a, 'QA_SUBMITTED', 'QaAssessment', id, { ...this.what(x), ...(inTime ? {} : { 'ملاحظة': 'أُرسل بعد الموعد' }) });
    }); return { ok: true };
  }

  /* ---------- المكتب: مراجعة ثم اعتماد ---------- */
  private async reviewer(a: Actor, id: string) { const o = await this.open(a, id); this.guard(o.live); if (!o.keys.has(K.review)) throw new ForbiddenException(tr('quality:reviewIsForThoseWithReviewPermission')); if (o.side) throw new ForbiddenException(tr('quality:youCannotReviewYourOwnUnitsAssessment')); if (o.x.status !== 'SUBMITTED') throw new ConflictException(tr('quality:theAssessmentIsNotUnderTheOffices')); return o.x; }
  async rate(a: Actor, id: string, b: Body) {
    const x = await this.reviewer(a, id); const rows = Array.isArray(b.ratings) ? (b.ratings as Body[]) : []; const ids = new Set((await this.prisma.qaRequirement.findMany({ where: { cycleId: x.cycleId }, select: { id: true } })).map((r) => r.id));
    const data = rows.map((r) => { const requirementId = String(r.requirementId ?? ''); if (!ids.has(requirementId)) throw new BadRequestException(tr('quality:aRequirementIsNotPartOfThis')); if (r.rating && !isRating(r.rating)) throw new BadRequestException(tr('quality:theRatingIsNotValid')); return { requirementId, rating: (r.rating as string) || null, reviewNote: text(r.reviewNote, 2000) }; });
    await this.prisma.$transaction(async (tx) => { await this.move(tx, id, ['SUBMITTED'], { updatedAt: new Date() }); for (const { requirementId, ...d } of data) await tx.qaAnswer.upsert({ where: { assessmentId_requirementId: { assessmentId: id, requirementId } }, update: d, create: { assessmentId: id, requirementId, ...d } }); await this.core.log(tx, a, 'QA_RATED', 'QaAssessment', id, { ...this.what(x), 'عدد المتطلبات': data.length }); }); return { ok: true };
  }
  async returnToUnit(a: Actor, id: string, b: Body) {
    const x = await this.reviewer(a, id); const note = need(b.note, 'النواقص المطلوبة', 2000); const dueOn = b.dueOn ? dateNeed(b.dueOn, 'الموعد الجديد') : null; const today = this.core.today();
    if (dueOn && day(dueOn)! < today) throw new BadRequestException(tr('quality:theNewDateHasPassed')); if (!dueOn && day(x.dueOn)! < today) throw new BadRequestException(tr('quality:theUnitsDeadlineHasPassedSoSet')); const by = await this.core.nameOf(a.id);
    await this.prisma.$transaction(async (tx) => {
      await this.move(tx, id, ['SUBMITTED'], { status: 'RETURNED', note, ...(dueOn ? { dueOn } : {}) });
      if (dueOn && day(dueOn) !== day(x.dueOn)) await tx.qaExtension.create({ data: { assessmentId: id, fromDay: x.dueOn, toDay: dueOn, reason: 'موعد استكمال النواقص بعد مراجعة المكتب', byId: a.id, byName: by } });
      await this.core.notify(tx, [x.unit.officerId, x.unit.managerId], trLater('quality:theQualityOfficeReturnedTheAssessmentTo'), note, `${LINK.unit}?a=${id}`); await this.core.log(tx, a, 'QA_RETURNED', 'QaAssessment', id, { ...this.what(x), 'النواقص': note, ...(dueOn ? { 'الموعد الجديد': day(dueOn) } : {}) });
    }); return { ok: true };
  }
  async finishReview(a: Actor, id: string, check = false) {
    const x = await this.reviewer(a, id); const [n, docs] = await Promise.all([this.prisma.qaRequirement.findMany({ where: { cycleId: x.cycleId }, select: { id: true, code: true }, orderBy: { position: 'asc' } }), this.docs([id])]);
    const unrated = n.filter((r) => !isRating(x.answers.find((q) => q.requirementId === r.id)?.rating)); if (unrated.length) throw new BadRequestException(tr('quality:rateAllTheRequirementsFirstRemainingV0', { v0: unrated.slice(0, 6).map((r) => r.code).join(tr('common:listSeparator')), v1: unrated.length > 6 ? '…' : '' }));
    const pending = (docs.get(id) ?? []).filter((d) => d.status === 'PENDING'); if (pending.length) throw new BadRequestException(tr('quality:reviewTheAttachedEvidenceFirstRemainingV0', { v0: pending.slice(0, 4).map((d) => d.title).join(tr('common:listSeparator')), v1: pending.length > 4 ? '…' : '' }));
    const approvers = await this.approvers(x, a.id); if (check) return { ok: true, approvers: approvers.length }; const by = await this.core.nameOf(a.id);
    await this.prisma.$transaction(async (tx) => { await this.move(tx, id, ['SUBMITTED'], { status: 'REVIEWED', reviewedById: a.id, reviewedByName: by, reviewedAt: new Date() }); await this.core.notify(tx, approvers, trLater('quality:anAssessmentIsReadyForApproval'), this.what(x).title, `${LINK.office}?tab=cycles&a=${id}`); await this.core.log(tx, a, 'QA_REVIEWED', 'QaAssessment', id, this.what(x)); }); return { ok: true };
  }
  async unreview(a: Actor, id: string, b: Body) {
    const { x, side, keys, live } = await this.open(a, id); this.guard(live); if (side || !(keys.has(K.approve) || (keys.has(K.review) && x.reviewedById === a.id))) throw new ForbiddenException(tr('quality:youDoNotHavePermissionToReturn')); const note = need(b.note, 'سبب الإعادة إلى المراجعة', 1000);
    await this.prisma.$transaction(async (tx) => { await this.move(tx, id, ['REVIEWED'], { status: 'SUBMITTED', reviewedById: null, reviewedByName: null, reviewedAt: null }); await this.core.notify(tx, x.reviewedById === a.id ? [] : [x.reviewedById], trLater('quality:anAssessmentHasBeenReturnedToYou'), note, `${LINK.office}?tab=cycles&a=${id}`); await this.core.log(tx, a, 'QA_REVIEW_REOPENED', 'QaAssessment', id, { ...this.what(x), 'السبب': note }); }); return { ok: true };
  }
  // الاعتماد يثبّت لقطة كاملة: المتطلبات والاستجابات والتقديرات والأدلة بإصداراتها وبيانات الوحدة كما كانت لحظتها.
  async approve(a: Actor, id: string) {
    const { x, side, keys, live } = await this.open(a, id); this.guard(live); if (!keys.has(K.approve)) throw new ForbiddenException(tr('quality:approvalIsForThoseWithApprovalPermission')); if (side) throw new ForbiddenException(tr('quality:youCannotApproveYourOwnUnitsAssessment')); if (x.reviewedById === a.id) throw new ForbiddenException(tr('quality:youReviewedThisAssessmentYourselfSoSomeone')); if (x.status !== 'REVIEWED') throw new ConflictException(tr('quality:theAssessmentIsNotWaitingForApproval'));
    const [reqs, docMap, values, by] = await Promise.all([this.prisma.qaRequirement.findMany({ where: { cycleId: x.cycleId }, orderBy: { position: 'asc' } }), this.docs([id]), this.metrics.values(x.unit, { from: day(x.cycle.periodFrom)!, to: day(x.cycle.periodTo)! }), this.core.nameOf(a.id)]); const docs = docMap.get(id) ?? [];
    const items = reqs.map((r) => { const n = x.answers.find((q) => q.requirementId === r.id); return { requirementId: r.id, code: r.code, standard: r.standard, axis: r.axis, title: r.title, weight: r.weight, metric: r.metric, value: r.metric ? values[r.metric] ?? null : null, text: n?.text ?? null, selfRating: n?.selfRating ?? null, rating: n?.rating ?? null, reviewNote: n?.reviewNote ?? null, docs: docs.filter((d) => d.requirementId === r.id).map((d) => ({ number: d.number, title: d.title, version: d.version, versionId: d.versionId, status: d.status })) }; });
    const score = scoreOf(items); const now = new Date(); const gaps = items.filter((i) => i.rating === 'NOT_MET' || i.rating === 'PARTIAL');
    await this.prisma.$transaction(async (tx) => {
      await this.move(tx, id, ['REVIEWED'], { status: 'APPROVED', approvedAt: now, approvedByName: by, score, snapshot: { at: now.toISOString(), unit: x.unit.nameAr, values, items, dueOn: day(x.dueOn), originalDueOn: day(x.originalDueOn), reviewedBy: x.reviewedByName, approvedBy: by, score } });
      // كل متطلب غير مكتمل يصير فجوة تنتظر خطة تحسين.
      for (const g of gaps) await tx.qaFinding.create({ data: { number: await this.core.number(tx, 'qaFinding', 'QF'), unitId: x.unitId, assessmentId: id, requirementId: g.requirementId, kind: 'GAP', severity: g.rating === 'NOT_MET' ? 'HIGH' : 'MEDIUM', title: `${g.code} ${g.title}`.slice(0, 300), description: g.reviewNote, createdByName: by } });
      await this.core.notify(tx, [x.unit.officerId, x.unit.managerId], trLater('quality:yourUnitsAssessmentHasBeenApproved'), trLater('quality:approvedCycleSummary', { title: x.cycle.title, score: score === null ? '' : trLater('quality:scoreScore', { score }), gaps: gaps.length ? trLater('quality:gapsThatNeedAnImprovementPlanLength', { length: gaps.length }) : '' }), `${LINK.unit}?a=${id}`); await this.core.log(tx, a, 'QA_APPROVED', 'QaAssessment', id, { ...this.what(x), 'النتيجة': score ?? '—', 'فجوات': gaps.length });
    }); return { score, gaps: gaps.length };
  }
  // تمديد موعد وحدة واحدة دون غيرها، بسبب مسجَّل.
  async extend(a: Actor, id: string, b: Body) {
    const { x, keys, live } = await this.open(a, id); this.guard(live); if (!keys.has(K.cycles)) throw new ForbiddenException(tr('quality:extensionIsForThoseWhoManageThe')); if (x.status === 'APPROVED') throw new ConflictException(tr('quality:theAssessmentHasBeenApproved'));
    const toDay = dateNeed(b.dueOn, 'الموعد الجديد'); const reason = need(b.reason, 'سبب التمديد', 500); if (toDay <= x.dueOn) throw new BadRequestException(tr('common:theNewDateMustBeAfterThe')); if (day(toDay)! < this.core.today()) throw new BadRequestException(tr('quality:theNewDateHasPassed')); const by = await this.core.nameOf(a.id);
    // تمديد بعد فوات الموعد لا يمحو التأخير: يبقى محسوباً في الالتزام بالمواعيد.
    const missed = x.firstOnTime === null && isLate({ status: x.status, dueOn: day(x.dueOn)! }, this.core.today());
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.qaAssessment.updateMany({ where: { id, dueOn: x.dueOn, status: { not: 'APPROVED' } }, data: { dueOn: toDay, ...(missed ? { firstOnTime: false } : {}) } })).count) throw new ConflictException(tr('quality:theDateOrStatusHasChangedRefresh'));
      await tx.qaExtension.create({ data: { assessmentId: id, fromDay: x.dueOn, toDay, reason, byId: a.id, byName: by } }); await this.core.notify(tx, [x.unit.officerId, x.unit.managerId], trLater('quality:theAssessmentDeadlineHasBeenExtended'), trLater('quality:titleNewDateV1', { title: x.cycle.title, v1: showDay(day(toDay)) }), `${LINK.unit}?a=${id}`); await this.core.log(tx, a, 'QA_EXTENDED', 'QaAssessment', id, { ...this.what(x), 'الموعد السابق': day(x.dueOn), 'الموعد الجديد': day(toDay), 'السبب': reason });
    }); return { ok: true };
  }
}
