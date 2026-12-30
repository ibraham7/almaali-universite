import { statusLabel as statusText } from '../i18n/display.js';
import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import { addDays, bounds, buckets, change, dayOf, isDay, isOverdue, moduleOf, monthKeys, series, stats, type ModuleKey, type Period } from './central-calc.js';
import { FACT_MODULES, isFactModule, loadFacts, sourceLabel, SOURCES, statusLabel, type Fact, type FactModule } from './central-facts.js';
import { CentralGate } from './central-gate.js';
import { sheet } from './central-sheet.js';

export type Q = Record<string, string | undefined>;
const PAGE = 25; const DAY = 86_400_000;
export const MODULE_NAME: Record<ModuleKey, string> = { finance: 'المالية', exams: 'الامتحانات', affairs: 'شؤون الطلاب', academic: 'الشؤون الأكاديمية', hr: 'الموارد البشرية', stores: 'المكتبة والمستودعات', letters: 'المراسلات', support: 'الدعم والتواصل', quality: 'ضمان الجودة', system: 'إدارة النظام' };
const STATS_HEAD = ['المعاملات', 'المنجز', 'المتبقي', 'نسبة الإنجاز %', 'المتأخر', 'متوسط أيام الإنجاز', 'ضمن المهلة %'];

// متابعة الوحدات والتقارير المقارنة: قراءة فقط من سجلات الوحدات، بلا أي تعديل عليها.
@Injectable()
export class CentralModulesService {
  constructor(private readonly prisma: PrismaService, private readonly gate: CentralGate) {}

  // from فارغ = منذ البداية. الافتراضي آخر 30 يوماً.
  private period(q: Q, a = 'from', b = 'to'): Period {
    const today = localToday(); const to = q[b] || today; const from = q[a] === 'all' ? null : q[a] || addDays(to, -29);
    if (!isDay(to) || (from !== null && !isDay(from))) throw new BadRequestException(tr('system:theDateIsNotValid'));
    if (from && from > to) throw new BadRequestException(tr('common:thePeriodStartsAfterItEnds'));
    if (from && +new Date(to) - +new Date(from) > 3660 * DAY) throw new BadRequestException(tr('system:thePeriodIsLongerThanTenYears'));
    return { from, to };
  }
  private module(key: string): FactModule { if (!isFactModule(key)) throw new NotFoundException(tr('common:theUnitDoesNotExist')); return key; }
  private facts(m: FactModule, p: Period) { const b = bounds(p); return loadFacts(this.prisma, m, b.from, b.to); }
  private async entities(m: ModuleKey) { return (await this.prisma.auditLog.groupBy({ by: ['entity'] })).map((g) => g.entity).filter((e) => moduleOf(e) === m); }
  private when(p: Period) { const b = bounds(p); return { createdAt: { ...(b.from ? { gte: b.from } : {}), lt: b.to } }; }

  // عمليات كل وحدة وعدد من نفّذها خلال الفترة.
  private async activity(p: Period) {
    const rows = await this.prisma.auditLog.groupBy({ by: ['entity', 'userId'], where: this.when(p), _count: { _all: true } });
    const out = new Map<ModuleKey, { operations: number; people: Map<string, number> }>();
    for (const r of rows) {
      const k = moduleOf(r.entity); const x = out.get(k) ?? { operations: 0, people: new Map<string, number>() }; out.set(k, x);
      x.operations += r._count._all; if (r.userId) x.people.set(r.userId, (x.people.get(r.userId) ?? 0) + r._count._all);
    }
    return out;
  }
  private async names(ids: Iterable<string>) {
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, displayName: true, username: true, email: true } });
    return new Map(users.map((u) => [u.id, u.displayName?.trim() || u.username || u.email]));
  }

  private async table(p: Period) {
    const now = new Date(); const [act, all] = await Promise.all([this.activity(p), Promise.all(FACT_MODULES.map(async (m) => ({ key: m, ...stats(await this.facts(m, p), now) })))]);
    return all.map((r) => ({ ...r, operations: act.get(r.key)?.operations ?? 0, users: act.get(r.key)?.people.size ?? 0 }));
  }
  // مقارنة الوحدات بين فترتين يختارهما المستخدم (الثانية اختيارية).
  async report(actor: Actor, q: Q) {
    await this.gate.need(actor, 'central.overview.view');
    const p = this.period(q); const against = q.vsTo ? this.period(q, 'vsFrom', 'vsTo') : null;
    const [rows, before] = await Promise.all([this.table(p), against ? this.table(against) : null]);
    return { period: p, against, rows: rows.map((r, i) => ({ ...r, before: before ? before[i] : null, change: before ? change(r.created, before[i].created) : null })) };
  }
  async terms(actor: Actor) {
    await this.gate.need(actor, 'central.overview.view'); const today = localToday();
    const rows = await this.prisma.universityTerm.findMany({ where: { startDate: { lte: new Date(`${today}T00:00:00Z`) } }, orderBy: { startDate: 'desc' }, take: 12, select: { id: true, nameAr: true, yearLabel: true, startDate: true, endDate: true } });
    return rows.map((t) => { const end = t.endDate.toISOString().slice(0, 10); return { id: t.id, label: t.nameAr.includes(t.yearLabel) ? t.nameAr : `${t.nameAr} ${t.yearLabel}`, from: t.startDate.toISOString().slice(0, 10), to: end < today ? end : today }; });
  }

  // تاريخ الوحدات شهراً بشهر لسنة كاملة.
  async history(actor: Actor, q: Q) {
    await this.gate.need(actor, 'central.overview.view');
    const today = localToday(); const year = q.year ? Number(q.year) : Number(today.slice(0, 4)); if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new BadRequestException(tr('system:theYearIsNotValid'));
    const months = monthKeys(year, 11, 12).filter((m) => m <= today.slice(0, 7)); const p = { from: `${year}-01-01`, to: `${year}-12-31` }; const b = bounds(p);
    const ops = await this.prisma.$queryRaw<Array<{ entity: string; month: string; n: number }>>`
      SELECT "entity", to_char("createdAt" + interval '3 hours', 'YYYY-MM') AS month, count(*)::int AS n FROM "AuditLog" WHERE "createdAt" >= ${b.from} AND "createdAt" < ${b.to} GROUP BY 1, 2`;
    const first = await this.prisma.auditLog.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } });
    const rows = await Promise.all(FACT_MODULES.map(async (m) => {
      const s = new Map(series(await this.facts(m, p), monthKeys(year, 11, 12).map((x) => `${x}-01`)).map((x) => [x.key.slice(0, 7), x]));
      return { key: m, months: months.map((k) => ({ created: s.get(k)?.created ?? 0, done: s.get(k)?.done ?? 0, operations: ops.reduce((a, o) => a + (o.month === k && moduleOf(o.entity) === m ? o.n : 0), 0) })) };
    }));
    return { year, months, rows, firstYear: Math.min(year, first ? Number(dayOf(first.createdAt).slice(0, 4)) : year) };
  }

  async detail(actor: Actor, key: string, q: Q) {
    await this.gate.need(actor, 'central.overview.view');
    const m = this.module(key); const p = this.period(q); const against = q.vsTo ? this.period(q, 'vsFrom', 'vsTo') : null; const now = new Date();
    const [facts, act, old, oldAct] = await Promise.all([this.facts(m, p), this.activity(p), against ? this.facts(m, against) : null, against ? this.activity(against) : null]);
    const mine = act.get(m); const names = await this.names(mine?.people.keys() ?? []);
    const from = p.from ?? facts.reduce((a, f) => { const d = dayOf(f.createdAt); return d < a ? d : a; }, p.to); const b = buckets({ from, to: p.to });
    const byStatus = new Map<string, { source: string; status: string; count: number }>();
    for (const f of facts) { const k = `${f.source}:${f.status}`; const x = byStatus.get(k) ?? { source: f.source, status: f.status, count: 0 }; x.count += 1; byStatus.set(k, x); }
    return {
      key: m, period: p, against, stats: { ...stats(facts, now), operations: mine?.operations ?? 0, users: mine?.people.size ?? 0 },
      before: old ? { ...stats(old, now), operations: oldAct?.get(m)?.operations ?? 0, users: oldAct?.get(m)?.people.size ?? 0 } : null,
      unit: b.unit, series: series(facts, b.starts),
      sources: SOURCES[m].map((s) => ({ key: s.key, label: s.label, tracked: s.tracked, ...stats(facts.filter((f) => f.source === s.key), now) })),
      statuses: [...byStatus.values()].sort((x, y) => y.count - x.count).map((x) => ({ ...x, label: statusLabel(m, x) })),
      people: [...(mine?.people ?? [])].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([id, n]) => ({ name: names.get(id) ?? 'حساب محذوف', operations: n })),
      records: await this.gate.can(actor, 'central.records.view'), canExport: await this.gate.can(actor, 'central.reports.export'),
    };
  }

  private async filtered(m: FactModule, q: Q) {
    const now = new Date(); const text = q.q?.trim().toLowerCase();
    const state: Record<string, (f: Fact) => boolean> = { created: (f) => f.tracked && !f.cancelled, done: (f) => f.tracked && f.done, open: (f) => f.tracked && !f.done && !f.cancelled, overdue: (f) => isOverdue(f, now), volume: (f) => !f.tracked && !f.cancelled, cancelled: (f) => f.cancelled };
    const facts = (await this.facts(m, this.period(q))).filter((f) => (!q.source || f.source === q.source) && (!q.status || f.status === q.status) && (!q.state || !Object.hasOwn(state, q.state) || state[q.state](f)) && (!text || `${f.number} ${f.title} ${f.person}`.toLowerCase().includes(text)));
    return facts.sort((a, b) => +b.createdAt - +a.createdAt).map((f) => ({ id: `${f.source}-${f.id}`, source: sourceLabel(m, f.source), number: f.number, title: f.title, person: f.person, status: statusLabel(m, f), done: f.done, cancelled: f.cancelled, overdue: isOverdue(f, now), createdAt: f.createdAt, closedAt: f.closedAt, dueAt: f.dueAt }));
  }
  // المعاملات التي بُني عليها كل رقم.
  async records(actor: Actor, key: string, q: Q) {
    await this.gate.need(actor, 'central.records.view');
    const rows = await this.filtered(this.module(key), q); const page = Math.max(1, Math.trunc(Number(q.page)) || 1);
    return { total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / PAGE)), items: rows.slice((page - 1) * PAGE, page * PAGE) };
  }
  // من نفّذ ماذا ومتى داخل الوحدة، بلا تفاصيل المبالغ.
  async log(actor: Actor, key: string, q: Q) {
    await this.gate.need(actor, 'central.records.view');
    const where = { entity: { in: await this.entities(this.module(key)) }, ...this.when(this.period(q)) }; const page = Math.max(1, Math.trunc(Number(q.page)) || 1);
    const [total, rows] = await Promise.all([this.prisma.auditLog.count({ where }), this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE, select: { id: true, action: true, entity: true, userId: true, createdAt: true } })]);
    const names = await this.names(rows.flatMap((r) => (r.userId ? [r.userId] : [])));
    return { total, page, pages: Math.max(1, Math.ceil(total / PAGE)), items: rows.map((r) => ({ id: r.id, action: r.action, entity: r.entity, user: r.userId ? names.get(r.userId) ?? 'حساب محذوف' : 'النظام', at: r.createdAt })) };
  }

  /* ---------- التصدير إلى Excel (يُسجَّل في سجل التدقيق) ---------- */
  private async exported(actor: Actor, summary: string) { await this.prisma.auditLog.create({ data: { action: 'CENTRAL_EXPORT', entity: 'CentralReport', userId: actor.id, details: JSON.stringify({ summary }) } }); }
  private span(p: Period) { return `${p.from ?? 'البداية'} إلى ${p.to}`; }
  private spanShown(p: Period) { return tr('system:periodFromTo', { from: p.from ?? tr('system:periodBeginning'), to: p.to }); }
  async exportRecords(actor: Actor, key: string, q: Q) {
    await this.gate.need(actor, 'central.records.view'); await this.gate.need(actor, 'central.reports.export');
    const m = this.module(key); const rows = await this.filtered(m, q); const day = (d: Date | null) => (d ? dayOf(d) : '');
    await this.exported(actor, `سجلات ${MODULE_NAME[m]}، ${this.span(this.period(q))}، ${rows.length} سجل`);
    return sheet('السجلات', [['النوع', 'الرقم', 'الموضوع', 'صاحب العلاقة', 'الحالة', 'تاريخ الورود', 'تاريخ الإنجاز', 'الموعد الأخير', 'متأخر'], ...rows.map((r) => [r.source, r.number, r.title, r.person, statusText(r.status), day(r.createdAt), day(r.closedAt), day(r.dueAt), r.overdue ? 'نعم' : ''])]);
  }
  async exportReport(actor: Actor, q: Q) {
    await this.gate.need(actor, 'central.reports.export');
    const r = await this.report(actor, q); await this.exported(actor, `تقرير الوحدات، ${this.span(r.period)}`);
    const cells = (x: (typeof r.rows)[number] | NonNullable<(typeof r.rows)[number]['before']>) => [x.created, x.done, x.open, x.percent, x.overdue, x.avgDays, x.onTime, x.operations, x.users]; const head = [...STATS_HEAD, 'العمليات', 'المستخدمون'];
    return sheet('تقرير الوحدات', [['الوحدة', 'الفترة', ...head], ...r.rows.flatMap((x) => [[MODULE_NAME[x.key], this.spanShown(r.period), ...cells(x)], ...(x.before && r.against ? [[MODULE_NAME[x.key], this.spanShown(r.against), ...cells(x.before)]] : [])])]);
  }
  async exportHistory(actor: Actor, q: Q) {
    await this.gate.need(actor, 'central.reports.export');
    const h = await this.history(actor, q); await this.exported(actor, `التقرير التاريخي لسنة ${h.year}`);
    return sheet(tr('system:yearNumber', { year: h.year }), [['الوحدة', 'المؤشر', ...h.months, 'المجموع'], ...h.rows.flatMap((r) => ([['created', 'المعاملات الواردة'], ['done', 'المنجز منها'], ['operations', 'العمليات']] as const).map(([k, label]) => [MODULE_NAME[r.key], label, ...r.months.map((x) => x[k]), r.months.reduce((a, x) => a + x[k], 0)]))]);
  }
}
