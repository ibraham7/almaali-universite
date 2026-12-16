import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { EXPENSE_TYPES, isOverdue, remainingOf, round2 } from './expense-calc.js';
import { activeUsersWithRoles, notifyUsers } from '../notifications/notify.js';

const num = (v: unknown) => Number(v ?? 0);
const day = (s: string, end = false) => new Date(`${s}T${end ? '23:59:59.999' : '00:00:00.000'}Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export interface ExpenseBody { type?: string; category?: string; unitId?: string; partyId?: string; beneficiaryName?: string; amount?: number; expenseDate?: string; dueDate?: string; invoiceNo?: string; description?: string }

type Row = { id: string; amount: unknown; paidAmount: unknown; status: string; dueDate: Date | null; type: string };
const shape = <T extends Row>(e: T) => { const amount = num(e.amount); const paid = num(e.paidAmount); const remaining = remainingOf(amount, paid); return { ...e, amount, paidAmount: paid, remaining, typeLabel: EXPENSE_TYPES[e.type] ?? e.type, overdue: isOverdue(e.status, e.dueDate, remaining) }; };

// المصروفات: تسجيل ← اعتماد (شخص آخر) ← صرف (شخص مخوَّل، كلياً أو على دفعات) مع سند دفع لكل دفعة.
@Injectable()
export class FinanceExpenseService {
  constructor(private readonly prisma: PrismaService, private readonly vouchers: FinanceVoucherService, private readonly access: AccessControlService) {}

  private async nameOf(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { displayName: true, email: true } }).catch(() => null);
    return u?.displayName || u?.email || id;
  }

  private async holders(permKey: string) {
    const grants = await this.prisma.jobRolePermission.findMany({ where: { permission: { key: permKey } }, select: { jobRole: { select: { assignments: { select: { userId: true } } } } } });
    const admins = await activeUsersWithRoles(this.prisma, ['SYSTEM_ADMIN']);
    return [...new Set([...grants.flatMap((g) => g.jobRole.assignments.map((a) => a.userId)), ...admins])];
  }

  async options() {
    const [units, cats, parties, boxes] = await Promise.all([
      this.prisma.budgetUnit.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.budgetLine.findMany({ where: { kind: 'EXPENSE' }, distinct: ['category'], select: { category: true }, orderBy: { category: 'asc' } }),
      this.prisma.financeParty.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, take: 500, select: { id: true, name: true, kind: true } }),
      this.prisma.financeCashbox.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    ]);
    return { types: Object.entries(EXPENSE_TYPES).map(([value, label]) => ({ value, label })), units, categories: cats.map((c) => c.category), parties, cashboxes: boxes };
  }

  async create(actor: Actor, b: ExpenseBody) {
    if (!b.type || !EXPENSE_TYPES[b.type]) throw new BadRequestException('نوع المصروف غير صالح.');
    const category = (b.category ?? '').trim();
    if (!category || category.length > 80) throw new BadRequestException('تصنيف المصروف مطلوب (حتى 80 حرفاً).');
    const amount = round2(Number(b.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new BadRequestException('المبلغ يجب أن يكون أكبر من صفر.');
    const description = (b.description ?? '').trim();
    if (!description) throw new BadRequestException('البيان مطلوب.');
    const party = b.partyId ? await this.prisma.financeParty.findUnique({ where: { id: b.partyId } }) : null;
    if (b.partyId && !party) throw new NotFoundException('المستفيد غير موجود.');
    const beneficiaryName = party?.name ?? (b.beneficiaryName ?? '').trim();
    if (!beneficiaryName || beneficiaryName.length > 120) throw new BadRequestException('المستفيد مطلوب: اختر طرفاً أو اكتب اسمه (حتى 120 حرفاً).');
    const unitId = b.unitId?.trim() || null;
    if (unitId && !(await this.prisma.budgetUnit.findUnique({ where: { id: unitId }, select: { id: true } }))) throw new BadRequestException('الوحدة غير موجودة.');
    const expenseDate = b.expenseDate ? day(b.expenseDate) : day(iso(new Date()));
    const dueDate = b.dueDate ? day(b.dueDate) : null;
    if (Number.isNaN(expenseDate.getTime()) || (dueDate && Number.isNaN(dueDate.getTime()))) throw new BadRequestException('التاريخ غير صالح.');
    if (dueDate && dueDate < expenseDate) throw new BadRequestException('تاريخ الاستحقاق قبل تاريخ المصروف.');
    const by = await this.nameOf(actor.id);
    const prefix = `EX-${expenseDate.getUTCFullYear()}-`;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const last = await this.prisma.expense.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
        const number = `${prefix}${String((last ? Number(last.number.slice(prefix.length)) : 0) + 1).padStart(6, '0')}`;
        const e = await this.prisma.expense.create({ data: { number, type: b.type as never, category, unitId, partyId: party?.id ?? null, beneficiaryName, amount, expenseDate, dueDate, invoiceNo: b.invoiceNo?.trim().slice(0, 60) || null, description: description.slice(0, 500), requestedById: actor.id, requestedByName: by } });
        const approvers = (await this.holders('finance.expenses.approve')).filter((u) => u !== actor.id);
        await notifyUsers(this.prisma, approvers, { kind: 'EXPENSE', title: 'مصروف بانتظار الاعتماد', body: `${e.number} — ${beneficiaryName} — ${amount}`, link: null }).catch(() => undefined);
        return shape(e);
      } catch (err) { if ((err as { code?: string }).code !== 'P2002' || attempt === 2) throw err; }
    }
    throw new ConflictException('تعذّر توليد رقم المصروف، أعد المحاولة.');
  }

  async list(q: { status?: string; type?: string; unitId?: string; from?: string; to?: string; search?: string; overdue?: string; page?: string }) {
    const where = {
      ...(q.status ? { status: q.status as never } : {}), ...(q.type ? { type: q.type as never } : {}), ...(q.unitId ? { unitId: q.unitId === 'GENERAL' ? null : q.unitId } : {}),
      ...((q.from || q.to) ? { expenseDate: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to, true) } : {}) } } : {}),
      ...(q.overdue === '1' ? { status: 'APPROVED' as const, dueDate: { lt: day(iso(new Date())) } } : {}),
      ...(q.search?.trim() ? { OR: ['beneficiaryName', 'number', 'description', 'invoiceNo', 'category'].map((f) => ({ [f]: { contains: q.search!.trim(), mode: 'insensitive' as const } })) } : {}),
    };
    const [total, rows, units] = await Promise.all([this.prisma.expense.count({ where }), this.prisma.expense.findMany({ where, orderBy: [{ createdAt: 'desc' }], skip: Number(q.page ?? 0) * 25, take: 25 }), this.prisma.budgetUnit.findMany({ select: { id: true, name: true } })]);
    const um = new Map(units.map((u) => [u.id, u.name]));
    return { total, rows: rows.map((r) => ({ ...shape(r), unitName: r.unitId ? um.get(r.unitId) ?? '—' : 'الجامعة (عام)' })).filter((r) => q.overdue !== '1' || r.remaining > 0) };
  }

  async get(id: string) {
    const e = await this.prisma.expense.findUnique({ where: { id }, include: { payments: { orderBy: { paidAt: 'asc' } } } });
    if (!e) throw new NotFoundException('المصروف غير موجود.');
    const unit = e.unitId ? await this.prisma.budgetUnit.findUnique({ where: { id: e.unitId }, select: { name: true } }) : null;
    return { ...shape(e), unitName: e.unitId ? unit?.name ?? '—' : 'الجامعة (عام)', payments: e.payments.map((p) => ({ ...p, amount: num(p.amount) })) };
  }

  async approve(actor: Actor, id: string) {
    const e = await this.get(id);
    if (e.status !== 'PENDING') throw new ConflictException('لا يمكن اعتماد المصروف في حالته الحالية.');
    if (e.requestedById === actor.id) throw new ForbiddenException('لا يجوز لمن سجّل المصروف أن يعتمده.');
    const r = await this.prisma.expense.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'APPROVED', decidedById: actor.id, decidedByName: await this.nameOf(actor.id), decidedAt: new Date() } });
    if (!r.count) throw new ConflictException('تغيّرت حالة المصروف، حدّث الصفحة.');
    await notifyUsers(this.prisma, [e.requestedById], { kind: 'EXPENSE', title: 'اعتُمد مصروفك', body: `${e.number} — ${e.amount}`, link: null }).catch(() => undefined);
    const execs = (await this.holders('finance.expenses.manage')).filter((u) => u !== e.requestedById);
    await notifyUsers(this.prisma, execs, { kind: 'EXPENSE', title: 'مصروف معتمد بانتظار الصرف', body: `${e.number} — ${e.beneficiaryName} — ${e.amount}`, link: null }).catch(() => undefined);
    return { ok: true };
  }

  async reject(actor: Actor, id: string, note?: string) {
    const e = await this.get(id);
    if (e.status !== 'PENDING') throw new ConflictException('لا يمكن رفض المصروف في حالته الحالية.');
    if (!note?.trim()) throw new BadRequestException('اذكر سبب الرفض.');
    const r = await this.prisma.expense.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'REJECTED', decisionNote: note.trim().slice(0, 300), decidedById: actor.id, decidedByName: await this.nameOf(actor.id), decidedAt: new Date() } });
    if (!r.count) throw new ConflictException('تغيّرت حالة المصروف، حدّث الصفحة.');
    await notifyUsers(this.prisma, [e.requestedById], { kind: 'EXPENSE', title: 'رُفض مصروفك', body: `${e.number} — ${note.trim().slice(0, 100)}`, link: null }).catch(() => undefined);
    return { ok: true };
  }

  // الإلغاء: قبل أي صرف فقط. من سجّله أو من يملك الاعتماد.
  async cancel(actor: Actor, id: string, note?: string) {
    const e = await this.get(id);
    if (!['PENDING', 'APPROVED'].includes(e.status)) throw new ConflictException('لا يمكن إلغاء المصروف في حالته الحالية.');
    if (e.paidAmount > 0) throw new ConflictException('بدأ صرف هذا المصروف؛ ألغِ سندات الدفع أولاً أو أغلقه بالمدفوع.');
    if (e.requestedById !== actor.id && !(await this.access.has(actor, ['finance.expenses.approve']))) throw new ForbiddenException('لا تملك صلاحية إلغاء هذا المصروف.');
    if (!note?.trim()) throw new BadRequestException('سبب الإلغاء مطلوب.');
    const r = await this.prisma.expense.updateMany({ where: { id, status: e.status as never, paidAmount: 0 }, data: { status: 'CANCELLED', decisionNote: note.trim().slice(0, 300) } });
    if (!r.count) throw new ConflictException('تغيّرت حالة المصروف، حدّث الصفحة.');
    return { ok: true };
  }

  // الصرف: كلياً أو دفعة. يحجز المبلغ أولاً بشرط تطابق المدفوع المقروء (تفاؤلي) ثم يُصدر السند، ويُرجَع الحجز إن فشل السند.
  async pay(actor: Actor, id: string, b: { amount?: number; cashboxId?: string; method?: string; overBudget?: boolean }) {
    const e = await this.get(id);
    if (e.status !== 'APPROVED') throw new ConflictException(e.status === 'PENDING' ? 'المصروف لم يُعتمد بعد.' : 'لا يمكن صرف هذا المصروف في حالته الحالية.');
    if (!b.cashboxId) throw new BadRequestException('اختر الصندوق الذي سيُصرف منه.');
    const pay = b.amount === undefined || b.amount === null || (b.amount as unknown) === '' ? e.remaining : round2(Number(b.amount));
    if (!Number.isFinite(pay) || pay <= 0) throw new BadRequestException('مبلغ الدفعة غير صالح.');
    if (pay > e.remaining) throw new BadRequestException(`مبلغ الدفعة يتجاوز المتبقي (${e.remaining}).`);
    const full = round2(e.paidAmount + pay) >= e.amount;
    const hold = await this.prisma.expense.updateMany({ where: { id, status: 'APPROVED', paidAmount: e.paidAmount }, data: { paidAmount: round2(e.paidAmount + pay), ...(full ? { status: 'PAID' as const } : {}) } });
    if (!hold.count) throw new ConflictException('تغيّر المصروف أثناء العملية (دفعة أخرى أو إلغاء). حدّث الصفحة وأعد المحاولة.');
    let v;
    try {
      v = await this.vouchers.create(actor, { kind: 'PAYMENT', partyId: e.partyId ?? undefined, partyName: e.beneficiaryName, category: e.category, amount: pay, method: b.method, cashboxId: b.cashboxId, unitId: e.unitId ?? undefined, overBudget: b.overBudget, description: `صرف مصروف ${e.number} — ${e.description}`.slice(0, 500) });
    } catch (err) {
      await this.prisma.expense.updateMany({ where: { id }, data: { paidAmount: e.paidAmount, status: 'APPROVED' } });
      throw err;
    }
    await this.prisma.expensePayment.create({ data: { expenseId: id, voucherId: v.id, voucherNumber: v.number, amount: pay, paidById: actor.id, paidByName: await this.nameOf(actor.id) } });
    await notifyUsers(this.prisma, [e.requestedById], { kind: 'EXPENSE', title: full ? 'صُرف مصروفك بالكامل' : 'صُرفت دفعة من مصروفك', body: `${e.number} — ${pay}`, link: null }).catch(() => undefined);
    return { voucherNumber: v.number, status: full ? 'PAID' : 'APPROVED', remaining: round2(e.remaining - pay) };
  }

  // تقرير المصروفات: تجميع حسب النوع والوحدة والتصنيف والمستفيد والشهر، والمستحق والمتأخر، ومطابقة مع سندات الدفع العامة.
  async report(q: { from?: string; to?: string; type?: string; unitId?: string }) {
    const where = { status: { in: ['APPROVED', 'PAID'] as never[] }, ...(q.type ? { type: q.type as never } : {}), ...(q.unitId ? { unitId: q.unitId === 'GENERAL' ? null : q.unitId } : {}), ...((q.from || q.to) ? { expenseDate: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to, true) } : {}) } } : {}) };
    const [rows, units, pending] = await Promise.all([this.prisma.expense.findMany({ where, take: 20000 }), this.prisma.budgetUnit.findMany({ select: { id: true, name: true } }), this.prisma.expense.count({ where: { status: 'PENDING' } })]);
    const um = new Map(units.map((u) => [u.id, u.name]));
    const group = (key: (r: (typeof rows)[number]) => string, label: (k: string) => string = (k) => k) => {
      const m = new Map<string, { key: string; count: number; amount: number; paid: number }>();
      for (const r of rows) { const k = key(r); const g = m.get(k) ?? { key: k, count: 0, amount: 0, paid: 0 }; g.count += 1; g.amount += num(r.amount); g.paid += num(r.paidAmount); m.set(k, g); }
      return [...m.values()].map((g) => ({ name: label(g.key), count: g.count, amount: round2(g.amount), paid: round2(g.paid), due: round2(g.amount - g.paid) })).sort((a, b) => b.amount - a.amount);
    };
    const shaped = rows.map(shape);
    const totalAmount = round2(rows.reduce((a, r) => a + num(r.amount), 0)); const totalPaid = round2(rows.reduce((a, r) => a + num(r.paidAmount), 0));
    const vWhere = { kind: 'PAYMENT' as const, status: 'ACTIVE' as const, ...((q.from || q.to) ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to, true) } : {}) } } : {}) };
    const allPay = await this.prisma.financeVoucher.aggregate({ _sum: { amount: true }, where: vWhere });
    const expPay = await this.prisma.expensePayment.aggregate({ _sum: { amount: true }, where: { expense: { id: { in: rows.map((r) => r.id) } } } });
    return {
      totals: { count: rows.length, amount: totalAmount, paid: totalPaid, due: round2(totalAmount - totalPaid), pendingApproval: pending, overdueCount: shaped.filter((r) => r.overdue).length, overdueAmount: round2(shaped.filter((r) => r.overdue).reduce((a, r) => a + r.remaining, 0)) },
      byType: group((r) => r.type, (k) => EXPENSE_TYPES[k] ?? k), byUnit: group((r) => r.unitId ?? '', (k) => (k ? um.get(k) ?? '—' : 'الجامعة (عام)')), byCategory: group((r) => r.category), byBeneficiary: group((r) => r.beneficiaryName).slice(0, 30), byMonth: group((r) => r.expenseDate.toISOString().slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name)),
      reconciliation: { expensesPaid: round2(num(expPay._sum.amount)), allPaymentVouchers: round2(num(allPay._sum.amount)), note: 'الفرق = سندات دفع أُصدرت خارج وحدة المصروفات (أوامر صرف، عقود، فواتير موردين، رواتب…).' },
      generatedAt: new Date(),
    };
  }
}
