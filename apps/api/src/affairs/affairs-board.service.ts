import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OPEN_STATUSES } from './affairs.rules.js';
import { daysBetween } from './affairs-reports.catalog.js';

const DAY = 86400000;
export const RECENT_DAYS = 30;
const POINTS = 5;
export const TRANSFER_ACTION = 'STUDENT_COLLEGE_TRANSFER';

// تاريخ دخول الطالب الجامعة: تاريخ القبول إن وُجد، وإلا تاريخ إنشاء سجله.
export const joinedBy = (date: Date) => ({ OR: [{ admissionDate: { lte: date } }, { admissionDate: null, createdAt: { lte: date } }] });

export interface StatusChange { studentId: string; oldValue: string | null; joined: Date; status: string }

// صافي تغيّر عدد الطلاب بحالة معيّنة منذ تاريخ. changes: تغيّرات الحالة بعد ذلك التاريخ من الأقدم للأحدث.
export function statusDelta(status: string, since: Date, newlyJoined: number, changes: StatusChange[]) {
  const seen = new Set<string>(); let delta = newlyJoined;
  for (const c of changes) {
    if (seen.has(c.studentId)) continue;
    seen.add(c.studentId);
    if (c.joined > since) continue; // محسوب ضمن المنضمين الجدد بحالته الحالية
    delta += Number(c.status === status) - Number(c.oldValue === status);
  }
  return delta;
}

// نقاط منحنى الأعداد: آخر الفصول الجامعية التي بدأت، وإن لم يوجد فصلان على الأقل فآخر ستة أشهر.
export function trendPoints(terms: Array<{ nameAr: string; yearLabel: string; startDate: Date; endDate: Date }>, now: Date) {
  const started = terms.filter((t) => t.startDate <= now).sort((a, b) => +a.startDate - +b.startDate).slice(-POINTS);
  if (started.length >= 2) {
    const points = started.map((t) => { const end = new Date(+t.endDate + DAY - 1); return { label: t.nameAr, sub: t.yearLabel, until: end < now ? end : now, current: end >= now }; });
    return { by: 'term' as const, points };
  }
  const points = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)); const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) - 1);
    return { label: String(start.getUTCMonth() + 1).padStart(2, '0'), sub: String(start.getUTCFullYear()), until: end < now ? end : now, current: end >= now };
  });
  return { by: 'month' as const, points };
}

// أرقام لوحة متابعة شؤون الطلاب: أعداد الطلاب وتوزعهم وتطورهم ومؤشرات الطلبات. قراءة فقط وبلا أسماء طلاب.
@Injectable()
export class AffairsBoardService {
  constructor(private readonly prisma: PrismaService) {}

  async board(now = new Date()) {
    const since = new Date(+now - RECENT_DAYS * DAY);
    const month = new Date(now.getFullYear(), now.getMonth(), 1); const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const fresh = { NOT: joinedBy(since) };
    const [byStatus, byCollege, colleges, freshByStatus, rows, transfers, terms, requests, completed, monthNew, prevMonth] = await Promise.all([
      this.prisma.student.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.student.groupBy({ by: ['collegeId'], _count: { _all: true } }),
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.student.groupBy({ by: ['status'], where: fresh, _count: { _all: true } }),
      this.prisma.studentDataChange.findMany({ where: { field: 'status', createdAt: { gt: since } }, orderBy: { createdAt: 'asc' }, select: { studentId: true, oldValue: true, student: { select: { status: true, admissionDate: true, createdAt: true } } } }),
      this.prisma.auditLog.findMany({ where: { action: TRANSFER_ACTION }, select: { entityId: true, createdAt: true } }),
      this.prisma.universityTerm.findMany({ where: { status: { not: 'DRAFT' }, startDate: { lte: now } }, select: { nameAr: true, yearLabel: true, startDate: true, endDate: true } }),
      this.prisma.studentRequest.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.studentRequest.findMany({ where: { status: 'COMPLETED', closedAt: { not: null } }, select: { createdAt: true, closedAt: true, dueAt: true }, orderBy: { closedAt: 'desc' }, take: 5000 }),
      this.prisma.studentRequest.count({ where: { createdAt: { gte: month } } }),
      this.prisma.studentRequest.count({ where: { createdAt: { gte: lastMonth, lt: month } } }),
    ]);

    const of = (list: Array<{ status: string; _count: { _all: number } }>, s: string) => list.find((x) => x.status === s)?._count._all ?? 0;
    const sum = (list: Array<{ _count: { _all: number } }>) => list.reduce((a, x) => a + x._count._all, 0);
    const changes = rows.map((r) => ({ studentId: r.studentId, oldValue: r.oldValue, status: r.student.status, joined: r.student.admissionDate ?? r.student.createdAt }));
    const card = (s: string) => ({ value: of(byStatus, s), delta: statusDelta(s, since, of(freshByStatus, s), changes) });
    // الطالب المحذوف سجله لا يُعدّ ضمن المحوّلين.
    const moved = [...new Set(transfers.map((t) => t.entityId).filter((x): x is string => Boolean(x)))];
    const alive = new Set(moved.length ? (await this.prisma.student.findMany({ where: { id: { in: moved } }, select: { id: true } })).map((s) => s.id) : []);
    const recentMoved = new Set(transfers.filter((t) => t.createdAt > since && t.entityId && alive.has(t.entityId)).map((t) => t.entityId));

    const total = sum(byStatus); const name = new Map(colleges.map((c) => [c.id, c.nameAr]));
    const shares = new Map<string, number>(); let none = 0;
    for (const g of byCollege) { if (g.collegeId && name.has(g.collegeId)) shares.set(g.collegeId, g._count._all); else none += g._count._all; }

    const { by, points } = trendPoints(terms, now);
    const values = await Promise.all(points.map((p) => (p.current ? total : this.prisma.student.count({ where: joinedBy(p.until) }))));

    const all = sum(requests); const cancelled = of(requests, 'CANCELLED'); const closed = of(requests, 'COMPLETED') + of(requests, 'REJECTED'); // المرفوض أُنجز بقرار، والملغى لا يُحسب.
    const timed = completed.filter((r) => r.dueAt); const onTime = timed.filter((r) => r.closedAt! <= r.dueAt!).length;
    const days = completed.map((r) => daysBetween(r.createdAt, r.closedAt!));
    return {
      recentDays: RECENT_DAYS,
      students: { total: { value: total, delta: sum(freshByStatus) }, active: card('CONTINUING'), deferred: card('DEFERRED'), transferred: { value: alive.size, delta: recentMoved.size } },
      colleges: [...[...shares].map(([id, count]) => ({ id: id as string | null, name: name.get(id)!, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar')), ...(none ? [{ id: null, name: 'بلا كلية', count: none }] : [])],
      trend: { by, points: points.map((p, i) => ({ label: p.label, sub: p.sub, current: p.current, count: values[i] })) },
      requests: {
        month: monthNew, prevMonth, total: all, open: requests.filter((r) => OPEN_STATUSES.includes(r.status as never)).reduce((a, r) => a + r._count._all, 0),
        closed, counted: all - cancelled, rate: all - cancelled ? Math.round((closed / (all - cancelled)) * 100) : null,
        avgDays: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null, onTime: timed.length ? Math.round((onTime / timed.length) * 100) : null,
      },
    };
  }
}
