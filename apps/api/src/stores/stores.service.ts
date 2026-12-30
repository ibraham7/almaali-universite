import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { dateNeed, day, need, num, numOrNull, text } from '../hr/hr-core.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { localToday } from '../teaching/attendance-calc.js';

type Body = Record<string, unknown>; type Tx = Prisma.TransactionClient;
export const VOUCHER_KINDS = ['IN', 'OUT', 'TRANSFER', 'COUNT'];
const TAKE = 50; const D = Prisma.Decimal;
export interface LineIn { itemId: string; qty: number }
// بنود صالحة بلا تكرار. الكمية موجبة بمنزلتين عشريتين (والجرد يقبل الصفر).
export function parseLines(v: unknown, zero = false): LineIn[] {
  if (!Array.isArray(v) || !v.length) throw new BadRequestException(tr('stores:addAtLeastOneItem')); if (v.length > 100) throw new BadRequestException(tr('stores:text100ItemsAtMost'));
  const seen = new Set<string>();
  return v.map((x: Body) => {
    const itemId = need(x?.itemId, 'المادة'); const qty = numOrNull(x?.qty, 'الكمية', 0, 9_999_999);
    if (qty === null || (!zero && qty <= 0)) throw new BadRequestException(tr('stores:enterAQuantityGreaterThanZeroFor'));
    const raw = Number(x.qty) * 100; if (Math.abs(raw - Math.round(raw)) > 1e-6) throw new BadRequestException(tr('stores:theQuantityCanHaveAtMostTwo'));
    if (seen.has(itemId)) throw new BadRequestException(tr('stores:theItemIsRepeatedInTheVoucher')); seen.add(itemId); return { itemId, qty };
  });
}
const V = { warehouse: { select: { nameAr: true } }, toWarehouse: { select: { nameAr: true } }, reversedBy: { select: { number: true } }, reverses: { select: { number: true } }, request: { select: { number: true } }, lines: { include: { item: { select: { code: true, nameAr: true, unit: true } } } } } as const;
const RQ = { lines: { include: { item: { select: { nameAr: true, unit: true } } } }, voucher: { select: { number: true } } } as const;

@Injectable()
export class StoresService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  private async nameOf(tx: Tx, id: string) { const u = await tx.user.findUnique({ where: { id }, select: { displayName: true, username: true } }); return u?.displayName ?? u?.username ?? 'موظف'; }

  async overview() {
    const [warehouses, items] = await Promise.all([this.prisma.warehouse.findMany({ orderBy: { nameAr: 'asc' } }), this.prisma.storeItem.findMany({ orderBy: { nameAr: 'asc' }, include: { balances: true } })]);
    return {
      warehouses, categories: [...new Set(items.map((i) => i.category).filter(Boolean))].sort(),
      items: items.map(({ balances, ...i }) => { const total = balances.reduce((a, b) => a.plus(b.qty), new D(0)); return { ...i, minQty: num(i.minQty), total: Number(total), low: i.isActive && i.minQty.gt(0) && total.lte(i.minQty), balances: Object.fromEntries(balances.map((b) => [b.warehouseId, Number(b.qty)])) }; }),
    };
  }
  async saveWarehouse(b: Body, id?: string) {
    const data = { nameAr: need(b.nameAr, 'اسم المستودع', 120), location: text(b.location), isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    if (await this.prisma.warehouse.findFirst({ where: { nameAr: data.nameAr, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('stores:thereIsAWarehouseWithThisName'));
    if (id && !data.isActive && (await this.prisma.storeBalance.count({ where: { warehouseId: id, qty: { gt: 0 } } }))) throw new ConflictException(tr('stores:theWarehouseHasItemsMoveThemFirst'));
    return id ? this.prisma.warehouse.update({ where: { id }, data }) : this.prisma.warehouse.create({ data });
  }
  async saveItem(b: Body, id?: string) {
    const data = { code: need(b.code, 'رمز المادة', 40), nameAr: need(b.nameAr, 'اسم المادة'), unit: need(b.unit, 'الوحدة', 40), category: text(b.category, 100), minQty: numOrNull(b.minQty, 'الحد الأدنى', 0, 9_999_999) ?? 0, isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    if (await this.prisma.storeItem.findFirst({ where: { code: data.code, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('stores:thisItemCodeIsAlreadyUsed'));
    return id ? this.prisma.storeItem.update({ where: { id }, data }) : this.prisma.storeItem.create({ data });
  }

  // يطبّق أثر البنود على الرصيد ويمنع السالب، مع قفل صفوف الأرصدة بترتيب ثابت.
  private async apply(tx: Tx, warehouseId: string, lines: Array<{ itemId: string; qty: Prisma.Decimal }>) {
    for (const l of [...lines].sort((a, b) => a.itemId.localeCompare(b.itemId))) {
      const r = await tx.storeBalance.upsert({ where: { warehouseId_itemId: { warehouseId, itemId: l.itemId } }, create: { warehouseId, itemId: l.itemId, qty: l.qty }, update: { qty: { increment: l.qty } }, include: { item: { select: { nameAr: true, unit: true } } } });
      if (r.qty.lt(0)) throw new ConflictException(tr('stores:thereIsNotEnoughStockOfNamear', { nameAr: r.item.nameAr, v1: r.qty.minus(l.qty).toString(), unit: r.item.unit }));
    }
  }

  private async write(tx: Tx, actor: Actor, b: Body, extra: { requestId?: string } = {}) {
    const kind = String(b.kind ?? ''); if (!VOUCHER_KINDS.includes(kind)) throw new BadRequestException(tr('stores:theVoucherTypeIsNotValid'));
    const lines = parseLines(b.lines, kind === 'COUNT'); const warehouseId = need(b.warehouseId, 'المستودع'); const toId = kind === 'TRANSFER' ? need(b.toWarehouseId, 'المستودع المستلم') : null;
    if (toId === warehouseId) throw new BadRequestException(tr('stores:chooseTwoDifferentWarehouses'));
    const date = dateNeed(b.date ?? localToday(), 'التاريخ'); if (day(date)! > localToday()) throw new BadRequestException(tr('stores:aVoucherCannotBeRecordedWithA'));
    const wh = await tx.warehouse.findMany({ where: { id: { in: [warehouseId, toId ?? warehouseId] }, isActive: true } }); if (wh.length !== (toId ? 2 : 1)) throw new BadRequestException(tr('stores:theWarehouseDoesNotExistOrIs'));
    if ((await tx.storeItem.count({ where: { id: { in: lines.map((l) => l.itemId) }, ...(kind === 'IN' ? { isActive: true } : {}) } })) !== lines.length) throw new BadRequestException(tr('stores:anItemDoesNotExistOrIs'));
    const party = kind === 'OUT' ? need(b.party, 'الجهة المستلمة') : text(b.party);
    let effect = lines.map((l) => ({ itemId: l.itemId, qty: new D(l.qty).times(kind === 'IN' ? 1 : -1), counted: null as Prisma.Decimal | null }));
    if (kind === 'COUNT') {
      // الجرد: نقفل المستودع ثم نسجّل الفرق بين المعدود والرصيد.
      await tx.$queryRaw`SELECT 1 FROM "StoreBalance" WHERE "warehouseId" = ${warehouseId} FOR UPDATE`;
      const cur = new Map((await tx.storeBalance.findMany({ where: { warehouseId, itemId: { in: lines.map((l) => l.itemId) } } })).map((x) => [x.itemId, x.qty]));
      effect = lines.map((l) => ({ itemId: l.itemId, counted: new D(l.qty), qty: new D(l.qty).minus(cur.get(l.itemId) ?? 0) }));
    }
    await this.apply(tx, warehouseId, effect); if (toId) await this.apply(tx, toId, effect.map((e) => ({ ...e, qty: e.qty.negated() })));
    const v = await tx.storeVoucher.create({ data: { kind, warehouseId, toWarehouseId: toId, date, party, refNo: text(b.refNo, 60), note: text(b.note, 500), requestId: extra.requestId, createdById: actor.id, createdByName: await this.nameOf(tx, actor.id), lines: { create: effect } }, include: V });
    await tx.auditLog.create({ data: { action: 'STORE_VOUCHER_CREATED', entity: 'StoreVoucher', entityId: v.id, userId: actor.id, details: JSON.stringify({ number: v.number, kind, lines: effect.length }) } }); return v;
  }
  private shape(v: Prisma.StoreVoucherGetPayload<{ include: typeof V }>) { return { id: v.id, number: v.number, kind: v.kind, warehouse: v.warehouse.nameAr, toWarehouse: v.toWarehouse?.nameAr ?? null, date: day(v.date), party: v.party, refNo: v.refNo, note: v.note, by: v.createdByName, requestNumber: v.request?.number ?? null, reverses: v.reverses?.number ?? null, reversedBy: v.reversedBy?.number ?? null, lines: v.lines.map((l) => ({ itemId: l.itemId, code: l.item.code, name: l.item.nameAr, unit: l.item.unit, qty: Number(l.qty), counted: num(l.counted) })) }; }
  async create(actor: Actor, b: Body) { return this.shape(await this.prisma.$transaction((tx) => this.write(tx, actor, b))); }

  async vouchers(q: { kind?: string; warehouseId?: string; itemId?: string; from?: string; to?: string; page?: string }) {
    const page = Math.max(1, Number(q.page) || 1); const date = { ...(q.from ? { gte: dateNeed(q.from, 'من') } : {}), ...(q.to ? { lte: dateNeed(q.to, 'إلى') } : {}) };
    const where: Prisma.StoreVoucherWhereInput = { ...(q.kind ? { kind: q.kind } : {}), ...(q.warehouseId ? { OR: [{ warehouseId: q.warehouseId }, { toWarehouseId: q.warehouseId }] } : {}), ...(q.itemId ? { lines: { some: { itemId: q.itemId } } } : {}), ...(Object.keys(date).length ? { date } : {}) };
    const [total, rows] = await Promise.all([this.prisma.storeVoucher.count({ where }), this.prisma.storeVoucher.findMany({ where, include: V, orderBy: { number: 'desc' }, skip: (page - 1) * TAKE, take: TAKE })]);
    return { page, pages: Math.max(1, Math.ceil(total / TAKE)), total, rows: rows.map((r) => this.shape(r)) };
  }
  async reverse(actor: Actor, id: string, b: Body) {
    const note = need(b.note, 'سبب العكس', 500);
    return this.shape(await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StoreVoucher" WHERE "id" = ${id} FOR UPDATE`;
      const v = await tx.storeVoucher.findUnique({ where: { id }, include: V }); if (!v) throw new NotFoundException(tr('stores:theVoucherDoesNotExist')); if (v.reversedBy) throw new ConflictException(tr('stores:thisVoucherHasAlreadyBeenReversed')); if (v.reversesId) throw new ConflictException(tr('stores:aReversingVoucherCannotBeReversed'));
      const effect = v.lines.map((l) => ({ itemId: l.itemId, qty: l.qty.negated() }));
      await this.apply(tx, v.warehouseId, effect); if (v.toWarehouseId) await this.apply(tx, v.toWarehouseId, v.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })));
      const r = await tx.storeVoucher.create({ data: { kind: v.kind, warehouseId: v.warehouseId, toWarehouseId: v.toWarehouseId, date: dateNeed(localToday(), 'التاريخ'), party: v.party, note, reversesId: v.id, createdById: actor.id, createdByName: await this.nameOf(tx, actor.id), lines: { create: effect } }, include: V });
      await tx.auditLog.create({ data: { action: 'STORE_VOUCHER_REVERSED', entity: 'StoreVoucher', entityId: v.id, userId: actor.id, details: JSON.stringify({ number: v.number, by: r.number, note }) } }); return r;
    }));
  }

  /* ---------- طلبات المواد ---------- */
  private rq(r: Prisma.StoreRequestGetPayload<{ include: typeof RQ }>) { return { id: r.id, number: r.number, requester: r.requesterName, purpose: r.purpose, status: r.status, reply: r.reply, decidedBy: r.decidedByName, on: day(r.createdAt), voucherNumber: r.voucher?.number ?? null, lines: r.lines.map((l) => ({ itemId: l.itemId, name: l.item.nameAr, unit: l.item.unit, qty: Number(l.qty) })) }; }
  catalog() { return this.prisma.storeItem.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, unit: true, category: true }, orderBy: { nameAr: 'asc' } }); }
  async myRequests(actor: Actor) { return (await this.prisma.storeRequest.findMany({ where: { requesterId: actor.id }, include: RQ, orderBy: { number: 'desc' }, take: 100 })).map((r) => this.rq(r)); }
  async requests(q: { status?: string }) { return (await this.prisma.storeRequest.findMany({ where: q.status ? { status: q.status } : {}, include: RQ, orderBy: { number: 'desc' }, take: 200 })).map((r) => this.rq(r)); }
  async ask(actor: Actor, b: Body) {
    const lines = parseLines(b.lines); const purpose = need(b.purpose, 'الغرض', 500);
    if ((await this.prisma.storeItem.count({ where: { id: { in: lines.map((l) => l.itemId) }, isActive: true } })) !== lines.length) throw new BadRequestException(tr('stores:anItemDoesNotExistOrIs'));
    const r = await this.prisma.$transaction(async (tx) => { const x = await tx.storeRequest.create({ data: { requesterId: actor.id, requesterName: await this.nameOf(tx, actor.id), purpose, lines: { create: lines } }, include: RQ }); await notifyUsers(tx, await this.holders(tx, 'stores.requests.approve'), { kind: 'STORES', title: trLater('stores:newMaterialsRequest'), body: `${x.requesterName}: ${purpose}`, link: '/stores' }); return x; });
    return this.rq(r);
  }
  // من لديهم الصلاحية عبر دور مُسند ساري (لإشعارهم فقط).
  private async holders(tx: Tx, key: string) { return (await tx.roleAssignment.findMany({ where: { isActive: true, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }], jobRole: { permissions: { some: { permission: { key } } } } }, select: { userId: true }, take: 50 })).map((x) => x.userId); }
  async cancel(actor: Actor, id: string) { const r = await this.prisma.storeRequest.updateMany({ where: { id, requesterId: actor.id, status: 'PENDING' }, data: { status: 'CANCELLED' } }); if (!r.count) throw new ConflictException(tr('common:thisRequestCannotBeCancelled')); return { ok: true }; }
  async decide(actor: Actor, id: string, b: Body) {
    const approve = Boolean(b.approve); const reply = approve ? text(b.reply, 300) : need(b.reply, 'سبب الرفض', 300);
    return this.prisma.$transaction(async (tx) => {
      const n = await tx.storeRequest.updateMany({ where: { id, status: 'PENDING', requesterId: { not: actor.id } }, data: { status: approve ? 'APPROVED' : 'REJECTED', reply, decidedByName: await this.nameOf(tx, actor.id), decidedAt: new Date() } });
      const r = await tx.storeRequest.findUnique({ where: { id }, include: RQ }); if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
      if (!n.count) throw new ConflictException(r.requesterId === actor.id ? tr('stores:youCannotApproveYourOwnRequest') : tr('common:thisRequestHasAlreadyBeenProcessed'));
      await notifyUsers(tx, [r.requesterId], { kind: 'STORES', title: approve ? trLater('stores:yourMaterialsRequestWasApproved') : trLater('stores:yourMaterialsRequestWasRejected'), body: reply ?? r.purpose, link: '/store-requests' });
      if (approve) await notifyUsers(tx, await this.holders(tx, 'stores.vouchers.create'), { kind: 'STORES', title: trLater('stores:aMaterialsRequestIsReadyForIssue'), body: `${r.requesterName}: ${r.purpose}`, link: '/stores' });
      return this.rq(r);
    });
  }
  async issue(actor: Actor, id: string, b: Body) {
    return this.shape(await this.prisma.$transaction(async (tx) => {
      const n = await tx.storeRequest.updateMany({ where: { id, status: 'APPROVED' }, data: { status: 'ISSUED' } }); const r = await tx.storeRequest.findUnique({ where: { id }, include: { lines: true } });
      if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist')); if (!n.count) throw new ConflictException(tr('stores:theRequestIsNotWaitingForIssue'));
      const v = await this.write(tx, actor, { kind: 'OUT', warehouseId: b.warehouseId, date: b.date ?? localToday(), party: r.requesterName, note: r.purpose, lines: r.lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })) }, { requestId: r.id });
      await notifyUsers(tx, [r.requesterId], { kind: 'STORES', title: trLater('stores:theRequestedMaterialsHaveBeenIssued'), body: trLater('stores:voucherNumberNumber', { number: v.number }), link: '/store-requests' }); return v;
    }));
  }
}
