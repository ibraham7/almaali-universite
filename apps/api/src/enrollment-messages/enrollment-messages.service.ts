import { tr, trLater } from '../i18n/index.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { LINKS, notifyAfter, studentLabel } from '../notifications/notify.js';

const preview = (text: string) => (text.length > 140 ? `${text.slice(0, 140)}…` : text);

@Injectable()
export class EnrollmentMessagesService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async getStudentEnrollmentByUserId(
    userId: string,
  ) {
    const student = await this.prisma.student.findFirst({
      where: { userId },
      select: {
        id: true,
        semesterId: true,
      },
    });

    if (!student) {
      throw new NotFoundException(tr('students:theStudentRecordDoesNotExist'));
    }

    if (!student.semesterId) {
      throw new BadRequestException(tr('students:theStudentIsNotLinkedToA'));
    }

    const enrollment = await this.prisma.studentEnrollment.findUnique({
      where: {
        studentId_semesterId: {
          studentId: student.id,
          semesterId: student.semesterId,
        },
      },
    });

    if (!enrollment) {
      throw new NotFoundException(tr('students:theStudentHasNoCurrentRegistrationRequest'));
    }

    return enrollment;
  }

  private async getAdvisorEnrollment(
    approvalId: string,
    advisorId: string,
  ) {
    const approval = await this.prisma.advisorApproval.findUnique({
      where: { id: approvalId },
      select: {
        enrollmentId: true,
        advisorId: true,
      },
    });

    if (!approval) {
      throw new NotFoundException(tr('students:theApprovalRequestDoesNotExist'));
    }

    if (approval.advisorId !== advisorId) {
      throw new ForbiddenException(
        tr('students:youCannotAccessTheConversationOfA'),
      );
    }

    return approval.enrollmentId;
  }

  private normalizeMessage(message: string) {
    const normalized = message.trim();

    if (!normalized) {
      throw new BadRequestException(tr('students:theMessageTextIsRequired'));
    }

    if (normalized.length > 2000) {
      throw new BadRequestException(
        tr('students:theMessageIsTooLongTheMaximum'),
      );
    }

    return normalized;
  }

  async getForStudent(userId: string) {
    const enrollment = await this.getStudentEnrollmentByUserId(userId);

    return this.prisma.enrollmentMessage.findMany({
      where: {
        enrollmentId: enrollment.id,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async sendForStudent(
    userId: string,
    message: string,
  ) {
    const enrollment = await this.getStudentEnrollmentByUserId(userId);

    const created = await this.prisma.enrollmentMessage.create({
      data: {
        enrollmentId: enrollment.id,
        senderUserId: userId,
        senderRole: 'STUDENT',
        message: this.normalizeMessage(message),
      },
    });

    // المشرف صاحب طلب التسجيل يصله إشعار بالرسالة.
    const approval = await this.prisma.advisorApproval.findFirst({ where: { enrollmentId: enrollment.id }, orderBy: { createdAt: 'desc' }, select: { advisorId: true } });
    await notifyAfter(this.prisma, [approval?.advisorId], async () => {
      const student = await this.prisma.student.findFirst({ where: { userId }, select: { fullName: true, firstName: true, middleName: true, familyName: true, universityId: true } });
      return { kind: 'ENROLLMENT_MESSAGE', title: trLater('common:newMessageFromStudent', { student: studentLabel(student) }), body: preview(created.message), link: LINKS.advisorRegistrations };
    });

    return created;
  }

  async getForAdvisor(
    approvalId: string,
    advisorId: string,
  ) {
    const enrollmentId = await this.getAdvisorEnrollment(
      approvalId,
      advisorId,
    );

    return this.prisma.enrollmentMessage.findMany({
      where: {
        enrollmentId,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async sendForAdvisor(
    approvalId: string,
    advisorId: string,
    message: string,
  ) {
    const enrollmentId = await this.getAdvisorEnrollment(
      approvalId,
      advisorId,
    );

    const created = await this.prisma.enrollmentMessage.create({
      data: {
        enrollmentId,
        senderUserId: advisorId,
        senderRole: 'ADVISOR',
        message: this.normalizeMessage(message),
      },
    });

    // الطالب صاحب التسجيل يصله إشعار برسالة مشرفه.
    const enrollment = await this.prisma.studentEnrollment.findUnique({ where: { id: enrollmentId }, select: { student: { select: { userId: true } } } });
    await notifyAfter(this.prisma, [enrollment?.student.userId], { kind: 'ENROLLMENT_MESSAGE', title: trLater('students:newMessageFromYourAcademicAdvisor'), body: preview(created.message), link: LINKS.studentRegistration });

    return created;
  }
}
