import { tr, trLater, trTerm } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { dateNeed, day, need, numOrNull, text } from '../hr/hr-core.service.js';
import { MODULE_NAME } from '../central/central-modules.service.js';
import { isFactModule } from '../central/central-facts.js';
import { achievement, kpiState } from './quality-calc.js';
import { K, LINK, OFFICE, QualityCoreService, type Body } from './quality-core.service.js';
import { metricKey, METRICS, QualityMetricsService, suits } from './quality-metrics.service.js';

const LEVEL = ['', 'المعيار', 'المحور', 'المتطلب'];
const monthOf = (d: string) => `${d.slice(0, 7)}-01`;

// إعدادات المكتب: الوحدات ومسؤولوها، المعايير، الأهداف ومؤشرات الأداء.
@Injectable()
export class QualitySetupService {
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService, private readonly metrics: QualityMetricsService) {}

  /* ---------- الوحدات ---------- */
  async units() {
    const rows = await this.prisma.qaUnit.findMany({ orderBy: [{ position: 'asc' }, { nameAr: 'asc' }], include: { _count: { select: { assessments: true } } } });
    const [names, colleges] = await Promise.all([this.core.names(rows.flatMap((r) => [r.officerId, r.managerId])), this.prisma.college.findMany({ select: { id: true, nameAr: true } })]);
    return rows.map((u) => ({
      id: u.id, name: u.nameAr, moduleKey: u.moduleKey, collegeId: u.collegeId, isActive: u.isActive, assessments: u._count.assessments,
      source: u.moduleKey ? MODULE_NAME[u.moduleKey as keyof typeof MODULE_NAME] ?? null : u.collegeId ? colleges.find((c) => c.id === u.collegeId)?.nameAr ?? null : null,
      officerId: names.has(u.officerId ?? '') ? u.officerId : null, officer: names.get(u.officerId ?? '') ?? null, managerId: names.has(u.managerId ?? '') ? u.managerId : null, manager: names.get(u.managerId ?? '') ?? null,
    }));
  }
  async options(a: Actor) {
    await this.core.need(a, ...OFFICE, K.complaints);
    const [units, colleges] = await Promise.all([this.units(), this.prisma.college.findMany({ where: { isActive: true }, select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } })]);
    return { keys: [...(await this.core.keys(a))], today: this.core.today(), units, colleges, modules: Object.entries(MODULE_NAME).filter(([k]) => isFactModule(k) && k !== 'quality').map(([key, label]) => ({ key, label })), metrics: Object.entries(METRICS).map(([key, m]) => ({ key, ...m })) };
  }
  // بحث عن حساب لتعيينه: موظفون نشطون فقط.
  async people(a: Actor, q?: string) {
    if (!(await this.core.myUnits(a)).length) await this.core.need(a, K.standards, K.improve, K.cycles); const s = text(q, 60);
    const rows = await this.prisma.user.findMany({ where: { status: 'ACTIVE', role: { code: { not: 'STUDENT' } }, ...(s ? { OR: [{ displayName: { contains: s, mode: 'insensitive' } }, { username: { contains: s, mode: 'insensitive' } }] } : {}) }, select: { id: true, displayName: true, username: true, email: true }, orderBy: { displayName: 'asc' }, take: 20 });
    return rows.map((u) => ({ id: u.id, name: u.displayName?.trim() || u.username || u.email, hint: u.username ?? undefined }));
  }
  async saveUnit(a: Actor, b: Body, id?: string) {
    await this.core.need(a, K.standards);
    const old = id ? await this.prisma.qaUnit.findUnique({ where: { id } }) : null; if (id && !old) throw new NotFoundException(tr('common:theUnitDoesNotExist'));
    const nameAr = need(b.name, 'اسم الوحدة', 120); const source = text(b.source, 80); let moduleKey: string | null = null; let collegeId: string | null = null;
    if (source?.startsWith('college:')) { collegeId = source.slice(8); if (!(await this.prisma.college.count({ where: { id: collegeId } }))) throw new BadRequestException(tr('common:theCollegeDoesNotExist')); }
    else if (source) { if (!isFactModule(source)) throw new BadRequestException(tr('common:unknownDataSource')); moduleKey = source; }
    const officerId = text(b.officerId, 60); const managerId = text(b.managerId, 60);
    if (officerId && officerId === managerId) throw new BadRequestException(tr('quality:theQualityOfficerAndTheUnitManager'));
    const people = [officerId, managerId].filter((x): x is string => Boolean(x));
    if ((await this.prisma.user.count({ where: { id: { in: people }, status: 'ACTIVE', role: { code: { not: 'STUDENT' } } } })) !== people.length) throw new BadRequestException(tr('quality:chooseAnActiveEmployeeAccount'));
    if (await this.prisma.qaUnit.count({ where: { nameAr, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('quality:thereIsAUnitWithThisName'));
    const data = { nameAr, moduleKey, collegeId, officerId, managerId, isActive: b.isActive === undefined ? old?.isActive ?? true : Boolean(b.isActive) }; const names = await this.core.names(people);
    return this.prisma.$transaction(async (tx) => {
      const u = id ? await tx.qaUnit.update({ where: { id }, data }) : await tx.qaUnit.create({ data: { ...data, position: 50 } });
      await this.core.log(tx, a, id ? 'QA_UNIT_UPDATED' : 'QA_UNIT_CREATED', 'QaUnit', u.id, { name: nameAr, 'مسؤول الجودة': names.get(officerId ?? '') ?? 'غير محدّد', 'مدير الوحدة': names.get(managerId ?? '') ?? 'غير محدّد' });
      if (officerId && officerId !== old?.officerId) await this.core.notify(tx, [officerId], trLater('quality:youHaveBeenAppointedAsAQuality'), trLater('quality:unitNamear', { nameAr }), LINK.unit);
      if (managerId && managerId !== old?.managerId) await this.core.notify(tx, [managerId], trLater('quality:youHaveBeenAppointedAsAUnit'), trLater('quality:unitNamear', { nameAr }), LINK.unit);
      return { id: u.id };
    });
  }

  /* ---------- المعايير ← المحاور ← المتطلبات ---------- */
  async standards(a: Actor) {
    await this.core.need(a, ...OFFICE);
    const rows = await this.prisma.qaStandard.findMany({ orderBy: [{ position: 'asc' }, { code: 'asc' }] });
    return rows.map((r) => ({ id: r.id, parentId: r.parentId, level: r.level, code: r.code, title: r.title, description: r.description, evidence: r.evidence, evidenceRequired: r.evidenceRequired, metric: r.metric, weight: r.weight, isActive: r.isActive }));
  }
  async saveStandard(a: Actor, b: Body, id?: string) {
    await this.core.need(a, K.standards);
    const old = id ? await this.prisma.qaStandard.findUnique({ where: { id } }) : null; if (id && !old) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    const parent = old ? null : b.parentId ? await this.prisma.qaStandard.findUnique({ where: { id: String(b.parentId) } }) : null;
    if (!old && b.parentId && !parent) throw new BadRequestException(tr('quality:theParentItemDoesNotExist'));
    const level = old?.level ?? (parent ? parent.level + 1 : 1); if (level > 3) throw new BadRequestException(tr('quality:nothingCanBranchFromARequirement'));
    const last = level === 3; const weight = last ? numOrNull(b.weight, 'الوزن', 1, 10) ?? 1 : 1;
    const parentId = old ? old.parentId : parent?.id ?? null; const siblings = old ? [] : await this.prisma.qaStandard.findMany({ where: { parentId }, select: { position: true } });
    const auto = `${parent ? `${parent.code}.` : ''}${siblings.length + 1}`; const code = text(b.code, 20) ?? old?.code ?? auto;
    if (await this.prisma.qaStandard.count({ where: { code, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('quality:theCodeCodeIsAlreadyUsed', { code }));
    const data = { code, title: need(b.title, tr('quality:textOf', { level: trTerm(LEVEL[level]) }), 400), description: text(b.description, 2000), evidence: last ? text(b.evidence, 1000) : null, evidenceRequired: last && Boolean(b.evidenceRequired), metric: last ? metricKey(b.metric) : null, weight: Math.round(weight) };
    return this.prisma.$transaction(async (tx) => {
      const s = id ? await tx.qaStandard.update({ where: { id }, data }) : await tx.qaStandard.create({ data: { ...data, level, parentId, position: Math.max(0, ...siblings.map((x) => x.position)) + 1 } });
      await this.core.log(tx, a, id ? 'QA_STANDARD_UPDATED' : 'QA_STANDARD_CREATED', 'QaStandard', s.id, { title: `${code} ${data.title}` }); return { id: s.id };
    });
  }
  // المستعمل بدورة سابقة يُوقف ولا يُحذف. الإيقاف يشمل ما تحته.
  async toggleStandard(a: Actor, id: string, b: Body) {
    await this.core.need(a, K.standards); const s = await this.prisma.qaStandard.findUnique({ where: { id } }); if (!s) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    const isActive = Boolean(b.isActive); const ids = [id]; for (let next = [id]; next.length;) { next = (await this.prisma.qaStandard.findMany({ where: { parentId: { in: next } }, select: { id: true } })).map((x) => x.id); ids.push(...next); }
    await this.prisma.$transaction(async (tx) => { await tx.qaStandard.updateMany({ where: { id: { in: ids } }, data: { isActive } }); await this.core.log(tx, a, isActive ? 'QA_STANDARD_ENABLED' : 'QA_STANDARD_DISABLED', 'QaStandard', id, { title: `${s.code} ${s.title}` }); }); return { ok: true };
  }
  async removeStandard(a: Actor, id: string) {
    await this.core.need(a, K.standards); const s = await this.prisma.qaStandard.findUnique({ where: { id }, include: { _count: { select: { children: true } } } }); if (!s) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    if (s._count.children) throw new ConflictException(tr('quality:deleteWhatBranchesFromItFirstOr'));
    if (await this.prisma.qaRequirement.count({ where: { standardId: id } })) throw new ConflictException(tr('quality:itWasUsedInAnAssessmentCycle'));
    await this.prisma.$transaction(async (tx) => { await tx.qaStandard.delete({ where: { id } }); await this.core.log(tx, a, 'QA_STANDARD_DELETED', 'QaStandard', id, { title: `${s.code} ${s.title}` }); }); return { ok: true };
  }

  /* ---------- الأهداف ومؤشرات الأداء ---------- */
  async plan(a: Actor) {
    await this.core.need(a, ...OFFICE);
    const [goals, kpis, units] = await Promise.all([this.prisma.qaGoal.findMany({ orderBy: { createdAt: 'asc' } }), this.prisma.qaKpi.findMany({ include: { readings: { orderBy: { month: 'asc' } } }, orderBy: { createdAt: 'asc' } }), this.core.unitNames()]);
    const view = kpis.map((k) => {
      const last = k.readings.at(-1); const value = last?.value ?? null; const p = achievement(k, value);
      return { id: k.id, goalId: k.goalId, unitId: k.unitId, unit: units.get(k.unitId ?? '') ?? null, title: k.title, suffix: k.suffix, direction: k.direction, baseline: k.baseline, target: k.target, metric: k.metric, metricLabel: k.metric ? METRICS[k.metric]?.label ?? null : null, isActive: k.isActive, value, month: day(last?.month)?.slice(0, 7) ?? null, percent: p, state: kpiState(p), readings: k.readings.map((r) => ({ id: r.id, month: day(r.month)!.slice(0, 7), value: r.value, note: r.note, auto: r.auto, by: r.byName })) };
    });
    const avg = (id: string): number | null => { const own = view.filter((k) => k.goalId === id && k.isActive && k.percent !== null).map((k) => k.percent!); const sub = goals.filter((g) => g.parentId === id).map((g) => avg(g.id)).filter((x): x is number => x !== null); const all = [...own, ...sub]; return all.length ? Math.round((all.reduce((x, y) => x + y, 0) / all.length) * 10) / 10 : null; };
    return { goals: goals.map((g) => ({ id: g.id, kind: g.kind, parentId: g.parentId, unitId: g.unitId, unit: units.get(g.unitId ?? '') ?? null, title: g.title, description: g.description, startsOn: day(g.startsOn), endsOn: day(g.endsOn), status: g.status, percent: avg(g.id) })), kpis: view };
  }
  async saveGoal(a: Actor, b: Body, id?: string) {
    await this.core.need(a, K.planning);
    const old = id ? await this.prisma.qaGoal.findUnique({ where: { id } }) : null; if (id && !old) throw new NotFoundException(tr('quality:theGoalDoesNotExist'));
    const kind = old?.kind ?? (b.kind === 'OPERATIONAL' ? 'OPERATIONAL' : 'STRATEGIC'); const parentId = kind === 'OPERATIONAL' ? text(b.parentId, 60) : null; const unitId = kind === 'OPERATIONAL' ? text(b.unitId, 60) : null;
    if (parentId && !(await this.prisma.qaGoal.count({ where: { id: parentId, kind: 'STRATEGIC' } }))) throw new BadRequestException(tr('quality:chooseAStrategicGoal')); if (unitId) await this.core.unit(unitId);
    const startsOn = dateNeed(b.startsOn, 'تاريخ البداية'); const endsOn = dateNeed(b.endsOn, 'تاريخ النهاية'); if (endsOn < startsOn) throw new BadRequestException(tr('common:theEndDateIsBeforeTheStart'));
    const status = ['ACTIVE', 'DONE', 'STOPPED'].includes(String(b.status)) ? String(b.status) : old?.status ?? 'ACTIVE'; const data = { kind, parentId, unitId, title: need(b.title, 'نص الهدف', 300), description: text(b.description, 2000), startsOn, endsOn, status };
    return this.prisma.$transaction(async (tx) => { const g = id ? await tx.qaGoal.update({ where: { id }, data }) : await tx.qaGoal.create({ data }); await this.core.log(tx, a, id ? 'QA_GOAL_UPDATED' : 'QA_GOAL_CREATED', 'QaGoal', g.id, { title: data.title }); return { id: g.id }; });
  }
  async removeGoal(a: Actor, id: string) {
    await this.core.need(a, K.planning); const g = await this.prisma.qaGoal.findUnique({ where: { id }, include: { _count: { select: { children: true, kpis: true } } } }); if (!g) throw new NotFoundException(tr('quality:theGoalDoesNotExist'));
    if (g._count.children || g._count.kpis) throw new ConflictException(tr('quality:theGoalHasSubGoalsOrIndicators'));
    await this.prisma.$transaction(async (tx) => { await tx.qaGoal.delete({ where: { id } }); await this.core.log(tx, a, 'QA_GOAL_DELETED', 'QaGoal', id, { title: g.title }); }); return { ok: true };
  }
  async saveKpi(a: Actor, b: Body, id?: string) {
    await this.core.need(a, K.planning);
    const old = id ? await this.prisma.qaKpi.findUnique({ where: { id }, include: { _count: { select: { readings: true } } } }) : null; if (id && !old) throw new NotFoundException(tr('quality:theIndicatorDoesNotExist'));
    const goalId = text(b.goalId, 60); if (goalId && !(await this.prisma.qaGoal.count({ where: { id: goalId } }))) throw new BadRequestException(tr('quality:theGoalDoesNotExist'));
    const unitId = text(b.unitId, 60); const unit = unitId ? await this.core.unit(unitId) : null; const metric = metricKey(b.metric);
    if (metric && !unit) throw new BadRequestException(tr('quality:chooseTheUnitTheIndicatorIsCalculated')); if (metric && !suits(unit!, metric)) throw new BadRequestException(tr('quality:thisMeasureDoesNotSuitThisUnit'));
    // تغيير مصدر القيم بعد القياس يخلط قياسات لا تُقارن.
    if (old?._count.readings && (metric !== old.metric || (metric && unitId !== old.unitId))) throw new ConflictException(tr('quality:theIndicatorHasEarlierMeasurementsSoIts'));
    const target = numOrNull(b.target, 'المستهدف', -1e9, 1e9); if (target === null) throw new BadRequestException(tr('quality:theTargetIsRequired'));
    const data = { goalId, unitId, title: need(b.title, 'اسم المؤشر', 200), suffix: metric ? METRICS[metric].suffix || null : text(b.suffix, 15), direction: b.direction === 'DOWN' ? 'DOWN' : 'UP', baseline: numOrNull(b.baseline, 'القيمة الابتدائية', -1e9, 1e9), target, metric, isActive: b.isActive === undefined ? old?.isActive ?? true : Boolean(b.isActive) };
    const saved = await this.prisma.$transaction(async (tx) => { const k = id ? await tx.qaKpi.update({ where: { id }, data }) : await tx.qaKpi.create({ data }); await this.core.log(tx, a, id ? 'QA_KPI_UPDATED' : 'QA_KPI_CREATED', 'QaKpi', k.id, { title: data.title }); return k; });
    if (metric && data.isActive) await this.measure(saved.id); return { id: saved.id };
  }
  async addReading(a: Actor, id: string, b: Body) {
    await this.core.need(a, K.planning); const k = await this.prisma.qaKpi.findUnique({ where: { id } }); if (!k) throw new NotFoundException(tr('quality:theIndicatorDoesNotExist')); if (k.metric) throw new BadRequestException(tr('quality:thisIndicatorIsCalculatedAutomaticallyFromThe'));
    const m = String(b.month ?? ''); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new BadRequestException(tr('common:chooseTheMonth')); if (m > this.core.today().slice(0, 7)) throw new BadRequestException(tr('quality:aMeasurementCannotBeRecordedForA'));
    const value = numOrNull(b.value, 'القيمة', -1e9, 1e9); if (value === null) throw new BadRequestException(tr('common:theValueIsRequired'));
    const month = new Date(`${m}-01T00:00:00Z`); const data = { value, note: text(b.note, 300), byName: await this.core.nameOf(a.id) };
    await this.prisma.$transaction(async (tx) => { await tx.qaKpiReading.upsert({ where: { kpiId_month: { kpiId: id, month } }, update: data, create: { kpiId: id, month, ...data } }); await this.core.log(tx, a, 'QA_KPI_READING', 'QaKpi', id, { title: k.title, 'الشهر': m, 'القيمة': value }); }); return { ok: true };
  }
  async removeKpi(a: Actor, id: string) {
    await this.core.need(a, K.planning); const k = await this.prisma.qaKpi.findUnique({ where: { id }, include: { readings: { select: { auto: true } } } }); if (!k) throw new NotFoundException(tr('quality:theIndicatorDoesNotExist'));
    if (k.readings.some((r) => !r.auto) || k.readings.length > 1) throw new ConflictException(tr('quality:theIndicatorHasSavedMeasurementsSoIt'));
    await this.prisma.$transaction(async (tx) => { await tx.qaKpiReading.deleteMany({ where: { kpiId: id } }); await tx.qaKpi.delete({ where: { id } }); await this.core.log(tx, a, 'QA_KPI_DELETED', 'QaKpi', id, { title: k.title }); }); return { ok: true };
  }
  // قياس الشهر الحالي للمؤشرات التلقائية. الأشهر السابقة تبقى كما قيست.
  async measure(only?: string) {
    const today = this.core.today(); const from = monthOf(today); const month = new Date(`${from}T00:00:00Z`); let n = 0;
    const kpis = await this.prisma.qaKpi.findMany({ where: { isActive: true, metric: { not: null }, unitId: { not: null }, ...(only ? { id: only } : {}) } }); const cache = new Map<string, Record<string, number | null>>();
    for (const k of kpis) {
      let v = cache.get(k.unitId!); if (!v) { const u = await this.prisma.qaUnit.findUnique({ where: { id: k.unitId! } }); v = u ? await this.metrics.values(u, { from, to: today }) : {}; cache.set(k.unitId!, v); }
      const value = v[k.metric!]; if (value === null || value === undefined) continue;
      await this.prisma.qaKpiReading.upsert({ where: { kpiId_month: { kpiId: k.id, month } }, update: { value }, create: { kpiId: k.id, month, value, auto: true } }); n += 1;
    }
    return n;
  }
}
