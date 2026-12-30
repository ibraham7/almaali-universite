import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { FinanceService } from './finance.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { AGE_BUCKETS, adjustmentAmount, balanceOf, receivableAge, resolvePrice, round2, type PriceRow, type PriceScopeType } from './finance-account-calc.js';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const num = (v: unknown) => Number(v);
const nameOf = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
const SCOPES: PriceScopeType[] = ['UNIVERSITY', 'COLLEGE', 'DEPARTMENT', 'PROGRAM'];
export const PAY_METHODS: Record<string, string> = { CASH: 'نقداً', BANK_TRANSFER: 'حوالة مصرفية', CHEQUE: 'شيك', CARD: 'بطاقة', ONLINE: 'إلكتروني' };

@Injectable()
export class FinanceAccountService {
  constructor(private readonly prisma: PrismaService, private readonly finance: FinanceService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'Finance', entityId, userId, details: JSON.stringify(details) } });
  }

  /* ---------- أسعار الساعات ---------- */

  async priceOptions() {
    const [colleges, departments, programs] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.department.findMany({ select: { id: true, nameAr: true, collegeId: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.program.findMany({ select: { id: true, nameAr: true, departmentId: true, collegeId: true }, orderBy: { nameAr: 'asc' } }),
    ]);
    return { colleges, departments, programs };
  }

  private async scopeName(scopeType: string, scopeId: string | null) {
    if (scopeType === 'UNIVERSITY' || !scopeId) return 'كل الجامعة';
    if (scopeType === 'COLLEGE') return (await this.prisma.college.findUnique({ where: { id: scopeId }, select: { nameAr: true } }))?.nameAr ?? '—';
    if (scopeType === 'DEPARTMENT') return (await this.prisma.department.findUnique({ where: { id: scopeId }, select: { nameAr: true } }))?.nameAr ?? '—';
    return (await this.prisma.program.findUnique({ where: { id: scopeId }, select: { nameAr: true } }))?.nameAr ?? '—';
  }

  async prices() {
    const rows = await this.prisma.creditHourPrice.findMany({ orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }] });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => [r.createdById, r.cancelledById]).filter((x): x is string => Boolean(x)) } }, select: { id: true, displayName: true, email: true } });
    const who = new Map(users.map((u) => [u.id, u.displayName || u.email]));
    const today = iso(new Date());
    // السعر الساري حالياً لكل (نطاق، مستوى) هو الأحدث غير الملغى الذي بدأ سريانه.
    const current = new Set<string>();
    const seen = new Set<string>();
    for (const r of rows) {
      const k = `${r.scopeType}|${r.scopeId}|${r.levelNumber}`;
      if (r.cancelled || iso(r.effectiveFrom) > today || seen.has(k)) continue;
      seen.add(k); current.add(r.id);
    }
    return Promise.all(rows.map(async (r) => ({
      id: r.id, scopeType: r.scopeType, scopeId: r.scopeId, scopeName: await this.scopeName(r.scopeType, r.scopeId), levelNumber: r.levelNumber, pricePerHour: num(r.pricePerHour),
      effectiveFrom: iso(r.effectiveFrom), note: r.note, cancelled: r.cancelled, cancelReason: r.cancelReason, createdBy: r.createdById ? who.get(r.createdById) ?? '' : '', createdAt: r.createdAt.toISOString(),
      cancelledBy: r.cancelledById ? who.get(r.cancelledById) ?? '' : '', isCurrent: current.has(r.id), isFuture: iso(r.effectiveFrom) > today,
    })));
  }

  async createPrice(userId: string, b: { scopeType?: string; scopeId?: string | null; levelNumber?: number | null; pricePerHour?: number; effectiveFrom?: string; note?: string }) {
    const scopeType = b.scopeType as PriceScopeType;
    if (!SCOPES.includes(scopeType)) throw new BadRequestException(tr('finance:unknownPriceScope'));
    if (scopeType !== 'UNIVERSITY' && !b.scopeId) throw new BadRequestException(tr('finance:chooseTheCollegeDepartmentProgram'));
    const price = Number(b.pricePerHour);
    if (!Number.isFinite(price) || price <= 0) throw new BadRequestException(tr('finance:thePricePerHourMustBeGreater'));
    if (!b.effectiveFrom || !/^\d{4}-\d{2}-\d{2}$/.test(b.effectiveFrom)) throw new BadRequestException(tr('finance:theStartDateOfApplicationIsRequired'));
    const level = b.levelNumber ? Number(b.levelNumber) : null;
    if (level != null && (!Number.isInteger(level) || level < 1 || level > 12)) throw new BadRequestException(tr('finance:theAcademicLevelIsNotValid'));
    const scopeId = scopeType === 'UNIVERSITY' ? null : b.scopeId!;
    const dup = await this.prisma.creditHourPrice.findFirst({ where: { scopeType, scopeId, levelNumber: level, effectiveFrom: new Date(`${b.effectiveFrom}T00:00:00.000Z`), cancelled: false } });
    if (dup) throw new ConflictException(tr('finance:thereIsAPriceForTheSame'));
    const row = await this.prisma.creditHourPrice.create({ data: { scopeType, scopeId, levelNumber: level, pricePerHour: price, effectiveFrom: new Date(`${b.effectiveFrom}T00:00:00.000Z`), note: b.note?.trim() || null, createdById: userId } });
    await this.audit(userId, 'FINANCE_PRICE_CREATED', row.id, { scopeType, scopeId, level, price, effectiveFrom: b.effectiveFrom });
    return { id: row.id };
  }

  async cancelPrice(userId: string, id: string, reason?: string) {
    const text = (reason ?? '').trim();
    if (text.length < 3) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    const row = await this.prisma.creditHourPrice.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('finance:thePriceDoesNotExist'));
    if (row.cancelled) throw new ConflictException(tr('finance:thePriceHasAlreadyBeenCancelled'));
    await this.prisma.creditHourPrice.update({ where: { id }, data: { cancelled: true, cancelReason: text, cancelledById: userId } });
    await this.audit(userId, 'FINANCE_PRICE_CANCELLED', id, { reason: text });
    return { ok: true };
  }

  private async priceRows(): Promise<PriceRow[]> {
    const rows = await this.prisma.creditHourPrice.findMany();
    return rows.map((r) => ({ id: r.id, scopeType: r.scopeType, scopeId: r.scopeId, levelNumber: r.levelNumber, pricePerHour: num(r.pricePerHour), effectiveFrom: iso(r.effectiveFrom), cancelled: r.cancelled }));
  }

  private async targetOf(studentId: string, semesterId: string) {
    const [student, sem] = await Promise.all([
      this.prisma.student.findUnique({ where: { id: studentId }, select: { collegeId: true, departmentId: true, programId: true } }),
      this.prisma.semester.findUnique({ where: { id: semesterId }, select: { academicYear: { select: { levelNumber: true, studyPlan: { select: { programId: true, program: { select: { departmentId: true, collegeId: true, department: { select: { collegeId: true } } } } } } } } } }),
    ]);
    if (!student) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    if (!sem) throw new NotFoundException(tr('common:theSemesterDoesNotExist'));
    const prog = sem.academicYear.studyPlan.program;
    return { collegeId: student.collegeId ?? prog.collegeId ?? prog.department?.collegeId ?? null, departmentId: student.departmentId ?? prog.departmentId, programId: student.programId ?? sem.academicYear.studyPlan.programId, levelNumber: sem.academicYear.levelNumber };
  }

  /* ---------- الاستحقاقات ---------- */

  // يحتسب رسوم الساعات المسجّلة للطالب في الفصل بالسعر الساري اليوم. يستبدل الاحتساب السابق (يُلغى ويبقى بالسجل).
  async generateTuition(userId: string, studentId: string, semesterId: string, priceRows?: PriceRow[]) {
    const enr = await this.prisma.studentEnrollment.findUnique({ where: { studentId_semesterId: { studentId, semesterId } }, select: { id: true, status: true, items: { where: { status: 'ACTIVE' }, select: { course: { select: { credits: true } } } } } });
    if (!enr) throw new BadRequestException(tr('finance:theStudentHasNoRegistrationInThis'));
    if (!['APPROVED', 'CONFIRMED'].includes(enr.status)) throw new BadRequestException(tr('finance:theStudentsRegistrationHasNotBeenApproved'));
    const credits = enr.items.reduce((a, i) => a + i.course.credits, 0);
    if (!credits) throw new BadRequestException(tr('finance:theStudentHasNoRegisteredHoursIn'));
    const price = resolvePrice(priceRows ?? (await this.priceRows()), await this.targetOf(studentId, semesterId), iso(new Date()));
    if (!price) throw new BadRequestException(tr('finance:thereIsNoHourPriceInEffect'));
    const amount = round2(credits * price.pricePerHour);
    const old = await this.prisma.studentCharge.findFirst({ where: { studentId, semesterId, kind: 'TUITION', status: 'ACTIVE' } });
    if (old && num(old.amount) === amount && old.credits === credits) return { id: old.id, amount, credits, unchanged: true };
    const row = await this.prisma.$transaction(async (tx) => {
      if (old) await tx.studentCharge.update({ where: { id: old.id }, data: { status: 'VOIDED', voidReason: 'أُعيد احتسابها' } });
      return tx.studentCharge.create({ data: { studentId, semesterId, kind: 'TUITION', description: `رسوم ${credits} ساعة معتمدة × ${price.pricePerHour}`, credits, unitPrice: price.pricePerHour, amount, priceId: price.id, createdById: userId } });
    });
    await this.audit(userId, 'FINANCE_TUITION_GENERATED', row.id, { studentId, semesterId, credits, unit: price.pricePerHour, amount });
    return { id: row.id, amount, credits, unchanged: false };
  }

  async generateTuitionBulk(userId: string, semesterId: string) {
    const list = await this.prisma.studentEnrollment.findMany({ where: { semesterId, status: { in: ['APPROVED', 'CONFIRMED'] } }, select: { studentId: true } });
    const rows = await this.priceRows();
    let done = 0; const failed: Array<{ studentId: string; error: string }> = [];
    for (const e of list) {
      try { const r = await this.generateTuition(userId, e.studentId, semesterId, rows); if (!r.unchanged) done++; } catch (err) { failed.push({ studentId: e.studentId, error: err instanceof Error ? err.message : tr('finance:error') }); }
    }
    const names = failed.length ? await this.prisma.student.findMany({ where: { id: { in: failed.map((f) => f.studentId) } }, select: { id: true, universityId: true } }) : [];
    return { total: list.length, generated: done, failed: failed.map((f) => ({ universityId: names.find((n) => n.id === f.studentId)?.universityId ?? '', error: f.error })).slice(0, 50), failedCount: failed.length };
  }

  async addCharge(userId: string, b: { studentId?: string; semesterId?: string; kind?: string; description?: string; amount?: number }) {
    if (!b.studentId || !b.semesterId) throw new BadRequestException(tr('finance:theStudentAndTheSemesterAreRequired'));
    const kind = b.kind === 'OTHER' ? 'OTHER' : 'FEE';
    const amount = Number(b.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException(tr('finance:theAmountMustBeGreaterThanZero'));
    if (!b.description?.trim()) throw new BadRequestException(tr('finance:aFeeDescriptionIsRequired'));
    const row = await this.prisma.studentCharge.create({ data: { studentId: b.studentId, semesterId: b.semesterId, kind, description: b.description.trim(), amount: round2(amount), createdById: userId } });
    await this.audit(userId, 'FINANCE_CHARGE_ADDED', row.id, { studentId: b.studentId, semesterId: b.semesterId, amount });
    return { id: row.id };
  }

  async voidCharge(userId: string, id: string, reason?: string) {
    const text = (reason ?? '').trim();
    if (text.length < 3) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    const row = await this.prisma.studentCharge.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('finance:theChargeDoesNotExist'));
    if (row.status === 'VOIDED') throw new ConflictException(tr('finance:theChargeHasAlreadyBeenCancelled'));
    await this.prisma.studentCharge.update({ where: { id }, data: { status: 'VOIDED', voidReason: text } });
    await this.audit(userId, 'FINANCE_CHARGE_VOIDED', id, { reason: text });
    return { ok: true };
  }

  /* ---------- الحساب المالي وكشف الحساب ---------- */

  async account(studentId: string) {
    const student = await this.prisma.student.findUnique({ where: { id: studentId }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, status: true, collegeId: true, programId: true } });
    if (!student) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    const [charges, adjustments, payments] = await Promise.all([
      this.prisma.studentCharge.findMany({ where: { studentId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.financialAdjustment.findMany({ where: { studentId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.studentPayment.findMany({ where: { studentId }, orderBy: { paidAt: 'asc' } }),
    ]);
    const semIds = [...new Set([...charges, ...adjustments, ...payments].map((x) => x.semesterId))];
    const sems = await this.prisma.semester.findMany({ where: { id: { in: semIds } }, select: { id: true, nameAr: true, academicYear: { select: { nameAr: true, levelNumber: true } } } });
    const semName = new Map(sems.map((s) => [s.id, `${s.academicYear.nameAr} — ${s.nameAr}`]));
    const semesters = [];
    for (const id of semIds) {
      const c = charges.filter((x) => x.semesterId === id && x.status === 'ACTIVE');
      const a = adjustments.filter((x) => x.semesterId === id && x.status === 'APPLIED');
      const p = payments.filter((x) => x.semesterId === id && x.status === 'ACTIVE');
      const clearance = await this.finance.clearance(studentId, id);
      semesters.push({
        semesterId: id, semester: semName.get(id) ?? '—', ...balanceOf({ charges: c.map((x) => num(x.amount)), adjustments: a.map((x) => num(x.amount)), payments: p.map((x) => num(x.amount)) }),
        installments: clearance.installments, registrationCleared: clearance.registrationCleared,
        charges: charges.filter((x) => x.semesterId === id).map((x) => ({ id: x.id, kind: x.kind, description: x.description, credits: x.credits, unitPrice: x.unitPrice == null ? null : num(x.unitPrice), amount: num(x.amount), status: x.status, voidReason: x.voidReason, createdAt: x.createdAt.toISOString() })),
        adjustments: adjustments.filter((x) => x.semesterId === id).map((x) => ({ id: x.id, type: x.type, amount: num(x.amount), percent: x.percent == null ? null : num(x.percent), reason: x.reason, approvedByBody: x.approvedByBody, approvalRef: x.approvalRef, approvedAt: iso(x.approvedAt), status: x.status, decisionNote: x.decisionNote })),
        payments: payments.filter((x) => x.semesterId === id).map((x) => ({ id: x.id, installmentNo: x.installmentNo, amount: num(x.amount), paidAt: x.paidAt.toISOString(), method: PAY_METHODS[x.method] ?? x.method, receiptNo: x.receiptNo, late: x.late, status: x.status, voidReason: x.voidReason })),
      });
    }
    const totals = semesters.reduce((t, s) => ({ due: round2(t.due + s.due), adjusted: round2(t.adjusted + s.adjusted), paid: round2(t.paid + s.paid), balance: round2(t.balance + s.balance) }), { due: 0, adjusted: 0, paid: 0, balance: 0 });
    return { student: { id: student.id, universityId: student.universityId, name: nameOf(student), status: student.status }, totals, semesters, generatedAt: new Date().toISOString() };
  }

  async mineAccount(userId: string) {
    const st = await this.prisma.student.findFirst({ where: { userId }, select: { id: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    return this.account(st.id);
  }

  /* ---------- الإعفاءات والتخفيضات والتسويات ---------- */

  private async availableFor(studentId: string, semesterId: string, excludeAdjustmentId?: string): Promise<{ balance: number; due: number }> {
    const [c, a, p] = await Promise.all([
      this.prisma.studentCharge.findMany({ where: { studentId, semesterId, status: 'ACTIVE' }, select: { amount: true } }),
      this.prisma.financialAdjustment.findMany({ where: { studentId, semesterId, status: 'APPLIED', ...(excludeAdjustmentId ? { id: { not: excludeAdjustmentId } } : {}) }, select: { amount: true } }),
      this.prisma.studentPayment.findMany({ where: { studentId, semesterId, status: 'ACTIVE' }, select: { amount: true } }),
    ]);
    const b = balanceOf({ charges: c.map((x) => num(x.amount)), adjustments: a.map((x) => num(x.amount)), payments: p.map((x) => num(x.amount)) });
    return { balance: b.balance, due: b.due };
  }

  // المالي يسجّل الطلب بعد صدور الموافقة الرسمية (الجهة والمرجع والتاريخ)، ويبقى «بانتظار الاعتماد» حتى يعتمده صاحب الصلاحية.
  async requestAdjustment(userId: string, b: { studentId?: string; semesterId?: string; type?: string; amount?: number; percent?: number; reason?: string; approvedByBody?: string; approvalRef?: string; approvedAt?: string }) {
    if (!b.studentId || !b.semesterId) throw new BadRequestException(tr('finance:theStudentAndTheSemesterAreRequired'));
    if (!['EXEMPTION_FULL', 'EXEMPTION_PARTIAL', 'DISCOUNT', 'SETTLEMENT'].includes(b.type ?? '')) throw new BadRequestException(tr('finance:unknownActionType'));
    if (!b.reason?.trim()) throw new BadRequestException(tr('finance:aReasonForTheExemptionDiscountIs'));
    if (!b.approvedByBody?.trim()) throw new BadRequestException(tr('finance:theApprovingPartyIsRequired'));
    if (!b.approvedAt || !/^\d{4}-\d{2}-\d{2}$/.test(b.approvedAt)) throw new BadRequestException(tr('finance:theOfficialApprovalDateIsRequired'));
    const available = await this.availableFor(b.studentId, b.semesterId);
    const calc = adjustmentAmount(b.type!, available.balance, b.amount, b.percent, available.due);
    if (!calc.ok) throw new BadRequestException(calc.error);
    const row = await this.prisma.financialAdjustment.create({ data: { studentId: b.studentId, semesterId: b.semesterId, type: b.type as 'DISCOUNT', amount: calc.amount, percent: b.percent && b.percent > 0 ? b.percent : null, reason: b.reason.trim(), approvedByBody: b.approvedByBody.trim(), approvalRef: b.approvalRef?.trim() || null, approvedAt: new Date(`${b.approvedAt}T00:00:00.000Z`), requestedById: userId } });
    await this.audit(userId, 'FINANCE_ADJUSTMENT_REQUESTED', row.id, { studentId: b.studentId, semesterId: b.semesterId, type: b.type, amount: calc.amount });
    return { id: row.id, amount: calc.amount };
  }

  // الاعتماد أو الرفض: لا يجوز لمن سجّل الطلب أن يعتمده (فصل المهام).
  async decideAdjustment(userId: string, id: string, approve: boolean, note?: string) {
    const row = await this.prisma.financialAdjustment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (row.status !== 'PENDING') throw new ConflictException(tr('finance:theRequestIsNotWaitingForApproval'));
    if (row.requestedById === userId) throw new ForbiddenException(tr('finance:thePersonWhoRecordedTheRequestMay'));
    if (!approve) {
      await this.prisma.financialAdjustment.update({ where: { id }, data: { status: 'REJECTED', appliedById: userId, appliedAt: new Date(), decisionNote: note?.trim() || null } });
      await this.audit(userId, 'FINANCE_ADJUSTMENT_REJECTED', id, { note });
      return { ok: true, status: 'REJECTED' };
    }
    const available = await this.availableFor(row.studentId, row.semesterId, id);
    const calc = adjustmentAmount(row.type, available.balance, num(row.amount), row.percent == null ? null : num(row.percent), available.due);
    if (!calc.ok) throw new BadRequestException(calc.error);
    await this.prisma.financialAdjustment.update({ where: { id }, data: { status: 'APPLIED', amount: calc.amount, appliedById: userId, appliedAt: new Date(), decisionNote: note?.trim() || null } });
    await this.audit(userId, 'FINANCE_ADJUSTMENT_APPLIED', id, { amount: calc.amount, type: row.type, studentId: row.studentId });
    return { ok: true, status: 'APPLIED', amount: calc.amount };
  }

  async voidAdjustment(userId: string, id: string, reason?: string) {
    const text = (reason ?? '').trim();
    if (text.length < 3) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    const row = await this.prisma.financialAdjustment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('common:itDoesNotExist'));
    if (row.status !== 'APPLIED' && row.status !== 'PENDING') throw new ConflictException(tr('finance:itCannotBeCancelledInItsCurrent'));
    await this.prisma.financialAdjustment.update({ where: { id }, data: { status: 'VOIDED', decisionNote: text } });
    await this.audit(userId, 'FINANCE_ADJUSTMENT_VOIDED', id, { reason: text });
    return { ok: true };
  }

  async adjustments(status?: string) {
    const rows = await this.prisma.financialAdjustment.findMany({ where: status ? { status: status as 'PENDING' } : {}, orderBy: { createdAt: 'desc' }, take: 300 });
    const [students, sems, users] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: rows.map((r) => r.studentId) } }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } }),
      this.prisma.semester.findMany({ where: { id: { in: rows.map((r) => r.semesterId) } }, select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } } }),
      this.prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => [r.requestedById, r.appliedById]).filter((x): x is string => Boolean(x)) } }, select: { id: true, displayName: true, email: true } }),
    ]);
    return rows.map((r) => {
      const s = students.find((x) => x.id === r.studentId); const sem = sems.find((x) => x.id === r.semesterId);
      const u = (id: string | null) => { const x = users.find((y) => y.id === id); return x ? x.displayName || x.email : ''; };
      return { id: r.id, studentId: r.studentId, universityId: s?.universityId ?? '', studentName: s ? nameOf(s) : '', semester: sem ? `${sem.academicYear.nameAr} — ${sem.nameAr}` : '', type: r.type, amount: num(r.amount), percent: r.percent == null ? null : num(r.percent), reason: r.reason, approvedByBody: r.approvedByBody, approvalRef: r.approvalRef, approvedAt: iso(r.approvedAt), status: r.status, requestedBy: u(r.requestedById), decidedBy: u(r.appliedById), decisionNote: r.decisionNote, createdAt: r.createdAt.toISOString() };
    });
  }

  /* ---------- الصناديق ---------- */

  cashboxes() { return this.prisma.financeCashbox.findMany({ orderBy: { name: 'asc' } }); }

  async createCashbox(userId: string, name?: string) {
    const n = (name ?? '').trim();
    if (!n) throw new BadRequestException(tr('finance:theCashBoxNameIsRequired'));
    if (await this.prisma.financeCashbox.findUnique({ where: { name: n } })) throw new ConflictException(tr('finance:thereIsACashBoxWithThis'));
    const row = await this.prisma.financeCashbox.create({ data: { name: n } });
    await this.audit(userId, 'FINANCE_CASHBOX_CREATED', row.id, { name: n });
    return row;
  }

  async toggleCashbox(userId: string, id: string) {
    const row = await this.prisma.financeCashbox.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('finance:theCashBoxDoesNotExist'));
    const upd = await this.prisma.financeCashbox.update({ where: { id }, data: { isActive: !row.isActive } });
    await this.audit(userId, 'FINANCE_CASHBOX_TOGGLED', id, { isActive: upd.isActive });
    return upd;
  }

  /* ---------- الإحصاءات والتقارير ---------- */

  async summary(q: { semesterId?: string; collegeId?: string }) {
    const semFilter = q.semesterId ? { semesterId: q.semesterId } : {};
    const students = await this.prisma.student.findMany({ where: q.collegeId ? { collegeId: q.collegeId } : {}, select: { id: true, collegeId: true, departmentId: true, programId: true } });
    const ids = students.map((s) => s.id);
    const [charges, adjustments, payments] = await Promise.all([
      this.prisma.studentCharge.findMany({ where: { ...semFilter, status: 'ACTIVE', studentId: { in: ids } }, select: { studentId: true, semesterId: true, amount: true } }),
      this.prisma.financialAdjustment.findMany({ where: { ...semFilter, status: 'APPLIED', studentId: { in: ids } }, select: { studentId: true, semesterId: true, amount: true } }),
      this.prisma.studentPayment.findMany({ where: { ...semFilter, status: 'ACTIVE', studentId: { in: ids } }, select: { studentId: true, semesterId: true, amount: true } }),
    ]);
    const [colleges, departments, programs, sems, plans] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.department.findMany({ select: { id: true, nameAr: true } }), this.prisma.program.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.semester.findMany({ select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } } }),
      this.prisma.semesterInstallment.findMany({ select: { semesterId: true, number: true, dueDate: true, requiredForRegistration: true } }),
    ]);
    const stById = new Map(students.map((s) => [s.id, s]));
    type Acc = { due: number; adjusted: number; collected: number };
    const blank = (): Acc => ({ due: 0, adjusted: 0, collected: 0 });
    const keyed = new Map<string, Acc>(); const perStuSem = new Map<string, Acc>();
    const bump = (key: string, f: keyof Acc, v: number) => { const a = keyed.get(key) ?? blank(); a[f] += v; keyed.set(key, a); };
    const rows: Array<[string, 'due' | 'adjusted' | 'collected', { studentId: string; semesterId: string; amount: unknown }]> = [];
    charges.forEach((x) => rows.push(['due', 'due', x])); adjustments.forEach((x) => rows.push(['adj', 'adjusted', x])); payments.forEach((x) => rows.push(['pay', 'collected', x]));
    const total = blank();
    for (const [, f, x] of rows) {
      const v = num(x.amount); const st = stById.get(x.studentId);
      total[f] += v;
      const ps = perStuSem.get(`${x.studentId}|${x.semesterId}`) ?? blank(); ps[f] += v; perStuSem.set(`${x.studentId}|${x.semesterId}`, ps);
      bump(`sem:${x.semesterId}`, f, v);
      if (st?.collegeId) bump(`col:${st.collegeId}`, f, v);
      if (st?.departmentId) bump(`dep:${st.departmentId}`, f, v);
      if (st?.programId) bump(`prg:${st.programId}`, f, v);
    }
    // المتأخر: رصيد (طالب، فصل) فيه دفعة انتهى موعدها ولم تُسدَّد.
    const today = new Date(); const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const allPaid = await this.prisma.studentPayment.findMany({ where: { ...semFilter, status: 'ACTIVE', studentId: { in: ids } }, select: { studentId: true, semesterId: true, installmentNo: true } });
    const paidSet = new Set(allPaid.map((p) => `${p.studentId}|${p.semesterId}|${p.installmentNo}`));
    let overdue = 0; let overdueStudents = 0;
    for (const [key, a] of perStuSem) {
      const [studentId, semesterId] = key.split('|');
      const late = plans.filter((p) => p.semesterId === semesterId && (p.dueDate < day || p.requiredForRegistration)).some((p) => p.dueDate < day && !paidSet.has(`${studentId}|${semesterId}|${p.number}`));
      const bal = round2(a.due - a.adjusted - a.collected);
      if (late && bal > 0) { overdue += bal; overdueStudents++; }
    }
    const dist = (prefix: string, names: Array<{ id: string; nameAr: string; academicYear?: { nameAr: string } }>) => names
      .map((n) => ({ id: n.id, name: n.academicYear ? `${n.academicYear.nameAr} — ${n.nameAr}` : n.nameAr, ...(keyed.get(`${prefix}:${n.id}`) ?? blank()) }))
      .filter((r) => r.due || r.collected || r.adjusted).map((r) => ({ ...r, due: round2(r.due), adjusted: round2(r.adjusted), collected: round2(r.collected), balance: round2(r.due - r.adjusted - r.collected) }))
      .sort((a, b) => b.collected - a.collected);
    return {
      totals: { due: round2(total.due), collected: round2(total.collected), adjusted: round2(total.adjusted), outstanding: round2(total.due - total.adjusted - total.collected), overdue: round2(overdue), overdueStudents },
      bySemester: dist('sem', sems), byCollege: dist('col', colleges), byDepartment: dist('dep', departments), byProgram: dist('prg', programs),
    };
  }

  // الذمم المستحقة على الطلاب: رصيد كل طالب في كل فصل وعمر تأخره.
  async receivables(q: { semesterId?: string; collegeId?: string; bucket?: string; search?: string; page?: string; all?: string }) {
    const where = { ...(q.semesterId ? { semesterId: q.semesterId } : {}) };
    const [charges, adjustments, payments] = await Promise.all([
      this.prisma.studentCharge.groupBy({ by: ['studentId', 'semesterId'], where: { ...where, status: 'ACTIVE' }, _sum: { amount: true } }),
      this.prisma.financialAdjustment.groupBy({ by: ['studentId', 'semesterId'], where: { ...where, status: 'APPLIED' }, _sum: { amount: true } }),
      this.prisma.studentPayment.findMany({ where: { ...where, status: 'ACTIVE' }, select: { studentId: true, semesterId: true, installmentNo: true, amount: true } }),
    ]);
    const acc = new Map<string, { due: number; adjusted: number; collected: number; paid: Set<number> }>();
    const at = (x: { studentId: string; semesterId: string }) => { const k = `${x.studentId}|${x.semesterId}`; const a = acc.get(k) ?? { due: 0, adjusted: 0, collected: 0, paid: new Set<number>() }; acc.set(k, a); return a; };
    charges.forEach((c) => { at(c).due += num(c._sum.amount); }); adjustments.forEach((c) => { at(c).adjusted += num(c._sum.amount); });
    payments.forEach((c) => { const a = at(c); a.collected += num(c.amount); a.paid.add(c.installmentNo); });
    const open = [...acc].map(([key, a]) => ({ key, ...a, balance: round2(a.due - a.adjusted - a.collected) })).filter((a) => a.balance > 0);
    const semIds = [...new Set(open.map((o) => o.key.split('|')[1]))];
    const [students, sems, plans] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: [...new Set(open.map((o) => o.key.split('|')[0]))] }, ...(q.collegeId ? { collegeId: q.collegeId } : {}) }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, phone: true, userId: true, programId: true } }),
      this.prisma.semester.findMany({ where: { id: { in: semIds } }, select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } } }),
      this.prisma.semesterInstallment.findMany({ where: { semesterId: { in: semIds } }, select: { semesterId: true, number: true, dueDate: true } }),
    ]);
    const programs = new Map((await this.prisma.program.findMany({ select: { id: true, nameAr: true } })).map((p) => [p.id, p.nameAr]));
    const stMap = new Map(students.map((s) => [s.id, s])); const semMap = new Map(sems.map((s) => [s.id, `${s.academicYear.nameAr} — ${s.nameAr}`]));
    const now = new Date(); const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); const term = q.search?.trim();
    const all = open.flatMap((o) => {
      const [studentId, semesterId] = o.key.split('|'); const s = stMap.get(studentId); if (!s) return [];
      const name = s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
      if (term && !name.includes(term) && !s.universityId.includes(term)) return [];
      const age = receivableAge(plans.filter((p) => p.semesterId === semesterId), o.paid, today);
      return [{ studentId, semesterId, universityId: s.universityId, name, phone: s.phone, hasAccount: Boolean(s.userId), program: programs.get(s.programId ?? '') ?? '', semester: semMap.get(semesterId) ?? '', due: round2(o.due), adjusted: round2(o.adjusted), collected: round2(o.collected), balance: o.balance, ...age }];
    }).sort((a, b) => b.days - a.days || b.balance - a.balance);
    const buckets = AGE_BUCKETS.map((b) => { const r = all.filter((x) => x.bucket === b); return { bucket: b, count: r.length, amount: round2(r.reduce((n, x) => n + x.balance, 0)) }; });
    const rows = q.bucket === 'LATE' ? all.filter((r) => r.days > 0) : q.bucket ? all.filter((r) => r.bucket === q.bucket) : all;
    const size = q.all === '1' ? 10_000 : 50; const pages = Math.max(1, Math.ceil(rows.length / size)); const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
    return { buckets, total: rows.length, totalAmount: round2(rows.reduce((n, x) => n + x.balance, 0)), page, pages, rows: rows.slice((page - 1) * size, page * size) };
  }

  // تذكير داخل النظام للطلاب المتأخرين فقط (لا يُذكَّر من لا يستحق عليه شيء حتى لو أُرسل معرّفه).
  async remindReceivables(userId: string, studentIds?: string[]) {
    if (!Array.isArray(studentIds) || !studentIds.length) throw new BadRequestException(tr('finance:chooseTheStudentsToRemind'));
    const wanted = new Set(studentIds.slice(0, 500));
    const late = new Set((await this.receivables({ bucket: 'LATE', all: '1' })).rows.map((r) => r.studentId).filter((x) => wanted.has(x)));
    const students = await this.prisma.student.findMany({ where: { id: { in: [...late] }, userId: { not: null } }, select: { userId: true } });
    await notifyUsers(this.prisma, students.map((s) => s.userId), { kind: 'FEES_REMINDER', title: trLater('finance:installmentPaymentReminder'), body: trLater('finance:youHaveATuitionInstallmentPastIts'), link: '/student/payments' });
    await this.prisma.auditLog.create({ data: { action: 'FINANCE_REMINDER_SENT', entity: 'Student', entityId: 'receivables', userId, details: JSON.stringify({ sent: students.length, requested: wanted.size }) } });
    return { sent: students.length, skipped: wanted.size - students.length };
  }

  async collectionReport(q: { from?: string; to?: string; cashboxId?: string; method?: string; semesterId?: string }) {
    const where = {
      ...(q.semesterId ? { semesterId: q.semesterId } : {}), ...(q.cashboxId ? { cashboxId: q.cashboxId } : {}), ...(q.method ? { method: q.method } : {}),
      ...((q.from || q.to) ? { paidAt: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00.000Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T23:59:59.999Z`) } : {}) } } : {}),
    };
    const rows = await this.prisma.studentPayment.findMany({ where, orderBy: { paidAt: 'desc' }, take: 2000 });
    const [students, boxes, sems] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: rows.map((r) => r.studentId) } }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } }),
      this.prisma.financeCashbox.findMany(), this.prisma.semester.findMany({ select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } } }),
    ]);
    const list = rows.map((r) => {
      const s = students.find((x) => x.id === r.studentId); const sem = sems.find((x) => x.id === r.semesterId);
      return { id: r.id, receiptNo: r.receiptNo, paidAt: r.paidAt.toISOString(), universityId: s?.universityId ?? '', studentName: s ? nameOf(s) : '', semester: sem ? `${sem.academicYear.nameAr} — ${sem.nameAr}` : '', installmentNo: r.installmentNo, amount: num(r.amount), method: PAY_METHODS[r.method] ?? r.method, cashbox: boxes.find((b) => b.id === r.cashboxId)?.name ?? '', status: r.status, late: r.late };
    });
    const active = list.filter((r) => r.status === 'ACTIVE');
    const byMethod = new Map<string, number>(); active.forEach((r) => byMethod.set(r.method, round2((byMethod.get(r.method) ?? 0) + r.amount)));
    return { count: active.length, total: round2(active.reduce((a, r) => a + r.amount, 0)), voided: list.length - active.length, byMethod: [...byMethod].map(([method, total]) => ({ method, total })), rows: list };
  }

  // حركة الصناديق: مقبوضات كل صندوق يومياً والمُلغى منها.
  // حركة الصناديق: مقبوضات الطلاب + سندات القبض (داخل)، وسندات الدفع والسلف (خارج).
  async cashboxReport(q: { from?: string; to?: string }) {
    const range = (f: string) => ((q.from || q.to) ? { [f]: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00.000Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T23:59:59.999Z`) } : {}) } } : {});
    const rows = await this.prisma.studentPayment.findMany({ where: range('paidAt'), select: { cashboxId: true, paidAt: true, amount: true, status: true } });
    const vouchers = await this.prisma.financeVoucher.findMany({ where: { kind: { in: ['RECEIPT', 'PAYMENT', 'ADVANCE'] }, ...range('date') }, select: { cashboxId: true, date: true, amount: true, status: true, kind: true } });
    const boxes = await this.prisma.financeCashbox.findMany();
    const map = new Map<string, { cashbox: string; day: string; received: number; paid: number; voided: number; count: number }>();
    const slot = (cashboxId: string | null, d: Date) => {
      const name = boxes.find((b) => b.id === cashboxId)?.name ?? 'بدون صندوق';
      const day = iso(d); const k = `${name}|${day}`;
      const m = map.get(k) ?? { cashbox: name, day, received: 0, paid: 0, voided: 0, count: 0 };
      map.set(k, m); return m;
    };
    for (const r of rows) { const m = slot(r.cashboxId, r.paidAt); if (r.status === 'ACTIVE') { m.received = round2(m.received + num(r.amount)); m.count++; } else m.voided = round2(m.voided + num(r.amount)); }
    for (const v of vouchers) {
      const m = slot(v.cashboxId, v.date);
      if (v.status !== 'ACTIVE') { m.voided = round2(m.voided + num(v.amount)); continue; }
      m.count++;
      if (v.kind === 'RECEIPT') m.received = round2(m.received + num(v.amount)); else m.paid = round2(m.paid + num(v.amount));
    }
    const list = [...map.values()].sort((a, b) => b.day.localeCompare(a.day) || a.cashbox.localeCompare(b.cashbox));
    const totals = new Map<string, { received: number; paid: number }>();
    for (const r of list) { const t = totals.get(r.cashbox) ?? { received: 0, paid: 0 }; t.received = round2(t.received + r.received); t.paid = round2(t.paid + r.paid); totals.set(r.cashbox, t); }
    return { rows: list, totals: [...totals].map(([cashbox, t]) => ({ cashbox, received: t.received, paid: t.paid, balance: round2(t.received - t.paid) })) };
  }
}
