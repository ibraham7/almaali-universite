import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { bookValue } from './asset-calc.js';
import { round2 } from './voucher-calc.js';

const CATS = ['أثاث', 'أجهزة حاسوب', 'أجهزة ومعدات', 'مخبرية', 'مركبات', 'مبانٍ وتجهيزات', 'كتب ومراجع', 'أخرى'];
const STATUSES = ['IN_USE', 'MAINTENANCE', 'OUT_OF_SERVICE', 'DISPOSED'];
const num = (v: unknown) => Number(v ?? 0);
const dayOf = (s?: string) => { const d = new Date(`${s}T00:00:00Z`); return Number.isNaN(d.getTime()) ? null : d; };
const t = (v?: string | null, n = 120) => v?.trim().slice(0, n) || null;
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
export interface AssetBody { name?: string; category?: string; location?: string; collegeId?: string; departmentId?: string; building?: string; supplierId?: string; custodian?: string; serialNo?: string; quantity?: number; unitCost?: number; acquiredAt?: string; usefulLifeYears?: number | null; requestNumber?: string; note?: string }
export interface PlaceBody { collegeId?: string; departmentId?: string; building?: string; location?: string; custodian?: string; reason?: string }

@Injectable()
export class FinanceAssetService {
  constructor(private readonly prisma: PrismaService) {}

  categories() { return CATS; }

  async options() {
    const [colleges, suppliers] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true, departments: { where: { isActive: true }, select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } } }, orderBy: { nameAr: 'asc' } }),
      this.prisma.supplier.findMany({ where: { isActive: true }, select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    return { colleges: colleges.map((c) => ({ id: c.id, name: c.nameAr, departments: c.departments.map((d) => ({ id: d.id, name: d.nameAr })) })), suppliers };
  }

  private clean(b: AssetBody) {
    const name = (b.name ?? '').trim(); const category = (b.category ?? '').trim();
    if (!name || name.length > 120) throw new BadRequestException(tr('finance:theAssetNameIsRequiredUpTo'));
    if (!category || category.length > 60) throw new BadRequestException(tr('finance:theCategoryIsRequired'));
    const quantity = Number(b.quantity ?? 1); const unitCost = round2(Number(b.unitCost));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) throw new BadRequestException(tr('finance:theQuantityIsNotValid'));
    if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1e10) throw new BadRequestException(tr('finance:theCostIsNotValid'));
    const acquiredAt = dayOf(b.acquiredAt); if (!acquiredAt) throw new BadRequestException(tr('finance:theAcquisitionDateIsNotValid'));
    const life = b.usefulLifeYears == null || (b.usefulLifeYears as unknown) === '' ? null : Number(b.usefulLifeYears);
    if (life !== null && (!Number.isInteger(life) || life < 1 || life > 100)) throw new BadRequestException(tr('finance:theUsefulLifeMustBeBetween1'));
    return { name, category, quantity, unitCost, acquiredAt, usefulLifeYears: life, custodian: t(b.custodian), serialNo: t(b.serialNo, 60), requestNumber: t(b.requestNumber, 30), note: t(b.note, 300) };
  }

  // الكلية والقسم والمبنى والموقع. القسم يجب أن يتبع الكلية.
  private async placement(b: { collegeId?: string; departmentId?: string; building?: string; location?: string }) {
    const collegeId = b.collegeId || null; const departmentId = b.departmentId || null;
    if (departmentId && !collegeId) throw new BadRequestException(tr('finance:chooseTheCollegeBeforeTheDepartment'));
    if (collegeId && !(await this.prisma.college.findUnique({ where: { id: collegeId }, select: { id: true } }))) throw new BadRequestException(tr('common:theCollegeDoesNotExist'));
    if (departmentId) { const d = await this.prisma.department.findUnique({ where: { id: departmentId }, select: { collegeId: true } }); if (!d || d.collegeId !== collegeId) throw new BadRequestException(tr('finance:theDepartmentDoesNotBelongToThis')); }
    return { collegeId, departmentId, building: t(b.building, 80), location: t(b.location) };
  }

  private async label(p: { collegeId: string | null; departmentId: string | null; building: string | null; location: string | null; custodian: string | null }) {
    const [c, d] = await Promise.all([p.collegeId ? this.prisma.college.findUnique({ where: { id: p.collegeId }, select: { nameAr: true } }) : null, p.departmentId ? this.prisma.department.findUnique({ where: { id: p.departmentId }, select: { nameAr: true } }) : null]);
    return [c?.nameAr, d?.nameAr, p.building && `مبنى ${p.building}`, p.location, p.custodian && `عهدة: ${p.custodian}`].filter(Boolean).join(' — ') || 'غير محدد';
  }

  private async me(actor: Actor) { const u = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null); return u?.displayName || u?.email || null; }
  private async supplierOf(id?: string) { if (!id) return null; if (!(await this.prisma.supplier.findUnique({ where: { id }, select: { id: true } }))) throw new BadRequestException(tr('finance:theSupplierDoesNotExist')); return id; }

  async create(actor: Actor, b: AssetBody) {
    const data = this.clean(b); const place = await this.placement(b); const supplierId = await this.supplierOf(b.supplierId); const by = await this.me(actor);
    for (let i = 0; i < 3; i += 1) {
      const last = await this.prisma.asset.findFirst({ where: { code: { startsWith: 'AS-' } }, orderBy: { code: 'desc' }, select: { code: true } });
      const code = `AS-${String((last ? Number(last.code.slice(3)) : 0) + 1).padStart(6, '0')}`;
      try { return await this.prisma.asset.create({ data: { ...data, ...place, supplierId, code, createdByName: by, events: { create: { kind: 'CREATED', toLabel: await this.label({ ...place, custodian: data.custodian }), byName: by, note: 'تسجيل الأصل' } } } }); }
      catch (e) { if ((e as { code?: string }).code !== 'P2002' || i === 2) throw e; }
    }
    throw new BadRequestException(tr('finance:theAssetCodeCouldNotBeGenerated'));
  }

  private async live(id: string) {
    const a = await this.prisma.asset.findUnique({ where: { id } });
    if (!a) throw new NotFoundException(tr('finance:theAssetDoesNotExist'));
    if (a.status === 'DISPOSED') throw new BadRequestException(tr('finance:theAssetHasBeenDisposedOfAnd'));
    return a;
  }

  // تعديل بيانات الأصل (لا يغيّر مكانه ولا حالته؛ لهما النقل وتغيير الحالة).
  async update(id: string, b: AssetBody) {
    await this.live(id);
    // العهدة والمكان لا يتغيران هنا (النقل وحده يغيّرهما ويسجّل الحدث).
    const { custodian: _custodian, ...rest } = this.clean(b);
    void _custodian;
    return this.prisma.asset.update({ where: { id }, data: { ...rest, supplierId: await this.supplierOf(b.supplierId) } });
  }

  async transfer(actor: Actor, id: string, b: PlaceBody) {
    const a = await this.live(id);
    if (!b.reason?.trim()) throw new BadRequestException(tr('finance:aTransferReasonIsRequired'));
    const place = await this.placement(b); const custodian = t(b.custodian);
    const from = await this.label({ collegeId: a.collegeId, departmentId: a.departmentId, building: a.building, location: a.location, custodian: a.custodian });
    const to = await this.label({ ...place, custodian });
    if (from === to) throw new BadRequestException(tr('finance:theNewLocationAndCustodianAreThe'));
    await this.prisma.$transaction([
      this.prisma.asset.update({ where: { id }, data: { ...place, custodian } }),
      this.prisma.assetEvent.create({ data: { assetId: id, kind: 'TRANSFER', fromLabel: from, toLabel: to, note: b.reason.trim().slice(0, 300), byName: await this.me(actor) } }),
    ]);
    return this.get(id);
  }

  async setStatus(actor: Actor, id: string, b: { status?: string; note?: string }) {
    const a = await this.live(id);
    if (b.status !== 'IN_USE' && b.status !== 'OUT_OF_SERVICE') throw new BadRequestException(tr('common:theStatusIsNotValid'));
    if (a.status === 'MAINTENANCE') throw new BadRequestException(tr('finance:theAssetIsUnderMaintenanceCloseThe'));
    if (b.status === 'OUT_OF_SERVICE' && !b.note?.trim()) throw new BadRequestException(tr('finance:aReasonForTakingItOutOf'));
    if (a.status === b.status) throw new BadRequestException(tr('finance:theAssetAlreadyHasThisStatus'));
    await this.prisma.$transaction([
      this.prisma.asset.update({ where: { id }, data: { status: b.status } }),
      this.prisma.assetEvent.create({ data: { assetId: id, kind: 'STATUS', fromLabel: a.status, toLabel: b.status, note: t(b.note, 300), byName: await this.me(actor) } }),
    ]);
    return this.get(id);
  }

  async openMaintenance(actor: Actor, id: string, b: { kind?: string; description?: string; vendor?: string; cost?: number; date?: string }) {
    const a = await this.live(id);
    if (b.kind !== 'MAINTENANCE' && b.kind !== 'REPAIR') throw new BadRequestException(tr('finance:chooseMaintenanceOrRepair'));
    if (!b.description?.trim()) throw new BadRequestException(tr('finance:aWorkDescriptionIsRequired'));
    const cost = b.cost === undefined || b.cost === null || (b.cost as unknown) === '' ? null : round2(Number(b.cost));
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) throw new BadRequestException(tr('finance:theCostIsNotValid'));
    const openedAt = dayOf(b.date ?? new Date().toISOString().slice(0, 10)); if (!openedAt) throw new BadRequestException(tr('common:theDateIsNotValid2'));
    const by = await this.me(actor);
    await this.prisma.$transaction([
      this.prisma.assetMaintenance.create({ data: { assetId: id, kind: b.kind, description: b.description.trim().slice(0, 300), vendor: t(b.vendor), cost, openedAt, byName: by } }),
      this.prisma.asset.update({ where: { id }, data: { status: 'MAINTENANCE' } }),
      this.prisma.assetEvent.create({ data: { assetId: id, kind: 'MAINTENANCE_OPEN', fromLabel: a.status, toLabel: 'MAINTENANCE', note: `${b.kind === 'REPAIR' ? 'إصلاح' : 'صيانة'}: ${b.description.trim().slice(0, 200)}`, byName: by } }),
    ]);
    return this.get(id);
  }

  async closeMaintenance(actor: Actor, mid: string, b: { result?: string; cost?: number; returnStatus?: string }) {
    const m = await this.prisma.assetMaintenance.findUnique({ where: { id: mid } });
    if (!m) throw new NotFoundException(tr('finance:theMaintenanceOrderDoesNotExist'));
    if (m.closedAt) throw new BadRequestException(tr('finance:theMaintenanceOrderIsAlreadyClosed'));
    const back = b.returnStatus === 'OUT_OF_SERVICE' ? 'OUT_OF_SERVICE' : 'IN_USE';
    const cost = b.cost === undefined || b.cost === null || (b.cost as unknown) === '' ? m.cost : round2(Number(b.cost));
    if (cost !== null && (!Number.isFinite(Number(cost)) || Number(cost) < 0)) throw new BadRequestException(tr('finance:theCostIsNotValid'));
    const claimed = await this.prisma.assetMaintenance.updateMany({ where: { id: mid, closedAt: null }, data: { closedAt: new Date(), result: t(b.result, 300), cost } });
    if (!claimed.count) throw new ConflictException(tr('finance:theOrderHasJustBeenClosed'));
    const stillOpen = await this.prisma.assetMaintenance.count({ where: { assetId: m.assetId, closedAt: null } });
    const asset = await this.prisma.asset.findUnique({ where: { id: m.assetId }, select: { status: true } });
    if (!stillOpen && asset?.status === 'MAINTENANCE') await this.prisma.asset.update({ where: { id: m.assetId }, data: { status: back } });
    await this.prisma.assetEvent.create({ data: { assetId: m.assetId, kind: 'MAINTENANCE_DONE', fromLabel: 'MAINTENANCE', toLabel: stillOpen ? 'MAINTENANCE' : back, note: t(b.result, 300) ?? 'أُغلق أمر الصيانة', byName: await this.me(actor) } });
    return this.get(m.assetId);
  }

  async dispose(actor: Actor, id: string, reason?: string) {
    const a = await this.live(id);
    if (!reason?.trim()) throw new BadRequestException(tr('finance:aDisposalReasonIsRequired'));
    if (await this.prisma.assetMaintenance.count({ where: { assetId: id, closedAt: null } })) throw new BadRequestException(tr('finance:closeTheOpenMaintenanceOrdersFirst'));
    await this.prisma.$transaction([
      this.prisma.asset.update({ where: { id }, data: { status: 'DISPOSED', disposedAt: new Date(), disposeReason: reason.trim().slice(0, 300) } }),
      this.prisma.assetEvent.create({ data: { assetId: id, kind: 'DISPOSE', fromLabel: a.status, toLabel: 'DISPOSED', note: reason.trim().slice(0, 300), byName: await this.me(actor) } }),
    ]);
    return this.get(id);
  }

  async get(id: string) {
    const a = await this.prisma.asset.findUnique({ where: { id }, include: { events: { orderBy: { createdAt: 'desc' } }, maintenance: { orderBy: { openedAt: 'desc' } } } });
    if (!a) throw new NotFoundException(tr('finance:theAssetDoesNotExist'));
    const [label, supplier] = await Promise.all([this.label(a), a.supplierId ? this.prisma.supplier.findUnique({ where: { id: a.supplierId }, select: { name: true, code: true } }) : null]);
    const total = round2(num(a.unitCost) * a.quantity);
    return {
      id: a.id, code: a.code, name: a.name, category: a.category, status: a.status, place: label, supplier, custodian: a.custodian, serialNo: a.serialNo, quantity: a.quantity, unitCost: num(a.unitCost), total, requestNumber: a.requestNumber, note: a.note, acquiredAt: iso(a.acquiredAt), disposeReason: a.disposeReason,
      collegeId: a.collegeId, departmentId: a.departmentId, building: a.building, location: a.location, supplierId: a.supplierId, usefulLifeYears: a.usefulLifeYears,
      maintenanceCost: round2(a.maintenance.reduce((s, m) => s + num(m.cost), 0)),
      events: a.events.map((e) => ({ id: e.id, kind: e.kind, fromLabel: e.fromLabel, toLabel: e.toLabel, note: e.note, byName: e.byName, at: e.createdAt.toISOString().slice(0, 10) })),
      maintenance: a.maintenance.map((m) => ({ id: m.id, kind: m.kind, description: m.description, vendor: m.vendor, cost: m.cost === null ? null : num(m.cost), openedAt: iso(m.openedAt), closedAt: iso(m.closedAt), result: m.result, byName: m.byName })),
    };
  }

  async list(q: { category?: string; status?: string; search?: string; location?: string; collegeId?: string; departmentId?: string }) {
    const s = q.search?.trim();
    const rows = await this.prisma.asset.findMany({
      where: { ...(q.category ? { category: q.category } : {}), ...(STATUSES.includes(q.status ?? '') ? { status: q.status as 'IN_USE' } : {}), ...(q.collegeId ? { collegeId: q.collegeId } : {}), ...(q.departmentId ? { departmentId: q.departmentId } : {}), ...(q.location?.trim() ? { OR: [{ location: { contains: q.location.trim(), mode: 'insensitive' as const } }, { building: { contains: q.location.trim(), mode: 'insensitive' as const } }] } : {}), ...(s ? { OR: [{ name: { contains: s, mode: 'insensitive' as const } }, { code: { contains: s, mode: 'insensitive' as const } }, { serialNo: { contains: s, mode: 'insensitive' as const } }, { custodian: { contains: s, mode: 'insensitive' as const } }] } : {}) },
      orderBy: { code: 'asc' }, take: 1000,
    });
    const [colleges, depts, sups] = await Promise.all([this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.department.findMany({ select: { id: true, nameAr: true } }), this.prisma.supplier.findMany({ select: { id: true, name: true } })]);
    const cn = new Map(colleges.map((c) => [c.id, c.nameAr])); const dn = new Map(depts.map((d) => [d.id, d.nameAr])); const sn = new Map(sups.map((x) => [x.id, x.name]));
    const now = new Date();
    const out = rows.map((r) => { const total = round2(num(r.unitCost) * r.quantity); const bv = r.status === 'DISPOSED' ? { depreciation: total, book: 0 } : bookValue(total, r.acquiredAt, r.usefulLifeYears, now); return { ...r, unitCost: num(r.unitCost), total, ...bv, acquiredAt: iso(r.acquiredAt)!, disposedAt: iso(r.disposedAt), collegeName: r.collegeId ? cn.get(r.collegeId) ?? null : null, departmentName: r.departmentId ? dn.get(r.departmentId) ?? null : null, supplierName: r.supplierId ? sn.get(r.supplierId) ?? null : null }; });
    const live = out.filter((r) => r.status !== 'DISPOSED');
    const group = (key: (r: (typeof out)[number]) => string) => { const m = new Map<string, { name: string; items: number; total: number; book: number }>(); for (const r of live) { const k = key(r); const e = m.get(k) ?? { name: k, items: 0, total: 0, book: 0 }; e.items += r.quantity; e.total += r.total; e.book += r.book; m.set(k, e); } return [...m.values()].map((e) => ({ ...e, total: round2(e.total), book: round2(e.book) })); };
    return { rows: out, byCategory: group((r) => r.category).map((e) => ({ category: e.name, items: e.items, total: e.total, book: e.book })), byCollege: group((r) => r.collegeName ?? 'غير محدد'), totals: { items: live.reduce((a, r) => a + r.quantity, 0), cost: round2(live.reduce((a, r) => a + r.total, 0)), book: round2(live.reduce((a, r) => a + r.book, 0)) } };
  }
}
