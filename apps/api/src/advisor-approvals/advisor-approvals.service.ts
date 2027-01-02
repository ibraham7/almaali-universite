import { tr, trLater } from '../i18n/index.js';
import { assertSemesterWritable } from '../academic-calendar/term-lock.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { LINKS, notifyAfter, notifyUsers } from '../notifications/notify.js';
import { StudentEnrollmentsService } from '../student-enrollments/student-enrollments.service.js';
import { UpdateAdvisorApprovalDto } from './dto/update-advisor-approval.dto.js';
import { RegistrationValidationService } from '../registration-validation/registration-validation.service.js';
import { nameWithCode } from '../courses/course-code.js';
import { cleanReason } from '../registration-periods/min-credits.js';

// خدمة التسجيل تُرجع الرفض كقيمة { success: false }. هنا يصبح خطأً صريحاً كي لا تعرضه الواجهة كنجاح.
function assertAccepted(result: unknown) {
  const refusal = result as { success?: boolean; errors?: string[] } | null;
  if (refusal?.success === false) throw new BadRequestException(refusal.errors);
}

@Injectable()
export class AdvisorApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentEnrollmentsService: StudentEnrollmentsService,
    private readonly validation: RegistrationValidationService,
  ) {}

  private readonly includeDetails = {
    enrollment: {
      include: {
        student: true,
        items: {
          where: { status: 'ACTIVE' },
          include: {
            course: true,
            section: {
              include: {
                schedules: true,
                teacher: true,
                classroom: true,
              },
            },
          },
        },
      },
    },
  } as const;

  private async enrichStudent<T extends {
    collegeId: string | null;
    departmentId: string | null;
    programId: string | null;
    studyPlanId: string | null;
    academicYearId: string | null;
    semesterId: string | null;
  }>(student: T) {
    const [
      college,
      department,
      program,
      studyPlan,
      academicYear,
      semester,
    ] = await Promise.all([
      student.collegeId
        ? this.prisma.college.findUnique({
            where: { id: student.collegeId },
          })
        : null,
      student.departmentId
        ? this.prisma.department.findUnique({
            where: { id: student.departmentId },
          })
        : null,
      student.programId
        ? this.prisma.program.findUnique({
            where: { id: student.programId },
          })
        : null,
      student.studyPlanId
        ? this.prisma.studyPlan.findUnique({
            where: { id: student.studyPlanId },
          })
        : null,
      student.academicYearId
        ? this.prisma.academicYear.findUnique({
            where: { id: student.academicYearId },
          })
        : null,
      student.semesterId
        ? this.prisma.semester.findUnique({
            where: { id: student.semesterId },
          })
        : null,
    ]);

    return {
      ...student,
      college,
      department,
      program,
      studyPlan,
      academicYear,
      semester,
    };
  }

  private async enrichApproval<T extends {
    enrollmentId: string;
    status: string;
    updatedAt: Date;
    enrollment: {
      student: {
        collegeId: string | null;
        departmentId: string | null;
        programId: string | null;
        studyPlanId: string | null;
        academicYearId: string | null;
        semesterId: string | null;
      };
    };
  }>(approval: T) {
    const [student, creditLoad] = await Promise.all([
      this.enrichStudent(approval.enrollment.student),
      // قرار سابق يُقاس على الحد الذي كان سارياً يوم اتخاذه.
      this.validation.creditLoad(approval.enrollmentId, approval.status === 'PENDING' ? undefined : approval.updatedAt),
    ]);

    return {
      ...approval,
      creditLoad,
      enrollment: {
        ...approval.enrollment,
        student,
      },
    };
  }

  private async getPendingOwnedApproval(
    approvalId: string,
    advisorId: string,
  ) {
    const approval = await this.prisma.advisorApproval.findUnique({
      where: { id: approvalId },
      include: {
        enrollment: {
          include: {
            student: true,
          },
        },
      },
    });

    if (!approval) {
      throw new NotFoundException(tr('students:theApprovalRequestDoesNotExist'));
    }

    if (approval.advisorId !== advisorId) {
      throw new ForbiddenException(
        tr('students:youCannotEditARequestThatBelongs'),
      );
    }

    if (
      approval.status !== 'PENDING' ||
      approval.enrollment.status !== 'PENDING'
    ) {
      throw new BadRequestException(
        tr('students:theRequestCanBeEditedOnlyWhile'),
      );
    }

    // الفصل المغلق أكاديميًا: تسجيلاته للعرض فقط.
    await assertSemesterWritable(this.prisma, approval.enrollment.semesterId, approval.enrollment.createdAt);

    return approval;
  }

  async findForAdvisor(advisorId: string) {
    const approvals = await this.prisma.advisorApproval.findMany({
      where: { advisorId },
      include: this.includeDetails,
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      approvals.map((approval) => this.enrichApproval(approval)),
    );
  }

  async findAll() {
    const approvals = await this.prisma.advisorApproval.findMany({
      include: this.includeDetails,
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      approvals.map((approval) => this.enrichApproval(approval)),
    );
  }

  async findOneForAdvisor(
    approvalId: string,
    advisorId: string,
  ) {
    const approval = await this.prisma.advisorApproval.findUnique({
      where: { id: approvalId },
      include: this.includeDetails,
    });

    if (!approval) {
      throw new NotFoundException(tr('students:theApprovalRequestDoesNotExist'));
    }

    if (approval.advisorId !== advisorId) {
      throw new ForbiddenException(
        tr('students:youCannotAccessARequestThatBelongs'),
      );
    }

    return this.enrichApproval(approval);
  }

  async findOne(approvalId: string) {
    const approval = await this.prisma.advisorApproval.findUnique({
      where: { id: approvalId },
      include: this.includeDetails,
    });

    if (!approval) {
      throw new NotFoundException(tr('students:theApprovalRequestDoesNotExist'));
    }

    return this.enrichApproval(approval);
  }

  async getAvailableCoursesForAdvisor(
    approvalId: string,
    advisorId: string,
  ) {
    const approval = await this.getPendingOwnedApproval(
      approvalId,
      advisorId,
    );

    const student = approval.enrollment.student;

    if (!student.studyPlanId || !student.academicYearId) {
      throw new BadRequestException(
        tr('students:theStudentsAcademicDetailsAreIncomplete'),
      );
    }

    const [studyPlan, academicYear] = await Promise.all([
      this.prisma.studyPlan.findUnique({
        where: { id: student.studyPlanId },
        include: {
          program: {
            include: {
              college: { include: { university: true } },
              department: {
                include: {
                  college: {
                    include: {
                      university: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.academicYear.findUnique({
        where: { id: student.academicYearId },
      }),
    ]);

    if (!studyPlan || !academicYear) {
      throw new BadRequestException(
        tr('students:theStudentsAcademicDetailsAreIncomplete'),
      );
    }

    const university = studyPlan.program.college?.university ?? studyPlan.program.department?.college.university;
    if (!university) throw new BadRequestException(tr('students:theCollegeLinkedToThePlanDoes'));

    const maxLevel =
      academicYear.levelNumber + university.allowedFutureYears;

    const currentItems = await this.prisma.enrollmentItem.findMany({
      where: { enrollmentId: approval.enrollmentId, status: 'ACTIVE' },
      select: { courseId: true },
    });

    const existingCourseIds = new Set(
      currentItems.map((item) => item.courseId),
    );

    const planCourses = await this.prisma.studyPlanCourse.findMany({
      where: {
        status: 'ACTIVE',
        studyPlanId: student.studyPlanId,
        academicYear: {
          levelNumber: {
            gte: academicYear.levelNumber,
            lte: maxLevel,
          },
        },
        course: {
          status: 'ACTIVE',
        },
      },
      include: {
        academicYear: true,
        semester: true,
        course: {
          include: {
            sections: {
              where: {
                status: 'OPEN',
              },
              include: {
                teacher: true,
                classroom: true,
                schedules: true,
              },
              orderBy: {
                sectionNumber: 'asc',
              },
            },
          },
        },
      },
      orderBy: [
        {
          academicYear: {
            levelNumber: 'asc',
          },
        },
        {
          semester: {
            semesterNumber: 'asc',
          },
        },
        {
          priority: 'asc',
        },
      ],
    });

    const courses = planCourses
      .filter(
        (planCourse) =>
          !existingCourseIds.has(planCourse.courseId),
      )
      .map((planCourse) => ({
        id: planCourse.course.id,
        code: planCourse.course.code,
        nameAr: planCourse.course.nameAr,
        credits: planCourse.creditsInPlan ?? planCourse.course.credits,
        academicYear: planCourse.academicYear,
        semester: planCourse.semester,
        sections: planCourse.course.sections.filter(
          (section) =>
            section.semesterId === planCourse.semesterId &&
            section.enrolledCount < section.maxCapacity,
        ),
      }))
      .filter((course) => course.sections.length > 0);

    // سبب المنع يظهر فور اختيار المقرر، بالفحص نفسه الذي يُطبَّق عند الإضافة.
    return Promise.all(courses.map(async (course) => ({
      ...course,
      blockedReason: (await this.validation.validatePrerequisites(approval.enrollmentId, course.id)).errors[0] ?? null,
    })));
  }

  async addCourse(
    approvalId: string,
    advisorId: string,
    courseId: string,
    sectionId: string,
  ) {
    const approval = await this.getPendingOwnedApproval(
      approvalId,
      advisorId,
    );

    await this.prisma.studentEnrollment.update({
      where: { id: approval.enrollmentId },
      data: { status: 'DRAFT' },
    });

    try {
      const result = await this.studentEnrollmentsService.addItem(
        {
          enrollmentId: approval.enrollmentId,
          courseId,
          sectionId,
        },
      );

      assertAccepted(result);

      await this.prisma.studentEnrollment.update({
        where: { id: approval.enrollmentId },
        data: { status: 'PENDING' },
      });

      await this.prisma.auditLog.create({
        data: {
          action: 'ADVISOR_ADD_REGISTRATION_COURSE',
          entity: 'StudentEnrollment',
          entityId: approval.enrollmentId,
          userId: advisorId,
          details: JSON.stringify({ courseId, sectionId }),
        },
      });

      await notifyAfter(this.prisma, [approval.enrollment.student.userId], async () => {
        const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { nameAr: true, code: true } });
        return { kind: 'REGISTRATION_COURSE_ADDED', title: trLater('academic:yourAdvisorAddedACourse'), body: course ? nameWithCode(course) : null, link: LINKS.studentRegistration };
      });

      return this.findOneForAdvisor(approvalId, advisorId);
    } finally {
      await this.prisma.studentEnrollment.updateMany({
        where: {
          id: approval.enrollmentId,
          status: 'DRAFT',
        },
        data: { status: 'PENDING' },
      });
    }
  }

  async removeCourse(
    approvalId: string,
    advisorId: string,
    enrollmentItemId: string,
  ) {
    const approval = await this.getPendingOwnedApproval(
      approvalId,
      advisorId,
    );

    const item = await this.prisma.enrollmentItem.findFirst({
      where: {
        id: enrollmentItemId,
        status: 'ACTIVE',
        enrollmentId: approval.enrollmentId,
      },
    });

    if (!item) {
      throw new NotFoundException(
        tr('students:theCourseIsNotPartOfThis'),
      );
    }

    await this.prisma.studentEnrollment.update({
      where: { id: approval.enrollmentId },
      data: { status: 'DRAFT' },
    });

    try {
      const result = await this.studentEnrollmentsService.dropItem(
        { enrollmentItemId },
        undefined,
        advisorId,
      );

      assertAccepted(result);

      await this.prisma.studentEnrollment.update({
        where: { id: approval.enrollmentId },
        data: { status: 'PENDING' },
      });

      await this.prisma.auditLog.create({
        data: {
          action: 'ADVISOR_REMOVE_REGISTRATION_COURSE',
          entity: 'StudentEnrollment',
          entityId: approval.enrollmentId,
          userId: advisorId,
          details: JSON.stringify({ enrollmentItemId }),
        },
      });

      return this.findOneForAdvisor(approvalId, advisorId);
    } finally {
      await this.prisma.studentEnrollment.updateMany({
        where: {
          id: approval.enrollmentId,
          status: 'DRAFT',
        },
        data: { status: 'PENDING' },
      });
    }
  }

  async cancelRegistration(
    approvalId: string,
    advisorId: string,
    note?: string,
  ) {
    const approval = await this.getPendingOwnedApproval(
      approvalId,
      advisorId,
    );

    await this.prisma.$transaction(async (tx) => {
      const items = await tx.enrollmentItem.findMany({
        where: { enrollmentId: approval.enrollmentId, status: 'ACTIVE' },
        select: {
          id: true,
          sectionId: true,
        },
      });

      for (const item of items) {
        await tx.courseSection.update({
          where: { id: item.sectionId },
          data: {
            enrolledCount: {
              decrement: 1,
            },
          },
        });
      }

      await tx.enrollmentItem.updateMany({
        where: { enrollmentId: approval.enrollmentId, status: 'ACTIVE' },
        data: {
          status: 'DROPPED',
          droppedAt: new Date(),
          droppedById: advisorId,
          dropReason: note?.trim() || 'إلغاء التسجيل من المشرف الأكاديمي',
        },
      });

      await tx.studentEnrollment.update({
        where: { id: approval.enrollmentId },
        data: { status: 'CANCELLED' },
      });

      await tx.advisorApproval.update({
        where: { id: approvalId },
        data: {
          status: 'REJECTED',
          note:
            note?.trim() ||
            'تم إلغاء التسجيل بواسطة المشرف الأكاديمي',
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'ADVISOR_CANCEL_REGISTRATION',
          entity: 'StudentEnrollment',
          entityId: approval.enrollmentId,
          userId: advisorId,
          details: JSON.stringify({
            note: note?.trim() || null,
          }),
        },
      });

      await notifyUsers(tx, [approval.enrollment.student.userId], {
        kind: 'REGISTRATION_CANCELLED',
        title: trLater('students:yourAdvisorCancelledYourRegistration'),
        body: note?.trim() || null,
        link: LINKS.studentRegistration,
      });
    });

    return this.findOneForAdvisor(approvalId, advisorId);
  }

  async updateDecision(
    approvalId: string,
    advisorId: string,
    dto: UpdateAdvisorApprovalDto,
  ) {
    const approval = await this.prisma.advisorApproval.findUnique({
      where: { id: approvalId },
      include: {
        enrollment: {
          include: {
            student: true,
          },
        },
      },
    });

    if (!approval) {
      throw new NotFoundException(tr('students:theApprovalRequestDoesNotExist'));
    }

    if (approval.advisorId !== advisorId) {
      throw new ForbiddenException(
        tr('students:youCannotDecideOnARequestThat'),
      );
    }

    if (approval.status !== 'PENDING') {
      throw new BadRequestException(
        tr('students:aDecisionHasAlreadyBeenMadeOn'),
      );
    }

    if (approval.enrollment.status !== 'PENDING') {
      throw new BadRequestException(
        tr('students:theStudentsRegistrationIsNoLongerWaiting'),
      );
    }

    await assertSemesterWritable(this.prisma, approval.enrollment.semesterId, approval.enrollment.createdAt);

    const note = dto.note?.trim() || null;

    if (dto.status === 'REJECTED' && !note) {
      throw new BadRequestException(tr('students:aRejectionReasonIsRequired'));
    }

    if (dto.status === 'APPROVED') {
      const errors = await this.validation.validateBeforeApproval(approval.enrollmentId);
      if (errors.length) throw new BadRequestException(errors);
    }

    const load = await this.validation.creditLoad(approval.enrollmentId);
    // موافقة على أقل من الحد الأدنى تحتاج سبباً: ما كتبه الطالب، وإلا ملاحظة المشرف (مثلاً حذف المشرف مقرراً).
    const belowMinReason = load.below ? approval.enrollment.belowMinReason ?? cleanReason(note) : null;
    if (dto.status === 'APPROVED' && load.below && !belowMinReason) {
      throw new BadRequestException(tr('students:belowMinNeedsNote', { registered: load.registered, min: load.min }));
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.advisorApproval.update({
        where: { id: approvalId },
        data: {
          status: dto.status,
          note,
        },
      });

      await tx.studentEnrollment.update({
        where: { id: approval.enrollmentId },
        data: { status: dto.status, ...(dto.status === 'APPROVED' ? { belowMinReason } : {}) },
      });

      await tx.auditLog.create({
        data: {
          action:
            dto.status === 'APPROVED'
              ? 'ADVISOR_APPROVE_REGISTRATION'
              : 'ADVISOR_REJECT_REGISTRATION',
          entity: 'AdvisorApproval',
          entityId: approvalId,
          userId: advisorId,
          details: JSON.stringify({
            enrollmentId: approval.enrollmentId,
            studentId: approval.enrollment.studentId,
            previousStatus: approval.status,
            newStatus: dto.status,
            note,
            ...(load.below ? { belowMin: { registered: load.registered, min: load.min, reason: belowMinReason } } : {}),
          }),
        },
      });

      await notifyUsers(tx, [approval.enrollment.student.userId], dto.status === 'APPROVED'
        ? { kind: 'REGISTRATION_APPROVED', title: trLater('students:yourAdvisorApprovedYourRegistration'), body: note, link: LINKS.studentRegistration }
        : { kind: 'REGISTRATION_REJECTED', title: trLater('students:yourAdvisorRejectedYourRegistration'), body: note, link: LINKS.studentRegistration });
    });

    return this.findOneForAdvisor(approvalId, advisorId);
  }
}
