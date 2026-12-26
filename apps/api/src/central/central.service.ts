import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { OPEN_STATUSES } from '../affairs/affairs.rules.js';
import { MIN_RESPONSES } from '../surveys/survey-calc.js';
import { localToday } from '../teaching/attendance-calc.js';
import { change, fillPoints, moduleOf, monthKeys, percent, weekKeys, WINDOW_DAYS, type ModuleKey, type Point } from './central-calc.js';
import { countModule, FACT_MODULES } from './central-facts.js';
import { CentralGate } from './central-gate.js';
import { SystemVitalsService } from './system-vitals.service.js';

const DAY = 86_400_000; const ZONE = 'Asia/Damascus';
export type Range = 'months' | 'year' | 'term';

// اللوحة المركزية لمدير النظام الأعلى: أعداد ونسب فقط، بلا مبالغ مالية ولا رواتب.
@Injectable()
export class CentralService {
  constructor(private readonly prisma: PrismaService, private readonly vitals: SystemVitalsService, private readonly gate: CentralGate) {}

  private allow(actor: Actor) { return this.gate.need(actor, 'central.overview.view'); }

  private async alerts(now: Date) {
    const p = this.prisma; const today = new Date(`${localToday()}T00:00:00Z`);
    const list: Array<[string, Promise<number>]> = [
      ['lateRequests', p.studentRequest.count({ where: { dueAt: { lt: now }, status: { in: [...OPEN_STATUSES] } } })],
      ['waitingEnrollments', p.studentEnrollment.count({ where: { status: 'PENDING', updatedAt: { lt: new Date(+now - 3 * DAY) } } })],
      ['lateSheets', p.gradeSheet.count({ where: { entryDeadline: { lt: now }, status: { in: ['DRAFT', 'RETURNED'] } } })],
      ['contracts', p.hrContract.count({ where: { endDate: { gte: today, lte: new Date(+today + 30 * DAY) }, renewal: null } })],
      ['lateLetters', p.letter.count({ where: { status: 'OPEN', dueOn: { lt: today } } })],
      ['newTickets', p.supportTicket.count({ where: { status: 'NEW' } })],
      ['newMessages', p.siteContactMessage.count({ where: { status: 'NEW' } })],
      ['lateLoans', p.libraryLoan.count({ where: { status: 'ACTIVE', dueOn: { lt: today } } })],
      ['lockedUsers', p.user.count({ where: { lockedUntil: { gt: now } } })],
    ];
    const counts = await Promise.all(list.map(([, c]) => c));
    return list.map(([key], i) => ({ key, count: counts[i] })).filter((a) => a.count > 0);
  }

  private async satisfaction() {
    const where = { score: { not: null }, question: { type: 'RATING' } };
    const [agg, people] = await Promise.all([this.prisma.surveyAnswer.aggregate({ where, _avg: { score: true } }), this.prisma.surveyResponse.count({ where: { answers: { some: where } } })]);
    const average = agg._avg.score;
    return people < MIN_RESPONSES || average === null ? { percent: null, average: null, people } : { percent: percent(average, 5), average: Math.round(average * 100) / 100, people };
  }

  async overview(actor: Actor) {
    await this.allow(actor);
    const p = this.prisma; const now = new Date(); const since = new Date(+now - WINDOW_DAYS * DAY); const before = new Date(+since - WINDOW_DAYS * DAY);
    const audited = (gte: Date, lt?: Date) => p.auditLog.groupBy({ by: ['entity'], where: { createdAt: { gte, ...(lt ? { lt } : {}) } }, _count: { _all: true } });
    const timed = { status: 'COMPLETED' as const, closedAt: { not: null }, dueAt: { not: null } };
    const [modules, log, prevOperations, active, accounts, alerts, onTimeOf, onTime, satisfaction, vitals, recent] = await Promise.all([
      Promise.all(FACT_MODULES.map((m) => countModule(p, m, since))), audited(since), p.auditLog.count({ where: { createdAt: { gte: before, lt: since } } }),
      p.user.count({ where: { lastLoginAt: { gte: since } } }), p.user.count({ where: { status: 'ACTIVE' } }), this.alerts(now),
      p.studentRequest.count({ where: timed }), p.studentRequest.count({ where: { ...timed, closedAt: { lte: p.studentRequest.fields.dueAt } } }),
      this.satisfaction(), this.vitals.read(now), p.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, action: true, entity: true, userId: true, createdAt: true } }),
    ]);
    const logged = new Map<ModuleKey, number>(); let operations = 0;
    for (const g of log) { operations += g._count._all; const k = moduleOf(g.entity); logged.set(k, (logged.get(k) ?? 0) + g._count._all); }
    const names = new Map((await p.user.findMany({ where: { id: { in: recent.map((r) => r.userId).filter((x): x is string => Boolean(x)) } }, select: { id: true, displayName: true, username: true, email: true } })).map((u) => [u.id, u.displayName?.trim() || u.username || u.email]));
    const total = modules.reduce((a, m) => a + m.total, 0); const done = modules.reduce((a, m) => a + m.done, 0);
    return {
      at: now.toISOString(), days: WINDOW_DAYS,
      modules: modules.map((m) => ({ key: m.key, total: m.total, done: m.done, percent: percent(m.done, m.total), operations: logged.get(m.key) ?? 0, active: m.recent > 0 || logged.has(m.key) })),
      users: { active, accounts }, operations: { count: operations, change: change(operations, prevOperations) },
      completion: { percent: percent(done, total), done, total }, alerts,
      kpi: { onTime: percent(onTime, onTimeOf), onTimeOf, satisfaction, ...vitals },
      recent: recent.map((r) => ({ id: r.id, action: r.action, module: moduleOf(r.entity), user: r.userId ? names.get(r.userId) ?? null : null, at: r.createdAt })),
    };
  }

  // العمليات والمستخدمون الذين نفّذوها: شهرياً (12 شهراً أو السنة الحالية) أو أسبوعياً خلال الفصل الحالي.
  async usage(actor: Actor, range: Range) {
    await this.allow(actor);
    const today = localToday(); const [y, m] = today.split('-').map(Number); let keys: string[]; let label = '';
    if (range === 'term') {
      const term = await this.prisma.universityTerm.findFirst({ where: { status: { not: 'DRAFT' }, startDate: { lte: new Date(`${today}T00:00:00Z`) }, endDate: { gte: new Date(`${today}T00:00:00Z`) } }, orderBy: { startDate: 'desc' }, select: { nameAr: true, yearLabel: true, startDate: true } });
      if (!term) return { range, label, points: [] };
      keys = weekKeys(term.startDate.toISOString().slice(0, 10), today); label = term.nameAr.includes(term.yearLabel) ? term.nameAr : `${term.nameAr} ${term.yearLabel}`;
    } else keys = monthKeys(y, m - 1, range === 'year' ? m : 12);
    const unit = range === 'term' ? 'week' : 'month'; const format = range === 'term' ? 'YYYY-MM-DD' : 'YYYY-MM'; const from = new Date(+new Date(range === 'term' ? keys[0] : `${keys[0]}-01`) - DAY);
    const rows = await this.prisma.$queryRaw<Point[]>`
      SELECT to_char(date_trunc(${unit}, "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${ZONE}), ${format}) AS key, count(*)::int AS operations, count(DISTINCT "userId")::int AS users
      FROM "AuditLog" WHERE "createdAt" >= ${from} GROUP BY 1`;
    return { range, label, points: fillPoints(keys, rows) };
  }
}
