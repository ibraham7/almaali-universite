import { tr, trLater, trTermLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { ORDER_KINDS, nextStatus } from './payment-order-calc.js';
import { notifyUsers } from '../notifications/notify.js';

const row = <T extends { amount: unknown; kind: string }>(o: T) => ({ ...o, amount: Number(o.amount), kindLabel: ORDER_KINDS[o.kind] ?? o.kind });

@Injectable()
export class FinanceOrderService {
  constructor(private readonly prisma: PrismaService, private readonly vouchers: FinanceVoucherService) {}

  kinds() { return Object.entries(ORDER_KINDS).map(([value, label]) => ({ value, label })); }

  private async nameOf(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { displayName: true, email: true } }).catch(() => null);
    return u?.displayName || u?.email || id;
  }

  private async nextNumber() {
    const prefix = `PO-${new Date().getFullYear()}-`;
    const last = await this.prisma.paymentOrder.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
    return `${prefix}${String((last ? Number(last.number.slice(prefix.length)) : 0) + 1).padStart(6, '0')}`;
  }

  // إنشاء أمر (أو عدة أوامر بالمبلغ نفسه لعدة مستفيدين، مثل العيدية).
  async create(actor: Actor, b: { kind?: string; partyIds?: string[]; amount?: number; reason?: string }) {
    if (!b.kind || !ORDER_KINDS[b.kind]) throw new BadRequestException(tr('finance:theOrderTypeIsNotValid'));
    const amount = Math.round(Number(b.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) throw new BadRequestException(tr('finance:theAmountMustBeGreaterThanZero2'));
    const reason = (b.reason ?? '').trim();
    if (!reason) throw new BadRequestException(tr('finance:aReasonDescriptionIsRequired'));
    const ids = [...new Set(b.partyIds ?? [])];
    if (!ids.length || ids.length > 300) throw new BadRequestException(tr('finance:chooseAtLeastOneBeneficiaryUpTo'));
    const parties = await this.prisma.financeParty.findMany({ where: { id: { in: ids }, isActive: true, kind: { in: ['EMPLOYEE', 'TEACHER'] } } });
    if (parties.length !== ids.length) throw new BadRequestException(tr('finance:beneficiariesMustBeRegisteredAndActiveEmployees'));
    const by = await this.nameOf(actor.id);
    const out = [];
    for (const p of parties) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try { out.push(await this.prisma.paymentOrder.create({ data: { number: await this.nextNumber(), kind: b.kind, partyId: p.id, partyName: p.name, amount, reason: reason.slice(0, 500), createdById: actor.id, createdByName: by } })); break; }
        catch (e) { if ((e as { code?: string }).code !== 'P2002' || attempt === 2) throw e; }
      }
    }
    return out.map(row);
  }

  async list(q: { status?: string; kind?: string; search?: string; page?: string }) {
    const where = { ...(q.status ? { status: q.status as never } : {}), ...(q.kind ? { kind: q.kind } : {}), ...(q.search?.trim() ? { OR: [{ partyName: { contains: q.search.trim(), mode: 'insensitive' as const } }, { number: { contains: q.search.trim(), mode: 'insensitive' as const } }] } : {}) };
    const [total, rows] = await Promise.all([this.prisma.paymentOrder.count({ where }), this.prisma.paymentOrder.findMany({ where, orderBy: { createdAt: 'desc' }, skip: Number(q.page ?? 0) * 25, take: 25 })]);
    return { total, rows: rows.map(row) };
  }

  async get(id: string) { const o = await this.prisma.paymentOrder.findUnique({ where: { id } }); if (!o) throw new NotFoundException(tr('finance:theOrderDoesNotExist')); return row(o); }

  // «موافقة الصرف»: تفعيل الإدارة. لا يجوز لمُنشئ الأمر تفعيله.
  async activate(actor: Actor, id: string) {
    const o = await this.get(id);
    if (!nextStatus('activate', o.status as never)) throw new ConflictException(tr('finance:thisOrderCannotBeActivatedInIts'));
    if (o.createdById === actor.id) throw new ForbiddenException(tr('finance:thePersonWhoCreatedTheOrderMay'));
    await this.prisma.paymentOrder.update({ where: { id }, data: { status: 'ACTIVATED', activatedById: actor.id, activatedByName: await this.nameOf(actor.id), activatedAt: new Date() } });
    return { ok: true };
  }

  async reject(actor: Actor, id: string, note?: string) {
    const o = await this.get(id);
    if (!nextStatus('reject', o.status as never)) throw new ConflictException(tr('finance:thisOrderCannotBeRejectedInIts'));
    if (!note?.trim()) throw new BadRequestException(tr('common:giveTheRejectionReason'));
    await this.prisma.paymentOrder.update({ where: { id }, data: { status: 'REJECTED', decisionNote: note.trim().slice(0, 300), activatedById: actor.id, activatedByName: await this.nameOf(actor.id), activatedAt: new Date() } });
    return { ok: true };
  }

  // الصرف الفعلي: لا يتم إلا بعد التفعيل، ويُصدر سند دفع تلقائياً.
  async pay(actor: Actor, id: string, b: { cashboxId?: string; method?: string }) {
    const o = await this.get(id);
    if (!nextStatus('pay', o.status as never)) throw new ConflictException(o.status === 'PENDING' ? tr('finance:theOrderHasNotBeenActivatedBy') : tr('finance:thisOrderCannotBePaidInIts'));
    const v = await this.vouchers.create(actor, { kind: 'PAYMENT', partyId: o.partyId, category: String(o.kindLabel), amount: o.amount, method: b.method, cashboxId: b.cashboxId, description: `صرف أمر ${o.number} — ${o.reason}` });
    await this.prisma.paymentOrder.update({ where: { id }, data: { status: 'PAID', voucherNumber: v.number, paidAt: new Date() } });
    const party = await this.prisma.financeParty.findUnique({ where: { id: o.partyId }, select: { refId: true } });
    await notifyUsers(this.prisma, [party?.refId], { kind: 'PAYMENT_ORDER', title: trLater('finance:paidToYouKindlabel', { kindLabel: trTermLater(o.kindLabel) }), body: trLater('finance:amountAmountOrderNumber', { amount: o.amount, number: o.number }), link: null }).catch(() => undefined);
    return { voucherNumber: v.number };
  }

  async void(id: string, note?: string) {
    const o = await this.get(id);
    if (!nextStatus('void', o.status as never)) throw new ConflictException(tr('finance:aPaidOrClosedOrderCannotBe'));
    if (!note?.trim()) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    await this.prisma.paymentOrder.update({ where: { id }, data: { status: 'VOIDED', decisionNote: note.trim().slice(0, 300) } });
    return { ok: true };
  }
}
