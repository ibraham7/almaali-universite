import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AffairsUser } from './affairs.service.js';
import { AffairsSettingsService } from './affairs-settings.service.js';
import { CancelReferralDto, CreateReferralDto, ListReferralsQueryDto, RespondReferralDto } from './dto/affairs.dto.js';
import { audit, isAffairsStaffRole, loadRequestForAction } from './affairs-access.js';
import { notifyUsers, studentStatusMessage } from './affairs-notifications.js';
import { isTerminal, type RequestStatus } from './affairs.rules.js';
import { advisorCoversCollege, advisorsOfCollege } from './advisor-scope.js';
import { withRoles } from '../access-control/account-types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const TARGET_LABEL: Record<string, string> = {
  ACADEMIC_AFFAIRS: 'الشؤون العلمية', FINANCIAL_AFFAIRS: 'الشؤون المالية', COLLEGE: 'الكلية', OTHER: 'جهة أخرى',
};

export const OUTCOME_LABEL: Record<string, string> = {
  APPROVED: 'موافقة', REJECTED: 'رفض', NOTES: 'ملاحظات', DONE: 'تم التنفيذ', NOT_DONE: 'لم يتم التنفيذ', NEEDS_INFO: 'طلب استكمال معلومات أو وثائق',
};

export function targetLabel(target: string, name?: string | null) {
  return name ? `${TARGET_LABEL[target]} (${name})` : TARGET_LABEL[target];
}

// What happens to the request when the receiving body answers.
// OPINION: the request returns to the original staff member (IN_PROGRESS) whatever the answer was.
// EXECUTION: "done" completes the request; "not done" returns it to the staff member.
export function statusAfterResponse(mode: string, outcome: string): RequestStatus {
  if (mode === 'EXECUTION' && outcome === 'DONE') return 'COMPLETED';
  return 'IN_PROGRESS';
}

// طلب الرأي: موافقة/رفض/ملاحظات/طلب استكمال؛ وإن لم يكن للجهة حق القرار (decisionAllowed=false) فملاحظات أو طلب استكمال فقط.
export function outcomeAllowed(mode: string, outcome: string, decisionAllowed = true) {
  if (mode === 'OPINION') return (decisionAllowed ? ['APPROVED', 'REJECTED', 'NOTES', 'NEEDS_INFO'] : ['NOTES', 'NEEDS_INFO']).includes(outcome);
  return ['DONE', 'NOT_DONE'].includes(outcome);
}

// الرفض وعدم التنفيذ وطلب الاستكمال تحتاج سببًا مكتوبًا.
export const NOTE_REQUIRED_OUTCOMES = ['REJECTED', 'NOT_DONE', 'NEEDS_INFO'];

@Injectable()
export class AffairsReferralsService {
  constructor(private readonly prisma: PrismaService, private readonly settings: AffairsSettingsService) {}

  // A new, unassigned request may be referred straight away: a staff member covering the service takes it first (same rules
  // as "take"), so the referral never leaves a request with nobody responsible. A system admin may refer it without taking it.
  private async loadForReferral(tx: any, requestId: string, user: AffairsUser) {
    const request = await tx.studentRequest.findUnique({ where: { id: requestId }, include: { assignedStaff: { select: { userId: true } } } });
    if (request && request.status === 'NEW' && !request.assignedStaffId && isAffairsStaffRole(user.role)) {
      await this.settings.assertCapability(user, 'capTakeNewRequests');
      const me = await tx.affairsStaff.findUnique({ where: { userId: user.id }, include: { services: { where: { isActive: true } } } });
      if (!me || !me.isActive) throw new ForbiddenException(tr('students:yourAccountHasNotBeenAddedAs'));
      if (!me.services.some((s: { serviceId: string }) => s.serviceId === request.serviceId)) throw new ForbiddenException(tr('students:thisServiceIsNotWithinYourResponsibilities'));
      const taken = await tx.studentRequest.updateMany({ where: { id: requestId, status: 'NEW', assignedStaffId: null }, data: { assignedStaffId: me.id, status: 'ASSIGNED' } });
      if (taken.count !== 1) throw new ForbiddenException(tr('students:youCannotTakeThisRequest'));
      await tx.studentRequestEvent.create({ data: { requestId, type: 'ASSIGNED', fromStatus: 'NEW', toStatus: 'ASSIGNED', visibleToStudent: true, actorUserId: user.id, staffId: me.id, note: 'استلم الموظف الطلب عند الإحالة' } });
      await audit(tx, 'AFFAIRS_REQUEST_ASSIGNED', requestId, user.id, { number: request.number, to: me.id, viaReferral: true });
      return { ...request, status: 'ASSIGNED', assignedStaffId: me.id };
    }
    const loaded = await loadRequestForAction(tx, requestId, user);
    // مبدأ الملكية: موظف الشؤون المسؤول يبقى المالك الأساسي للمعاملة من بدء معالجتها حتى إغلاقها. فلا تُحال معاملة بلا مالك.
    if (!loaded.assignedStaffId) throw new BadRequestException(tr('students:assignTheRequestToAResponsibleEmployee'));
    return loaded;
  }

  // Send a request to another body. The request becomes REFERRED and stays owned by the same staff member: referring never changes the owner (assignedStaffId is never written here).
  async create(requestId: string, dto: CreateReferralDto, user: AffairsUser) {
    await this.settings.assertCapability(user, 'capCreateReferrals');
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException(tr('students:aReferralReasonIsRequired'));
    let targetName = dto.targetName?.trim() || null;
    const toCollege = dto.target === 'COLLEGE';
    if (toCollege && dto.mode !== 'OPINION') throw new BadRequestException(tr('students:referralToACollegeIsForAn'));
    if (dto.target === 'OTHER' && !targetName) throw new BadRequestException(tr('students:enterTheNameOfThePartyIt'));
    if (toCollege && !dto.collegeId) throw new BadRequestException(tr('students:chooseTheCollegeItIsReferredTo'));
    return this.prisma.$transaction(async (tx) => {
      let collegeId: string | null = null;
      let advisorUserId: string | null = null;
      if (toCollege) {
        const college = await tx.college.findFirst({ where: { id: dto.collegeId, isActive: true }, select: { id: true, nameAr: true } });
        if (!college) throw new BadRequestException(tr('students:theCollegeDoesNotExistOrIs'));
        collegeId = college.id;
        targetName = college.nameAr;
        if (dto.advisorUserId) {
          const advisor = await tx.user.findFirst({ where: { id: dto.advisorUserId, status: 'ACTIVE', ...withRoles(['ADVISOR']) }, select: { id: true } });
          if (!advisor || !(await advisorCoversCollege(tx, advisor.id, college.id))) throw new BadRequestException(tr('students:theSelectedSupervisorIsNotResponsibleFor'));
          advisorUserId = advisor.id;
        }
      }
      const request = await this.loadForReferral(tx, requestId, user);
      const from = request.status as RequestStatus;
      if (!['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(from)) throw new BadRequestException(tr('students:theRequestCannotBeReferredInIts'));
      if ((await tx.requestReferral.count({ where: { requestId, status: 'PENDING' } })) > 0) throw new BadRequestException(tr('students:theRequestAlreadyHasAPendingReferral'));
      const referral = await tx.requestReferral.create({
        data: {
          requestId, mode: dto.mode as 'OPINION' | 'EXECUTION', target: dto.target as 'ACADEMIC_AFFAIRS', targetName, reason,
          requested: dto.requested?.trim() || null, dueAt: dto.dueInDays ? new Date(Date.now() + dto.dueInDays * DAY_MS) : null,
          referredByUserId: user.id, collegeId, advisorUserId, decisionAllowed: toCollege ? dto.decisionAllowed !== false : true,
        },
      });
      const label = targetLabel(dto.target, targetName);
      await tx.studentRequest.update({ where: { id: requestId }, data: { status: 'REFERRED' } });
      // The student sees only that the request is with another body; the details stay internal.
      await tx.studentRequestEvent.create({ data: { requestId, type: 'STATUS_CHANGED', fromStatus: from, toStatus: 'REFERRED', note: `أُحيل الطلب إلى ${label}`, visibleToStudent: true, actorUserId: user.id, staffId: request.assignedStaffId } });
      await tx.studentRequestEvent.create({ data: { requestId, type: 'REFERRAL_SENT', note: `${label} (${dto.mode === 'OPINION' ? 'طلب رأي/موافقة' : 'إحالة للتنفيذ'}): ${reason}${referral.requested ? ' — المطلوب: ' + referral.requested : ''}`, visibleToStudent: false, actorUserId: user.id, staffId: request.assignedStaffId } });
      await audit(tx, 'AFFAIRS_REFERRAL_CREATED', requestId, user.id, { number: request.number, referralId: referral.id, mode: dto.mode, target: dto.target, targetName, reason });
      const owner = await tx.student.findUnique({ where: { id: request.studentId }, select: { userId: true } });
      await notifyUsers(tx, [owner?.userId], { ...studentStatusMessage(request.number, 'REFERRED'), requestId });
      // الإحالة للكلية: إشعار المشرف المحدد، أو كل مشرفي الكلية.
      if (collegeId) {
        const recipients = advisorUserId ? [advisorUserId] : await advisorsOfCollege(tx, collegeId);
        await notifyUsers(tx, recipients, { kind: 'REFERRAL_RECEIVED', title: dto.decisionAllowed === false ? trLater('students:aTransactionHasBeenReferredToYou') : trLater('students:aTransactionHasBeenReferredToYou2'), body: trLater('students:requestNumberReason', { number: request.number, reason }), requestId });
      }
      return referral;
    });
  }

  // The receiving bodies have no accounts in the system, so the affairs staff member records their answer.
  async respond(referralId: string, dto: RespondReferralDto, user: AffairsUser) {
    return this.prisma.$transaction(async (tx) => {
      const referral = await tx.requestReferral.findUnique({ where: { id: referralId } });
      if (!referral) throw new NotFoundException(tr('students:theReferralDoesNotExist'));
      const request = await loadRequestForAction(tx as never, referral.requestId, user);
      if (referral.status !== 'PENDING') throw new BadRequestException(tr('students:thisReferralHasBeenAnsweredOrCancelled'));
      if (!outcomeAllowed(referral.mode, dto.outcome, referral.decisionAllowed)) throw new BadRequestException(tr('students:thisResponseDoesNotSuitTheReferral'));
      const note = (dto.note ?? '').trim();
      if (NOTE_REQUIRED_OUTCOMES.includes(dto.outcome) && !note) throw new BadRequestException(tr('students:enterTheReasonForRejectingOrNot'));
      const to = statusAfterResponse(referral.mode, dto.outcome);
      await tx.requestReferral.update({ where: { id: referralId }, data: { status: 'ANSWERED', outcome: dto.outcome as 'APPROVED', responseNote: note || null, respondedByUserId: user.id, respondedAt: new Date() } });
      await tx.studentRequest.update({ where: { id: referral.requestId }, data: { status: to, closedAt: isTerminal(to) ? new Date() : null } });
      const label = targetLabel(referral.target, referral.targetName);
      await tx.studentRequestEvent.create({ data: { requestId: referral.requestId, type: 'REFERRAL_ANSWERED', note: `رد ${label}: ${OUTCOME_LABEL[dto.outcome]}${note ? ' — ' + note : ''}`, visibleToStudent: false, actorUserId: user.id, staffId: request.assignedStaffId } });
      await tx.studentRequestEvent.create({ data: { requestId: referral.requestId, type: 'STATUS_CHANGED', fromStatus: 'REFERRED', toStatus: to, note: to === 'COMPLETED' ? 'نُفّذ الإجراء' : 'عاد الطلب إلى الموظف المختص', visibleToStudent: true, actorUserId: user.id, staffId: request.assignedStaffId } });
      await audit(tx, 'AFFAIRS_REFERRAL_ANSWERED', referral.requestId, user.id, { number: request.number, referralId, outcome: dto.outcome, note: note || undefined });
      const owner = await tx.student.findUnique({ where: { id: request.studentId }, select: { userId: true } });
      await notifyUsers(tx, [owner?.userId], { ...studentStatusMessage(request.number, to, null, true), requestId: referral.requestId });
      return { ok: true, status: to };
    });
  }

  async cancel(referralId: string, dto: CancelReferralDto, user: AffairsUser) {
    const why = dto.reason.trim();
    if (!why) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    return this.prisma.$transaction(async (tx) => {
      const referral = await tx.requestReferral.findUnique({ where: { id: referralId } });
      if (!referral) throw new NotFoundException(tr('students:theReferralDoesNotExist'));
      const request = await loadRequestForAction(tx as never, referral.requestId, user);
      if (referral.status !== 'PENDING') throw new BadRequestException(tr('students:aReferralThatIsNotPendingCannot'));
      await tx.requestReferral.update({ where: { id: referralId }, data: { status: 'CANCELLED', cancelReason: why } });
      await tx.studentRequest.update({ where: { id: referral.requestId }, data: { status: 'IN_PROGRESS' } });
      await tx.studentRequestEvent.create({ data: { requestId: referral.requestId, type: 'REFERRAL_CANCELLED', note: why, visibleToStudent: false, actorUserId: user.id, staffId: request.assignedStaffId } });
      await tx.studentRequestEvent.create({ data: { requestId: referral.requestId, type: 'STATUS_CHANGED', fromStatus: 'REFERRED', toStatus: 'IN_PROGRESS', note: 'عاد الطلب إلى الموظف المختص', visibleToStudent: true, actorUserId: user.id, staffId: request.assignedStaffId } });
      await audit(tx, 'AFFAIRS_REFERRAL_CANCELLED', referral.requestId, user.id, { number: request.number, referralId, reason: why });
      const owner = await tx.student.findUnique({ where: { id: request.studentId }, select: { userId: true } });
      await notifyUsers(tx, [owner?.userId], { ...studentStatusMessage(request.number, 'IN_PROGRESS', null, true), requestId: referral.requestId });
      return { ok: true };
    });
  }

  async list(query: ListReferralsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = 20;
    const where = query.status ? { status: query.status as 'PENDING' } : {};
    const [total, rows] = await Promise.all([
      this.prisma.requestReferral.count({ where }),
      this.prisma.requestReferral.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
        include: { request: { select: { id: true, number: true, status: true, service: { select: { nameAr: true } }, student: { select: { universityId: true, fullName: true, firstName: true, familyName: true } }, assignedStaff: { select: { user: { select: { displayName: true, username: true, email: true } } } } } } },
      }),
    ]);
    return {
      total, page, pageSize,
      items: rows.map((r) => ({
        id: r.id, mode: r.mode, target: r.target, targetName: r.targetName, targetLabel: targetLabel(r.target, r.targetName), reason: r.reason, requested: r.requested,
        dueAt: r.dueAt, status: r.status, outcome: r.outcome, responseNote: r.responseNote, respondedAt: r.respondedAt, createdAt: r.createdAt,
        requestId: r.request.id, requestNumber: r.request.number, requestStatus: r.request.status, serviceName: r.request.service.nameAr,
        studentName: r.request.student.fullName || `${r.request.student.firstName} ${r.request.student.familyName}`.trim(), studentUniversityId: r.request.student.universityId,
        originalStaff: r.request.assignedStaff ? (r.request.assignedStaff.user.displayName || r.request.assignedStaff.user.username || r.request.assignedStaff.user.email) : null,
      })),
    };
  }
}
