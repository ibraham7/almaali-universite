import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { bookValue } from './asset-calc.js';
import { round2 } from './voucher-calc.js';

const CATS = ['أثاث', 'أجهزة حاسوب', 'أجهزة ومعدات', 'مخبرية', 'مركبات', 'مبانٍ وتجهيزات', 'كتب ومراجع', 'أخرى'];
const num = (v: unknown) => Number(v ?? 0);
const dayOf = (s?: string) => { const d = new Date(`${s}T00:00:00Z`); return Number.isNaN(d.getTime()) ? null : d; };
export interface AssetBody { name?: string; category?: string; location?: string; custodian?: string; serialNo?: string; quantity?: number; unitCost?: number; acquiredAt?: string; usefulLifeYears?: number | null; requestNumber?: string; note?: string; status?: string }

@Injectable()
export class FinanceAssetService {
  constructor(private readonly prisma: PrismaService) {}

  categories() { return CATS; }

  private clean(b: AssetBody) {
    const name = (b.name ?? '').trim(); const category = (b.category ?? '').trim();
    if (!name || name.length > 120) throw new BadRequestException('اسم الأصل مطلوب (حتى 120 حرفاً).');
    if (!category || category.length > 60) throw new BadRequestException('الفئة مطلوبة.');
    const quantity = Number(b.quantity ?? 1); const unitCost = round2(Number(b.unitCost));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) throw new BadRequestException('الكمية غير صالحة.');
    if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1e10) throw new BadRequestException('التكلفة غير صالحة.');
    const acquiredAt = dayOf(b.acquiredAt); if (!acquiredAt) throw new BadRequestException('تاريخ الاقتناء غير صالح.');
    const life = b.usefulLifeYears == null || (b.usefulLifeYears as unknown) === '' ? null : Number(b.usefulLifeYears);
    if (life !== null && (!Number.isInteger(life) || life < 1 || life > 100)) throw new BadRequestException('العمر الافتراضي بين 1 و100 سنة.');
    const t = (v?: string, n = 120) => v?.trim().slice(0, n) || null;
    return { name, category, quantity, unitCost, acquiredAt, usefulLifeYears: life, location: t(b.location), custodian: t(b.custodian), serialNo: t(b.serialNo, 60), requestNumber: t(b.requestNumber, 30), note: t(b.note, 300) };
  }

  async create(actor: Actor, b: AssetBody) {
    const data = this.clean(b);
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    for (let i = 0; i < 3; i += 1) {
      const last = await this.prisma.asset.findFirst({ where: { code: { startsWith: 'AS-' } }, orderBy: { code: 'desc' }, select: { code: true } });
      const code = `AS-${String((last ? Number(last.code.slice(3)) : 0) + 1).padStart(6, '0')}`;
      try { return await this.prisma.asset.create({ data: { ...data, code, createdByName: me?.displayName || me?.email || null } }); }
      catch (e) { if ((e as { code?: string }).code !== 'P2002' || i === 2) throw e; }
    }
    throw new BadRequestException('تعذّر توليد رمز الأصل.');
  }

  async update(id: string, b: AssetBody) {
    const a = await this.prisma.asset.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('الأصل غير موجود.');
    if (a.status === 'DISPOSED') throw new BadRequestException('الأصل مُستبعَد ولا يُعدَّل.');
    const status = b.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'IN_USE';
    return this.prisma.asset.update({ where: { id }, data: { ...this.clean(b), status } });
  }

  async dispose(id: string, reason?: string) {
    const a = await this.prisma.asset.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('الأصل غير موجود.');
    if (a.status === 'DISPOSED') throw new BadRequestException('الأصل مُستبعَد مسبقاً.');
    if (!reason?.trim()) throw new BadRequestException('سبب الاستبعاد مطلوب.');
    return this.prisma.asset.update({ where: { id }, data: { status: 'DISPOSED', disposedAt: new Date(), disposeReason: reason.trim().slice(0, 300) } });
  }

  async list(q: { category?: string; status?: string; search?: string; location?: string }) {
    const s = q.search?.trim();
    const rows = await this.prisma.asset.findMany({
      where: { ...(q.category ? { category: q.category } : {}), ...(['IN_USE', 'MAINTENANCE', 'DISPOSED'].includes(q.status ?? '') ? { status: q.status as 'IN_USE' } : {}), ...(q.location?.trim() ? { location: { contains: q.location.trim(), mode: 'insensitive' as const } } : {}), ...(s ? { OR: [{ name: { contains: s, mode: 'insensitive' as const } }, { code: { contains: s, mode: 'insensitive' as const } }, { serialNo: { contains: s, mode: 'insensitive' as const } }, { custodian: { contains: s, mode: 'insensitive' as const } }] } : {}) },
      orderBy: { code: 'asc' }, take: 1000,
    });
    const now = new Date();
    const out = rows.map((r) => { const total = round2(num(r.unitCost) * r.quantity); const bv = r.status === 'DISPOSED' ? { depreciation: total, book: 0 } : bookValue(total, r.acquiredAt, r.usefulLifeYears, now); return { ...r, unitCost: num(r.unitCost), total, ...bv, acquiredAt: r.acquiredAt.toISOString().slice(0, 10), disposedAt: r.disposedAt?.toISOString().slice(0, 10) ?? null }; });
    const live = out.filter((r) => r.status !== 'DISPOSED');
    const byCat = new Map<string, { category: string; items: number; total: number; book: number }>();
    for (const r of live) { const e = byCat.get(r.category) ?? { category: r.category, items: 0, total: 0, book: 0 }; e.items += r.quantity; e.total += r.total; e.book += r.book; byCat.set(r.category, e); }
    return { rows: out, byCategory: [...byCat.values()].map((e) => ({ ...e, total: round2(e.total), book: round2(e.book) })), totals: { items: live.reduce((a, r) => a + r.quantity, 0), cost: round2(live.reduce((a, r) => a + r.total, 0)), book: round2(live.reduce((a, r) => a + r.book, 0)) } };
  }
}
