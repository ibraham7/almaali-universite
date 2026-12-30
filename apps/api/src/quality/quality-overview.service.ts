import { tr } from '../i18n/index.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { percent } from '../central/central-calc.js';
import { day } from '../hr/hr-core.service.js';
import { isLate, onTime, PENDING_UNIT, scoreOf } from './quality-calc.js';
import { K, OFFICE, QualityCoreService } from './quality-core.service.js';
import { QualityImproveService } from './quality-improve.service.js';
import { QualitySetupService } from './quality-setup.service.js';

const PAGE = 30; const mean = (v: number[]) => (v.length ? Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 10) / 10 : null);
type Item = { code: string; standard: string; weight: number; rating: string | null };

@Injectable()
export class QualityOverviewService {
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService, private readonly setup: QualitySetupService, private readonly improve: QualityImproveService) {}

  // ما يخص المستخدم من مكتب الجودة: يحدّد ما يظهر له بالقائمة.
  async me(a: Actor) {
    const [keys, units, actions] = await Promise.all([this.core.keys(a), this.core.myUnits(a), this.prisma.qaAction.count({ where: { ownerId: a.id } })]); return { keys: [...keys], units: units.length, actions };
  }

  async dashboard(a: Actor) {
    await this.core.need(a, ...OFFICE); const p = this.prisma; const today = this.core.today(); const t = new Date(`${today}T00:00:00Z`); const keys = await this.core.keys(a);
    const [cycles, running, approved, findings, actions, docs, units, plan, complaints] = await Promise.all([
      p.qaCycle.groupBy({ by: ['status'], _count: { _all: true } }), p.qaAssessment.findMany({ where: { cycle: { status: 'LAUNCHED' } }, include: { unit: true, cycle: { select: { title: true } } }, orderBy: { dueOn: 'asc' } }),
      p.qaAssessment.findMany({ where: { status: 'APPROVED', score: { not: null } }, select: { score: true, approvedAt: true, snapshot: true, cycleId: true, unit: { select: { id: true, nameAr: true, position: true } }, cycle: { select: { title: true, launchedAt: true } } }, orderBy: { approvedAt: 'asc' } }),
      p.qaFinding.groupBy({ by: ['severity'], where: { status: 'OPEN' }, _count: { _all: true } }), p.qaAction.findMany({ where: { finding: { status: 'OPEN' } }, select: { id: true, title: true, status: true, dueOn: true, ownerName: true, finding: { select: { unitId: true } } }, orderBy: { dueOn: 'asc' } }),
      p.qaDocument.groupBy({ by: ['status'], _count: { _all: true } }), this.setup.units(), this.setup.plan(a), p.qaComplaint.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const count = (g: Array<{ status: string; _count: { _all: number } }>, ...s: string[]) => g.filter((x) => s.includes(x.status)).reduce((n, x) => n + x._count._all, 0); const names = new Map(units.map((u) => [u.id, u.name]));
    const rows = running.map((x) => ({ id: x.id, unit: x.unit.nameAr, cycle: x.cycle.title, status: x.status, dueOn: day(x.dueOn)!, late: isLate({ status: x.status, dueOn: day(x.dueOn)! }, today), onTime: onTime({ dueOn: day(x.dueOn)!, firstOnTime: x.firstOnTime }, today) })); const judged = rows.filter((r) => r.onTime !== null);
    const latest = new Map<string, { unit: string; position: number; score: number; cycle: string }>(); for (const x of approved) latest.set(x.unit.id, { unit: x.unit.nameAr, position: x.unit.position, score: x.score!, cycle: x.cycle.title });
    const byCycle = new Map<string, { title: string; at: Date | null; scores: number[] }>(); for (const x of approved) { const c = byCycle.get(x.cycleId) ?? { title: x.cycle.title, at: x.cycle.launchedAt, scores: [] }; c.scores.push(x.score!); byCycle.set(x.cycleId, c); }
    const kpis = plan.kpis.filter((k) => k.isActive); const pending = actions.filter((x) => ['PLANNED', 'IN_PROGRESS'].includes(x.status));
    return {
      score: mean([...latest.values()].map((x) => x.score)), commitment: percent(judged.filter((r) => r.onTime).length, judged.length), cycles: { running: count(cycles, 'LAUNCHED'), draft: count(cycles, 'DRAFT'), closed: count(cycles, 'CLOSED') },
      states: ['OPEN', 'UNIT_REVIEW', 'SUBMITTED', 'RETURNED', 'REVIEWED', 'APPROVED'].map((s) => ({ status: s, count: rows.filter((r) => r.status === s).length })), late: rows.filter((r) => r.late), soon: rows.filter((r) => !r.late && PENDING_UNIT.includes(r.status) && +new Date(r.dueOn) - +t <= 7 * 86_400_000),
      units: [...latest.values()].sort((x, y) => x.position - y.position), trend: [...byCycle.values()].sort((x, y) => +(x.at ?? 0) - +(y.at ?? 0)).slice(-8).map((c) => ({ title: c.title, score: mean(c.scores), units: c.scores.length })),
      kpis: { total: kpis.length, achieved: kpis.filter((k) => k.state === 'ACHIEVED').length, near: kpis.filter((k) => k.state === 'NEAR').length, behind: kpis.filter((k) => k.state === 'BEHIND').length, none: kpis.filter((k) => k.state === 'NONE').length },
      findings: { high: findings.find((x) => x.severity === 'HIGH')?._count._all ?? 0, medium: findings.find((x) => x.severity === 'MEDIUM')?._count._all ?? 0, low: findings.find((x) => x.severity === 'LOW')?._count._all ?? 0 },
      actions: { open: pending.length, waiting: actions.filter((x) => x.status === 'DONE').length, late: pending.filter((x) => day(x.dueOn)! < today).map((x) => ({ id: x.id, title: x.title, owner: x.ownerName, unit: names.get(x.finding.unitId) ?? '', dueOn: day(x.dueOn) })) },
      documents: { pending: count(docs, 'PENDING'), reviewed: count(docs, 'REVIEWED'), approved: count(docs, 'APPROVED'), rejected: count(docs, 'REJECTED') },
      // الأعداد فقط لمن لا يملك قراءة الشكاوى.
      complaints: { open: count(complaints, 'NEW', 'IN_REVIEW', 'REFERRED'), fresh: count(complaints, 'NEW'), closed: count(complaints, 'ANSWERED', 'CLOSED'), canOpen: keys.has(K.complaints) },
      unassigned: units.filter((u) => u.isActive && (!u.officerId || !u.managerId)).map((u) => u.name),
    };
  }

  // تقرير دورة: نتائج الوحدات والمعايير من اللقطات المعتمدة، ومقارنتها بدورة أخرى إن اختيرت.
  async report(a: Actor, cycleId: string, against?: string) {
    await this.core.need(a, ...OFFICE); const today = this.core.today();
    const load = async (id: string) => {
      const c = await this.prisma.qaCycle.findUnique({ where: { id }, include: { requirements: { orderBy: { position: 'asc' }, select: { standard: true } }, assessments: { include: { unit: true, _count: { select: { extensions: true } } } } } }); if (!c) throw new NotFoundException(tr('quality:theCycleDoesNotExist'));
      const items = (s: unknown) => ((s as { items?: Item[] } | null)?.items ?? []); const all = c.assessments.flatMap((x) => (x.status === 'APPROVED' ? items(x.snapshot) : [])); const standards = [...new Set(c.requirements.map((r) => r.standard))];
      const gaps = await this.prisma.qaFinding.groupBy({ by: ['assessmentId', 'status'], where: { assessmentId: { in: c.assessments.map((x) => x.id) } }, _count: { _all: true } }); const g = (x: string, s?: string) => gaps.filter((r) => r.assessmentId === x && (!s || r.status === s)).reduce((n, r) => n + r._count._all, 0);
      return { c, standards: standards.map((s) => ({ title: s, score: scoreOf(all.filter((i) => i.standard === s)) })), units: c.assessments.sort((x, y) => x.unit.position - y.unit.position).map((x) => { const dueOn = day(x.dueOn)!; const own = x.status === 'APPROVED' ? items(x.snapshot) : []; return { id: x.id, unitId: x.unitId, unit: x.unit.nameAr, status: x.status, score: x.score, onTime: onTime({ dueOn, firstOnTime: x.firstOnTime }, today), extensions: x._count.extensions, gaps: g(x.id), openGaps: g(x.id, 'OPEN'), byStandard: standards.map((s) => scoreOf(own.filter((i) => i.standard === s))) }; }) };
    };
    const now = await load(cycleId); const old = against && against !== cycleId ? await load(against) : null; const scores = (u: Array<{ score: number | null }>) => mean(u.map((x) => x.score).filter((x): x is number => x !== null)); const judged = now.units.filter((u) => u.onTime !== null);
    return {
      cycle: { number: now.c.number, title: now.c.title, periodFrom: day(now.c.periodFrom), periodTo: day(now.c.periodTo), status: now.c.status, closeNote: now.c.closeNote }, against: old ? old.c.title : null, score: scores(now.units), before: old ? scores(old.units) : null, commitment: percent(judged.filter((u) => u.onTime).length, judged.length), approved: now.units.filter((u) => u.status === 'APPROVED').length,
      standards: now.standards.map((s) => ({ ...s, before: old?.standards.find((x) => x.title === s.title)?.score ?? null })), units: now.units.map((u) => ({ ...u, before: old?.units.find((x) => x.unitId === u.unitId)?.score ?? null })),
    };
  }

  // سجل الجودة: كل عمليات المكتب والوحدات. سطور الشكاوى لأصحاب صلاحيتها فقط.
  async register(a: Actor, q: Record<string, string | undefined>) {
    await this.core.need(a, ...OFFICE); const keys = await this.core.keys(a); const page = Math.max(1, Number(q.page) || 1);
    const TYPES = ['QaCycle', 'QaAssessment', 'QaDocument', 'QaFinding', 'QaAction', 'QaStandard', 'QaGoal', 'QaKpi', 'QaUnit', ...(keys.has(K.complaints) ? ['QaComplaint'] : [])]; const pick = q.entity && TYPES.includes(q.entity) ? [q.entity] : TYPES;
    const where = { entity: { in: pick }, ...(q.id ? { entityId: q.id } : {}) }; const [total, rows] = await Promise.all([this.prisma.auditLog.count({ where }), this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE })]); const names = await this.core.names(rows.map((r) => r.userId));
    return { total, page, pages: Math.max(1, Math.ceil(total / PAGE)), rows: rows.map((r) => ({ id: r.id, action: r.action, entity: r.entity, details: r.details, by: names.get(r.userId ?? '') ?? null, at: r.createdAt })) };
  }

  // صفحة الوحدة: تقييماتها وخطط تحسينها، وما أُسند للمستخدم من إجراءات.
  async mine(a: Actor) {
    const units = await this.core.myUnits(a); const ids = units.map((u) => u.id); const today = this.core.today();
    const [rows, findings] = await Promise.all([this.prisma.qaAssessment.findMany({ where: { unitId: { in: ids } }, include: { cycle: true, unit: true }, orderBy: { createdAt: 'desc' } }), this.improve.rows(a, { OR: [{ unitId: { in: ids } }, { actions: { some: { ownerId: a.id } } }] })]);
    return {
      units: units.map((u) => ({ id: u.id, name: u.nameAr, side: this.core.sideOf(a, u) })), findings,
      assessments: rows.map((x) => { const dueOn = day(x.dueOn)!; const live = x.cycle.status === 'LAUNCHED'; return { id: x.id, unit: x.unit.nameAr, side: this.core.sideOf(a, x.unit), number: x.cycle.number, title: x.cycle.title, live, status: x.status, dueOn, late: live && isLate({ status: x.status, dueOn }, today), score: x.status === 'APPROVED' ? x.score : null }; }),
    };
  }
}
