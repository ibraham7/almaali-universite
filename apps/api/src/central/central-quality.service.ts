import { tr } from '../i18n/index.js';
import { Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import { percent } from './central-calc.js';
import { CentralGate } from './central-gate.js';
import { sheet } from './central-sheet.js';
import type { Q } from './central-modules.service.js';

const PAGE = 25;
export interface Row { id: string; number: string; name: string; extra: string }
export interface Check { title: string; missing: () => Promise<number>; total: () => Promise<number>; list: (skip: number, take: number) => Promise<Row[]> }
const LIVE: Prisma.StudentWhereInput = { status: { in: ['CONTINUING', 'PENDING_REGISTRATION'] } };

// جودة البيانات: كم سجلاً ينقصه شيء أساسي، ومن هم، وكيف تطورت الأرقام يوماً بعد يوم.
@Injectable()
export class CentralQualityService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CentralQualityService.name);
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService, private readonly gate: CentralGate) {}

  onModuleInit() {
    const run = () => this.snapshot().catch((e: unknown) => this.logger.error(`تعذر حفظ لقطة جودة البيانات: ${e instanceof Error ? e.message : String(e)}`));
    this.timer = setInterval(run, 10 * 60_000); this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private checks(): Record<string, Check> {
    const p = this.prisma; const today = new Date(`${localToday()}T00:00:00Z`);
    const student = (title: string, lack: Prisma.StudentWhereInput): Check => ({
      title, total: () => p.student.count({ where: LIVE }), missing: () => p.student.count({ where: { ...LIVE, ...lack } }),
      list: async (skip, take) => {
        const rows = await p.student.findMany({ where: { ...LIVE, ...lack }, orderBy: [{ universityId: 'asc' }, { id: 'asc' }], skip, take, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, programId: true } });
        const programs = new Map((await p.program.findMany({ select: { id: true, nameAr: true } })).map((x) => [x.id, x.nameAr]));
        return rows.map((s) => ({ id: s.id, number: s.universityId, name: s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' '), extra: programs.get(s.programId ?? '') ?? 'بلا برنامج' }));
      },
    });
    const section = { status: 'OPEN' as const, teacherId: null }; const plan = { isActive: true, studyPlans: { none: { status: 'APPROVED' as const } } };
    const contract = { endDate: null, contracts: { none: { OR: [{ endDate: null }, { endDate: { gte: today } }] } } };
    return {
      studentProgram: student('طلاب بلا برنامج دراسي', { programId: null }), studentAdvisor: student('طلاب بلا مرشد أكاديمي', { advisorId: null }),
      studentPhone: student('طلاب بلا رقم هاتف', { OR: [{ phone: null }, { phone: '' }] }), studentAccount: student('طلاب بلا حساب دخول', { userId: null }),
      sectionTeacher: { title: 'شعب مفتوحة بلا مدرّس', total: () => p.courseSection.count({ where: { status: 'OPEN' } }), missing: () => p.courseSection.count({ where: section }), list: async (skip, take) => (await p.courseSection.findMany({ where: section, orderBy: [{ course: { nameAr: 'asc' } }, { id: 'asc' }], skip, take, select: { id: true, sectionNumber: true, course: { select: { nameAr: true, code: true } } } })).map((s) => ({ id: s.id, number: s.course.code, name: s.course.nameAr, extra: `شعبة ${s.sectionNumber}` })) },
      teacherAccount: { title: 'مدرّسون بلا حساب دخول', total: () => p.teacher.count(), missing: () => p.teacher.count({ where: { userId: null } }), list: async (skip, take) => (await p.teacher.findMany({ where: { userId: null }, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip, take, select: { id: true, name: true } })).map((x) => ({ id: x.id, number: '', name: x.name, extra: '' })) },
      programPlan: { title: 'برامج بلا خطة دراسية معتمدة', total: () => p.program.count({ where: { isActive: true } }), missing: () => p.program.count({ where: plan }), list: async (skip, take) => (await p.program.findMany({ where: plan, orderBy: [{ nameAr: 'asc' }, { id: 'asc' }], skip, take, select: { id: true, nameAr: true, department: { select: { nameAr: true } } } })).map((x) => ({ id: x.id, number: '', name: x.nameAr, extra: x.department?.nameAr ?? '' })) },
      employeeContract: { title: 'موظفون بلا عقد ساري', total: () => p.hrEmployee.count({ where: { endDate: null } }), missing: () => p.hrEmployee.count({ where: contract }), list: async (skip, take) => (await p.hrEmployee.findMany({ where: contract, orderBy: [{ fullName: 'asc' }, { id: 'asc' }], skip, take, select: { id: true, fullName: true, jobTitle: true } })).map((x) => ({ id: x.id, number: '', name: x.fullName, extra: x.jobTitle ?? '' })) },
    };
  }
  private measure() { return Promise.all(Object.entries(this.checks()).map(async ([key, c]) => { const [missing, total] = await Promise.all([c.missing(), c.total()]); return { key, missing, total, percent: percent(total - missing, total) }; })); }

  // أول لقطة لكل يوم تُحفظ مع قياس اليوم نفسه.
  async snapshot() {
    const day = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`); const row = await this.prisma.systemDay.findUnique({ where: { day }, select: { quality: true } });
    if (!row || row.quality) return; const now = await this.measure();
    await this.prisma.systemDay.update({ where: { day }, data: { quality: Object.fromEntries(now.map((r) => [r.key, [r.missing, r.total]])) } });
  }

  async summary(actor: Actor) { await this.gate.need(actor, 'central.quality.view'); return this.measure(); }
  // نسبة الاكتمال العامة كل يوم، وعدد النواقص لكل فحص.
  async history(actor: Actor, q: Q) {
    await this.gate.need(actor, 'central.quality.view'); const days = [30, 90, 365].includes(Number(q.days)) ? Number(q.days) : 90;
    const rows = await this.prisma.systemDay.findMany({ where: { day: { gte: new Date(Date.now() - days * 86_400_000) } }, orderBy: { day: 'asc' }, select: { day: true, quality: true } });
    return rows.filter((r) => r.quality).map((r) => { const v = r.quality as Record<string, [number, number]>; const all = Object.values(v); const total = all.reduce((a, x) => a + x[1], 0); return { day: r.day.toISOString().slice(0, 10), percent: percent(total - all.reduce((a, x) => a + x[0], 0), total), missing: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x[0]])) }; });
  }
  private check(key: string) { const all = this.checks(); if (!Object.hasOwn(all, key)) throw new NotFoundException(tr('system:theCheckDoesNotExist')); return all[key]; }
  async list(actor: Actor, key: string, q: Q) {
    await this.gate.need(actor, 'central.quality.view'); await this.gate.need(actor, 'central.records.view');
    const c = this.check(key); const page = Math.max(1, Math.trunc(Number(q.page)) || 1); const [total, items] = await Promise.all([c.missing(), c.list((page - 1) * PAGE, PAGE)]);
    return { total, page, pages: Math.max(1, Math.ceil(total / PAGE)), items };
  }
  async export(actor: Actor, key: string) {
    await this.gate.need(actor, 'central.records.view'); await this.gate.need(actor, 'central.reports.export'); await this.gate.need(actor, 'central.quality.view');
    const c = this.check(key); const rows = await c.list(0, 20_000);
    await this.prisma.auditLog.create({ data: { action: 'CENTRAL_EXPORT', entity: 'CentralReport', userId: actor.id, details: JSON.stringify({ summary: `جودة البيانات: ${c.title}، ${rows.length} سجل` }) } });
    return sheet('النواقص', [['الرقم', 'الاسم', 'تفاصيل'], ...rows.map((r) => [r.number, r.name, r.extra])]);
  }
}
