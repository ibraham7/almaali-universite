import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrCoreService, dateNeed, day, today } from './hr-core.service.js';
import { HrEmployeesService } from './hr-employees.service.js';
import { HrLoadService } from './hr-load.service.js';
import { round2, toDate } from './hr-calc.js';
import { CATEGORIES } from './hr-defs.js';

// T091: لوحة وتقارير الموارد البشرية ضمن نطاق صاحب الصلاحية. الرواتب لا تدخل هنا.
@Injectable()
export class HrReportsService {
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService, private readonly load: HrLoadService, private readonly attendance: HrAttendanceService) {}

  async overview(actor: Actor, q: { from?: string; to?: string; termId?: string }) {
    const scope = await this.core.scope(actor, 'hr.reports.view'); const year = today().slice(0, 4);
    const from = q.from ? dateNeed(q.from, 'من تاريخ') : toDate(`${year}-01-01`), to = q.to ? dateNeed(q.to, 'إلى تاريخ') : toDate(today()); const range = { gte: from, lte: to };
    const [employees, lookups, contracts, decisions, leaves, load, month, onLeave, pending] = await Promise.all([
      this.prisma.hrEmployee.findMany({ where: scope, select: { id: true, category: true, classificationId: true, jobTitleId: true, rankId: true, statusId: true, unitId: true, gender: true, userId: true, college: { select: { nameAr: true } }, department: { select: { nameAr: true, college: { select: { nameAr: true } } } } } }),
      this.core.lookups(), this.prisma.hrContract.findMany({ where: { employee: scope }, include: { renewal: { select: { id: true } }, employee: { select: { fullName: true, number: true, statusId: true } } } }),
      this.prisma.hrDecision.findMany({ where: { employee: scope, cancelledAt: null, effectiveAt: range }, select: { typeId: true } }),
      this.prisma.hrLeaveRequest.findMany({ where: { employee: scope, status: 'APPROVED', fromDate: range }, select: { amount: true, type: { select: { nameAr: true, unit: true } } } }),
      this.load.compute(q.termId, scope), this.attendance.monthOf(scope),
      this.prisma.hrLeaveRequest.findMany({ where: { employee: scope, status: 'APPROVED', type: { unit: 'DAY' }, fromDate: { lte: toDate(today()) }, toDate: { gte: toDate(today()) } }, select: { employee: { select: { fullName: true } }, toDate: true, type: { select: { nameAr: true } } }, take: 50 }),
      this.prisma.hrLeaveRequest.count({ where: { employee: scope, status: 'SUBMITTED' } }),
    ]);
    const by = new Map(lookups.map((l) => [l.id, l])); const effect = (id: string) => String(by.get(id)?.meta.effect ?? 'ACTIVE'); const staff = employees.filter((e) => effect(e.statusId) !== 'ENDED');
    const count = <T,>(list: T[], key: (x: T) => string | null | undefined, none = 'غير محدد') => { const m = new Map<string, number>(); for (const x of list) { const k = key(x) || none; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); };
    const name = (id: string | null) => (id ? by.get(id)?.nameAr : null);
    const states = contracts.filter((c) => effect(c.employee.statusId) !== 'ENDED' || c.renewal).map((c) => ({ c, ...HrEmployeesService.state(c, effect(c.statusId)) }));
    const stateLabel: Record<string, string> = { ACTIVE: 'سارية', EXPIRING: 'تنتهي قريباً', EXPIRED: 'انتهت دون تجديد', RENEWED: 'مجدَّدة', CLOSED: 'مغلقة', DRAFT: 'مسودة' };
    const leaveMap = new Map<string, { type: string; unit: string; count: number; amount: number }>(); for (const l of leaves) { const e = leaveMap.get(l.type.nameAr) ?? { type: l.type.nameAr, unit: l.type.unit, count: 0, amount: 0 }; e.count += 1; e.amount = round2(e.amount + Number(l.amount)); leaveMap.set(l.type.nameAr, e); }
    const sum = (k: 'present' | 'late' | 'absent' | 'leave' | 'workedHours') => round2(month.rows.reduce((a, r) => a + r[k], 0));
    return {
      from: day(from), to: day(to),
      totals: { all: staff.length, academic: staff.filter((e) => e.category === 'ACADEMIC').length, admin: staff.filter((e) => e.category === 'ADMIN').length, ended: employees.length - staff.length, active: staff.filter((e) => effect(e.statusId) === 'ACTIVE').length, noAccount: staff.filter((e) => !e.userId).length, onLeave: onLeave.length, pendingLeaves: pending, expiring: states.filter((s) => s.state === 'EXPIRING').length, expired: states.filter((s) => s.state === 'EXPIRED').length },
      byCategory: count(staff, (e) => CATEGORIES[e.category as keyof typeof CATEGORIES]), byClassification: count(staff, (e) => name(e.classificationId)), byStatus: count(employees, (e) => name(e.statusId)), byJobTitle: count(staff, (e) => name(e.jobTitleId)), byRank: count(staff.filter((e) => e.category === 'ACADEMIC'), (e) => name(e.rankId)),
      byCollege: count(staff, (e) => e.college?.nameAr, 'خارج الكليات'), byDepartment: count(staff.filter((e) => e.department), (e) => `${e.department!.nameAr} — ${e.department!.college.nameAr}`), byUnit: count(staff.filter((e) => e.unitId), (e) => name(e.unitId)),
      contracts: count(states, (s) => stateLabel[s.state]), contractTypes: count(states.filter((s) => s.state === 'ACTIVE' || s.state === 'EXPIRING'), (s) => name(s.c.typeId)),
      expiring: states.filter((s) => s.state === 'EXPIRING' || s.state === 'EXPIRED').sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)).slice(0, 100).map((s) => ({ employee: s.c.employee.fullName, number: s.c.number, endDate: day(s.c.endDate), daysLeft: s.daysLeft })),
      started: contracts.filter((c) => c.startDate >= from && c.startDate <= to && !c.renewedFromId).length, // التجديد يُحسب بيوم إجرائه: العقد الجديد يبدأ عادةً بعد انتهاء السابق.
      renewals: contracts.filter((c) => c.renewedFromId && day(c.createdAt)! >= day(from)! && day(c.createdAt)! <= day(to)!).length,
      decisions: count(decisions, (d) => name(d.typeId)), leaves: [...leaveMap.values()].sort((a, b) => b.count - a.count), onLeave: onLeave.map((l) => ({ employee: l.employee.fullName, type: l.type.nameAr, to: day(l.toDate) })),
      load: { term: load.term, rows: load.rows.map((r) => ({ fullName: r.fullName, college: r.college, quota: r.quota, total: r.total, diff: r.diff, state: r.state })), over: load.rows.filter((r) => r.state === 'OVER').length, under: load.rows.filter((r) => r.state === 'UNDER').length, full: load.rows.filter((r) => r.state === 'FULL').length, noQuota: load.rows.filter((r) => r.state === 'NO_QUOTA').length, hours: round2(load.rows.reduce((a, r) => a + r.total, 0)) },
      attendance: { month: month.month, present: sum('present'), late: sum('late'), absent: sum('absent'), leave: sum('leave'), workedHours: sum('workedHours'), rows: month.rows.filter((r) => r.absent || r.late || r.present).map((r) => ({ fullName: r.fullName, present: r.present, late: r.late, lateMinutes: r.lateMinutes, absent: r.absent, leave: r.leave, workedHours: r.workedHours, requiredHours: r.requiredHours })) },
    };
  }
}
