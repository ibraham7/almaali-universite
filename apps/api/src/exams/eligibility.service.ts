import { tr } from '../i18n/index.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { EligibilityOverride } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { overdueInstallments } from '../finance/finance-gate.js';
import { tally, type Mark } from '../teaching/attendance-calc.js';
import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';

export interface EligibilityInput { absencePercent: number | null; override: EligibilityOverride | null; financialHold: boolean }

// قاعدة الأهلية (دالة صرفة): المنع المالي يمنع دائماً؛ الغياب يحرم عند تجاوز الحدّ (إن حُدّد) إلا بإذن مسجّل؛ والمنع اليدوي يمنع.
export function evaluateEligibility(i: EligibilityInput, threshold: number | null): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (i.financialHold) reasons.push(tr('exams:financialHold'));
  if (i.override === 'DENY') reasons.push(tr('exams:barredByAdministrativeDecision'));
  if (i.override !== 'ALLOW' && threshold != null && i.absencePercent != null && i.absencePercent > threshold) reasons.push(tr('exams:absenceLimitExceededAbsencepercentOfThreshold', { absencePercent: i.absencePercent, threshold }));
  return { allowed: reasons.length === 0, reasons };
}

const fullName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) =>
  s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

@Injectable()
export class EligibilityService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly settings: AcademicSettingsService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'ExamEligibility', entityId, userId, details: JSON.stringify(details) } });
  }

  async scopeOfSemester(semesterId: string) {
    const sem = await this.prisma.semester.findUnique({
      where: { id: semesterId },
      include: { academicYear: { include: { studyPlan: { include: { program: { include: { college: true, department: { include: { college: true } } } } } } } } },
    });
    if (!sem) throw new NotFoundException(tr('common:theSemesterDoesNotExist'));
    const program = sem.academicYear.studyPlan.program;
    return { programId: program.id, collegeId: program.college?.id ?? program.department?.college.id ?? null, semesterName: sem.nameAr };
  }

  // علامة النجاح (نسبة من 100) بحسب تصنيف الكلية من الإعدادات؛ null إن لم تُدخَل فيُعتمد علم «ناجح» في سلم الدرجات.
  async passPercentFor(semesterId: string): Promise<number | null> {
    const sc = await this.scopeOfSemester(semesterId);
    const v = await this.settings.resolve<number>('passPercent', { programId: sc.programId, collegeId: sc.collegeId });
    return typeof v === 'number' ? v : null;
  }

  async threshold(programId: string, collegeId: string | null): Promise<number | null> {
    const v = await this.settings.resolve<number>('deprivationAbsencePercent', { programId, collegeId });
    return typeof v === 'number' ? v : null;
  }

  // أهلية مجموعة بنود تسجيل (طلاب شعبة أو بطاقة طالب).
  async evaluateItems(itemIds: string[], semesterId: string) {
    const sc = await this.scopeOfSemester(semesterId);
    const threshold = await this.threshold(sc.programId, sc.collegeId);
    const items = await this.prisma.enrollmentItem.findMany({ where: { id: { in: itemIds } }, select: { id: true, enrollment: { select: { studentId: true } } } });
    const [elig, holds] = await Promise.all([
      this.prisma.examEligibility.findMany({ where: { enrollmentItemId: { in: itemIds } } }),
      this.prisma.studentFinancialHold.findMany({ where: { semesterId, active: true, studentId: { in: items.map((i) => i.enrollment.studentId) } } }),
    ]);
    const unpaid = await overdueInstallments(this.prisma, [...new Set(items.map((i) => i.enrollment.studentId))], semesterId);
    const em = new Map(elig.map((e) => [e.enrollmentItemId, e]));
    const hm = new Map(holds.map((h) => [h.studentId, h]));
    const out = new Map<string, { allowed: boolean; reasons: string[]; absencePercent: number | null; override: EligibilityOverride | null; overrideReason: string | null; financialHold: boolean; financialReason: string | null; studentId: string }>();
    for (const it of items) {
      const e = em.get(it.id); const h = hm.get(it.enrollment.studentId);
      const input: EligibilityInput = { absencePercent: e?.absencePercent == null ? null : Number(e.absencePercent), override: e?.override ?? null, financialHold: Boolean(h) || unpaid.has(it.enrollment.studentId) };
      const unpaidNums = unpaid.get(it.enrollment.studentId);
      out.set(it.id, { ...evaluateEligibility(input, threshold), absencePercent: input.absencePercent, override: input.override, overrideReason: e?.overrideReason ?? null, financialHold: input.financialHold, financialReason: h?.reason ?? (unpaidNums ? tr('exams:installmentNotPaid', { numbers: unpaidNums.join(tr('common:and')) }) : null), studentId: it.enrollment.studentId });
    }
    return { threshold, map: out };
  }

  /* ---------- الموظفون ---------- */

  // شعب الفصل لاختيارها في صفحة الأهلية (بلا بيانات كشوف العلامات).
  async sections(actor: Actor, semesterId: string | undefined) {
    if (!semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    const sc = await this.scopeOfSemester(semesterId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
    if (!(await Promise.all(['results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage'].map(has))).some(Boolean)) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThe'));
    const rows = await this.prisma.courseSection.findMany({ where: { semesterId }, select: { id: true, sectionNumber: true, course: { select: { nameAr: true } } }, orderBy: [{ course: { code: 'asc' } }, { sectionNumber: 'asc' }] });
    return rows.map((r) => ({ sectionId: r.id, courseName: r.course.nameAr, sectionNumber: r.sectionNumber }));
  }

  async section(actor: Actor, sectionId: string) {
    const sec = await this.prisma.courseSection.findUnique({ where: { id: sectionId }, select: { id: true, sectionNumber: true, semesterId: true, course: { select: { code: true, nameAr: true } } } });
    if (!sec) throw new NotFoundException(tr('common:theSectionDoesNotExist'));
    const sc = await this.scopeOfSemester(sec.semesterId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
    const [view, update, override, hold] = await Promise.all(['results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage'].map(has));
    if (!view && !update && !override && !hold) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThe2'));
    const items = await this.prisma.enrollmentItem.findMany({
      where: { sectionId, status: 'ACTIVE', enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] } } },
      select: { id: true, lectureMarks: { select: { status: true } }, enrollment: { select: { student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } } } } },
    });
    const ev = await this.evaluateItems(items.map((i) => i.id), sec.semesterId);
    return {
      course: sec.course.nameAr, courseCode: sec.course.code, sectionNumber: sec.sectionNumber, semester: sc.semesterName, threshold: ev.threshold,
      caps: { canUpdate: update, canOverride: override, canHold: hold },
      rows: items.map((i) => {
        const e = ev.map.get(i.id)!;
        return { itemId: i.id, studentKey: e.studentId, universityId: i.enrollment.student.universityId, name: fullName(i.enrollment.student), recorded: (({ held, absent, percent }) => (held ? { held, absent, percent } : null))(tally(i.lectureMarks.map((m) => m.status as Mark))), absencePercent: e.absencePercent, override: e.override, overrideReason: e.overrideReason, financialHold: e.financialHold, financialReason: e.financialReason, allowed: e.allowed, reasons: e.reasons };
      }).sort((a, b) => a.universityId.localeCompare(b.universityId)),
    };
  }

  private async loadItem(actor: Actor, itemId: string, key: string) {
    const item = await this.prisma.enrollmentItem.findUnique({ where: { id: itemId }, select: { id: true, section: { select: { semesterId: true } }, enrollment: { select: { studentId: true, student: { select: { universityId: true } } } } } });
    if (!item) throw new NotFoundException(tr('exams:theRegistrationItemDoesNotExist'));
    const sc = await this.scopeOfSemester(item.section.semesterId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
    if (!(await has(key))) throw new ForbiddenException(tr('exams:youDoNotHaveThisPermissionFor'));
    return { item, semesterId: item.section.semesterId };
  }

  async setAbsence(actor: Actor, itemId: string, value: unknown) {
    const { item } = await this.loadItem(actor, itemId, 'results.eligibility.update');
    const n = value === null ? null : typeof value === 'number' ? value : Number.NaN;
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 100 || Math.round(n * 100) / 100 !== n)) throw new BadRequestException(tr('exams:theAbsenceRateMustBeBetween0'));
    const old = await this.prisma.examEligibility.findUnique({ where: { enrollmentItemId: itemId } });
    await this.prisma.examEligibility.upsert({ where: { enrollmentItemId: itemId }, create: { enrollmentItemId: itemId, absencePercent: n, updatedById: actor.id }, update: { absencePercent: n, updatedById: actor.id } });
    await this.audit(actor.id, 'EXAM_ABSENCE_SET', itemId, { student: item.enrollment.student.universityId, old: old?.absencePercent == null ? null : Number(old.absencePercent), new: n });
    return { ok: true };
  }

  // اعتماد نسب الغياب المحسوبة من سجل حضور المحاضرات لكل طلاب الشعبة (قرار موظف الامتحانات، لا حرمان تلقائي أثناء الفصل).
  async adoptAbsence(actor: Actor, sectionId: string) {
    const sec = await this.prisma.courseSection.findUnique({ where: { id: sectionId }, select: { semesterId: true } });
    if (!sec) throw new NotFoundException(tr('common:theSectionDoesNotExist'));
    const sc = await this.scopeOfSemester(sec.semesterId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
    if (!(await has('results.eligibility.update'))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToEdit'));
    const items = await this.prisma.enrollmentItem.findMany({ where: { sectionId, status: 'ACTIVE', enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] } }, lectureMarks: { some: {} } }, select: { id: true, lectureMarks: { select: { status: true } } } });
    if (!items.length) throw new BadRequestException(tr('exams:noAttendanceHasBeenRecordedForThis'));
    await this.prisma.$transaction(items.map((i) => { const absencePercent = tally(i.lectureMarks.map((m) => m.status as Mark)).percent; return this.prisma.examEligibility.upsert({ where: { enrollmentItemId: i.id }, create: { enrollmentItemId: i.id, absencePercent, updatedById: actor.id }, update: { absencePercent, updatedById: actor.id } }); }));
    await this.audit(actor.id, 'EXAM_ABSENCE_ADOPTED', sectionId, { students: items.length });
    return { updated: items.length };
  }

  async setOverride(actor: Actor, itemId: string, body: { override?: string | null; reason?: string }) {
    const { item } = await this.loadItem(actor, itemId, 'results.eligibility.approve');
    const mode = body.override ?? null;
    if (mode !== null && mode !== 'ALLOW' && mode !== 'DENY') throw new BadRequestException(tr('exams:theExceptionValueIsNotValid'));
    const reason = (body.reason ?? '').trim();
    if (mode && reason.length < 5) throw new BadRequestException(tr('exams:enterTheReasonForTheDecisionAt'));
    await this.prisma.examEligibility.upsert({
      where: { enrollmentItemId: itemId },
      create: { enrollmentItemId: itemId, override: mode, overrideReason: mode ? reason : null, updatedById: actor.id },
      update: { override: mode, overrideReason: mode ? reason : null, updatedById: actor.id },
    });
    await this.audit(actor.id, mode ? `EXAM_ELIGIBILITY_${mode}` : 'EXAM_ELIGIBILITY_OVERRIDE_CLEARED', itemId, { student: item.enrollment.student.universityId, reason });
    return { ok: true };
  }

  async setHold(actor: Actor, itemId: string, body: { active?: boolean; reason?: string }) {
    const { item, semesterId } = await this.loadItem(actor, itemId, 'results.financial_hold.manage');
    const studentId = item.enrollment.studentId;
    if (body.active === false) {
      const r = await this.prisma.studentFinancialHold.updateMany({ where: { studentId, semesterId, active: true }, data: { active: false, liftedById: actor.id } });
      if (r.count) await this.audit(actor.id, 'EXAM_FINANCIAL_HOLD_LIFTED', itemId, { student: item.enrollment.student.universityId, semesterId });
      return { ok: true };
    }
    const reason = (body.reason ?? '').trim();
    if (reason.length < 3) throw new BadRequestException(tr('exams:enterTheReasonForTheFinancialHold'));
    await this.prisma.studentFinancialHold.upsert({ where: { studentId_semesterId: { studentId, semesterId } }, create: { studentId, semesterId, reason, setById: actor.id }, update: { active: true, reason, setById: actor.id, liftedById: null } });
    await this.audit(actor.id, 'EXAM_FINANCIAL_HOLD_SET', itemId, { student: item.enrollment.student.universityId, semesterId, reason });
    return { ok: true };
  }

  /* ---------- الطالب: بطاقة الامتحان ---------- */

  async myCard(userId: string) {
    const st = await this.prisma.student.findFirst({ where: { userId }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    const items = await this.prisma.enrollmentItem.findMany({
      where: { status: 'ACTIVE', enrollment: { studentId: st.id, status: { in: ['APPROVED', 'CONFIRMED'] } }, result: null },
      select: { id: true, courseId: true, section: { select: { sectionNumber: true, semesterId: true, course: { select: { code: true, nameAr: true } } } } },
    });
    const sessions = await this.prisma.examSession.findMany({ where: { status: 'PUBLISHED', courseId: { in: items.map((i) => i.courseId) } } });
    const seats = await this.prisma.examSeat.findMany({ where: { enrollmentItemId: { in: items.map((i) => i.id) } }, include: { classroom: { select: { name: true } } } });
    const bySem = new Map<string, string[]>();
    for (const i of items) bySem.set(i.section.semesterId, [...(bySem.get(i.section.semesterId) ?? []), i.id]);
    const courses: Array<{ code: string; name: string; section: string; semester: string; allowed: boolean; reasons: string[]; exam: { title: string; date: string; startTime: string; endTime: string; room: string | null; seat: number | null } | null }> = [];
    for (const [semesterId, ids] of bySem) {
      const sc = await this.scopeOfSemester(semesterId);
      const ev = await this.evaluateItems(ids, semesterId);
      for (const i of items.filter((x) => ids.includes(x.id))) {
        const e = ev.map.get(i.id)!;
        courses.push({ code: i.section.course.code, name: i.section.course.nameAr, section: i.section.sectionNumber, semester: sc.semesterName, allowed: e.allowed, reasons: e.reasons, exam: (() => { const ses = sessions.find((x) => x.courseId === i.courseId && x.semesterId === semesterId); if (!ses) return null; const seat = seats.find((x) => x.enrollmentItemId === i.id && x.sessionId === ses.id); return { title: ses.title, date: ses.date.toISOString().slice(0, 10), startTime: ses.startTime, endTime: ses.endTime, room: e.allowed ? seat?.classroom.name ?? null : null, seat: e.allowed ? seat?.seatNumber ?? null : null }; })() });
      }
    }
    return { student: { universityId: st.universityId, name: fullName(st) }, courses, allAllowed: courses.length > 0 && courses.every((c) => c.allowed) };
  }
}
