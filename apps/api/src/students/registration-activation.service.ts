import { Injectable } from '@nestjs/common';
import { missingRequiredInstallments, UNPAID_MESSAGE } from '../finance/finance-gate.js';
import { trLater } from '../i18n/index.js';
import { LINKS, notifyAfter } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StudentsService } from './students.service.js';

export interface Activation { activated: boolean; reason: string | null }

// تفعيل الطالب «قيد استكمال التسجيل» فور اكتمال شرطه المالي (سداد الدفعة الأولى أو الموافقة على استثنائه).
// من بلا خطة يُربط أولاً بخطة برنامجه المعتمدة. إذا تعذّر التفعيل يعود السبب ولا يتغير شيء.
@Injectable()
export class RegistrationActivationService {
  constructor(private readonly prisma: PrismaService, private readonly students: StudentsService) {}

  async activate(studentId: string, actorId: string): Promise<Activation> {
    const student = await this.prisma.student.findUnique({ where: { id: studentId }, select: { id: true, status: true, studyPlanId: true, semesterId: true, userId: true } });
    if (!student || student.status !== 'PENDING_REGISTRATION') return { activated: false, reason: null };
    if (!student.studyPlanId) {
      const result = await this.students.approveRegistrationAuto({ studentIds: [student.id] }, actorId);
      if (!result.approved) return { activated: false, reason: result.skipped[0]?.reason ?? null };
    } else {
      const unpaid = (await missingRequiredInstallments(this.prisma, [student.id], student.semesterId)).get(student.id);
      if (unpaid) return { activated: false, reason: UNPAID_MESSAGE(unpaid) };
      const moved = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.student.updateMany({ where: { id: student.id, status: 'PENDING_REGISTRATION' }, data: { status: 'CONTINUING' } });
        if (!count) return false;
        await tx.studentDataChange.create({ data: { studentId: student.id, field: 'status', oldValue: 'PENDING_REGISTRATION', newValue: 'CONTINUING', changedByUserId: actorId } });
        await tx.auditLog.create({ data: { action: 'STUDENT_ACTIVATED_BY_PAYMENT', entity: 'Student', entityId: student.id, userId: actorId, details: JSON.stringify({ semesterId: student.semesterId }) } });
        return true;
      });
      if (!moved) return { activated: false, reason: null };
    }
    await notifyAfter(this.prisma, [student.userId], { kind: 'REGISTRATION_ACTIVATED', title: trLater('students:registrationActivatedTitle'), body: trLater('students:registrationActivatedBody'), link: LINKS.studentRegistration });
    return { activated: true, reason: null };
  }
}
