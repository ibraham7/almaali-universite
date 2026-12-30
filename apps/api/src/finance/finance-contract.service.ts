import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { activeUsersWithRoles, notifyUsers } from '../notifications/notify.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { round2 } from './voucher-calc.js';

export const CONTRACT_TYPES: Array<{ value: string; label: string }> = [
  { value: 'SUPPLY', label: 'توريد' }, { value: 'SERVICE', label: 'خدمات' }, { value: 'MAINTENANCE', label: 'صيانة' }, { value: 'LEASE', label: 'إيجار' },
  { value: 'CONSULTING', label: 'استشارات' }, { value: 'PARTNERSHIP', label: 'اتفاقية تعاون/شراكة' }, { value: 'OTHER', label: 'أخرى' },
];
const num = (v: unknown) => Number(v ?? 0);
const dayOf = (s?: string | null) => { if (!s) return null; const d = new Date(`${s}T00:00:00Z`); return Number.isNaN(d.getTime()) ? null : d; };
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const t = (v?: string | null, n = 300) => v?.trim().slice(0, n) || null;
const MS = 86_400_000;
const todayUtc = () => dayOf(new Date().toISOString().slice(0, 10))!;
export interface ContractBody { title?: string; type?: string; supplierId?: string | null; counterparty?: string; startDate?: string; endDate?: string; value?: number; paymentTerms?: string; alertDays?: number; note?: string }

// حالة العقد المحسوبة: منتهٍ إن كان ساري المفعول وتجاوز تاريخ نهايته؛ ينتهي قريباً إن دخل مدة التنبيه.
export function contractState(c: { status: string; endDate: Date; alertDays: number }, now = todayUtc()) {
  const daysLeft = Math.round((c.endDate.getTime() - now.getTime()) / MS);
  if (c.status === 'DRAFT') return { state: 'DRAFT', daysLeft };
  if (c.status === 'TERMINATED') return { state: 'TERMINATED', daysLeft };
  if (daysLeft < 0) return { state: 'EXPIRED', daysLeft };
  return { state: daysLeft <= c.alertDays ? 'EXPIRING' : 'ACTIVE', daysLeft };
}

@Injectable()
export class FinanceContractService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Contracts');
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService, private readonly vouchers: FinanceVoucherService) {}

  onModuleInit() {
    if (process.env.CONTRACT_ALERTS === 'off') return;
    const run = () => this.sweep().catch((e: unknown) => this.logger.error(`تعذر فحص العقود: ${e instanceof Error ? e.message : String(e)}`));
    setTimeout(run, 30_000).unref();
    this.timer = setInterval(run, 6 * 3600_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  types() { return CONTRACT_TYPES; }
  private async me(actor: Actor) { const u = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null); return u?.displayName || u?.email || null; }

  private async clean(b: ContractBody) {
    const title = (b.title ?? '').trim();
    if (!title || title.length > 150) throw new BadRequestException(tr('finance:theContractTitleIsRequiredUpTo'));
    if (!CONTRACT_TYPES.some((x) => x.value === b.type)) throw new BadRequestException(tr('finance:theContractTypeIsNotValid'));
    const startDate = dayOf(b.startDate); const endDate = dayOf(b.endDate);
    if (!startDate || !endDate) throw new BadRequestException(tr('finance:theStartAndEndDatesAreRequired'));
    if (endDate <= startDate) throw new BadRequestException(tr('finance:theEndDateMustBeAfterThe'));
    const value = round2(Number(b.value ?? 0));
    if (!Number.isFinite(value) || value < 0 || value > 1e12) throw new BadRequestException(tr('finance:theContractValueIsNotValid'));
    const alertDays = Number(b.alertDays ?? 30);
    if (!Number.isInteger(alertDays) || alertDays < 1 || alertDays > 365) throw new BadRequestException(tr('finance:theAlertPeriodMustBeBetween1'));
    let counterparty = (b.counterparty ?? '').trim(); let supplierId: string | null = null;
    if (b.supplierId) { const s = await this.prisma.supplier.findUnique({ where: { id: b.supplierId } }); if (!s) throw new BadRequestException(tr('finance:theSupplierDoesNotExist')); supplierId = s.id; counterparty = counterparty || s.name; }
    if (!counterparty) throw new BadRequestException(tr('finance:theContractingPartyIsRequiredChooseA'));
    return { title, type: b.type!, supplierId, counterparty: counterparty.slice(0, 150), startDate, endDate, value, paymentTerms: t(b.paymentTerms), alertDays, note: t(b.note) };
  }

  async create(actor: Actor, b: ContractBody) {
    const data = await this.clean(b); const by = await this.me(actor);
    for (let i = 0; i < 3; i += 1) {
      const prefix = `CT-${data.startDate.getUTCFullYear()}-`;
      const last = await this.prisma.contract.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
      const number = `${prefix}${String((last ? Number(last.number.slice(prefix.length)) : 0) + 1).padStart(4, '0')}`;
      try { return await this.prisma.contract.create({ data: { ...data, number, createdByName: by, events: { create: { kind: 'CREATED', byName: by, note: 'إنشاء العقد (مسودة)' } } } }); }
      catch (e) { if ((e as { code?: string }).code !== 'P2002' || i === 2) throw e; }
    }
    throw new ConflictException(tr('finance:theContractNumberCouldNotBeGenerated'));
  }

  async update(id: string, b: ContractBody) {
    const c = await this.prisma.contract.findUnique({ where: { id } });
    if (!c) throw new NotFoundException(tr('common:theContractDoesNotExist'));
    if (c.status !== 'DRAFT') throw new BadRequestException(tr('finance:anApprovedContractCannotBeEditedDirectly'));
    return this.prisma.contract.update({ where: { id }, data: await this.clean(b) });
  }

  private async load(id: string) { const c = await this.prisma.contract.findUnique({ where: { id } }); if (!c) throw new NotFoundException(tr('common:theContractDoesNotExist')); return c; }

  // الاعتماد: من أنشأ العقد لا يعتمده.
  async approve(actor: Actor, id: string) {
    const c = await this.load(id); const by = await this.me(actor);
    if (c.status !== 'DRAFT') throw new BadRequestException(tr('finance:theContractIsAlreadyApprovedOrExpired'));
    if (c.createdByName && c.createdByName === by) throw new ForbiddenException(tr('finance:youCannotApproveAContractYouCreated'));
    const r = await this.prisma.contract.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'ACTIVE', approvedByName: by, approvedAt: new Date() } });
    if (!r.count) throw new ConflictException(tr('finance:theContractHasJustBeenApproved'));
    await this.prisma.contractEvent.create({ data: { contractId: id, kind: 'APPROVED', byName: by, note: 'اعتماد العقد' } });
    return this.get(id);
  }

  async renew(actor: Actor, id: string, b: { newEndDate?: string; newValue?: number; note?: string }) {
    const c = await this.load(id);
    if (c.status !== 'ACTIVE') throw new BadRequestException(tr('finance:onlyContractsInForceCanBeRenewed'));
    const end = dayOf(b.newEndDate);
    if (!end || end <= c.endDate) throw new BadRequestException(tr('finance:theNewEndDateMustBeAfter'));
    const value = b.newValue === undefined || b.newValue === null ? null : round2(Number(b.newValue));
    if (value !== null && (!Number.isFinite(value) || value < 0)) throw new BadRequestException(tr('finance:theNewValueIsNotValid'));
    await this.prisma.$transaction([
      this.prisma.contract.update({ where: { id }, data: { endDate: end, ...(value === null ? {} : { value }), lastAlertKey: null } }),
      this.prisma.contractEvent.create({ data: { contractId: id, kind: 'RENEWAL', newEndDate: end, newValue: value, note: t(b.note), byName: await this.me(actor) } }),
    ]);
    return this.get(id);
  }

  async amend(actor: Actor, id: string, b: { note?: string; newEndDate?: string; newValue?: number; paymentTerms?: string }) {
    const c = await this.load(id);
    if (c.status !== 'ACTIVE') throw new BadRequestException(tr('finance:onlyContractsInForceCanBeAmended'));
    if (!b.note?.trim()) throw new BadRequestException(tr('finance:anAmendmentDescriptionIsRequired'));
    const end = b.newEndDate ? dayOf(b.newEndDate) : null; if (b.newEndDate && (!end || end <= c.startDate)) throw new BadRequestException(tr('finance:theEndDateIsNotValid'));
    const value = b.newValue === undefined || b.newValue === null ? null : round2(Number(b.newValue)); if (value !== null && (!Number.isFinite(value) || value < 0)) throw new BadRequestException(tr('finance:theValueIsNotValid'));
    await this.prisma.$transaction([
      this.prisma.contract.update({ where: { id }, data: { ...(end ? { endDate: end, lastAlertKey: null } : {}), ...(value === null ? {} : { value }), ...(b.paymentTerms?.trim() ? { paymentTerms: b.paymentTerms.trim().slice(0, 300) } : {}) } }),
      this.prisma.contractEvent.create({ data: { contractId: id, kind: 'AMENDMENT', newEndDate: end, newValue: value, note: b.note.trim().slice(0, 300), byName: await this.me(actor) } }),
    ]);
    return this.get(id);
  }

  async terminate(actor: Actor, id: string, reason?: string) {
    const c = await this.load(id);
    if (c.status === 'TERMINATED') throw new BadRequestException(tr('finance:theContractHasAlreadyBeenTerminated'));
    if (!reason?.trim()) throw new BadRequestException(tr('finance:aTerminationReasonIsRequired'));
    await this.prisma.$transaction([
      this.prisma.contract.update({ where: { id }, data: { status: 'TERMINATED', terminateReason: reason.trim().slice(0, 300) } }),
      this.prisma.contractEvent.create({ data: { contractId: id, kind: 'TERMINATION', note: reason.trim().slice(0, 300), byName: await this.me(actor) } }),
    ]);
    return this.get(id);
  }

  /* ---------- الالتزامات المالية ---------- */

  async addObligation(id: string, b: { title?: string; amount?: number; dueDate?: string }) {
    const c = await this.load(id);
    if (c.status === 'TERMINATED') throw new BadRequestException(tr('finance:theContractIsTerminated'));
    const amount = round2(Number(b.amount)); const due = dayOf(b.dueDate); const title = (b.title ?? '').trim();
    if (!title) throw new BadRequestException(tr('finance:aPaymentDescriptionIsRequired'));
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException(tr('finance:thePaymentAmountIsNotValid'));
    if (!due) throw new BadRequestException(tr('finance:theDueDateIsNotValid'));
    return this.prisma.contractObligation.create({ data: { contractId: id, title: title.slice(0, 150), amount, dueDate: due } });
  }

  async deleteObligation(id: string) {
    const o = await this.prisma.contractObligation.findUnique({ where: { id } });
    if (!o) throw new NotFoundException(tr('finance:thePaymentDoesNotExist'));
    if (o.paidAt) throw new BadRequestException(tr('finance:aSettledPaymentCannotBeDeleted'));
    await this.prisma.contractObligation.delete({ where: { id } });
    return { ok: true };
  }

  // تسديد دفعة: إن كان للعقد مورّد يُصدر سند دفع على حسابه، وإلا تُعلَّم مسددة فقط.
  async payObligation(actor: Actor, id: string, b: { cashboxId?: string; method?: string }) {
    const o = await this.prisma.contractObligation.findUnique({ where: { id }, include: { contract: { include: { supplier: true } } } });
    if (!o) throw new NotFoundException(tr('finance:thePaymentDoesNotExist'));
    if (o.paidAt) throw new BadRequestException(tr('finance:thePaymentHasAlreadyBeenSettled'));
    if (o.contract.status !== 'ACTIVE') throw new BadRequestException(tr('finance:paymentsAreForContractsInForceOnly'));
    const claimed = await this.prisma.contractObligation.updateMany({ where: { id, paidAt: null }, data: { paidAt: new Date() } });
    if (!claimed.count) throw new ConflictException(tr('finance:thePaymentHasJustBeenSettled'));
    let voucherNumber: string | null = null;
    try {
      if (o.contract.supplier) {
        const v = await this.vouchers.create(actor, { kind: 'PAYMENT', partyId: o.contract.supplier.partyId, category: 'عقود', amount: num(o.amount), method: b.method, cashboxId: b.cashboxId, description: `دفعة عقد ${o.contract.number} — ${o.title}` });
        voucherNumber = v.number;
      }
    } catch (e) { await this.prisma.contractObligation.update({ where: { id }, data: { paidAt: null } }); throw e; }
    await this.prisma.contractObligation.update({ where: { id }, data: { voucherNumber } });
    return { ok: true, voucherNumber };
  }

  /* ---------- الاستعلام ---------- */

  private shape(c: { id: string; number: string; title: string; type: string; counterparty: string; supplierId: string | null; startDate: Date; endDate: Date; value: unknown; paymentTerms: string | null; status: string; alertDays: number; note: string | null; createdByName: string | null; approvedByName: string | null; terminateReason: string | null }, obligations: Array<{ amount: unknown; paidAt: Date | null }> = []) {
    const st = contractState(c);
    const committed = round2(obligations.reduce((a, o) => a + num(o.amount), 0)); const paid = round2(obligations.filter((o) => o.paidAt).reduce((a, o) => a + num(o.amount), 0));
    return { id: c.id, number: c.number, title: c.title, type: c.type, typeLabel: CONTRACT_TYPES.find((x) => x.value === c.type)?.label ?? c.type, counterparty: c.counterparty, supplierId: c.supplierId, startDate: iso(c.startDate), endDate: iso(c.endDate), value: num(c.value), paymentTerms: c.paymentTerms, status: c.status, alertDays: c.alertDays, note: c.note, createdByName: c.createdByName, approvedByName: c.approvedByName, terminateReason: c.terminateReason, ...st, committed, paid, remaining: round2(committed - paid) };
  }

  async list(q: { state?: string; type?: string; search?: string }) {
    const s = q.search?.trim();
    const rows = await this.prisma.contract.findMany({ where: { ...(q.type ? { type: q.type } : {}), ...(s ? { OR: [{ title: { contains: s, mode: 'insensitive' as const } }, { number: { contains: s, mode: 'insensitive' as const } }, { counterparty: { contains: s, mode: 'insensitive' as const } }] } : {}) }, include: { obligations: { select: { amount: true, paidAt: true } } }, orderBy: { endDate: 'asc' }, take: 500 });
    const out = rows.map((r) => this.shape(r, r.obligations));
    return q.state ? out.filter((r) => r.state === q.state) : out;
  }

  async get(id: string) {
    const c = await this.prisma.contract.findUnique({ where: { id }, include: { events: { orderBy: { createdAt: 'desc' } }, obligations: { orderBy: { dueDate: 'asc' } }, supplier: { select: { id: true, name: true, code: true } } } });
    if (!c) throw new NotFoundException(tr('common:theContractDoesNotExist'));
    return { ...this.shape(c, c.obligations), supplier: c.supplier, events: c.events.map((e) => ({ id: e.id, kind: e.kind, note: e.note, newEndDate: iso(e.newEndDate), newValue: e.newValue === null ? null : num(e.newValue), byName: e.byName, at: e.createdAt.toISOString().slice(0, 10) })), obligations: c.obligations.map((o) => ({ id: o.id, title: o.title, amount: num(o.amount), dueDate: iso(o.dueDate), paidAt: iso(o.paidAt), voucherNumber: o.voucherNumber, overdue: !o.paidAt && o.dueDate < todayUtc() })) };
  }

  // التنبيهات الحالية: عقود تنتهي قريباً أو انتهت، ودفعات مستحقة خلال أسبوعين أو متأخرة.
  async alerts() {
    const all = await this.list({});
    const contracts = all.filter((c) => c.state === 'EXPIRING' || c.state === 'EXPIRED');
    const soon = new Date(todayUtc().getTime() + 14 * MS);
    const obs = await this.prisma.contractObligation.findMany({ where: { paidAt: null, dueDate: { lte: soon }, contract: { status: 'ACTIVE' } }, include: { contract: { select: { number: true, title: true, counterparty: true } } }, orderBy: { dueDate: 'asc' } });
    return { contracts, obligations: obs.map((o) => ({ id: o.id, contractId: o.contractId, number: o.contract.number, contract: o.contract.title, counterparty: o.contract.counterparty, title: o.title, amount: num(o.amount), dueDate: iso(o.dueDate), overdue: o.dueDate < todayUtc() })) };
  }

  /** فحص دوري: إشعار داخلي لمن يملك صلاحية الاطلاع على العقود، مرة لكل مرحلة (idempotent). */
  async sweep(): Promise<number> {
    const grants = await this.prisma.jobRolePermission.findMany({ where: { permission: { key: 'finance.contracts.view' } }, select: { jobRole: { select: { assignments: { select: { userId: true } } } } } }).catch(() => []);
    const admins = await activeUsersWithRoles(this.prisma, ['SYSTEM_ADMIN']).catch(() => [] as string[]);
    const recipients = [...new Set([...grants.flatMap((g) => g.jobRole.assignments.map((a) => a.userId)), ...admins])];
    if (!recipients.length) return 0;
    let sent = 0;
    const contracts = await this.prisma.contract.findMany({ where: { status: 'ACTIVE' } });
    for (const c of contracts) {
      const st = contractState(c); if (st.state !== 'EXPIRING' && st.state !== 'EXPIRED') continue;
      const key = `${iso(c.endDate)}:${st.state}`; if (c.lastAlertKey === key) continue;
      const claimed = await this.prisma.contract.updateMany({ where: { id: c.id, OR: [{ lastAlertKey: null }, { lastAlertKey: { not: key } }] }, data: { lastAlertKey: key } });
      if (!claimed.count) continue;
      await notifyUsers(this.prisma, recipients, { kind: 'CONTRACT', title: st.state === 'EXPIRED' ? trLater('finance:contractNumberHasExpired', { number: c.number }) : trLater('finance:contractNumberExpiresInDaysleftDays', { number: c.number, daysLeft: st.daysLeft }), body: trLater('finance:titleCounterpartyEndsEnddate', { title: c.title, counterparty: c.counterparty, endDate: iso(c.endDate) }), link: '/finance' }).catch(() => undefined);
      sent += 1;
    }
    const due = await this.prisma.contractObligation.findMany({ where: { paidAt: null, alertedAt: null, dueDate: { lte: new Date(todayUtc().getTime() + 7 * MS) }, contract: { status: 'ACTIVE' } }, include: { contract: { select: { number: true, counterparty: true } } } });
    for (const o of due) {
      const claimed = await this.prisma.contractObligation.updateMany({ where: { id: o.id, alertedAt: null }, data: { alertedAt: new Date() } });
      if (!claimed.count) continue;
      await notifyUsers(this.prisma, recipients, { kind: 'CONTRACT', title: trLater('finance:aPaymentOfContractNumberIsDue', { number: o.contract.number, dueDate: iso(o.dueDate) }), body: `${o.title} — ${num(o.amount)} — ${o.contract.counterparty}`, link: '/finance' }).catch(() => undefined);
      sent += 1;
    }
    return sent;
  }
}
