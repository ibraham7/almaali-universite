import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { RegistrationActivationService, type Activation } from '../students/registration-activation.service.js';
import { exceptedStudents, firstInstallment } from './finance-gate.js';
import { semesterMoney } from './finance-totals.js';
import { amountInRange, installmentLimits, installmentState, registrationCleared, withRegistrationRule, validatePlan, type InstallmentDef } from './finance-calc.js';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const num = (v: unknown) => Number(v);
const studentName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

export interface RecordBody { studentId?: string; universityId?: string; semesterId?: string; installmentNo?: number; amount?: number; paidAt?: string; receiptNo?: string; note?: string; allowLate?: boolean; method?: string; cashboxId?: string }
const METHODS = ['CASH', 'BANK_TRANSFER', 'CHEQUE', 'CARD'];

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly activation: RegistrationActivationService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'Finance', entityId, userId, details: JSON.stringify(details) } });
  }

  /* ---------- الخطة ---------- */

  async plan(semesterId: string) {
    const rows = await this.prisma.semesterInstallment.findMany({ where: { semesterId }, orderBy: { number: 'asc' } });
    return withRegistrationRule(rows.map((r) => ({ number: r.number, minAmount: num(r.minAmount), dueDate: iso(r.dueDate), requiredForRegistration: r.requiredForRegistration })));
  }

  semesters() {
    return this.prisma.semester.findMany({ select: { id: true, nameAr: true, academicYear: { select: { nameAr: true, studyPlan: { select: { nameAr: true, program: { select: { id: true, nameAr: true, college: { select: { nameAr: true } }, department: { select: { nameAr: true, college: { select: { nameAr: true } } } } } } } } } } }, orderBy: [{ academicYear: { studyPlan: { nameAr: 'asc' } } }, { semesterNumber: 'asc' }] }).then(async (list) => {
      const planned = new Set((await this.prisma.semesterInstallment.findMany({ select: { semesterId: true }, distinct: ['semesterId'] })).map((x) => x.semesterId));
      return list.map((s) => ({ id: s.id, nameAr: s.nameAr, yearName: s.academicYear.nameAr, planName: s.academicYear.studyPlan?.nameAr ?? null, programId: s.academicYear.studyPlan?.program.id ?? null, programName: s.academicYear.studyPlan?.program.nameAr ?? null, collegeName: s.academicYear.studyPlan?.program.college?.nameAr ?? s.academicYear.studyPlan?.program.department?.college.nameAr ?? null, departmentName: s.academicYear.studyPlan?.program.department?.nameAr ?? null, hasPlan: planned.has(s.id) }));
    });
  }

  // يحفظ نفس خطة الدفعات لعدة فصول دفعة واحدة. حذف دفعة عليها سداد مرفوض.
  async savePlan(userId: string, semesterIds: string[], installments: InstallmentDef[]) {
    if (!Array.isArray(semesterIds) || !semesterIds.length) throw new BadRequestException(tr('finance:chooseAtLeastOneSemester'));
    const err = validatePlan(installments);
    if (err) throw new BadRequestException(err);
    const found = await this.prisma.semester.count({ where: { id: { in: semesterIds } } });
    if (found !== new Set(semesterIds).size) throw new NotFoundException(tr('finance:aSemesterDoesNotExist'));
    await this.assertBeforeRegistrationEnds([...new Set(semesterIds)], installments);
    const keep = installments.map((i) => i.number);
    const blocked = await this.prisma.studentPayment.findMany({ where: { semesterId: { in: semesterIds }, status: 'ACTIVE', installmentNo: { notIn: keep } }, select: { semesterId: true }, take: 1 });
    if (blocked.length) throw new ConflictException(tr('finance:anInstallmentWithPaymentsCannotBeDeleted'));
    await this.prisma.$transaction(async (tx) => {
      for (const semesterId of new Set(semesterIds)) {
        await tx.semesterInstallment.deleteMany({ where: { semesterId, number: { notIn: keep } } });
        for (const i of withRegistrationRule(installments)) {
          // الحد الأعلى يُحسب لكل طالب من رسومه، فلا يُحفظ في الخطة.
          const data = { minAmount: Number(i.minAmount) || 0, maxAmount: 0, dueDate: new Date(`${i.dueDate}T00:00:00.000Z`), requiredForRegistration: Boolean(i.requiredForRegistration) };
          await tx.semesterInstallment.upsert({ where: { semesterId_number: { semesterId, number: i.number } }, update: data, create: { semesterId, number: i.number, ...data } });
        }
      }
    });
    await this.audit(userId, 'FINANCE_PLAN_SAVED', semesterIds[0], { semesterIds, installments });
    return { semesters: new Set(semesterIds).size };
  }

  // موعد الدفعة الأولى لا يتجاوز نهاية التسجيل المفتوح أو القادم للفصل، وإلا فات التسجيل من دفع في موعده.
  private async assertBeforeRegistrationEnds(semesterIds: string[], installments: InstallmentDef[]) {
    const first = installments.find((i) => i.number === firstInstallment(installments));
    if (!first) return;
    const periods = await this.prisma.registrationPeriod.findMany({ where: { semesterId: { in: semesterIds }, endDateTime: { gte: new Date() } }, select: { semesterId: true, endDateTime: true } });
    const last = new Map<string, string>();
    for (const period of periods) if ((last.get(period.semesterId) ?? '') < iso(period.endDateTime)) last.set(period.semesterId, iso(period.endDateTime));
    const ends = [...last.values()].sort()[0];
    if (ends && first.dueDate > ends) throw new BadRequestException(tr('finance:dueDateAfterRegistrationEnds', { number: first.number, date: ends }));
  }

  /* ---------- حالة الطالب ---------- */

  // حالة دفعات طالب في فصل، وهل يُسمح له بتثبيت التسجيل. فصل بلا خطة دفعات = لا شرط مالي.
  async clearance(studentId: string, semesterId: string) {
    const [plan, payments, excepted, money] = await Promise.all([
      this.plan(semesterId),
      this.prisma.studentPayment.findMany({ where: { studentId, semesterId, status: 'ACTIVE' }, orderBy: { paidAt: 'asc' } }),
      exceptedStudents(this.prisma, [studentId], semesterId),
      semesterMoney(this.prisma, [studentId], semesterId),
    ]);
    const paidNumbers = new Set(payments.map((x) => x.installmentNo));
    const first = excepted.size ? firstInstallment(plan) : null;
    const today = iso(new Date());
    const installments = plan.map((p) => {
      const paid = payments.find((x) => x.installmentNo === p.number);
      const limits = installmentLimits(plan, p.number, paidNumbers, money.get(studentId)!);
      const settled = !paid && limits.settled;
      return { ...p, limits, paid: Boolean(paid), settled, excepted: !paid && !settled && p.number === first, paidAmount: paid ? num(paid.amount) : null, paidAt: paid ? paid.paidAt.toISOString() : null, late: paid?.late ?? false, paymentId: paid?.id ?? null, receiptNo: paid?.receiptNo ?? null, state: installmentState(Boolean(paid) || settled, p.dueDate, today) };
    });
    const cleared = registrationCleared(installments.map((i) => ({ ...i, paid: i.paid || i.settled || i.excepted })));
    const missing = installments.filter((i) => i.requiredForRegistration && !i.paid && !i.settled && !i.excepted);
    return { hasPlan: plan.length > 0, installments, registrationCleared: cleared, message: cleared ? null : tr('finance:installmentV0WhichIsRequiredToConfirm', { v0: missing.map((m) => m.number).join(tr('common:and')) }) };
  }

  async isCleared(studentId: string, semesterId: string): Promise<{ ok: boolean; message: string | null }> {
    const c = await this.clearance(studentId, semesterId);
    return { ok: c.registrationCleared, message: c.message };
  }

  async mine(userId: string) {
    const student = await this.prisma.student.findFirst({ where: { userId }, select: { id: true, semesterId: true } });
    if (!student) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    if (!student.semesterId) return { semester: null, hasPlan: false, installments: [], registrationCleared: true, message: null };
    const sem = await this.prisma.semester.findUnique({ where: { id: student.semesterId }, select: { nameAr: true } });
    return { semester: sem?.nameAr ?? null, ...(await this.clearance(student.id, student.semesterId)) };
  }

  /* ---------- التسجيل والإلغاء ---------- */

  async record(actor: Actor, body: RecordBody) {
    const semesterId = body.semesterId;
    const installmentNo = Number(body.installmentNo ?? 0);
    if (!semesterId || !Number.isInteger(installmentNo) || installmentNo < 0) throw new BadRequestException(tr('finance:theSemesterAndTheInstallmentNumberAre'));
    const method = body.method ?? 'CASH';
    if (!METHODS.includes(method)) throw new BadRequestException(tr('finance:unknownPaymentMethod'));
    if (body.cashboxId) {
      const box = await this.prisma.financeCashbox.findUnique({ where: { id: body.cashboxId } });
      if (!box || !box.isActive) throw new BadRequestException(tr('finance:theCashBoxDoesNotExistOr'));
    }
    const student = body.studentId
      ? await this.prisma.student.findUnique({ where: { id: body.studentId }, select: { id: true, universityId: true } })
      : body.universityId ? await this.prisma.student.findUnique({ where: { universityId: body.universityId.trim() }, select: { id: true, universityId: true } }) : null;
    if (!student) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException(tr('finance:theAmountIsRequired'));
    const paidAt = body.paidAt ? new Date(body.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) throw new BadRequestException(tr('finance:thePaymentDateIsNotValid'));
    let late = false;
    // دفعة على الحساب (0) لا تخضع لحدود دفعات الخطة. أما دفعات الخطة فلها حدود تُحسب لهذا الطالب وموعد.
    if (installmentNo > 0) {
      const inst = await this.prisma.semesterInstallment.findUnique({ where: { semesterId_number: { semesterId, number: installmentNo } } });
      if (!inst) throw new BadRequestException(tr('finance:thisInstallmentIsNotDefinedForThis'));
      late = iso(paidAt) > iso(inst.dueDate);
      if (late) {
        const may = body.allowLate ? await this.access.has(actor, ['finance.late_payment.approve']) : false;
        if (!may) throw new ConflictException(tr('finance:theDeadlineForThisInstallmentHasPassed', { dueDate: iso(inst.dueDate) }));
      }
      const dup = await this.prisma.studentPayment.findFirst({ where: { studentId: student.id, semesterId, installmentNo, status: 'ACTIVE' } });
      if (dup) throw new ConflictException(tr('finance:thisInstallmentHasAlreadyBeenRecordedAs'));
      await this.assertAmount(student.id, semesterId, installmentNo, amount);
    }
    const row = await this.prisma.studentPayment.create({ data: { studentId: student.id, semesterId, installmentNo, amount, paidAt, receiptNo: body.receiptNo?.trim() || await this.nextReceiptNo(paidAt), note: body.note?.trim() || null, late, method, channel: 'DIRECT', cashboxId: body.cashboxId || null, recordedById: actor.id } });
    await this.audit(actor.id, 'FINANCE_PAYMENT_RECORDED', row.id, { studentId: student.id, semesterId, installmentNo, amount, late, method });
    // الدفعة الأولى تُفعّل الطالب فوراً. تعذّر التفعيل لا يُلغي الدفعة، بل يعود سببه لموظف المالية.
    const activation: Activation = installmentNo > 0 ? await this.activation.activate(student.id, actor.id) : { activated: false, reason: null };
    return { id: row.id, late, ...activation };
  }

  private async assertAmount(studentId: string, semesterId: string, number: number, amount: number) {
    const { limits } = (await this.clearance(studentId, semesterId)).installments.find((i) => i.number === number)!;
    if (limits.settled) throw new ConflictException(tr('finance:nothingLeftToPay'));
    if (limits.blocked) throw new BadRequestException(tr(limits.blocked === 'EARLIER_FIRST' ? 'finance:recordTheEarlierInstallmentFirst' : 'finance:semesterFeesNotKnownYet'));
    if (amountInRange(amount, limits.min, limits.max)) return;
    if (limits.max === null) throw new BadRequestException(tr('finance:theInstallmentAmountMustBeAtLeast', { minAmount: limits.min }));
    throw new BadRequestException(limits.min === limits.max ? tr('finance:theInstallmentIsTheRemainingAmount', { amount: limits.max }) : tr('finance:theInstallmentAmountMustBeBetweenMinamount', { minAmount: limits.min, maxAmount: limits.max }));
  }

  // رقم وصل تلقائي متسلسل لكل سنة: YYYY-000001
  private async nextReceiptNo(at: Date) {
    const prefix = `${at.getUTCFullYear()}-`;
    const last = await this.prisma.studentPayment.findFirst({ where: { receiptNo: { startsWith: prefix } }, orderBy: { receiptNo: 'desc' }, select: { receiptNo: true } });
    const n = last?.receiptNo ? Number(last.receiptNo.slice(prefix.length)) : 0;
    return `${prefix}${String((Number.isFinite(n) ? n : 0) + 1).padStart(6, '0')}`;
  }

  // بيانات الوصل للطباعة.
  async receipt(id: string) {
    const p0 = await this.prisma.studentPayment.findUnique({ where: { id } });
    if (!p0) throw new NotFoundException(tr('finance:thePaymentDoesNotExist'));
    const student = await this.prisma.student.findUniqueOrThrow({ where: { id: p0.studentId }, select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } });
    const p = { ...p0, student };
    const [sem, by] = await Promise.all([
      this.prisma.semester.findUnique({ where: { id: p.semesterId }, select: { nameAr: true, academicYear: { select: { nameAr: true, studyPlan: { select: { nameAr: true, program: { select: { nameAr: true } } } } } } } }),
      p.recordedById ? this.prisma.user.findUnique({ where: { id: p.recordedById }, select: { displayName: true, email: true } }) : null,
    ]);
    return { id: p.id, receiptNo: p.receiptNo, status: p.status, studentName: studentName(p.student), universityId: p.student.universityId, program: sem?.academicYear.studyPlan.program.nameAr ?? '', semester: sem ? `${sem.academicYear.nameAr} — ${sem.nameAr}` : '', installmentNo: p.installmentNo, amount: num(p.amount), method: p.method, paidAt: p.paidAt.toISOString(), late: p.late, note: p.note, recordedBy: by?.displayName || by?.email || '' };
  }

  async voidPayment(userId: string, id: string, reason?: string) {
    const text = (reason ?? '').trim();
    if (text.length < 3) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    const row = await this.prisma.studentPayment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('finance:thePaymentDoesNotExist'));
    if (row.status === 'VOIDED') throw new ConflictException(tr('finance:thePaymentHasAlreadyBeenCancelled'));
    await this.prisma.studentPayment.update({ where: { id }, data: { status: 'VOIDED', voidedById: userId, voidReason: text } });
    await this.audit(userId, 'FINANCE_PAYMENT_VOIDED', id, { reason: text, studentId: row.studentId, semesterId: row.semesterId, installmentNo: row.installmentNo });
    return { ok: true };
  }

  /* ---------- القوائم ---------- */

  // طلاب الفصل مع حالة كل دفعة. status: paid = سدّد الدفعة المحددة، unpaid = لم يسدّدها.
  async list(q: { semesterId?: string; installmentNo?: number; status?: string; search?: string; page?: number }) {
    if (!q.semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    const plan = await this.plan(q.semesterId);
    const search = q.search?.trim();
    const where = {
      semesterId: q.semesterId,
      ...(search ? { OR: [{ universityId: { contains: search, mode: 'insensitive' as const } }, { fullName: { contains: search, mode: 'insensitive' as const } }, { firstName: { contains: search, mode: 'insensitive' as const } }, { familyName: { contains: search, mode: 'insensitive' as const } }] } : {}),
    };
    const students = await this.prisma.student.findMany({ where, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, status: true }, orderBy: { universityId: 'asc' }, take: 2000 });
    const payments = await this.prisma.studentPayment.findMany({ where: { semesterId: q.semesterId, status: 'ACTIVE', studentId: { in: students.map((s) => s.id) } } });
    const [excepted, money] = await Promise.all([exceptedStudents(this.prisma, students.map((s) => s.id), q.semesterId), semesterMoney(this.prisma, students.map((s) => s.id), q.semesterId)]);
    const first = firstInstallment(plan);
    const byStudent = new Map<string, typeof payments>();
    for (const p of payments) byStudent.set(p.studentId, [...(byStudent.get(p.studentId) ?? []), p]);
    let rows = students.map((s) => {
      const mine = byStudent.get(s.id) ?? [];
      const paidNumbers = new Set(mine.map((x) => x.installmentNo));
      const cells = plan.map((p) => { const hit = mine.find((x) => x.installmentNo === p.number); const limits = installmentLimits(plan, p.number, paidNumbers, money.get(s.id)!); const settled = !hit && limits.settled; return { number: p.number, limits, paid: Boolean(hit), settled, excepted: !hit && !settled && p.number === first && excepted.has(s.id), amount: hit ? num(hit.amount) : null, late: hit?.late ?? false, paymentId: hit?.id ?? null }; });
      return { id: s.id, universityId: s.universityId, name: studentName(s), status: s.status, installments: cells, cleared: registrationCleared(plan.map((p, i) => ({ requiredForRegistration: p.requiredForRegistration, paid: cells[i].paid || cells[i].settled || cells[i].excepted }))) };
    });
    const done = (row: (typeof rows)[number], number: number | undefined) => row.installments.some((c) => c.number === number && (c.paid || c.settled));
    const summary = plan.map((p) => ({ number: p.number, paid: rows.filter((r) => done(r, p.number)).length, total: students.length }));
    if (q.installmentNo && (q.status === 'paid' || q.status === 'unpaid')) rows = rows.filter((r) => done(r, q.installmentNo) === (q.status === 'paid'));
    const page = Math.max(0, q.page ?? 0);
    return { plan, total: rows.length, rows: rows.slice(page * 50, page * 50 + 50), summary };
  }

  async findStudents(search: string) {
    const t = search.trim();
    if (t.length < 2) return [];
    const list = await this.prisma.student.findMany({ where: { OR: [{ universityId: { contains: t, mode: 'insensitive' } }, { fullName: { contains: t, mode: 'insensitive' } }, { firstName: { contains: t, mode: 'insensitive' } }, { familyName: { contains: t, mode: 'insensitive' } }] }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, semesterId: true }, take: 15, orderBy: { universityId: 'asc' } });
    return list.map((s) => ({ id: s.id, universityId: s.universityId, name: studentName(s), semesterId: s.semesterId }));
  }
}
