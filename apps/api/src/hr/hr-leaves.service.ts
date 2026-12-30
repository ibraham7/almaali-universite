import { tr, trLater, trTermLater, type Text } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { HrEmployee, HrLeaveType } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { HrCoreService, dateNeed, day, num, numOrNull, text, today, type Tx } from './hr-core.service.js';
import { isTime, leaveDaysCount, leaveError, minutes, round2, toDate } from './hr-calc.js';
import { APPROVER_LABEL, APPROVER_PERMISSION, LEAVE_STATUS } from './hr-defs.js';

export interface LeaveStep { key: string; label: string; userId: string | null; status: 'PENDING' | 'APPROVED' | 'REJECTED'; by?: string; at?: string; note?: string | null }
export interface HistoryItem { at: string; by: string; action: string; note?: string | null }
export interface LeaveBody { typeId?: string; from?: string; to?: string; fromTime?: string; toTime?: string; reason?: string; employeeId?: string }
const OPEN = ['SUBMITTED', 'RETURNED'];

// T088: أنواع ديناميكية، أرصدة، تقديم إلكتروني، مسار اعتماد لكل نوع، وقبول أو رفض أو إعادة للاستكمال مع السبب.
@Injectable()
export class HrLeavesService {
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService) {}

  /* ---------- الأرصدة ---------- */

  // المتبقي = الممنوح (الخاص بالموظف وإلا رصيد النوع) + المرحَّل − المعتمد − قيد الاعتماد.
  private async balance(db: Tx, employeeId: string, type: HrLeaveType, year: number, exceptId?: string) {
    const [row, used] = await Promise.all([
      db.hrLeaveBalance.findUnique({ where: { employeeId_typeId_year: { employeeId, typeId: type.id, year } } }),
      db.hrLeaveRequest.findMany({ where: { employeeId, typeId: type.id, status: { in: ['APPROVED', ...OPEN] }, fromDate: { gte: toDate(`${year}-01-01`), lte: toDate(`${year}-12-31`) }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { amount: true, status: true } }),
    ]);
    const sum = (f: (s: string) => boolean) => round2(used.filter((u) => f(u.status)).reduce((a, u) => a + Number(u.amount), 0));
    const granted = row ? Number(row.granted) : num(type.annualBalance); const carried = row ? Number(row.carried) : 0;
    const taken = sum((s) => s === 'APPROVED'), pending = sum((s) => s !== 'APPROVED');
    return { granted, carried, taken, pending, remaining: granted === null ? null : round2(granted + carried - taken - pending), times: used.length, custom: Boolean(row) };
  }

  async balancesOf(e: Pick<HrEmployee, 'id' | 'category' | 'gender'>, year: number) {
    const types = await this.prisma.hrLeaveType.findMany({ where: { isActive: true }, orderBy: { position: 'asc' } });
    const out = [];
    for (const t of types) { if ((t.category && t.category !== e.category) || (t.gender && t.gender !== e.gender)) continue; out.push({ typeId: t.id, type: t.nameAr, unit: t.unit, ...(await this.balance(this.prisma, e.id, t, year)) }); }
    return out;
  }
  async balances(actor: Actor, employeeId: string, year?: string) { const e = await this.core.employee(actor, employeeId, 'hr.leaves.view'); return this.balancesOf(e, this.year(year)); }
  private year(y?: string | number) { const n = Number(y) || new Date().getFullYear(); if (n < 2000 || n > 2100) throw new BadRequestException(tr('common:theYearIsNotValid')); return n; }

  async saveBalance(actor: Actor, employeeId: string, b: { typeId?: string; year?: number; granted?: number; carried?: number; note?: string }) {
    const e = await this.core.employee(actor, employeeId, 'hr.leaves.manage'); const year = this.year(b.year);
    const type = await this.prisma.hrLeaveType.findUnique({ where: { id: String(b.typeId ?? '') } }); if (!type) throw new BadRequestException(tr('hr:chooseTheLeaveType'));
    const granted = numOrNull(b.granted, 'الرصيد', 0, 1000); if (granted === null) throw new BadRequestException(tr('hr:theBalanceIsRequired'));
    const carried = numOrNull(b.carried, 'المرحَّل', 0, 1000) ?? 0; const old = await this.balance(this.prisma, e.id, type, year);
    const key = { employeeId: e.id, typeId: type.id, year };
    await this.prisma.hrLeaveBalance.upsert({ where: { employeeId_typeId_year: key }, create: { ...key, granted, carried, note: text(b.note, 300) }, update: { granted, carried, note: text(b.note, 300) } });
    await this.core.audit(actor, 'HR_BALANCE_UPDATED', 'HrEmployee', e.id, `رصيد ${type.nameAr} ${year} — ${e.fullName}`, [{ label: 'الممنوح', from: String(old.granted ?? 'بلا حد'), to: String(granted) }, { label: 'المرحَّل', from: String(old.carried), to: String(carried) }].filter((c) => c.from !== c.to));
    return this.balancesOf(e, year);
  }

  // ترحيل المتبقي من سنة إلى التي تليها ضمن حد كل نوع. لا يمسّ رصيداً رُحّل أو عُدّل يدوياً.
  async carryOver(actor: Actor, y: number) {
    const year = this.year(y); const scope = await this.core.scope(actor, 'hr.leaves.manage');
    if (year >= new Date().getFullYear()) throw new BadRequestException(tr('hr:balancesAreCarriedOverAfterTheYear'));
    const types = (await this.prisma.hrLeaveType.findMany({ where: { isActive: true, annualBalance: { not: null } } })).filter((t) => Number(t.maxCarryOver) > 0);
    if (!types.length) throw new BadRequestException(tr('hr:noLeaveTypeAllowsCarryOverSet'));
    const ended = await this.core.statusIds('ENDED'); const employees = await this.prisma.hrEmployee.findMany({ where: { AND: [scope, { statusId: { notIn: ended } }] } }); let count = 0;
    for (const e of employees) for (const t of types) {
      if ((t.category && t.category !== e.category) || (t.gender && t.gender !== e.gender)) continue;
      if (e.hireDate && e.hireDate > toDate(`${year}-12-31`)) continue;
      const b = await this.balance(this.prisma, e.id, t, year); const carried = Math.min(Number(t.maxCarryOver), Math.max(0, (b.remaining ?? 0) + b.pending)); if (carried <= 0) continue;
      const made = await this.prisma.hrLeaveBalance.createMany({ data: [{ employeeId: e.id, typeId: t.id, year: year + 1, granted: Number(t.annualBalance), carried, note: `مرحَّل من ${year}` }], skipDuplicates: true }); count += made.count;
    }
    await this.core.audit(actor, 'HR_BALANCES_CARRIED', 'HrLeaveBalance', String(year), `ترحيل أرصدة ${year} إلى ${year + 1}: ${count} رصيد`);
    return { count };
  }

  /* ---------- التقديم ---------- */

  async employeeOf(userId: string) { return this.prisma.hrEmployee.findUnique({ where: { userId } }); }

  private async steps(e: HrEmployee, type: HrLeaveType): Promise<LeaveStep[]> {
    const out: LeaveStep[] = [];
    for (const key of type.approvalPath) {
      if (key === 'MANAGER') {
        const m = e.managerId ? await this.prisma.hrEmployee.findUnique({ where: { id: e.managerId }, include: { user: { select: { status: true } } } }) : null;
        // بلا مدير محدد أو بلا حساب فعّال له: تتولى الموارد البشرية خطوته حتى لا يعلق الطلب.
        if (m?.userId && m.userId !== e.userId && m.user?.status === 'ACTIVE') out.push({ key: 'USER', label: `المدير المباشر (${m.fullName})`, userId: m.userId, status: 'PENDING' });
        else out.push({ key: 'HR', label: 'الموارد البشرية (لا مدير مباشر له حساب)', userId: null, status: 'PENDING' });
      } else if (key.startsWith('USER:')) out.push({ key: 'USER', label: await this.core.nameOf(key.slice(5)), userId: key.slice(5), status: 'PENDING' });
      else out.push({ key, label: APPROVER_LABEL[key] ?? key, userId: null, status: 'PENDING' });
    }
    // خطوتان متتاليتان لنفس الجهة تُدمجان.
    const merged = out.filter((s, i) => !(i > 0 && s.key === out[i - 1].key && s.userId === out[i - 1].userId));
    return merged.length ? merged : [{ key: 'HR', label: APPROVER_LABEL.HR, userId: null, status: 'PENDING' }];
  }

  private async evaluate(tx: Tx, e: HrEmployee, b: LeaveBody, exceptId?: string) {
    const type = await tx.hrLeaveType.findUnique({ where: { id: String(b.typeId ?? '') } });
    if (!type || !type.isActive) throw new BadRequestException(tr('hr:chooseTheLeaveType'));
    const fromDate = dateNeed(b.from, 'تاريخ البداية'); const hourly = type.unit === 'HOUR'; const toDateV = hourly ? fromDate : dateNeed(b.to || b.from, 'تاريخ النهاية');
    const from = day(fromDate)!, to = day(toDateV)!;
    if (to < from) throw new BadRequestException(tr('common:theEndDateIsBeforeTheStart'));
    if (toDateV.getTime() - fromDate.getTime() > 366 * 86_400_000) throw new BadRequestException(tr('hr:theLeaveIsLongerThanAYear'));
    if (type.annualBalance !== null && from.slice(0, 4) !== to.slice(0, 4)) throw new BadRequestException(tr('hr:theLeaveSpansTwoYearsSubmitA'));
    let amount: number; let fromTime: string | null = null, toTime: string | null = null;
    if (hourly) {
      if (!isTime(b.fromTime) || !isTime(b.toTime) || minutes(b.toTime) <= minutes(b.fromTime)) throw new BadRequestException(tr('hr:setTheStartAndEndTimeOf'));
      fromTime = b.fromTime; toTime = b.toTime; amount = round2((minutes(toTime) - minutes(fromTime)) / 60);
    } else {
      const schedule = (await this.core.scheduleResolver())(e);
      amount = leaveDaysCount(from, to, schedule?.plan ?? null, await this.core.holidays(from, to), type.countHolidays);
    }
    const clash = await tx.hrLeaveRequest.findMany({ where: { employeeId: e.id, status: { in: ['APPROVED', ...OPEN] }, fromDate: { lte: toDateV }, toDate: { gte: fromDate }, ...(exceptId ? { id: { not: exceptId } } : {}) }, include: { type: { select: { unit: true, nameAr: true } } } });
    const hit = clash.find((c) => !(hourly && c.type.unit === 'HOUR') || (c.fromTime! < toTime! && c.toTime! > fromTime!));
    if (hit) throw new ConflictException(tr('hr:thisPeriodOverlapsWithNamearNumberNumber', { nameAr: hit.type.nameAr, number: hit.number }));
    const bal = await this.balance(tx, e.id, type, Number(from.slice(0, 4)), exceptId);
    const error = leaveError({ unit: type.unit, annualBalance: num(type.annualBalance), maxPerRequest: num(type.maxPerRequest), maxTimesPerYear: type.maxTimesPerYear, minServiceMonths: type.minServiceMonths, category: type.category, gender: type.gender }, { amount, from, serviceFrom: day(e.startDate ?? e.hireDate), category: e.category, gender: e.gender, remaining: bal.remaining, timesThisYear: bal.times });
    if (error) throw new BadRequestException(error);
    return { type, data: { typeId: type.id, fromDate, toDate: toDateV, fromTime, toTime, amount, reason: text(b.reason, 1000) } };
  }

  // معاينة قبل التقديم: كم يوماً ستُحسب وهل الرصيد يكفي.
  async preview(e: HrEmployee, b: LeaveBody) { try { const r = await this.evaluate(this.prisma, e, b); return { amount: r.data.amount, unit: r.type.unit, error: null }; } catch (x) { return { amount: null, unit: null, error: x instanceof Error ? x.message : tr('hr:itCouldNotBeCalculated') }; } }
  // قفل الموظف داخل المعاملة: طلبان متزامنان لا يتجاوزان الرصيد معاً.
  private lock(tx: Tx, employeeId: string) { return tx.$queryRaw`SELECT "id" FROM "HrEmployee" WHERE "id" = ${employeeId} FOR UPDATE`; }

  async create(actor: Actor, b: LeaveBody) {
    let e: HrEmployee | null;
    if (b.employeeId) e = await this.core.employee(actor, b.employeeId, 'hr.leaves.manage');
    else { e = await this.employeeOf(actor.id); if (!e) throw new BadRequestException(tr('hr:noEmploymentFileIsLinkedToYour')); }
    if ((await this.core.statusIds('ENDED')).includes(e.statusId)) throw new BadRequestException(tr('hr:thisEmployeesServiceHasEnded'));
    const by = await this.core.nameOf(actor.id); const employee = e;
    const row = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, employee.id);
      const { type, data } = await this.evaluate(tx, employee, b); const steps = await this.steps(employee, type);
      const history: HistoryItem[] = [{ at: new Date().toISOString(), by, action: b.employeeId ? 'قدّم الطلب نيابة عن الموظف' : 'قدّم الطلب' }];
      const r = await tx.hrLeaveRequest.create({ data: { ...data, number: await this.core.nextNumber(tx, 'leave'), employeeId: employee.id, steps: steps as unknown as object, history: history as unknown as object, createdById: actor.id, createdByName: by } });
      await this.core.audit(actor, 'HR_LEAVE_CREATED', 'HrLeaveRequest', r.id, `${type.nameAr} رقم ${r.number} — ${employee.fullName}`, [], tx);
      return { ...r, typeName: type.nameAr, steps };
    });
    await this.notifyStep(row.steps[0], employee, trLater('hr:newTypenameRequest', { typeName: row.typeName }), row.number);
    return { id: row.id, number: row.number };
  }

  private async notifyStep(step: LeaveStep | undefined, e: HrEmployee, title: Text, number: string) {
    if (!step) return;
    const users = step.userId ? [step.userId] : await this.core.usersWith(APPROVER_PERMISSION[step.key] ?? 'hr.leaves.approve');
    await notifyUsers(this.prisma, users.filter((u) => u !== e.userId), { kind: 'HR_LEAVE', title, body: trLater('hr:fullnameRequestNumberNumber', { fullName: e.fullName, number }), link: '/my-file?tab=approvals' }).catch(() => undefined);
  }

  async resubmit(actor: Actor, id: string, b: LeaveBody) {
    const cur = await this.prisma.hrLeaveRequest.findUnique({ where: { id }, include: { employee: true } }); if (!cur) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (cur.employee.userId !== actor.id && !(cur.createdById === actor.id && (await this.core.can(actor, 'hr.leaves.manage')))) throw new ForbiddenException(tr('hr:theRequestIsNotYours'));
    const by = await this.core.nameOf(actor.id);
    const next = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, cur.employeeId);
      const { type, data } = await this.evaluate(tx, cur.employee, { ...b, typeId: cur.typeId }, id);
      const changed = day(cur.fromDate) !== day(data.fromDate) || day(cur.toDate) !== day(data.toDate) || Number(cur.amount) !== data.amount || cur.fromTime !== data.fromTime;
      // تغيير المدة يعيد الاعتماد من أوله؛ واستكمال النواقص فقط يُكمل من الجهة التي أعادته.
      const steps = changed ? await this.steps(cur.employee, type) : (cur.steps as unknown as LeaveStep[]); const currentStep = changed ? 0 : cur.currentStep;
      const history = [...(cur.history as unknown as HistoryItem[]), { at: new Date().toISOString(), by, action: changed ? 'عدّل المدة وأعاد التقديم' : 'استكمل الطلب وأعاد تقديمه' }];
      const done = await tx.hrLeaveRequest.updateMany({ where: { id, status: 'RETURNED' }, data: { ...data, status: 'SUBMITTED', steps: steps as unknown as object, currentStep, history: history as unknown as object } });
      if (!done.count) throw new BadRequestException(tr('hr:onlyARequestReturnedForCompletionCan'));
      return steps[currentStep];
    });
    await this.notifyStep(next, cur.employee, trLater('hr:aLeaveRequestHasBeenResubmittedAfter'), cur.number);
    return { ok: true };
  }

  async cancel(actor: Actor, id: string, note?: string) {
    const r = await this.prisma.hrLeaveRequest.findUnique({ where: { id }, include: { employee: true, type: true } }); if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    const own = r.employee.userId === actor.id && OPEN.includes(r.status);
    if (!own) { await this.core.employee(actor, r.employeeId, 'hr.leaves.manage'); if (r.employee.userId === actor.id) throw new ForbiddenException(tr('hr:youCannotCancelYourOwnApprovedLeave')); if (!text(note)) throw new BadRequestException(tr('common:aCancellationReasonIsRequired')); }
    const by = await this.core.nameOf(actor.id);
    const history = [...(r.history as unknown as HistoryItem[]), { at: new Date().toISOString(), by, action: 'ألغى الطلب', note: text(note, 500) }];
    const done = await this.prisma.hrLeaveRequest.updateMany({ where: { id, status: own ? { in: OPEN } : { in: [...OPEN, 'APPROVED'] } }, data: { status: 'CANCELLED', history: history as unknown as object } });
    if (!done.count) throw new BadRequestException(tr('common:thisRequestCannotBeCancelled'));
    await this.core.audit(actor, 'HR_LEAVE_CANCELLED', 'HrLeaveRequest', id, `${r.type.nameAr} رقم ${r.number} — ${r.employee.fullName}${text(note) ? `: ${text(note, 200)}` : ''}`);
    if (!own) await notifyUsers(this.prisma, [r.employee.userId], { kind: 'HR_LEAVE', title: trLater('hr:yourLeaveNumberNumberHasBeenCancelled', { number: r.number }), body: text(note, 300), link: '/my-hr-requests?view=mine' }).catch(() => undefined);
    return { ok: true };
  }

  /* ---------- القرار ---------- */

  // هل يملك المنفّذ البتّ في خطوة الطلب الحالية؟ لا أحد يعتمد إجازته بنفسه.
  private mayDecide(actor: Actor, r: { employee: { userId: string | null; collegeId: string | null; departmentId: string | null }; steps: unknown; currentStep: number; status: string }, grants: Awaited<ReturnType<HrCoreService['grants']>>) {
    if (r.status !== 'SUBMITTED' || r.employee.userId === actor.id) return false;
    const step = (r.steps as LeaveStep[])[r.currentStep]; if (!step) return false;
    if (step.userId) return step.userId === actor.id;
    const scopes = grants.get(APPROVER_PERMISSION[step.key] ?? 'hr.leaves.approve') ?? [];
    return scopes.some((s) => s.scopeType === 'UNIVERSITY' || (s.scopeType === 'COLLEGE' && s.scopeId === r.employee.collegeId) || (s.scopeType === 'DEPARTMENT' && s.scopeId === r.employee.departmentId));
  }

  async decide(actor: Actor, id: string, b: { action?: string; note?: string }) {
    const r = await this.prisma.hrLeaveRequest.findUnique({ where: { id }, include: { employee: true, type: true } }); if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (!this.mayDecide(actor, r, await this.core.grants(actor))) throw new ForbiddenException(r.employee.userId === actor.id ? tr('hr:youCannotApproveYourOwnLeave') : r.status !== 'SUBMITTED' ? tr('hr:theRequestIsNotWaitingForA') : tr('hr:youDoNotHavePermissionForThis'));
    const action = String(b.action); const note = text(b.note, 500);
    if (!['APPROVE', 'REJECT', 'RETURN'].includes(action)) throw new BadRequestException(tr('hr:theDecisionIsNotValid'));
    if (action !== 'APPROVE' && !note) throw new BadRequestException(action === 'REJECT' ? tr('hr:aRejectionReasonIsRequired') : tr('hr:enterWhatNeedsToBeCompleted'));
    if (action === 'APPROVE' && r.type.requiresAttachment && !(await this.prisma.attachment.count({ where: { ownerType: 'HR_LEAVE', ownerId: id } }))) throw new BadRequestException(tr('hr:thisTypeRequiresAnAttachmentAndNone'));
    const by = await this.core.nameOf(actor.id); const steps = (r.steps as unknown as LeaveStep[]).map((s) => ({ ...s })); const at = new Date().toISOString();
    const last = r.currentStep === steps.length - 1; let status = 'SUBMITTED'; let currentStep = r.currentStep;
    if (action === 'APPROVE') { steps[currentStep] = { ...steps[currentStep], status: 'APPROVED', by, at, note }; if (last) status = 'APPROVED'; else currentStep += 1; }
    if (action === 'REJECT') { steps[currentStep] = { ...steps[currentStep], status: 'REJECTED', by, at, note }; status = 'REJECTED'; }
    if (action === 'RETURN') { steps[currentStep] = { ...steps[currentStep], by, at, note }; status = 'RETURNED'; }
    const history = [...(r.history as unknown as HistoryItem[]), { at, by, action: action === 'APPROVE' ? `وافق (${steps[r.currentStep].label})` : action === 'REJECT' ? 'رفض الطلب' : 'أعاد الطلب للاستكمال', note }];
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, r.employeeId);
      if (status === 'APPROVED') { const bal = await this.balance(tx, r.employeeId, r.type, r.fromDate.getUTCFullYear(), id); if (bal.remaining !== null && Number(r.amount) > bal.remaining) throw new BadRequestException(tr('hr:theRemainingBalanceRemainingNoLongerCovers', { remaining: bal.remaining })); }
      const done = await tx.hrLeaveRequest.updateMany({ where: { id, status: 'SUBMITTED', currentStep: r.currentStep, updatedAt: r.updatedAt }, data: { status, currentStep, steps: steps as unknown as object, history: history as unknown as object } });
      if (!done.count) throw new ConflictException(tr('hr:theRequestHasJustChangedRefreshThe'));
      await this.core.audit(actor, `HR_LEAVE_${action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'RETURNED'}`, 'HrLeaveRequest', id, `${r.type.nameAr} رقم ${r.number} — ${r.employee.fullName}${note ? `: ${note}` : ''}`, [], tx);
    });
    if (status === 'SUBMITTED') await this.notifyStep(steps[currentStep], r.employee, trLater('hr:aNamearRequestIsWaitingForYour', { nameAr: r.type.nameAr }), r.number);
    else await notifyUsers(this.prisma, [r.employee.userId], { kind: 'HR_LEAVE', title: trLater('hr:labelNamearNumberNumber', { label: trTermLater(LEAVE_STATUS[status as keyof typeof LEAVE_STATUS]), nameAr: r.type.nameAr, number: r.number }), body: note, link: '/my-hr-requests?view=mine' }).catch(() => undefined);
    return { status };
  }

  /* ---------- العرض ---------- */

  private include = { employee: { select: { id: true, fullName: true, number: true, userId: true, collegeId: true, departmentId: true } }, type: { select: { nameAr: true, unit: true, requiresAttachment: true, payPercent: true } } } as const;
  private async shape(rows: Array<{ id: string; number: string; employeeId: string; typeId: string; fromDate: Date; toDate: Date; fromTime: string | null; toTime: string | null; amount: unknown; reason: string | null; status: string; steps: unknown; currentStep: number; history: unknown; createdAt: Date; createdByName: string | null; employee: { id: string; fullName: string; number: string; userId: string | null; collegeId: string | null; departmentId: string | null }; type: { nameAr: string; unit: string; requiresAttachment: boolean; payPercent: number } }>, actor?: Actor) {
    const grants = actor ? await this.core.grants(actor) : null;
    const files = await this.prisma.attachment.groupBy({ by: ['ownerId'], where: { ownerType: 'HR_LEAVE', ownerId: { in: rows.map((r) => r.id) } }, _count: true }); const fileCount = new Map(files.map((f) => [f.ownerId, f._count]));
    return rows.map((r) => ({ id: r.id, number: r.number, employeeId: r.employeeId, employee: r.employee.fullName, employeeNumber: r.employee.number, typeId: r.typeId, type: r.type.nameAr, unit: r.type.unit, requiresAttachment: r.type.requiresAttachment, from: day(r.fromDate)!, to: day(r.toDate)!, fromTime: r.fromTime, toTime: r.toTime, amount: Number(r.amount), reason: r.reason, status: r.status,
      steps: (r.steps as LeaveStep[]).map((s, i) => ({ label: s.label, status: s.status, by: s.by ?? null, note: s.note ?? null, current: r.status === 'SUBMITTED' && i === r.currentStep })), history: r.history as HistoryItem[], createdAt: r.createdAt, createdBy: r.createdByName, files: fileCount.get(r.id) ?? 0, canDecide: Boolean(actor && grants && this.mayDecide(actor, r, grants)) }));
  }
  async list(actor: Actor, q: { status?: string; typeId?: string; employeeId?: string; search?: string; from?: string; to?: string }) {
    const s = text(q.search, 100); const scope = await this.core.scope(actor, 'hr.leaves.view');
    const rows = await this.prisma.hrLeaveRequest.findMany({ where: { employee: { AND: [scope, s ? { OR: [{ fullName: { contains: s, mode: 'insensitive' } }, { number: { contains: s } }] } : {}] }, ...(q.status ? { status: q.status } : {}), ...(q.typeId ? { typeId: q.typeId } : {}), ...(q.employeeId ? { employeeId: q.employeeId } : {}), ...(q.from ? { toDate: { gte: dateNeed(q.from, 'من تاريخ') } } : {}), ...(q.to ? { fromDate: { lte: dateNeed(q.to, 'إلى تاريخ') } } : {}) }, include: this.include, orderBy: { createdAt: 'desc' }, take: 500 });
    return this.shape(rows, actor);
  }
  async mine(employeeId: string) { return this.shape(await this.prisma.hrLeaveRequest.findMany({ where: { employeeId }, include: this.include, orderBy: { createdAt: 'desc' }, take: 200 })); }
  async inbox(actor: Actor) { return (await this.shape(await this.prisma.hrLeaveRequest.findMany({ where: { status: 'SUBMITTED' }, include: this.include, orderBy: { createdAt: 'asc' }, take: 2000 }), actor)).filter((r) => r.canDecide); }

  // من يرى مرفقات الطلب: صاحبه، ومن يبتّ فيه أو بتّ، ومن يملك عرض الإجازات ضمن نطاقه.
  async assertSeen(actor: Actor, id: string, write = false) {
    const r = await this.prisma.hrLeaveRequest.findUnique({ where: { id }, include: this.include }); if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (write && !OPEN.includes(r.status)) throw new BadRequestException(tr('hr:theAttachmentsOfAClosedRequestCannot'));
    if (r.employee.userId === actor.id) return r;
    if (!write && ((r.steps as unknown as LeaveStep[]).some((s) => s.userId === actor.id) || this.mayDecide(actor, r, await this.core.grants(actor)))) return r;
    await this.core.employee(actor, r.employeeId, write ? 'hr.leaves.manage' : 'hr.leaves.view'); return r;
  }

  async onLeave(date = today()) { return this.prisma.hrLeaveRequest.count({ where: { status: 'APPROVED', type: { unit: 'DAY' }, fromDate: { lte: toDate(date) }, toDate: { gte: toDate(date) } } }); }
}
