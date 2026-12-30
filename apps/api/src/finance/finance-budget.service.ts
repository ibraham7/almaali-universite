import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { HrPayrollService } from '../hr/hr-payroll.service.js';
import { budgetHealth, budgetRow, cashFlow, payrollLine } from './budget-calc.js';
import { round2 } from './voucher-calc.js';

const REPAY = 'تسديد سلفة';
const num = (v: unknown) => Number(v ?? 0);
const yearOf = (y?: string) => { const n = Number(y); return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : new Date().getUTCFullYear(); };
const range = (y: number) => ({ gte: new Date(`${y}-01-01T00:00:00Z`), lte: new Date(`${y}-12-31T23:59:59.999Z`) });

@Injectable()
export class FinanceBudgetService {
  constructor(private readonly prisma: PrismaService, private readonly vouchers: FinanceVoucherService, private readonly hrPayroll: HrPayrollService) {}

  /* ---------- الموازنة وبنود المصروفات ---------- */

  private async yearRow(year: number) {
    return (await this.prisma.budgetYear.findUnique({ where: { year } })) ?? { year, status: 'DRAFT' as const, alertPercent: 80, createdByName: null, approvedByName: null, approvedAt: null, note: null };
  }

  private async me(actor: Actor) { const u = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null); return u?.displayName || u?.email || null; }
  private async editable(year: number) { if ((await this.yearRow(year)).status === 'APPROVED') throw new BadRequestException(tr('finance:thisYearsBudgetIsApprovedReopenIt')); }

  // unit: undefined = كل الوحدات، '' = الموازنة العامة، أو معرّف وحدة.
  async budget(yq?: string, unit?: string) {
    const year = yearOf(yq); const info = await this.yearRow(year);
    const [lines, grouped, units] = await Promise.all([
      this.prisma.budgetLine.findMany({ where: { year, ...(unit === undefined || unit === 'ALL' ? {} : { unitId: unit === 'GENERAL' ? '' : unit }) }, orderBy: [{ kind: 'asc' }, { category: 'asc' }] }),
      this.prisma.financeVoucher.groupBy({ by: ['kind', 'category', 'unitId'], where: { status: 'ACTIVE', kind: { in: ['RECEIPT', 'PAYMENT'] }, date: range(year) }, _sum: { amount: true } }),
      this.prisma.budgetUnit.findMany({ orderBy: { name: 'asc' } }),
    ]);
    const uname = (id: string) => (id ? units.find((u) => u.id === id)?.name ?? 'وحدة محذوفة' : 'الجامعة (عام)');
    const wantUnit = unit === undefined || unit === 'ALL' ? null : unit === 'GENERAL' ? '' : unit;
    const actualOf = (kind: 'REVENUE' | 'EXPENSE', cat: string, uid: string) => num(grouped.find((g) => g.category === cat && (g.unitId ?? '') === uid && g.kind === (kind === 'REVENUE' ? 'RECEIPT' : 'PAYMENT'))?._sum.amount);
    const build = (kind: 'REVENUE' | 'EXPENSE') => {
      const own = lines.filter((l) => l.kind === kind).map((l) => {
        const row = budgetRow(num(l.planned), actualOf(kind, l.category, l.unitId)); const ceiling = num(l.ceiling ?? l.planned);
        return { id: l.id as string | null, category: l.category, unitId: l.unitId, unitName: uname(l.unitId), note: l.note, ceiling, health: kind === 'EXPENSE' ? budgetHealth(row.actual, ceiling, info.alertPercent) : ('OK' as const), ...row };
      });
      const listed = new Set(own.map((r) => `${r.category}|${r.unitId}`));
      const extra = grouped.filter((g) => g.kind === (kind === 'REVENUE' ? 'RECEIPT' : 'PAYMENT') && !listed.has(`${g.category}|${g.unitId ?? ''}`) && (wantUnit === null || (g.unitId ?? '') === wantUnit)).map((g) => ({ id: null as string | null, category: g.category, unitId: g.unitId ?? '', unitName: uname(g.unitId ?? ''), note: tr('finance:notListedInTheBudget'), ceiling: 0, health: 'OK' as const, ...budgetRow(0, num(g._sum.amount)) }));
      const rows = [...own, ...extra];
      return { rows, planned: round2(rows.reduce((a, r) => a + r.planned, 0)), actual: round2(rows.reduce((a, r) => a + r.actual, 0)) };
    };
    const revenue = build('REVENUE'); const expense = build('EXPENSE');
    return { year, status: info.status, alertPercent: info.alertPercent, approvedByName: info.approvedByName, createdByName: info.createdByName, units: units.map((u) => ({ id: u.id, name: u.name, isActive: u.isActive, collegeId: u.collegeId })), revenue, expense, surplusPlanned: round2(revenue.planned - expense.planned), surplusActual: round2(revenue.actual - expense.actual), overCount: expense.rows.filter((r) => r.health === 'OVER').length, nearCount: expense.rows.filter((r) => r.health === 'NEAR').length };
  }

  async saveLine(actor: Actor, b: { year?: number; kind?: string; category?: string; planned?: number; ceiling?: number | null; unitId?: string; note?: string }) {
    const year = Number(b.year); const planned = round2(Number(b.planned)); const category = (b.category ?? '').trim(); const unitId = (b.unitId ?? '').trim();
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new BadRequestException(tr('common:theYearIsNotValid'));
    if (b.kind !== 'REVENUE' && b.kind !== 'EXPENSE') throw new BadRequestException(tr('finance:theItemTypeIsNotValid'));
    if (!category || category.length > 80) throw new BadRequestException(tr('finance:theItemNameIsRequiredUpTo'));
    if (!Number.isFinite(planned) || planned < 0 || planned > 1e12) throw new BadRequestException(tr('finance:thePlannedAmountIsNotValid'));
    const ceiling = b.ceiling === undefined || b.ceiling === null || (b.ceiling as unknown) === '' ? null : round2(Number(b.ceiling));
    if (ceiling !== null && (!Number.isFinite(ceiling) || ceiling < 0 || ceiling > 1e12)) throw new BadRequestException(tr('finance:theCeilingIsNotValid'));
    if (unitId && !(await this.prisma.budgetUnit.findUnique({ where: { id: unitId }, select: { id: true } }))) throw new BadRequestException(tr('finance:theBudgetUnitDoesNotExist'));
    await this.editable(year);
    await this.prisma.budgetYear.upsert({ where: { year }, create: { year, createdByName: await this.me(actor) }, update: {} });
    const data = { year, kind: b.kind as 'REVENUE' | 'EXPENSE', category, unitId, planned, ceiling, note: b.note?.trim().slice(0, 200) || null };
    return this.prisma.budgetLine.upsert({ where: { year_kind_category_unitId: { year, kind: data.kind, category, unitId } }, create: data, update: { planned, ceiling, note: data.note, alertLevel: 0 } });
  }

  async deleteLine(id: string) {
    const l = await this.prisma.budgetLine.findUnique({ where: { id } });
    if (!l) throw new NotFoundException(tr('common:theItemDoesNotExist2'));
    await this.editable(l.year);
    await this.prisma.budgetLine.delete({ where: { id } });
    return { ok: true };
  }

  // اعتماد موازنة السنة: من أنشأها لا يعتمدها. بعد الاعتماد تُفرض سقوف البنود على سندات الدفع.
  async approveYear(actor: Actor, yq: string) {
    const year = yearOf(yq); const info = await this.yearRow(year); const by = await this.me(actor);
    if (info.status === 'APPROVED') throw new BadRequestException(tr('finance:theBudgetHasAlreadyBeenApproved'));
    if (!(await this.prisma.budgetLine.count({ where: { year } }))) throw new BadRequestException(tr('finance:thereAreNoItemsToApprove'));
    if (info.createdByName && info.createdByName === by) throw new ForbiddenException(tr('finance:youCannotApproveABudgetYouCreated'));
    await this.prisma.budgetYear.upsert({ where: { year }, create: { year, status: 'APPROVED', approvedByName: by, approvedAt: new Date() }, update: { status: 'APPROVED', approvedByName: by, approvedAt: new Date() } });
    await this.prisma.budgetLine.updateMany({ where: { year }, data: { alertLevel: 0 } });
    return this.budget(String(year));
  }

  async reopenYear(actor: Actor, yq: string, reason?: string) {
    const year = yearOf(yq); const info = await this.yearRow(year);
    if (info.status !== 'APPROVED') throw new BadRequestException(tr('finance:theBudgetIsNotApproved'));
    if (!reason?.trim()) throw new BadRequestException(tr('finance:aReopeningReasonIsRequired'));
    await this.prisma.budgetYear.update({ where: { year }, data: { status: 'DRAFT', approvedByName: null, approvedAt: null, note: `أُعيد فتحها بواسطة ${await this.me(actor)}: ${reason.trim().slice(0, 200)}` } });
    return this.budget(String(year));
  }

  async setAlertPercent(yq: string, pct?: number) {
    const year = yearOf(yq); const n = Number(pct);
    if (!Number.isInteger(n) || n < 1 || n > 100) throw new BadRequestException(tr('finance:theAlertPercentageMustBeBetween1'));
    await this.prisma.budgetYear.upsert({ where: { year }, create: { year, alertPercent: n }, update: { alertPercent: n } });
    await this.prisma.budgetLine.updateMany({ where: { year }, data: { alertLevel: 0 } });
    return { ok: true };
  }

  /* ---------- وحدات الموازنة (كليات وإدارات) ---------- */

  async addUnit(b: { name?: string; collegeId?: string }) {
    const name = (b.name ?? '').trim();
    if (!name || name.length > 80) throw new BadRequestException(tr('finance:theUnitNameIsRequiredUpTo'));
    try { return await this.prisma.budgetUnit.create({ data: { name, collegeId: b.collegeId || null } }); }
    catch (e) { if ((e as { code?: string }).code === 'P2002') throw new ConflictException(tr('finance:thereIsAUnitWithThisName')); throw e; }
  }

  async setUnitActive(id: string, isActive: boolean) {
    if (!(await this.prisma.budgetUnit.findUnique({ where: { id } }))) throw new NotFoundException(tr('common:theUnitDoesNotExist'));
    return this.prisma.budgetUnit.update({ where: { id }, data: { isActive: !!isActive } });
  }

  // إضافة كل كلية كوحدة موازنة (من لا وحدة لها بعد).
  async syncColleges() {
    const [colleges, units] = await Promise.all([this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.budgetUnit.findMany({ select: { name: true, collegeId: true } })]);
    const have = new Set(units.flatMap((u) => [u.collegeId, u.name]));
    const missing = colleges.filter((c) => !have.has(c.id) && !have.has(c.nameAr));
    if (missing.length) await this.prisma.budgetUnit.createMany({ data: missing.map((c) => ({ name: c.nameAr, collegeId: c.id })), skipDuplicates: true });
    return { added: missing.length };
  }

  /* ---------- التدفق المالي ---------- */

  async cashflow(yq?: string) {
    const year = yearOf(yq);
    const vs = await this.prisma.financeVoucher.findMany({ where: { status: 'ACTIVE', kind: { in: ['RECEIPT', 'PAYMENT', 'ADVANCE'] }, date: range(year) }, select: { kind: true, amount: true, date: true } });
    return { year, ...cashFlow(vs.map((v) => ({ kind: v.kind, amount: num(v.amount), date: v.date })), year) };
  }

  /* ---------- الرواتب ---------- */

  async salaries() {
    const parties = await this.prisma.financeParty.findMany({ where: { kind: { in: ['EMPLOYEE', 'TEACHER'] }, isActive: true }, include: { salary: true }, orderBy: { name: 'asc' } });
    return parties.map((p) => ({ partyId: p.id, name: p.name, kind: p.kind, basic: p.salary ? num(p.salary.basic) : null, allowances: p.salary ? num(p.salary.allowances) : null, taxRate: p.salary ? num(p.salary.taxRate) : null, isActive: p.salary?.isActive ?? false }));
  }

  async saveSalary(partyId: string, b: { basic?: number; allowances?: number; taxRate?: number; isActive?: boolean }) {
    const party = await this.prisma.financeParty.findUnique({ where: { id: partyId } });
    if (!party || !['EMPLOYEE', 'TEACHER'].includes(party.kind)) throw new NotFoundException(tr('finance:theEmployeeInstructorDoesNotExist'));
    const basic = round2(Number(b.basic)); const allowances = round2(Number(b.allowances ?? 0)); const taxRate = Number(b.taxRate ?? 0);
    if (!Number.isFinite(basic) || basic <= 0 || basic > 1e10) throw new BadRequestException(tr('finance:theBasicSalaryIsNotValid'));
    if (!Number.isFinite(allowances) || allowances < 0) throw new BadRequestException(tr('finance:theAllowancesAreNotValid'));
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw new BadRequestException(tr('finance:theTaxRateMustBeBetween0'));
    const data = { basic, allowances, taxRate, ...(b.isActive === undefined ? {} : { isActive: b.isActive }) };
    return this.prisma.salaryProfile.upsert({ where: { partyId }, create: { partyId, ...data }, update: data });
  }

  // الرصيد المتبقي من السلف والقروض لطرف: المصروف − المسدَّد.
  private async outstanding(partyIds: string[]) {
    const g = await this.prisma.financeVoucher.groupBy({ by: ['partyId', 'kind', 'category'], where: { status: 'ACTIVE', partyId: { in: partyIds }, OR: [{ kind: 'ADVANCE' }, { kind: 'RECEIPT', category: REPAY }] }, _sum: { amount: true } });
    const m = new Map<string, { advanced: number; repaid: number }>();
    for (const r of g) { if (!r.partyId) continue; const e = m.get(r.partyId) ?? { advanced: 0, repaid: 0 }; if (r.kind === 'ADVANCE') e.advanced += num(r._sum.amount); else e.repaid += num(r._sum.amount); m.set(r.partyId, e); }
    return m;
  }

  async runs() {
    const rs = await this.prisma.payrollRun.findMany({ orderBy: { month: 'desc' }, include: { lines: { select: { net: true } } }, take: 60 });
    return rs.map((r) => ({ id: r.id, month: r.month, status: r.status, count: r.lines.length, net: round2(r.lines.reduce((a, l) => a + num(l.net), 0)), createdByName: r.createdByName, approvedByName: r.approvedByName }));
  }

  async createRun(actor: Actor, month?: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) throw new BadRequestException(tr('finance:enterTheMonthAs202703'));
    if (await this.prisma.payrollRun.findUnique({ where: { month: month! } })) throw new ConflictException(tr('finance:thereIsAlreadyAPayrollSheetFor'));
    const profiles = await this.prisma.salaryProfile.findMany({ where: { isActive: true, party: { isActive: true } }, include: { party: true } });
    if (!profiles.length) throw new BadRequestException(tr('finance:noSalariesAreDefinedDefineTheSalaries'));
    // من له ملف وظيفي يُحتسب راتبه من الموارد البشرية (بدلات وحسميات وغياب وإجازات)، وغيره بالراتب المعرّف هنا كما كان.
    const plan = await this.hrPayroll.byParty(month!);
    const lines = profiles.filter((p) => !plan.get(p.partyId)?.skip).map((p) => {
      const base = { partyId: p.partyId, name: p.party.name, kind: p.party.kind };
      const c = plan.get(p.partyId)?.calc;
      if (c) return { ...base, basic: c.basic, allowances: c.allowances, tax: c.tax, otherDeductions: c.deductions, net: c.net, details: c.details as unknown as object };
      const l = payrollLine({ basic: num(p.basic), allowances: num(p.allowances), taxRate: num(p.taxRate) });
      return { ...base, basic: num(p.basic), allowances: num(p.allowances), tax: l.tax, net: l.net };
    });
    if (!lines.length) throw new BadRequestException(tr('finance:noOneIsEntitledToASalary'));
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    const run = await this.prisma.payrollRun.create({
      data: {
        month: month!, createdByName: me?.displayName || me?.email || null,
        lines: { create: lines },
      },
    });
    return this.run(run.id);
  }

  async run(id: string) {
    const r = await this.prisma.payrollRun.findUnique({ where: { id }, include: { lines: { orderBy: [{ kind: 'asc' }, { name: 'asc' }] } } });
    if (!r) throw new NotFoundException(tr('finance:thePayrollSheetDoesNotExist'));
    const out = await this.outstanding(r.lines.map((l) => l.partyId));
    const lines = r.lines.map((l) => { const o = out.get(l.partyId); return { id: l.id, partyId: l.partyId, name: l.name, kind: l.kind, basic: num(l.basic), allowances: num(l.allowances), gross: round2(num(l.basic) + num(l.allowances)), tax: num(l.tax), advanceRecovery: num(l.advanceRecovery), otherDeductions: num(l.otherDeductions), net: num(l.net), details: (l.details ?? null) as unknown as Array<{ name: string; amount: number; effect: string }> | null, advanceBalance: o ? round2(o.advanced - o.repaid) : 0 }; });
    const sum = (k: 'gross' | 'tax' | 'advanceRecovery' | 'otherDeductions' | 'net') => round2(lines.reduce((a, l) => a + l[k], 0));
    return { id: r.id, month: r.month, status: r.status, createdByName: r.createdByName, approvedByName: r.approvedByName, lines, totals: { gross: sum('gross'), tax: sum('tax'), advanceRecovery: sum('advanceRecovery'), otherDeductions: sum('otherDeductions'), net: sum('net') } };
  }

  async updateLine(lineId: string, b: { advanceRecovery?: number; otherDeductions?: number }) {
    const l = await this.prisma.payrollLine.findUnique({ where: { id: lineId }, include: { run: true, } });
    if (!l) throw new NotFoundException(tr('finance:theRowDoesNotExist'));
    if (l.run.status !== 'DRAFT') throw new BadRequestException(tr('finance:theSheetIsApprovedAndCannotBe'));
    const adv = round2(Number(b.advanceRecovery ?? l.advanceRecovery)); const other = round2(Number(b.otherDeductions ?? l.otherDeductions));
    if (!Number.isFinite(adv) || adv < 0 || !Number.isFinite(other) || other < 0) throw new BadRequestException(tr('finance:theDeductionValueIsNotValid'));
    const bal = (await this.outstanding([l.partyId])).get(l.partyId);
    const owed = bal ? round2(bal.advanced - bal.repaid) : 0;
    if (adv > owed) throw new BadRequestException(tr('finance:theAdvanceDeductionIsLargerThanThe', { owed }));
    const calc = payrollLine({ basic: num(l.basic), allowances: num(l.allowances), taxRate: num(l.tax) > 0 ? (num(l.tax) / (num(l.basic) + num(l.allowances))) * 100 : 0, advanceRecovery: adv, otherDeductions: other });
    if (calc.error) throw new BadRequestException(calc.error);
    await this.prisma.payrollLine.update({ where: { id: lineId }, data: { advanceRecovery: adv, otherDeductions: other, net: calc.net } });
    return this.run(l.runId);
  }

  async deleteRun(id: string) {
    const r = await this.prisma.payrollRun.findUnique({ where: { id } });
    if (!r) throw new NotFoundException(tr('finance:thePayrollSheetDoesNotExist'));
    if (r.status !== 'DRAFT') throw new BadRequestException(tr('finance:anApprovedSheetCannotBeDeleted'));
    await this.prisma.payrollRun.delete({ where: { id } });
    return { ok: true };
  }

  // الاعتماد: لكل موظف مستحق براتبه الصافي، وسند قبض لما استُقطع من سلفته. المنشئ لا يعتمد كشفه.
  async approveRun(actor: Actor, id: string) {
    const r = await this.prisma.payrollRun.findUnique({ where: { id }, include: { lines: true } });
    if (!r) throw new NotFoundException(tr('finance:thePayrollSheetDoesNotExist'));
    if (r.status !== 'DRAFT') throw new BadRequestException(tr('finance:theSheetHasAlreadyBeenApproved'));
    await this.assertNotCreator(actor, id);
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    const myName = me?.displayName || me?.email || null;
    const claimed = await this.prisma.payrollRun.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'APPROVED', approvedByName: myName, approvedAt: new Date() } });
    if (claimed.count === 0) throw new ConflictException(tr('finance:theSheetHasJustBeenApproved'));
    const date = new Date().toISOString().slice(0, 10);
    for (const l of r.lines) {
      if (num(l.net) > 0) await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'UNIVERSITY', partyId: l.partyId, category: 'راتب مستحق', amount: num(l.net), date, description: `راتب شهر ${r.month}` });
      if (num(l.advanceRecovery) > 0) await this.vouchers.create(actor, { kind: 'RECEIPT', partyId: l.partyId, category: REPAY, amount: num(l.advanceRecovery), date, method: 'PAYROLL', description: `استقطاع من راتب ${r.month}` });
    }
    return this.run(id);
  }

  /* ---------- بيان الضرائب وكشف السلف ---------- */

  async taxStatement(yq?: string) {
    const year = yearOf(yq);
    const lines = await this.prisma.payrollLine.findMany({ where: { run: { status: 'APPROVED', month: { startsWith: `${year}-` } } }, include: { run: { select: { month: true } } } });
    const by = new Map<string, { partyId: string; name: string; kind: string; months: number; gross: number; tax: number; net: number }>();
    for (const l of lines) { const e = by.get(l.partyId) ?? { partyId: l.partyId, name: l.name, kind: l.kind, months: 0, gross: 0, tax: 0, net: 0 }; e.months += 1; e.gross += num(l.basic) + num(l.allowances); e.tax += num(l.tax); e.net += num(l.net); by.set(l.partyId, e); }
    const rows = [...by.values()].map((e) => ({ ...e, gross: round2(e.gross), tax: round2(e.tax), net: round2(e.net) })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    return { year, rows, totals: { gross: round2(rows.reduce((a, r) => a + r.gross, 0)), tax: round2(rows.reduce((a, r) => a + r.tax, 0)), net: round2(rows.reduce((a, r) => a + r.net, 0)) } };
  }

  async advancesSheet() {
    const g = await this.prisma.financeVoucher.groupBy({ by: ['partyId', 'partyName', 'kind', 'category'], where: { status: 'ACTIVE', partyId: { not: null }, OR: [{ kind: 'ADVANCE' }, { kind: 'RECEIPT', category: REPAY }] }, _sum: { amount: true } });
    const m = new Map<string, { partyId: string; name: string; loan: number; advance: number; repaid: number }>();
    for (const r of g) {
      const e = m.get(r.partyId!) ?? { partyId: r.partyId!, name: r.partyName, loan: 0, advance: 0, repaid: 0 };
      const v = num(r._sum.amount);
      if (r.kind === 'RECEIPT') e.repaid += v; else if (r.category === 'قرض') e.loan += v; else e.advance += v;
      m.set(r.partyId!, e);
    }
    const rows = [...m.values()].map((e) => ({ ...e, loan: round2(e.loan), advance: round2(e.advance), repaid: round2(e.repaid), remaining: round2(e.loan + e.advance - e.repaid) })).filter((e) => e.loan + e.advance > 0).sort((a, b) => b.remaining - a.remaining);
    return { rows, totals: { loan: round2(rows.reduce((a, r) => a + r.loan, 0)), advance: round2(rows.reduce((a, r) => a + r.advance, 0)), repaid: round2(rows.reduce((a, r) => a + r.repaid, 0)), remaining: round2(rows.reduce((a, r) => a + r.remaining, 0)) } };
  }

  /** فصل المهام: من أنشأ الكشف لا يعتمده. */
  async assertNotCreator(actor: Actor, id: string) {
    const r = await this.prisma.payrollRun.findUnique({ where: { id }, select: { createdByName: true } });
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    if (r?.createdByName && r.createdByName === (me?.displayName || me?.email)) throw new ForbiddenException(tr('finance:youCannotApproveASheetYouCreated'));
  }
}
