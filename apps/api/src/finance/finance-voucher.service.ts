import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { round2, statement, type VoucherKind } from './voucher-calc.js';
import { FinanceBudgetGuardService } from './finance-budget-guard.service.js';

const PARTY_KINDS = ['STUDENT', 'EMPLOYEE', 'TEACHER', 'CLIENT', 'FUNDER', 'SUPPLIER'];
const KINDS: VoucherKind[] = ['RECEIPT', 'PAYMENT', 'DUE', 'ADVANCE'];
const PREFIX: Record<VoucherKind, string> = { RECEIPT: 'RC', PAYMENT: 'PV', DUE: 'DU', ADVANCE: 'AD' };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (s: string, end = false) => new Date(`${s}T${end ? '23:59:59.999' : '00:00:00.000'}Z`);

export interface VoucherBody { kind?: VoucherKind; partyId?: string; partyName?: string; category?: string; owedBy?: string; amount?: number; method?: string; cashboxId?: string; date?: string; description?: string; unitId?: string; overBudget?: boolean }

@Injectable()
export class FinanceVoucherService {
  constructor(private readonly prisma: PrismaService, private readonly guard: FinanceBudgetGuardService) {}

  /* ---------- الأطراف ---------- */

  parties(q: { kind?: string; search?: string }) {
    return this.prisma.financeParty.findMany({ where: { ...(q.kind ? { kind: q.kind } : {}), ...(q.search?.trim() ? { name: { contains: q.search.trim(), mode: 'insensitive' as const } } : {}) }, orderBy: { name: 'asc' }, take: 300 });
  }

  async saveParty(id: string | null, b: { kind?: string; name?: string; phone?: string; universityId?: string; note?: string; isActive?: boolean }) {
    if (!b.kind || !PARTY_KINDS.includes(b.kind)) throw new BadRequestException(tr('finance:thePartyTypeIsNotValid'));
    let name = (b.name ?? '').trim(); let refId: string | null = null;
    if (b.kind === 'STUDENT') {
      const st = b.universityId ? await this.prisma.student.findUnique({ where: { universityId: b.universityId.trim() }, select: { id: true, fullName: true, firstName: true, middleName: true, familyName: true } }) : null;
      if (!st) throw new NotFoundException(tr('common:thereIsNoStudentWithThisUniversity'));
      refId = st.id; name = st.fullName?.trim() || [st.firstName, st.middleName, st.familyName].filter(Boolean).join(' ');
    }
    if (!name || name.length > 120) throw new BadRequestException(tr('finance:thePartyNameIsRequiredUpTo'));
    const data = { kind: b.kind, name, phone: b.phone?.trim() || null, refId, note: b.note?.trim().slice(0, 300) || null, ...(b.isActive === undefined ? {} : { isActive: b.isActive }) };
    return id ? this.prisma.financeParty.update({ where: { id }, data }) : this.prisma.financeParty.create({ data });
  }

  /* ---------- السندات ---------- */

  private async nextNumber(kind: VoucherKind, date: Date) {
    const prefix = `${PREFIX[kind]}-${date.getUTCFullYear()}-`;
    const last = await this.prisma.financeVoucher.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
    const n = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
    return `${prefix}${String(n).padStart(6, '0')}`;
  }

  async create(actor: Actor, b: VoucherBody) {
    if (!b.kind || !KINDS.includes(b.kind)) throw new BadRequestException(tr('finance:theVoucherTypeIsNotValid'));
    const amount = round2(Number(b.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new BadRequestException(tr('finance:theAmountMustBeGreaterThanZero2'));
    const description = (b.description ?? '').trim();
    if (!description) throw new BadRequestException(tr('finance:aDescriptionIsRequired'));
    if (!b.category?.trim()) throw new BadRequestException(tr('finance:theCategoryIsRequired2'));
    if (b.kind === 'DUE' && !['PARTY', 'UNIVERSITY'].includes(b.owedBy ?? '')) throw new BadRequestException(tr('finance:setWhoOwesTheAmountTheParty'));
    if (b.kind === 'ADVANCE' && !b.partyId) throw new BadRequestException(tr('finance:anAdvanceNeedsASpecificParty'));
    const party = b.partyId ? await this.prisma.financeParty.findUnique({ where: { id: b.partyId } }) : null;
    if (b.partyId && !party) throw new NotFoundException(tr('finance:thePartyDoesNotExist'));
    const partyName = party?.name ?? (b.partyName ?? '').trim();
    if (!partyName) throw new BadRequestException(tr('finance:chooseThePartyOrEnterTheName'));
    if (b.cashboxId && !(await this.prisma.financeCashbox.findFirst({ where: { id: b.cashboxId, isActive: true } }))) throw new BadRequestException(tr('finance:theCashBoxIsNotValid'));
    const date = b.date ? day(b.date) : day(iso(new Date()));
    if (Number.isNaN(date.getTime())) throw new BadRequestException(tr('common:theDateIsNotValid2'));
    const unitId = b.unitId?.trim() || null;
    if (unitId && !(await this.prisma.budgetUnit.findUnique({ where: { id: unitId }, select: { id: true } }))) throw new BadRequestException(tr('finance:theBudgetUnitDoesNotExist'));
    await this.guard.assertWithinCeiling(actor, { kind: b.kind, category: b.category.trim(), amount, date, unitId, overBudget: b.overBudget });
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const number = await this.nextNumber(b.kind, date);
        const created = await this.prisma.financeVoucher.create({ data: { unitId, number, kind: b.kind, partyId: party?.id ?? null, partyName, category: b.category.trim(), owedBy: b.kind === 'DUE' ? b.owedBy : null, amount, method: b.method?.trim() || 'CASH', cashboxId: b.cashboxId || null, date, description: description.slice(0, 500), createdById: actor.id, createdByName: me?.displayName || me?.email || null } });
        await this.guard.afterSpend({ kind: b.kind, category: b.category.trim(), amount, date, unitId });
        return created;
      } catch (e) { if ((e as { code?: string }).code !== 'P2002' || attempt === 2) throw e; }
    }
    throw new ConflictException(tr('finance:theVoucherNumberCouldNotBeGenerated'));
  }

  async list(q: { kind?: string; partyId?: string; from?: string; to?: string; search?: string; status?: string; page?: string }) {
    const where = {
      ...(q.kind && KINDS.includes(q.kind as VoucherKind) ? { kind: q.kind as VoucherKind } : {}), ...(q.partyId ? { partyId: q.partyId } : {}), ...(q.status === 'VOIDED' ? { status: 'VOIDED' as const } : q.status === 'ACTIVE' ? { status: 'ACTIVE' as const } : {}),
      ...((q.from || q.to) ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to, true) } : {}) } } : {}),
      ...(q.search?.trim() ? { OR: [{ partyName: { contains: q.search.trim(), mode: 'insensitive' as const } }, { number: { contains: q.search.trim(), mode: 'insensitive' as const } }, { description: { contains: q.search.trim(), mode: 'insensitive' as const } }] } : {}),
    };
    const [total, rows] = await Promise.all([this.prisma.financeVoucher.count({ where }), this.prisma.financeVoucher.findMany({ where, orderBy: [{ date: 'desc' }, { number: 'desc' }], skip: Number(q.page ?? 0) * 25, take: 25 })]);
    return { total, rows: rows.map((r) => ({ ...r, amount: Number(r.amount) })) };
  }

  async get(id: string) {
    const v = await this.prisma.financeVoucher.findUnique({ where: { id } });
    if (!v) throw new NotFoundException(tr('finance:theVoucherDoesNotExist'));
    const box = v.cashboxId ? await this.prisma.financeCashbox.findUnique({ where: { id: v.cashboxId }, select: { name: true } }) : null;
    return { ...v, amount: Number(v.amount), cashbox: box?.name ?? null };
  }

  async void(id: string, reason?: string) {
    const r = (reason ?? '').trim();
    if (!r) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    const v = await this.prisma.financeVoucher.findUnique({ where: { id } });
    if (!v) throw new NotFoundException(tr('finance:theVoucherDoesNotExist'));
    if (v.status === 'VOIDED') throw new ConflictException(tr('finance:theVoucherHasAlreadyBeenCancelled'));
    await this.prisma.financeVoucher.update({ where: { id }, data: { status: 'VOIDED', voidReason: r.slice(0, 300) } });
    return { ok: true };
  }

  /* ---------- كشف حساب طرف ---------- */

  async partyStatement(partyId: string, q: { from?: string; to?: string }) {
    const party = await this.prisma.financeParty.findUnique({ where: { id: partyId } });
    if (!party) throw new NotFoundException(tr('finance:thePartyDoesNotExist'));
    const all = await this.prisma.financeVoucher.findMany({ where: { partyId, status: 'ACTIVE' }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
    const from = q.from ? day(q.from) : null; const to = q.to ? day(q.to, true) : null;
    const before = from ? all.filter((v) => v.date < from) : [];
    const opening = statement(before.map((v) => ({ kind: v.kind, amount: Number(v.amount), owedBy: v.owedBy }))).balance;
    const inRange = all.filter((v) => (!from || v.date >= from) && (!to || v.date <= to));
    const s = statement(inRange.map((v) => ({ kind: v.kind, amount: Number(v.amount), owedBy: v.owedBy, id: v.id, number: v.number, date: v.date, category: v.category, description: v.description })));
    const lines = s.lines.map((l) => ({ ...l, balance: round2(l.balance + opening) }));
    return { party, opening, lines, totals: s.totals, closing: round2(opening + s.balance), generatedAt: new Date(), note: party.kind === 'STUDENT' ? tr('finance:thisStatementCoversGeneralVouchersOnlyThe') : null };
  }

  /* ---------- قائمة التوريد: الطلاب المسددون ---------- */

  async supplyList(q: { semesterId?: string; installmentNo?: string; from?: string; to?: string; cashboxId?: string }) {
    const where = { status: 'ACTIVE' as const, ...(q.semesterId ? { semesterId: q.semesterId } : {}), ...(q.installmentNo ? { installmentNo: Number(q.installmentNo) } : {}), ...(q.cashboxId ? { cashboxId: q.cashboxId } : {}), ...((q.from || q.to) ? { paidAt: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to, true) } : {}) } } : {}) };
    const pays = await this.prisma.studentPayment.findMany({ where, orderBy: [{ paidAt: 'asc' }, { receiptNo: 'asc' }], take: 5000 });
    const students = await this.prisma.student.findMany({ where: { id: { in: [...new Set(pays.map((p) => p.studentId))] } }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } });
    const sm = new Map(students.map((s) => [s.id, s]));
    const boxes = new Map((await this.prisma.financeCashbox.findMany()).map((b) => [b.id, b.name]));
    const rows = pays.map((p, i) => { const s = sm.get(p.studentId); return { n: i + 1, universityId: s?.universityId ?? '—', name: s ? (s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ')) : '—', installmentNo: p.installmentNo, amount: Number(p.amount), paidAt: iso(p.paidAt), receiptNo: p.receiptNo, method: p.method, cashbox: p.cashboxId ? boxes.get(p.cashboxId) ?? '—' : '—' }; });
    return { rows, total: round2(rows.reduce((a, r) => a + r.amount, 0)), count: rows.length, generatedAt: new Date() };
  }
}
