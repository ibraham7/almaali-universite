import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessControlService, isAdmin, type Actor } from '../access-control/access-control.service.js';
import { isProgramAllowedForAdvisor } from '../advisors/advisor-scope.js';
import type { Prisma } from '../generated/prisma/client.js';
import { HrCoreService } from '../hr/hr-core.service.js';
import { tr, trLater } from '../i18n/index.js';
import { LINKS, notifyAfter, studentLabel } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { cleanReason } from '../registration-periods/min-credits.js';
import { RegistrationActivationService } from '../students/registration-activation.service.js';
import { StudentsService } from '../students/students.service.js';
import { financeAccess } from './finance-staff.guard.js';
import { firstRequired, unpaidForRegistration } from './finance-gate.js';

const DECIDE = 'finance.late_payment.approve';
const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
const studentSelect = { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, status: true, programId: true, studyPlanId: true, semesterId: true, advisorId: true, userId: true } satisfies Prisma.StudentSelect;
type Student = Prisma.StudentGetPayload<{ select: typeof studentSelect }>;
const nameOf = (s: Pick<Student, 'fullName' | 'firstName' | 'middleName' | 'familyName'>) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

@Injectable()
export class PaymentExceptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessControlService,
    private readonly hr: HrCoreService,
    private readonly students: StudentsService,
    private readonly activation: RegistrationActivationService,
  ) {}

  private async studentFor(actor: Actor, universityId: string): Promise<Student> {
    const student = await this.prisma.student.findUnique({ where: { universityId: universityId.trim() }, select: studentSelect });
    if (!student) throw new NotFoundException(tr('students:noStudentWasFoundWithThisUniversity'));
    const everyStudent = isAdmin(actor) || actor.role === 'REGISTRAR' || actor.roles?.includes('REGISTRAR');
    if (!everyStudent && student.advisorId !== actor.id && !(student.programId && await isProgramAllowedForAdvisor(this.prisma, actor.id, student.programId))) {
      throw new ForbiddenException(tr('students:thisStudentIsOutsideTheSpecializationsAssigned'));
    }
    return student;
  }

  // فصل الطالب الذي يُطلب له الاستثناء. المستجد بلا خطة: الفصل الأول من الخطة التي سيُربط بها.
  private async semesterOf(student: Student, actorId: string): Promise<string | null> {
    if (student.studyPlanId) return student.semesterId;
    const preview = await this.students.approveRegistrationAuto({ studentIds: [student.id], dryRun: true }, actorId, true);
    return preview.rows[0]?.semesterId ?? null;
  }

  // ما يراه المشرف عن دفعة الطالب واستثنائه، وهل يستطيع طلب استثناء الآن.
  async studentState(actor: Actor, universityId: string) {
    const student = await this.studentFor(actor, universityId);
    const semesterId = await this.semesterOf(student, actor.id);
    const [unpaid, plan, exceptions] = await Promise.all([
      unpaidForRegistration(this.prisma, student.id, semesterId),
      semesterId ? this.prisma.semesterInstallment.findMany({ where: { semesterId }, select: { number: true, requiredForRegistration: true } }) : [],
      this.prisma.studentPaymentException.findMany({ where: { studentId: student.id }, orderBy: { createdAt: 'desc' } }),
    ]);
    const first = firstRequired(plan);
    const used = exceptions.find((row) => row.status !== 'REJECTED');
    const paidFirst = first !== null && used?.semesterId === semesterId && used.status === 'APPROVED'
      ? (await this.prisma.studentPayment.count({ where: { studentId: student.id, semesterId: semesterId!, installmentNo: first, status: 'ACTIVE' } })) > 0 : false;
    const inStudy = ['CONTINUING', 'PENDING_REGISTRATION'].includes(student.status);
    const latest = used ?? exceptions[0];
    return {
      student: { universityId: student.universityId, name: nameOf(student), status: student.status },
      unpaid,
      // «حالة خاصة»: استثناء موافق عليه لهذا الفصل والدفعة ما زالت غير مسددة.
      special: Boolean(used && used.status === 'APPROVED' && used.semesterId === semesterId && !paidFirst),
      exception: latest ? { status: latest.status, reason: latest.reason, decisionNote: latest.decisionNote, createdAt: latest.createdAt, decidedAt: latest.decidedAt, currentSemester: latest.semesterId === semesterId } : null,
      canRequest: inStudy && !used && unpaid.some((row) => row.number === first),
    };
  }

  async request(actor: Actor, body: { universityId?: string; reason?: string }) {
    const reason = cleanReason(body.reason);
    if (!reason) throw new BadRequestException(tr('finance:exceptionReasonRequired'));
    const student = await this.studentFor(actor, body.universityId ?? '');
    const state = await this.studentState(actor, student.universityId);
    if (state.exception && state.exception.status !== 'REJECTED') {
      throw new ConflictException(tr(state.exception.status === 'PENDING' ? 'finance:exceptionAlreadyPending' : 'finance:exceptionUsedOnce'));
    }
    const semesterId = await this.semesterOf(student, actor.id);
    if (!state.canRequest || !semesterId) throw new BadRequestException(tr('finance:exceptionNotNeeded'));
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.studentPaymentException.create({ data: { studentId: student.id, semesterId, reason, requestedById: actor.id } });
      await tx.auditLog.create({ data: { action: 'PAYMENT_EXCEPTION_REQUESTED', entity: 'StudentPaymentException', entityId: created.id, userId: actor.id, details: JSON.stringify({ studentId: student.id, semesterId, reason }) } });
      return created;
    }).catch((error: { code?: string }) => {
      // طلبان في اللحظة نفسها: الفهرس الفريد يقبل واحداً.
      if (error?.code === 'P2002') throw new ConflictException(tr('finance:exceptionAlreadyPending'));
      throw error;
    });
    await notifyAfter(this.prisma, await this.hr.usersWith(DECIDE), {
      kind: 'PAYMENT_EXCEPTION', title: trLater('finance:exceptionRequestedTitle'),
      body: trLater('finance:exceptionRequestedBody', { student: studentLabel(student), reason }), link: '/finance?tab=payments',
    });
    return { id: row.id };
  }

  async list(actor: Actor, status?: string) {
    const wanted = STATUSES.find((value) => value === status);
    const [rows, canDecide] = await Promise.all([
      this.prisma.studentPaymentException.findMany({ where: wanted ? { status: wanted } : {}, orderBy: { createdAt: 'desc' }, take: 200 }),
      financeAccess(this.access, actor).then(({ keys }) => keys.has(DECIDE)),
    ]);
    const [students, users, semesters] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: rows.map((row) => row.studentId) } }, select: studentSelect }),
      this.prisma.user.findMany({ where: { id: { in: rows.flatMap((row) => [row.requestedById, row.decidedById]).filter((id): id is string => Boolean(id)) } }, select: { id: true, displayName: true, username: true } }),
      this.prisma.semester.findMany({ where: { id: { in: rows.map((row) => row.semesterId) } }, select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } } }),
    ]);
    const studentOf = new Map(students.map((item) => [item.id, item]));
    const userOf = new Map(users.map((item) => [item.id, item.displayName || item.username || '']));
    const semesterOf = new Map(semesters.map((item) => [item.id, item]));
    return {
      canDecide,
      rows: rows.filter((row) => studentOf.has(row.studentId)).map((row) => ({
        id: row.id, status: row.status, reason: row.reason, decisionNote: row.decisionNote, createdAt: row.createdAt, decidedAt: row.decidedAt,
        universityId: studentOf.get(row.studentId)!.universityId, name: nameOf(studentOf.get(row.studentId)!),
        year: semesterOf.get(row.semesterId)?.academicYear.nameAr ?? '', semester: semesterOf.get(row.semesterId)?.nameAr ?? '',
        requestedBy: userOf.get(row.requestedById) ?? '', decidedBy: row.decidedById ? userOf.get(row.decidedById) ?? '' : null,
      })),
    };
  }

  async decide(actor: Actor, id: string, body: { approve?: boolean; note?: string }) {
    if (typeof body.approve !== 'boolean') throw new BadRequestException(tr('finance:exceptionDecisionRequired'));
    const note = cleanReason(body.note);
    if (!body.approve && !note) throw new BadRequestException(tr('finance:exceptionRejectionReasonRequired'));
    const row = await this.prisma.studentPaymentException.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('finance:exceptionNotFound'));
    if (row.requestedById === actor.id) throw new ForbiddenException(tr('finance:exceptionOwnRequest'));
    const status = body.approve ? 'APPROVED' : 'REJECTED';
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.studentPaymentException.updateMany({ where: { id, status: 'PENDING' }, data: { status, decidedById: actor.id, decidedAt: new Date(), decisionNote: note } });
      if (!count) throw new ConflictException(tr('finance:exceptionAlreadyDecided'));
      await tx.auditLog.create({ data: { action: `PAYMENT_EXCEPTION_${status}`, entity: 'StudentPaymentException', entityId: id, userId: actor.id, details: JSON.stringify({ studentId: row.studentId, semesterId: row.semesterId, note }) } });
    });
    const activation = body.approve ? await this.activation.activate(row.studentId, actor.id) : { activated: false, reason: null };
    const student = await this.prisma.student.findUnique({ where: { id: row.studentId }, select: studentSelect });
    await notifyAfter(this.prisma, [row.requestedById], {
      kind: 'PAYMENT_EXCEPTION', title: trLater(body.approve ? 'finance:exceptionApprovedTitle' : 'finance:exceptionRejectedTitle'),
      body: body.approve ? trLater('finance:exceptionApprovedBody', { student: studentLabel(student) }) : trLater('finance:exceptionRejectedBody', { student: studentLabel(student), note: note ?? '' }),
      link: `/advisor/student-registration?universityId=${encodeURIComponent(student?.universityId ?? '')}`,
    });
    // من فُعِّل الآن وصله إشعار التفعيل.
    if (body.approve && !activation.activated) await notifyAfter(this.prisma, [student?.userId], { kind: 'PAYMENT_EXCEPTION', title: trLater('finance:exceptionGrantedTitle'), body: trLater('finance:exceptionGrantedBody'), link: LINKS.studentRegistration });
    return { status, ...activation };
  }
}
