import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrCoreService, day, num, numOrNull, text, today } from './hr-core.service.js';
import { isMonth, minutes, monthRange, payCalc, round2, toDate, type PayItemInput } from './hr-calc.js';
import { DEFAULT_PAY_RULES } from './hr-defs.js';

const DAY = 86_400_000;
const span = (a: string, b: string) => Math.max(0, Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY) + 1);
const max = (a: string, b: string) => (a > b ? a : b); const min = (a: string, b: string) => (a < b ? a : b);

// T090: الراتب الأساسي والبدلات والحسميات وقواعدها. يُحتسب هنا، ويُنشأ كشف الشهر ويُعتمد في المالية بنفس الأرقام.
@Injectable()
export class HrPayrollService {
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService, private readonly attendance: HrAttendanceService) {}

  /* ---------- الاحتساب ---------- */

  async plan(month: string, where: Prisma.HrEmployeeWhereInput = {}) {
    if (!isMonth(month)) throw new BadRequestException(tr('common:chooseTheMonth'));
    const { from, to } = monthRange(month);
    const [employees, statuses, items, rules, resolve, att] = await Promise.all([
      this.prisma.hrEmployee.findMany({ where: { AND: [where, { party: { isActive: true, salary: { isActive: true } } }] }, include: { party: { include: { salary: true } }, payItems: { where: { fromMonth: { lte: month }, OR: [{ toMonth: null }, { toMonth: { gte: month } }] } }, leaves: { where: { status: 'APPROVED', type: { payPercent: { lt: 100 } }, fromDate: { lte: toDate(to) }, toDate: { gte: toDate(from) } }, include: { type: { select: { unit: true, payPercent: true } } } } }, orderBy: { fullName: 'asc' } }),
      this.core.lookups(['STATUS']), this.core.lookups(['PAY_ITEM']), this.core.setting('payRules', DEFAULT_PAY_RULES), this.core.scheduleResolver(), this.attendance.monthOf(where, month),
    ]);
    const attOf = new Map(att.rows.map((r) => [r.employeeId, r])); const itemOf = new Map(items.map((i) => [i.id, i]));
    return employees.map((e) => {
      const salary = e.party!.salary!; const meta = statuses.find((s) => s.id === e.statusId)?.meta ?? {};
      const start = day(e.startDate ?? e.hireDate), end = day(e.endDate); const a = start ? max(start, from) : from, z = end ? min(end, to) : to; const calendarDays = span(from, to); const serviceDays = a > z ? 0 : span(a, z);
      const base = { employeeId: e.id, partyId: e.partyId!, number: e.number, fullName: e.fullName, category: e.category };
      const ended = meta.effect === 'ENDED';
      const skip = serviceDays === 0 ? (start && start > to ? 'لم يباشر بعد' : 'انتهت خدمته قبل هذا الشهر') : ended && !end ? 'انتهت خدمته بلا تاريخ مسجّل' : !ended && meta.paid === false ? 'حالته الوظيفية لا تستحق راتباً' : null;
      if (skip) return { ...base, skip, calc: null };
      const plan = resolve(e)?.plan ?? null; const first = plan?.days[0]; const dayMinutes = first ? minutes(first.end) - minutes(first.start) : 420;
      // الإجازة غير المدفوعة بأيامها التقويمية؛ وإن غطّت أيام الاستحقاق كلها فالشهر كاملاً.
      const unpaid = e.leaves.reduce((sum, l) => {
        const share = (100 - l.type.payPercent) / 100; if (l.type.unit === 'HOUR') return sum + (Number(l.amount) * 60 / dayMinutes) * share;
        const d = span(max(day(l.fromDate)!, a), min(day(l.toDate)!, z)); return sum + (d >= serviceDays ? (rules.monthDays * serviceDays) / calendarDays : Math.min(d, rules.monthDays)) * share;
      }, 0);
      const mine = attOf.get(e.id);
      const pay: PayItemInput[] = e.payItems.map((p) => { const t = itemOf.get(p.typeId); return { name: `${t?.nameAr ?? 'بند'}${p.mode === 'PERCENT' ? ` (${Number(p.value)}%)` : ''}`, effect: t?.meta.effect === 'DEDUCT' ? 'DEDUCT' : 'ADD', mode: p.mode, value: Number(p.value) }; });
      return { ...base, skip: null, calc: payCalc({ basic: Number(salary.basic), fixedAllowances: Number(salary.allowances), taxRate: Number(salary.taxRate), items: pay, absentDays: mine?.absent ?? 0, unpaidLeaveDays: unpaid, lateMinutes: mine?.lateMinutes ?? 0, dayMinutes, serviceDays, calendarDays, rules }) };
    });
  }

  // للمالية عند إنشاء كشف الشهر: مفتاحه الطرف المالي.
  async byParty(month: string) { return new Map((await this.plan(month)).map((r) => [r.partyId, r])); }

  async preview(actor: Actor, month: string) {
    const rows = await this.plan(month, await this.core.scope(actor, 'hr.payroll.view')); const run = await this.prisma.payrollRun.findUnique({ where: { month }, select: { status: true } });
    const sum = (k: 'basic' | 'allowances' | 'tax' | 'deductions' | 'net') => round2(rows.reduce((a, r) => a + (r.calc?.[k] ?? 0), 0));
    return { month, run: run?.status ?? null, rows: rows.map(({ partyId: _p, ...r }) => { void _p; return r; }), totals: { basic: sum('basic'), allowances: sum('allowances'), tax: sum('tax'), deductions: sum('deductions'), net: sum('net') } };
  }

  /* ---------- الراتب الأساسي ---------- */

  async list(actor: Actor, q: { search?: string }) {
    const s = text(q.search, 100); const ended = await this.core.statusIds('ENDED');
    const rows = await this.prisma.hrEmployee.findMany({ where: { AND: [await this.core.scope(actor, 'hr.payroll.view'), { OR: [{ statusId: { notIn: ended } }, { party: { salary: { isActive: true } } }] }, s ? { OR: [{ fullName: { contains: s, mode: 'insensitive' } }, { number: { contains: s } }] } : {}] }, include: { party: { include: { salary: true } }, payItems: { orderBy: { createdAt: 'desc' } } }, orderBy: { fullName: 'asc' } });
    const names = await this.core.names(['JOB_TITLE', 'STATUS']); const items = new Map((await this.core.lookups(['PAY_ITEM'])).map((i) => [i.id, i])); const now = today().slice(0, 7);
    return rows.map((e) => ({ employeeId: e.id, number: e.number, fullName: e.fullName, category: e.category, jobTitle: names.get(e.jobTitleId ?? '') ?? null, status: names.get(e.statusId) ?? null, basic: num(e.party?.salary?.basic), allowances: num(e.party?.salary?.allowances), taxRate: num(e.party?.salary?.taxRate), isActive: e.party?.salary?.isActive ?? false,
      items: e.payItems.map((p) => ({ id: p.id, typeId: p.typeId, type: items.get(p.typeId)?.nameAr ?? 'بند', effect: items.get(p.typeId)?.meta.effect === 'DEDUCT' ? 'DEDUCT' : 'ADD', mode: p.mode, value: Number(p.value), fromMonth: p.fromMonth, toMonth: p.toMonth, note: p.note, by: p.createdByName, current: p.fromMonth <= now && (!p.toMonth || p.toMonth >= now) })) }));
  }

  async saveSalary(actor: Actor, id: string, b: { basic?: number; allowances?: number; taxRate?: number; isActive?: boolean }) {
    const e = await this.core.employee(actor, id, 'hr.payroll.manage');
    if (e.userId === actor.id) throw new BadRequestException(tr('hr:employeesCannotEditTheirOwnSalary'));
    const basic = numOrNull(b.basic, 'الراتب الأساسي', 0.01, 1e10); if (basic === null) throw new BadRequestException(tr('hr:theBasicSalaryIsRequired'));
    const data = { basic, allowances: numOrNull(b.allowances, 'البدلات الثابتة', 0, 1e10) ?? 0, taxRate: numOrNull(b.taxRate, 'نسبة الضريبة', 0, 100) ?? 0, isActive: b.isActive ?? true };
    await this.prisma.$transaction(async (tx) => {
      let partyId = e.partyId;
      if (!partyId) {
        // إن كان له طرف مالي سابق (بحسابه، أو بنفس الاسم تماماً ووحيداً) يُربط به حتى لا يتكرر راتبه.
        const kinds = { kind: { in: ['EMPLOYEE', 'TEACHER'] }, isActive: true, hrEmployee: null }; const refs = [e.userId, e.teacherId].filter((x): x is string => !!x);
        const byRef = refs.length ? await tx.financeParty.findFirst({ where: { ...kinds, refId: { in: refs } } }) : null; const byName = byRef ? [] : await tx.financeParty.findMany({ where: { ...kinds, name: e.fullName }, take: 2 });
        partyId = byRef?.id ?? (byName.length === 1 ? byName[0].id : (await tx.financeParty.create({ data: { kind: e.category === 'ACADEMIC' ? 'TEACHER' : 'EMPLOYEE', name: e.fullName, phone: e.phone, refId: e.userId ?? e.teacherId } })).id);
        await tx.hrEmployee.update({ where: { id }, data: { partyId } });
      }
      const old = await tx.salaryProfile.findUnique({ where: { partyId } });
      await tx.salaryProfile.upsert({ where: { partyId }, create: { partyId, ...data }, update: data });
      const L: Array<[keyof typeof data, string]> = [['basic', 'الراتب الأساسي'], ['allowances', 'البدلات الثابتة'], ['taxRate', 'نسبة الضريبة'], ['isActive', 'الصرف']]; const f = (k: string, v: unknown) => (k === 'isActive' ? (v ? 'فعّال' : 'متوقف') : v == null ? 'غير محدد' : String(Number(v)));
      const changes = L.map(([k, label]) => ({ label, from: old ? f(k, old[k]) : 'غير محدد', to: f(k, data[k]) })).filter((c) => c.from !== c.to);
      if (changes.length) await this.core.audit(actor, 'HR_SALARY_UPDATED', 'HrPay', id, `راتب ${e.fullName}`, changes, tx);
    });
    return { ok: true };
  }

  async addItem(actor: Actor, id: string, b: { typeId?: string; mode?: string; value?: number; fromMonth?: string; toMonth?: string | null; note?: string }) {
    const e = await this.core.employee(actor, id, 'hr.payroll.manage'); if (e.userId === actor.id) throw new BadRequestException(tr('hr:employeesCannotEditTheirOwnSalary'));
    const type = await this.core.lookup('PAY_ITEM', b.typeId, 'البند'); const mode = b.mode === 'PERCENT' ? 'PERCENT' : 'AMOUNT';
    const value = numOrNull(b.value, mode === 'PERCENT' ? 'النسبة' : 'المبلغ', 0.01, mode === 'PERCENT' ? 200 : 1e10); if (value === null) throw new BadRequestException(tr('common:theValueIsRequired'));
    if (!isMonth(b.fromMonth)) throw new BadRequestException(tr('hr:chooseTheStartMonth')); const toMonth = b.toMonth || null; if (toMonth && (!isMonth(toMonth) || toMonth < b.fromMonth)) throw new BadRequestException(tr('hr:theEndMonthIsBeforeTheStart'));
    await this.assertOpen(b.fromMonth, toMonth);
    const r = await this.prisma.hrPayItem.create({ data: { employeeId: id, typeId: type.id, mode, value, fromMonth: b.fromMonth, toMonth, note: text(b.note, 300), createdByName: await this.core.nameOf(actor.id) } });
    await this.core.audit(actor, 'HR_PAY_ITEM_CREATED', 'HrPay', id, `${type.nameAr} — ${e.fullName}`, [{ label: 'القيمة', from: 'غير محدد', to: `${value}${mode === 'PERCENT' ? '%' : ''} (${b.fromMonth}${toMonth === b.fromMonth ? '' : ` – ${toMonth ?? 'مستمر'}`})` }]);
    return { id: r.id };
  }
  // كشف معتمد لا يتغيّر: بند لشهر واحد اعتُمد كشفه لن يُصرف أبداً، فنمنعه بوضوح.
  private async assertOpen(from: string, to: string | null) {
    if (to !== from) return; const run = await this.prisma.payrollRun.findUnique({ where: { month: from }, select: { status: true } });
    if (run?.status === 'APPROVED') throw new ConflictException(tr('hr:thisMonthsPayrollSheetIsApprovedRecord'));
  }
  async endItem(actor: Actor, id: string, toMonth: string | null) {
    const p = await this.prisma.hrPayItem.findUnique({ where: { id } }); if (!p) throw new NotFoundException(tr('common:theItemDoesNotExist2'));
    const e = await this.core.employee(actor, p.employeeId, 'hr.payroll.manage'); if (e.userId === actor.id) throw new BadRequestException(tr('hr:employeesCannotEditTheirOwnSalary'));
    const name = (await this.core.names(['PAY_ITEM'])).get(p.typeId) ?? 'بند'; const range = `${p.fromMonth} – ${p.toMonth ?? 'مستمر'}`;
    if (toMonth) { if (!isMonth(toMonth) || toMonth < p.fromMonth) throw new BadRequestException(tr('hr:theStopMonthIsBeforeTheStart')); await this.prisma.hrPayItem.update({ where: { id }, data: { toMonth } }); }
    else {
      if (await this.prisma.payrollRun.count({ where: { status: 'APPROVED', month: { gte: p.fromMonth, ...(p.toMonth ? { lte: p.toMonth } : {}) } } })) throw new BadRequestException(tr('hr:thisItemIsPartOfAnApproved'));
      await this.prisma.hrPayItem.delete({ where: { id } });
    }
    await this.core.audit(actor, toMonth ? 'HR_PAY_ITEM_ENDED' : 'HR_PAY_ITEM_DELETED', 'HrPay', e.id, `${name} — ${e.fullName}`, [{ label: 'المدة', from: range, to: toMonth ? `${p.fromMonth} – ${toMonth}` : 'محذوف' }]);
    return { ok: true };
  }

  // قسائم الموظف نفسه: من الكشوف المعتمدة فقط.
  async slips(partyId: string | null) {
    if (!partyId) return [];
    const rows = await this.prisma.payrollLine.findMany({ where: { partyId, run: { status: 'APPROVED' } }, include: { run: { select: { month: true } } }, orderBy: { run: { month: 'desc' } }, take: 24 });
    return rows.map((l) => ({ month: l.run.month, basic: Number(l.basic), allowances: Number(l.allowances), tax: Number(l.tax), advanceRecovery: Number(l.advanceRecovery), otherDeductions: Number(l.otherDeductions), net: Number(l.net), details: (l.details ?? []) as unknown as Array<{ name: string; amount: number; effect: string }> }));
  }
}
