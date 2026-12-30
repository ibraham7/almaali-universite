import { tr, trLater, trTermLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { settleCustody } from '../hr-requests/hr-calc.js';
import { activeUsersWithRoles, notifyUsers } from '../notifications/notify.js';

const num = (v: unknown) => Number(v ?? 0);
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const todayUtc = () => day(iso(new Date()));
const MS = 86_400_000;
const KIND_LABEL: Record<string, string> = { CASH: 'عهدة نقدية', PURCHASE: 'عهدة مشتريات' };

// حالة الموعد: متأخرة، أو قريبة (خلال 3 أيام)، أو سارية.
export function custodyDue(status: string, dueDate: Date, now = new Date()): { state: 'OVERDUE' | 'SOON' | 'OK' | 'CLOSED'; daysLeft: number } {
  const today = day(iso(now)); const daysLeft = Math.round((dueDate.getTime() - today.getTime()) / MS);
  if (status !== 'OPEN') return { state: 'CLOSED', daysLeft };
  return { state: daysLeft < 0 ? 'OVERDUE' : daysLeft <= 3 ? 'SOON' : 'OK', daysLeft };
}

const shape = <T extends { amount: unknown; spent: unknown; returned: unknown; shortage: unknown; overspend: unknown; kind: string; status: string; dueDate: Date }>(c: T) => ({ ...c, amount: num(c.amount), spent: num(c.spent), returned: num(c.returned), shortage: num(c.shortage), overspend: num(c.overspend), kindLabel: KIND_LABEL[c.kind] ?? c.kind, due: custodyDue(c.status, c.dueDate) });

// العهد: تسجّلها المالية مباشرة (سلفة بسند) بموعد تسوية، وتُسوّى بفواتير مرفقة، مع تنبيه قبل الموعد وعند التأخر.
@Injectable()
export class FinanceCustodyService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FinanceCustodyService.name);
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService, private readonly vouchers: FinanceVoucherService) {}

  onModuleInit() {
    if (process.env.CONTRACT_ALERTS === 'off') return;
    const run = () => this.sweep().catch((e: unknown) => this.logger.error(`تعذر فحص العهد: ${e instanceof Error ? e.message : String(e)}`));
    setTimeout(run, 30_000).unref?.();
    this.timer = setInterval(run, 6 * 3600_000); this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async nameOf(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { displayName: true, email: true } }).catch(() => null);
    return u?.displayName || u?.email || id;
  }
  private async holders() {
    const grants = await this.prisma.jobRolePermission.findMany({ where: { permission: { key: 'finance.custody.view' } }, select: { jobRole: { select: { assignments: { select: { userId: true } } } } } }).catch(() => []);
    const admins = await activeUsersWithRoles(this.prisma, ['SYSTEM_ADMIN']).catch(() => [] as string[]);
    return [...new Set([...grants.flatMap((g) => g.jobRole.assignments.map((a) => a.userId)), ...admins])];
  }

  async options() {
    return { kinds: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })), parties: await this.prisma.financeParty.findMany({ where: { isActive: true, kind: { in: ['EMPLOYEE', 'TEACHER'] } }, orderBy: { name: 'asc' }, take: 500, select: { id: true, name: true, kind: true } }), cashboxes: await this.prisma.financeCashbox.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }) };
  }

  async issue(actor: Actor, b: { kind?: string; partyId?: string; purpose?: string; amount?: number; dueDate?: string; cashboxId?: string; method?: string }) {
    if (!b.kind || !KIND_LABEL[b.kind]) throw new BadRequestException(tr('finance:theCustodyTypeIsNotValid'));
    const amount = r2(Number(b.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) throw new BadRequestException(tr('finance:theAmountMustBeGreaterThanZero2'));
    const purpose = (b.purpose ?? '').trim();
    if (!purpose) throw new BadRequestException(tr('finance:thePurposeOfTheCustodyIsRequired'));
    if (!b.dueDate || Number.isNaN(day(b.dueDate).getTime())) throw new BadRequestException(tr('finance:theSettlementDateIsRequired'));
    if (day(b.dueDate) < todayUtc()) throw new BadRequestException(tr('finance:theSettlementDateIsInThePast'));
    if (!b.cashboxId) throw new BadRequestException(tr('finance:chooseTheCashBoxTheCustodyIs'));
    const party = b.partyId ? await this.prisma.financeParty.findFirst({ where: { id: b.partyId, isActive: true, kind: { in: ['EMPLOYEE', 'TEACHER'] } } }) : null;
    if (!party) throw new BadRequestException(tr('finance:chooseARegisteredAndActiveEmployeeOr'));
    const prefix = `CU-${new Date().getUTCFullYear()}-`;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const last = await this.prisma.custody.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
        const number = `${prefix}${String((last ? Number(last.number.slice(prefix.length)) : 0) + 1).padStart(5, '0')}`;
        const v = await this.vouchers.create(actor, { kind: 'ADVANCE', partyId: party.id, category: KIND_LABEL[b.kind], amount, method: b.method, cashboxId: b.cashboxId, description: `صرف ${KIND_LABEL[b.kind]} ${number} — ${purpose}`.slice(0, 500) });
        const c = await this.prisma.custody.create({ data: { number, kind: b.kind as never, partyId: party.id, partyName: party.name, purpose: purpose.slice(0, 500), amount, issuedAt: new Date(), dueDate: day(b.dueDate), issueVoucherNumber: v.number, createdById: actor.id, createdByName: await this.nameOf(actor.id) } });
        await notifyUsers(this.prisma, [party.refId], { kind: 'CUSTODY', title: trLater('finance:youReceivedLabel', { label: trTermLater(KIND_LABEL[b.kind]) }), body: trLater('finance:numberAmountSettlementDateDuedateBringThe', { number, amount, dueDate: b.dueDate }), link: null }).catch(() => undefined);
        return shape(c);
      } catch (e) { if ((e as { code?: string }).code !== 'P2002' || attempt === 2) throw e; }
    }
    throw new ConflictException(tr('finance:theCustodyNumberCouldNotBeGenerated'));
  }

  async list(q: { status?: string; kind?: string; partyId?: string; overdue?: string; search?: string }) {
    const where = { ...(q.status ? { status: q.status as never } : {}), ...(q.kind ? { kind: q.kind as never } : {}), ...(q.partyId ? { partyId: q.partyId } : {}), ...(q.overdue === '1' ? { status: 'OPEN' as const, dueDate: { lt: todayUtc() } } : {}), ...(q.search?.trim() ? { OR: [{ partyName: { contains: q.search.trim(), mode: 'insensitive' as const } }, { number: { contains: q.search.trim(), mode: 'insensitive' as const } }, { purpose: { contains: q.search.trim(), mode: 'insensitive' as const } }] } : {}) };
    const rows = (await this.prisma.custody.findMany({ where, orderBy: [{ status: 'asc' }, { dueDate: 'asc' }], take: 300 })).map(shape);
    const open = rows.filter((r) => r.status === 'OPEN');
    return { rows, totals: { openCount: open.length, openAmount: r2(open.reduce((a, r) => a + r.amount, 0)), overdueCount: open.filter((r) => r.due.state === 'OVERDUE').length, overdueAmount: r2(open.filter((r) => r.due.state === 'OVERDUE').reduce((a, r) => a + r.amount, 0)) } };
  }

  async get(id: string) { const c = await this.prisma.custody.findUnique({ where: { id } }); if (!c) throw new NotFoundException(tr('finance:theCustodyDoesNotExist')); return shape(c); }

  // التسوية: لا تتم بمصروف دون فاتورة مرفقة. القبض/العجز/الزيادة تُسجَّل كسندات مثل تفنيد العهدة.
  async settle(actor: Actor, id: string, b: { spent?: number; returned?: number; note?: string }) {
    const c = await this.get(id);
    if (c.status !== 'OPEN') throw new ConflictException(tr('finance:theCustodyIsNotOpen'));
    const spent = r2(Number(b.spent ?? 0)), returned = r2(Number(b.returned ?? 0));
    if (!Number.isFinite(spent) || !Number.isFinite(returned) || spent < 0 || returned < 0) throw new BadRequestException(tr('finance:theAmountsAreNotValid'));
    const sc = settleCustody(c.amount, spent, returned);
    if (sc.error) throw new BadRequestException(sc.error);
    if (spent > 0 && (await this.prisma.attachment.count({ where: { ownerType: 'CUSTODY', ownerId: id } })) === 0) throw new BadRequestException(tr('finance:attachTheExpenseInvoicesFirst'));
    const claim = await this.prisma.custody.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'SETTLED', spent, returned, shortage: sc.shortage, overspend: sc.overspend, settledAt: new Date(), settledByName: await this.nameOf(actor.id), settleNote: b.note?.trim().slice(0, 300) || null } });
    if (!claim.count) throw new ConflictException(tr('finance:theCustodyStatusHasChangedRefreshThe'));
    const notes: string[] = []; const desc = `تسوية عهدة ${c.number}`;
    try {
      if (returned > 0) { const v = await this.vouchers.create(actor, { kind: 'RECEIPT', partyId: c.partyId, category: 'إرجاع عهدة', amount: returned, description: desc }); notes.push(`قبض ${v.number}`); }
      if (sc.shortage > 0) { const v = await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'PARTY', partyId: c.partyId, category: 'عجز عهدة', amount: sc.shortage, description: desc }); notes.push(`عجز ${sc.shortage} على الموظف (${v.number})`); }
      if (sc.overspend > 0) { const v = await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'UNIVERSITY', partyId: c.partyId, category: 'مصروف زائد عن العهدة', amount: sc.overspend, description: desc }); notes.push(`مستحق للموظف ${sc.overspend} (${v.number})`); }
    } catch (e) {
      if (!notes.length) await this.prisma.custody.updateMany({ where: { id }, data: { status: 'OPEN', spent: 0, returned: 0, shortage: 0, overspend: 0, settledAt: null, settledByName: null, settleNote: null } });
      throw e;
    }
    return { ok: true, notes };
  }

  async cancel(actor: Actor, id: string, note?: string) {
    const c = await this.get(id);
    if (c.status !== 'OPEN') throw new ConflictException(tr('finance:theCustodyIsNotOpen'));
    if (!note?.trim()) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    if (c.issueVoucherNumber) await this.prisma.financeVoucher.updateMany({ where: { number: c.issueVoucherNumber, status: 'ACTIVE' }, data: { status: 'VOIDED', voidReason: `إلغاء عهدة ${c.number}: ${note.trim()}`.slice(0, 300) } });
    await this.prisma.custody.update({ where: { id }, data: { status: 'CANCELLED', settleNote: note.trim().slice(0, 300), settledByName: await this.nameOf(actor.id), settledAt: new Date() } });
    return { ok: true };
  }

  // تنبيه مرة لكل حالة: قبل الموعد بثلاثة أيام ثم عند التأخر. يصل للموظف وللمالية.
  async sweep(): Promise<number> {
    const recipients = await this.holders(); let sent = 0;
    const open = await this.prisma.custody.findMany({ where: { status: 'OPEN' } });
    for (const c of open) {
      const st = custodyDue(c.status, c.dueDate); if (st.state !== 'SOON' && st.state !== 'OVERDUE') continue;
      const key = `${iso(c.dueDate)}:${st.state}`; if (c.alertKey === key) continue;
      const claimed = await this.prisma.custody.updateMany({ where: { id: c.id, OR: [{ alertKey: null }, { alertKey: { not: key } }] }, data: { alertKey: key } });
      if (!claimed.count) continue;
      const party = await this.prisma.financeParty.findUnique({ where: { id: c.partyId }, select: { refId: true } });
      const title = st.state === 'OVERDUE' ? trLater('finance:theSettlementOfCustodyNumberIsOverdue', { number: c.number }) : trLater('finance:custodyNumberMustBeSettledWithinDaysleft', { number: c.number, daysLeft: st.daysLeft });
      const body = trLater('finance:partynameAmountDueDuedate', { partyName: c.partyName, amount: num(c.amount), dueDate: iso(c.dueDate) });
      await notifyUsers(this.prisma, [...recipients, party?.refId], { kind: 'CUSTODY', title, body, link: '/finance' }).catch(() => undefined);
      sent += 1;
    }
    return sent;
  }
}
