import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { effect, round2 } from './voucher-calc.js';

export const SUPPLIER_CATEGORIES = ['قرطاسية ومكتبية', 'أجهزة وحواسيب', 'أثاث وتجهيزات', 'صيانة وإصلاح', 'نظافة وضيافة', 'نقل ومواصلات', 'خدمات اتصالات وإنترنت', 'خدمات مهنية واستشارات', 'أخرى'];
const DEFAULT_CRITERIA = ['جودة التوريد/الخدمة', 'الالتزام بالمواعيد', 'السعر', 'التعامل والتواصل'];
const num = (v: unknown) => Number(v ?? 0);
const dayOf = (s?: string | null) => { if (!s) return null; const d = new Date(`${s}T00:00:00Z`); return Number.isNaN(d.getTime()) ? null : d; };
const t = (v?: string | null, n = 200) => v?.trim().slice(0, n) || null;
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
export interface SupplierBody { name?: string; category?: string; contactName?: string; phone?: string; email?: string; address?: string; taxNo?: string; note?: string; isActive?: boolean }

@Injectable()
export class FinanceSupplierService {
  constructor(private readonly prisma: PrismaService, private readonly vouchers: FinanceVoucherService) {}

  categories() { return SUPPLIER_CATEGORIES; }

  private clean(b: SupplierBody) {
    const name = (b.name ?? '').trim(); const category = (b.category ?? '').trim();
    if (!name || name.length > 120) throw new BadRequestException(tr('finance:theSupplierNameIsRequiredUpTo'));
    if (!category) throw new BadRequestException(tr('finance:chooseTheSupplierCategory'));
    const email = t(b.email, 120);
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new BadRequestException(tr('common:theEmailIsNotValid'));
    return { name, category, contactName: t(b.contactName, 100), phone: t(b.phone, 40), email, address: t(b.address, 200), taxNo: t(b.taxNo, 40), note: t(b.note, 300) };
  }

  async create(b: SupplierBody) {
    const data = this.clean(b);
    for (let i = 0; i < 3; i += 1) {
      const last = await this.prisma.supplier.findFirst({ orderBy: { code: 'desc' }, select: { code: true } });
      const code = `SP-${String((last ? Number(last.code.slice(3)) : 0) + 1).padStart(5, '0')}`;
      try {
        return await this.prisma.$transaction(async (tx) => {
          const party = await tx.financeParty.create({ data: { kind: 'SUPPLIER', name: data.name, phone: data.phone, note: `مورّد ${code}` } });
          return tx.supplier.create({ data: { ...data, code, partyId: party.id } });
        });
      } catch (e) { if ((e as { code?: string }).code !== 'P2002' || i === 2) throw e; }
    }
    throw new ConflictException(tr('finance:theSupplierCodeCouldNotBeGenerated'));
  }

  async update(id: string, b: SupplierBody) {
    const s = await this.prisma.supplier.findUnique({ where: { id } });
    if (!s) throw new NotFoundException(tr('finance:theSupplierDoesNotExist'));
    const data = this.clean(b);
    await this.prisma.financeParty.update({ where: { id: s.partyId }, data: { name: data.name, phone: data.phone, ...(b.isActive === undefined ? {} : { isActive: b.isActive }) } });
    return this.prisma.supplier.update({ where: { id }, data: { ...data, ...(b.isActive === undefined ? {} : { isActive: b.isActive }) } });
  }

  // رصيد كل مورّد: موجب = علينا له (مستحقات غير مسددة).
  private async owed(partyIds: string[]) {
    const vs = await this.prisma.financeVoucher.findMany({ where: { status: 'ACTIVE', partyId: { in: partyIds } }, select: { partyId: true, kind: true, amount: true, owedBy: true } });
    const m = new Map<string, number>();
    for (const v of vs) m.set(v.partyId!, round2((m.get(v.partyId!) ?? 0) - effect({ kind: v.kind, amount: num(v.amount), owedBy: v.owedBy })));
    return m;
  }

  async list(q: { search?: string; category?: string; active?: string }) {
    const s = q.search?.trim();
    const rows = await this.prisma.supplier.findMany({
      where: { ...(q.category ? { category: q.category } : {}), ...(q.active === '1' ? { isActive: true } : {}), ...(s ? { OR: [{ name: { contains: s, mode: 'insensitive' as const } }, { code: { contains: s, mode: 'insensitive' as const } }, { contactName: { contains: s, mode: 'insensitive' as const } }] } : {}) },
      include: { ratings: { select: { average: true } } }, orderBy: { name: 'asc' }, take: 500,
    });
    const owed = await this.owed(rows.map((r) => r.partyId));
    return rows.map(({ ratings, ...r }) => ({ ...r, owed: owed.get(r.partyId) ?? 0, rating: ratings.length ? round2(ratings.reduce((a, x) => a + num(x.average), 0) / ratings.length) : null, ratingCount: ratings.length }));
  }

  /** سجل التعامل مع مورّد: الأوامر والفواتير والكشف والتقييمات والعقود. */
  async ledger(id: string) {
    const s = await this.prisma.supplier.findUnique({ where: { id }, include: { orders: { orderBy: { date: 'desc' } }, invoices: { orderBy: { date: 'desc' } }, ratings: { orderBy: { createdAt: 'desc' } }, contracts: { select: { id: true, number: true, title: true, status: true, endDate: true, value: true } } } });
    if (!s) throw new NotFoundException(tr('finance:theSupplierDoesNotExist'));
    const statement = await this.vouchers.partyStatement(s.partyId, {});
    const owed = round2(-statement.closing);
    return {
      supplier: { id: s.id, code: s.code, name: s.name, category: s.category, contactName: s.contactName, phone: s.phone, email: s.email, address: s.address, taxNo: s.taxNo, note: s.note, isActive: s.isActive, partyId: s.partyId },
      owed,
      orders: s.orders.map((o) => ({ id: o.id, number: o.number, description: o.description, amount: num(o.amount), date: iso(o.date), expectedDate: iso(o.expectedDate), status: o.status, requestNumber: o.requestNumber })),
      invoices: s.invoices.map((i) => ({ id: i.id, invoiceNo: i.invoiceNo, amount: num(i.amount), date: iso(i.date), dueDate: iso(i.dueDate), description: i.description, category: i.category, dueVoucher: i.dueVoucher, orderId: i.orderId })),
      statement: { opening: statement.opening, closing: statement.closing, lines: statement.lines.map((l) => ({ number: l.number, date: iso(l.date as Date), category: l.category, description: l.description, kind: l.kind, amount: l.amount, owedBy: l.owedBy, balance: l.balance })) },
      ratings: s.ratings.map((r) => ({ id: r.id, scores: r.scores as Record<string, number>, average: num(r.average), note: r.note, byName: r.byName, createdAt: r.createdAt.toISOString().slice(0, 10) })),
      contracts: s.contracts.map((c) => ({ ...c, value: num(c.value), endDate: iso(c.endDate) })),
    };
  }

  /* ---------- أوامر الشراء والفواتير ---------- */

  private async me(actor: Actor) {
    const u = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    return u?.displayName || u?.email || null;
  }

  async createOrder(actor: Actor, supplierId: string, b: { description?: string; amount?: number; date?: string; expectedDate?: string; requestNumber?: string }) {
    const s = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!s) throw new NotFoundException(tr('finance:theSupplierDoesNotExist'));
    if (!s.isActive) throw new BadRequestException(tr('finance:theSupplierIsDeactivated'));
    const amount = round2(Number(b.amount)); const description = (b.description ?? '').trim(); const date = dayOf(b.date ?? new Date().toISOString().slice(0, 10));
    if (!description) throw new BadRequestException(tr('finance:anOrderDescriptionIsRequired'));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new BadRequestException(tr('finance:theOrderValueIsNotValid'));
    if (!date) throw new BadRequestException(tr('common:theDateIsNotValid2'));
    const expected = b.expectedDate ? dayOf(b.expectedDate) : null;
    if (b.expectedDate && !expected) throw new BadRequestException(tr('finance:theDeliveryDateIsNotValid'));
    const by = await this.me(actor);
    for (let i = 0; i < 3; i += 1) {
      const prefix = `PUR-${date.getUTCFullYear()}-`;
      const last = await this.prisma.purchaseOrder.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
      const number = `${prefix}${String((last ? Number(last.number.slice(prefix.length)) : 0) + 1).padStart(5, '0')}`;
      try { return await this.prisma.purchaseOrder.create({ data: { number, supplierId, description: description.slice(0, 300), amount, date, expectedDate: expected, requestNumber: t(b.requestNumber, 30), createdByName: by } }); }
      catch (e) { if ((e as { code?: string }).code !== 'P2002' || i === 2) throw e; }
    }
    throw new ConflictException(tr('finance:theOrderNumberCouldNotBeGenerated'));
  }

  async setOrderStatus(id: string, status?: string) {
    if (status !== 'RECEIVED' && status !== 'CANCELLED') throw new BadRequestException(tr('common:theStatusIsNotValid'));
    const o = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!o) throw new NotFoundException(tr('finance:theOrderDoesNotExist'));
    if (o.status !== 'OPEN') throw new BadRequestException(tr('finance:theOrderIsAlreadyClosed'));
    return this.prisma.purchaseOrder.update({ where: { id }, data: { status } });
  }

  // الفاتورة تُسجَّل مستحقاً على الجامعة للمورّد؛ والدفع بسند دفع من تبويب السندات (يظهر بالكشف).
  async createInvoice(actor: Actor, supplierId: string, b: { invoiceNo?: string; amount?: number; date?: string; dueDate?: string; description?: string; category?: string; orderId?: string }) {
    const s = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!s) throw new NotFoundException(tr('finance:theSupplierDoesNotExist'));
    const invoiceNo = (b.invoiceNo ?? '').trim(); const amount = round2(Number(b.amount)); const date = dayOf(b.date ?? new Date().toISOString().slice(0, 10)); const description = (b.description ?? '').trim() || `فاتورة ${invoiceNo}`;
    if (!invoiceNo || invoiceNo.length > 40) throw new BadRequestException(tr('finance:theInvoiceNumberIsRequired'));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new BadRequestException(tr('finance:theInvoiceAmountIsNotValid'));
    if (!date) throw new BadRequestException(tr('common:theDateIsNotValid2'));
    const due = b.dueDate ? dayOf(b.dueDate) : null;
    if (b.dueDate && !due) throw new BadRequestException(tr('finance:theDueDateIsNotValid'));
    if (b.orderId) { const o = await this.prisma.purchaseOrder.findUnique({ where: { id: b.orderId } }); if (!o || o.supplierId !== supplierId) throw new BadRequestException(tr('finance:thePurchaseOrderDoesNotBelongTo')); }
    if (await this.prisma.supplierInvoice.findUnique({ where: { supplierId_invoiceNo: { supplierId, invoiceNo } } })) throw new ConflictException(tr('finance:thisInvoiceNumberIsAlreadyRecordedFor'));
    const category = (b.category ?? '').trim() || 'مشتريات';
    const v = await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'UNIVERSITY', partyId: s.partyId, category, amount, date: iso(date)!, description: `فاتورة مورّد ${invoiceNo} — ${description}`.slice(0, 480) });
    return this.prisma.supplierInvoice.create({ data: { supplierId, orderId: b.orderId || null, invoiceNo, amount, date, dueDate: due, description: description.slice(0, 300), category, dueVoucher: v.number, createdByName: await this.me(actor) } });
  }

  /* ---------- التقييم ---------- */

  async criteria() {
    if (!(await this.prisma.supplierCriterion.count())) await this.prisma.supplierCriterion.createMany({ data: DEFAULT_CRITERIA.map((name) => ({ name })), skipDuplicates: true });
    return this.prisma.supplierCriterion.findMany({ orderBy: { name: 'asc' } });
  }

  async saveCriterion(b: { id?: string; name?: string; isActive?: boolean }) {
    const name = (b.name ?? '').trim();
    if (!name || name.length > 60) throw new BadRequestException(tr('finance:theCriterionNameIsRequiredUpTo'));
    try { return b.id ? await this.prisma.supplierCriterion.update({ where: { id: b.id }, data: { name, ...(b.isActive === undefined ? {} : { isActive: b.isActive }) } }) : await this.prisma.supplierCriterion.create({ data: { name } }); }
    catch (e) { if ((e as { code?: string }).code === 'P2002') throw new ConflictException(tr('finance:theCriterionAlreadyExists')); throw e; }
  }

  async rate(actor: Actor, supplierId: string, b: { scores?: Record<string, number>; note?: string }) {
    if (!(await this.prisma.supplier.findUnique({ where: { id: supplierId } }))) throw new NotFoundException(tr('finance:theSupplierDoesNotExist'));
    const active = (await this.criteria()).filter((c) => c.isActive).map((c) => c.name);
    const scores: Record<string, number> = {};
    for (const name of active) { const v = Number(b.scores?.[name]); if (!Number.isInteger(v) || v < 1 || v > 5) throw new BadRequestException(tr('finance:rateNameFrom1To5', { name })); scores[name] = v; }
    if (!active.length) throw new BadRequestException(tr('finance:thereAreNoActiveEvaluationCriteria'));
    const average = round2(Object.values(scores).reduce((a, v) => a + v, 0) / active.length);
    return this.prisma.supplierRating.create({ data: { supplierId, scores, average, note: t(b.note, 300), byName: await this.me(actor) } });
  }
}
