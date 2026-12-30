import { tr, trLater, trTerm, trTermLater, type Text } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { FinanceVoucherService } from '../finance/finance-voucher.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { VIEW_ALL_PERMISSION } from '../requests/requests-defs.js';
import { HR_DEPT_LABEL, HR_DEPT_PERMISSION, HR_TYPES, HR_TYPE_KEYS, type HrDept, type HrType } from './hr-defs.js';
import { canDecide, cleanFields, leaveDays, settleCustody } from './hr-calc.js';

const money = (v: unknown) => (v == null ? null : Number(v));

@Injectable()
export class HrRequestsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly vouchers: FinanceVoucherService) {}

  // من له ملف وظيفي مرتبط بحسابه يقدّم «طلب إجازة أو إذن» (أرصدة ومسار اعتماد)، فلا يظهر له النموذج العام معه.
  private async hasHrFile(userId: string) { return (await this.prisma.hrEmployee.count({ where: { userId } })) > 0; }
  async types(userId: string) { const linked = await this.hasHrFile(userId); return HR_TYPE_KEYS.filter((k) => k !== 'LEAVE' || !linked).map((k) => ({ type: k, label: HR_TYPES[k].label, help: HR_TYPES[k].help, fields: HR_TYPES[k].fields, amountLabel: HR_TYPES[k].amount?.label ?? null, steps: HR_TYPES[k].steps.map((d) => ({ dept: d, label: HR_DEPT_LABEL[d] })) })); }

  private async nextNumber() {
    const year = new Date().getFullYear();
    const n = (await this.prisma.hrRequest.count({ where: { number: { startsWith: `H${year}-` } } })) + 1;
    return `H${year}-${String(n).padStart(5, '0')}`;
  }

  private async nameOf(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, email: true } });
    return u?.displayName || u?.email || userId;
  }

  async create(actor: Actor, body: { type?: HrType; fields?: Record<string, unknown>; amount?: number; note?: string }) {
    const def = body.type ? HR_TYPES[body.type] : undefined;
    if (!body.type || !def) throw new BadRequestException(tr('common:theRequestTypeIsNotValid'));
    if (actor.role === 'STUDENT') throw new ForbiddenException(tr('hr:theseFormsAreForEmployees'));
    const c = cleanFields(def.fields, body.fields ?? {});
    if (c.error) throw new BadRequestException(c.error);
    const data: Record<string, string | number> = { ...c.data! };
    if (body.type === 'LEAVE') {
      if (await this.hasHrFile(actor.id)) throw new BadRequestException(tr('hr:submitTheLeaveFromLeaveOrPermit'));
      if (data.to < data.from) throw new BadRequestException(tr('hr:theLeaveEndsBeforeItStarts'));
      data.days = leaveDays(data.from as string, data.to as string);
      const mineLeaves = await this.prisma.hrRequest.findMany({ where: { userId: actor.id, type: 'LEAVE', status: { in: ['SUBMITTED', 'APPROVED'] } }, select: { data: true } });
      const clash = mineLeaves.find((r) => { const d = r.data as { from: string; to: string }; return d.from <= (data.to as string) && d.to >= (data.from as string); });
      if (clash) throw new ConflictException(tr('hr:youHaveASubmittedOrApprovedLeave'));
    }
    if (body.type === 'CUSTODY_SETTLEMENT') {
      const sc = settleCustody(Number(data.custodyAmount), Number(data.spentAmount), Number(data.returnedAmount));
      if (sc.error) throw new BadRequestException(sc.error);
    }
    let amount: number | null = null;
    if (def.amount) {
      amount = Math.round(Number(body.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) throw new BadRequestException(tr('hr:labelIsRequiredGreaterThanZero', { label: trTerm(def.amount.label) }));
    }
    const number = await this.nextNumber();
    const row = await this.prisma.hrRequest.create({ data: { number, type: body.type, userId: actor.id, userName: await this.nameOf(actor.id), data: data as never, note: body.note?.trim().slice(0, 500) || null, amount, steps: { create: def.steps.map((dept) => ({ dept })) } }, include: { steps: true } });
    await this.notifyDept(def.steps[0], trLater('hr:newEmployeeRequestLabel', { label: trTermLater(def.label) }), trLater('common:requestNumberNumber', { number }));
    return row;
  }

  private async notifyDept(dept: HrDept, title: Text, body: Text) {
    const grants = await this.prisma.jobRolePermission.findMany({ where: { permission: { key: HR_DEPT_PERMISSION[dept] } }, select: { jobRole: { select: { assignments: { select: { userId: true } } } } } }).catch(() => []);
    await notifyUsers(this.prisma, grants.flatMap((g) => g.jobRole.assignments.map((a) => a.userId)), { kind: 'HR_REQUEST', title, body, link: '/hr-requests' }).catch(() => undefined);
  }

  private shape(r: { id: string; number: string; type: HrType; userName: string; status: string; data: unknown; note: string | null; amount: unknown; createdAt: Date; decidedAt: Date | null; appliedNote: string | null; steps: Array<{ dept: string; status: string; decidedByName: string | null; decidedAt: Date | null; note: string | null }> }) {
    const def = HR_TYPES[r.type];
    return { id: r.id, number: r.number, type: r.type, typeLabel: def.label, employee: r.userName, status: r.status, data: r.data as Record<string, string | number>, note: r.note, amount: money(r.amount), amountLabel: def.amount?.label ?? null, createdAt: r.createdAt, decidedAt: r.decidedAt, appliedNote: r.appliedNote, fields: def.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, options: f.options ?? null })),
      steps: [...r.steps].sort((a, b) => def.steps.indexOf(a.dept as HrDept) - def.steps.indexOf(b.dept as HrDept)).map((s) => ({ dept: s.dept, label: HR_DEPT_LABEL[s.dept as HrDept] ?? s.dept, status: s.status, by: s.decidedByName, at: s.decidedAt, note: s.note })) };
  }

  async mine(userId: string) {
    const rows = await this.prisma.hrRequest.findMany({ where: { userId }, include: { steps: true }, orderBy: { createdAt: 'desc' }, take: 100 });
    return rows.map((r) => this.shape(r));
  }

  async cancel(userId: string, id: string) {
    const r = await this.prisma.hrRequest.findUnique({ where: { id }, include: { steps: true } });
    if (!r || r.userId !== userId) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (r.status !== 'SUBMITTED' || r.steps.some((s) => s.status !== 'PENDING')) throw new ConflictException(tr('common:aRequestWhoseReviewHasStartedCannot'));
    await this.prisma.hrRequest.update({ where: { id }, data: { status: 'CANCELLED', decidedAt: new Date() } });
    return { ok: true };
  }

  private async scope(actor: Actor) {
    const depts: HrDept[] = [];
    for (const d of Object.keys(HR_DEPT_PERMISSION) as HrDept[]) if (await this.access.has(actor, [HR_DEPT_PERMISSION[d]])) depts.push(d);
    return { depts, all: await this.access.has(actor, [VIEW_ALL_PERMISSION]) };
  }

  async list(actor: Actor, q: { status?: string; type?: string; search?: string }) {
    const { depts, all } = await this.scope(actor);
    if (!depts.length && !all) throw new ForbiddenException(tr('hr:youDoNotHavePermissionForEmployee'));
    const rows = await this.prisma.hrRequest.findMany({ where: { ...(q.status ? { status: q.status as never } : {}), ...(q.type ? { type: q.type as never } : {}), ...(all ? {} : { steps: { some: { dept: { in: depts } } } }) }, include: { steps: true }, orderBy: { createdAt: 'desc' }, take: 200 });
    const term = q.search?.trim();
    return { myDepts: depts, rows: rows.map((r) => this.shape(r)).filter((r) => !term || r.employee.includes(term) || r.number.includes(term)) };
  }

  async form(actor: Actor, id: string) {
    const r = await this.prisma.hrRequest.findUnique({ where: { id }, include: { steps: true } });
    if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (r.userId !== actor.id) { const s = await this.scope(actor); if (!s.depts.length && !s.all) throw new ForbiddenException(tr('common:youDoNotHavePermissionToView')); }
    return this.shape(r);
  }

  async decide(actor: Actor, id: string, body: { dept?: HrDept; approve?: boolean; note?: string }) {
    const dept = body.dept;
    if (!dept || !(dept in HR_DEPT_PERMISSION)) throw new BadRequestException(tr('common:thePartyIsNotValid'));
    if (!(await this.access.has(actor, [HR_DEPT_PERMISSION[dept]]))) throw new ForbiddenException(tr('common:youDoNotHavePermissionToDecide'));
    const note = body.note?.trim().slice(0, 500) || null;
    if (body.approve === false && !note) throw new BadRequestException(tr('common:giveTheRejectionReason'));
    const r = await this.prisma.hrRequest.findUnique({ where: { id }, include: { steps: true } });
    if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (r.status !== 'SUBMITTED') throw new ConflictException(tr('common:theRequestIsClosed'));
    if (r.userId === actor.id) throw new ForbiddenException(tr('hr:youMayNotDecideOnYourOwn'));
    const def = HR_TYPES[r.type as HrType];
    const step = r.steps.find((s) => s.dept === dept);
    if (!step) throw new BadRequestException(tr('common:thisPartyIsNotPartOfThis'));
    if (step.status !== 'PENDING') throw new ConflictException(tr('common:thisItemHasAlreadyBeenDecided'));
    if (!canDecide(def.steps, Object.fromEntries(r.steps.map((s) => [s.dept, s.status])), dept)) throw new ConflictException(tr('hr:waitingForTheApprovalOfLabelFirst', { label: def.steps.slice(0, def.steps.indexOf(dept)).map((d) => trTerm(HR_DEPT_LABEL[d])).join(tr('hr:then')) }));
    const name = await this.nameOf(actor.id);
    const approve = body.approve !== false;
    await this.prisma.hrRequestStep.update({ where: { id: step.id }, data: { status: approve ? 'APPROVED' : 'REJECTED', decidedById: actor.id, decidedByName: name, decidedAt: new Date(), note } });
    const steps = await this.prisma.hrRequestStep.findMany({ where: { requestId: id } });
    const status = steps.some((s) => s.status === 'REJECTED') ? 'REJECTED' : steps.every((s) => s.status === 'APPROVED') ? 'APPROVED' : 'SUBMITTED';
    let applied: string | null = null;
    if (status === 'APPROVED') applied = await this.applyApproval(actor, r, def);
    if (status !== 'SUBMITTED') await this.prisma.hrRequest.update({ where: { id }, data: { status, decidedAt: new Date(), appliedNote: applied } });
    if (status === 'SUBMITTED' && approve) { const next = def.steps[def.steps.indexOf(dept) + 1]; if (next) await this.notifyDept(next, trLater('hr:aRequestIsWaitingForYourApproval', { label: trTermLater(def.label) }), trLater('hr:requestNumberNumberUsername', { number: r.number, userName: r.userName })); }
    if (status !== 'SUBMITTED') await notifyUsers(this.prisma, [r.userId], { kind: 'HR_REQUEST', title: trLater('common:v0YourRequestLabel', { v0: status === 'APPROVED' ? trLater('common:approved') : trLater('common:rejected'), label: trTermLater(def.label) }), body: trLater('common:requestNumberNumberV1', { number: r.number, v1: applied ? ` — ${applied}` : '' }), link: '/my-hr-requests?view=mine' }).catch(() => undefined);
    return { status, applied };
  }

  private async partyOf(r: { userId: string; userName: string }) {
    return (await this.prisma.financeParty.findFirst({ where: { kind: 'EMPLOYEE', refId: r.userId } })) ?? this.prisma.financeParty.create({ data: { kind: 'EMPLOYEE', name: r.userName, refId: r.userId } });
  }

  // أثر الاعتماد النهائي على الحسابات: مستحق (أمر صرف)، سلفة/قرض، أو تسوية عهدة.
  private async applyApproval(actor: Actor, r: { number: string; userId: string; userName: string; amount: unknown; type: string; data: unknown }, def: (typeof HR_TYPES)[HrType]): Promise<string | null> {
    if (r.type === 'CUSTODY_SETTLEMENT') {
      const d = r.data as Record<string, string>;
      const custody = Number(d.custodyAmount), spent = Number(d.spentAmount), returned = Number(d.returnedAmount);
      const sc = settleCustody(custody, spent, returned);
      const party = await this.partyOf(r); const notes: string[] = [];
      const desc = `تفنيد عهدة — طلب ${r.number}`;
      if (returned > 0) { const v = await this.vouchers.create(actor, { kind: 'RECEIPT', partyId: party.id, category: 'إرجاع عهدة', amount: returned, description: desc }); notes.push(`قبض ${v.number} بقيمة ${returned}`); }
      if (sc.shortage > 0) { const v = await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'PARTY', partyId: party.id, category: 'عجز عهدة', amount: sc.shortage, description: desc }); notes.push(`عجز ${sc.shortage} مسجَّل على الموظف (${v.number})`); }
      if (sc.overspend > 0) { const v = await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'UNIVERSITY', partyId: party.id, category: 'مصروف زائد عن العهدة', amount: sc.overspend, description: desc }); notes.push(`مستحق للموظف ${sc.overspend} (${v.number})`); }
      return notes.length ? `سُوّيت العهدة: ${notes.join('، ')}.` : 'سُوّيت العهدة بلا فروق.';
    }
    if (!def.amount || r.amount == null || def.amount.apply === 'NONE') return def.amount?.apply === 'NONE' ? 'اعتُمد الطلب، والتنفيذ عبر الشؤون المالية.' : null;
    const party = await this.partyOf(r);
    const amount = Number(r.amount);
    if (def.amount.apply === 'DUE') {
      const v = await this.vouchers.create(actor, { kind: 'DUE', owedBy: 'UNIVERSITY', partyId: party.id, category: def.amount.category, amount, description: `أمر صرف — طلب ${r.number}` });
      return `صدر أمر صرف: مستحق ${v.number} بقيمة ${amount}.`;
    }
    const months = Number((r.data as Record<string, string>).months);
    const v = await this.vouchers.create(actor, { kind: 'ADVANCE', partyId: party.id, category: def.amount.category, amount, description: `${def.amount.category} — طلب ${r.number}${months > 0 ? ` — على ${months} شهر (القسط التقريبي ${Math.round((amount / months) * 100) / 100})` : ''}` });
    return `سُجّلت ${def.amount.category} عليك: ${v.number} بقيمة ${amount}.`;
  }
}
