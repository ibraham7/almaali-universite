import { tr, trLater } from '../i18n/index.js';
import { cleanReason, minCreditsFor } from '../registration-periods/min-credits.js';
import { periodGroupWhere, studentGroupOf } from '../registration-periods/student-group.js';
import { assertSemesterWritable, semesterLock } from '../academic-calendar/term-lock.js';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LINKS, notifyAfter, studentLabel } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateStudentEnrollmentDto } from './dto/create-student-enrollment.dto.js';
import { AddEnrollmentItemDto } from './dto/add-enrollment-item.dto.js';
import { RegistrationValidationService } from '../registration-validation/registration-validation.service.js';
import { DropEnrollmentItemDto } from './dto/drop-enrollment-item.dto.js';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { findSoleAdvisorForStudent, isProgramAllowedForAdvisor } from '../advisors/advisor-scope.js';
import { advisorStudentWhere } from '../affairs/advisor-scope.js';
import { effectiveCredits, effectivePrerequisites, placedOnly } from '../study-plans/plan-course-rules.js';
import { nameWithCode } from '../courses/course-code.js';
import { MY_REGISTER_BLOCKED_MESSAGE, REGISTER_BLOCKED_MESSAGE, canRegisterCourses, studyEnded } from '../students/student-status.js';
import { unpaidForRegistration } from '../finance/finance-gate.js';

@Injectable()
export class StudentEnrollmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: RegistrationValidationService,
    private readonly auditLogs: AuditLogsService,
  ) { }

  private async getStudentByUserId(userId: string) {
    return this.prisma.student.findFirst({
      where: {
        userId,
      },
    });
  }

  private async getOwnedEnrollment(
    userId: string,
    enrollmentId: string,
  ) {
    return this.prisma.studentEnrollment.findFirst({
      where: {
        id: enrollmentId,
        student: {
          userId,
        },
      },
      include: {
        student: true,
      },
    });
  }

  private async getStudentForAdvisorRegistration(universityId: string, actorId: string, role = 'ADVISOR') {
    const student = await this.prisma.student.findUnique({
      where: { universityId },
      select: { id: true, universityId: true, firstName: true, middleName: true, familyName: true, collegeId: true, departmentId: true, programId: true, studyPlanId: true, academicYearId: true, semesterId: true, advisorId: true, status: true },
    });
    if (!student) throw new NotFoundException(tr('students:noStudentWasFoundWithThisUniversity'));
    if (role === 'ADVISOR') {
      const inScope = student.advisorId === actorId
        || (student.programId ? await isProgramAllowedForAdvisor(this.prisma, actorId, student.programId) : false);
      if (!inScope) throw new ForbiddenException(tr('students:thisStudentIsOutsideTheSpecializationsAssigned'));
    }
    if (!student.studyPlanId || !student.academicYearId) throw new ForbiddenException(tr('students:theStudentsPlanOrStudyLevelDetails'));
    return student;
  }

  async getAdvisorRegistrationCatalog(universityId: string, advisorId: string, role = 'ADVISOR') {
    const student = await this.getStudentForAdvisorRegistration(universityId, advisorId, role);
    const [plan, level] = await Promise.all([
      this.prisma.studyPlan.findUnique({
        where: { id: student.studyPlanId! },
        select: {
          id: true,
          nameAr: true,
          program: {
            select: {
              nameAr: true,
              college: { select: { nameAr: true, university: { select: { allowedFutureYears: true } } } },
              department: {
                select: {
                  nameAr: true,
                  college: {
                    select: {
                      nameAr: true,
                      university: { select: { allowedFutureYears: true } },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.academicYear.findUnique({ where: { id: student.academicYearId! }, select: { levelNumber: true, studyPlanId: true } }),
    ]);
    if (!plan || !level || level.studyPlanId !== plan.id) throw new ForbiddenException(tr('students:thePlanOrStudyLevelIsNot'));
    const planCollege = plan.program.college ?? plan.program.department?.college;
    if (!planCollege) throw new ForbiddenException(tr('students:theCollegeLinkedToThePlanDoes'));
    const maxLevel = level.levelNumber + (planCollege.university.allowedFutureYears ?? 0);
    const courses = placedOnly(await this.prisma.studyPlanCourse.findMany({
      where: { studyPlanId: plan.id, status: 'ACTIVE', academicYear: { levelNumber: { gte: level.levelNumber, lte: maxLevel } }, course: { status: 'ACTIVE' } },
      include: { academicYear: true, semester: true, prerequisites: { where: { isActive: true }, include: { prerequisite: true } }, course: { include: { prerequisites: { include: { prerequisite: true } }, sections: { include: { teacher: true, classroom: true, schedules: true } } } } },
      orderBy: [{ academicYear: { levelNumber: 'asc' } }, { semester: { semesterNumber: 'asc' } }, { priority: 'asc' }],
    }));
    // معلومات تُستخدم لتنبيه المشرف فور اختيار المقرر (الحد الأقصى للساعات والمتطلبات السابقة)
    const semesterIds = [...new Set(courses.map((item) => item.semesterId))];
    const now = new Date();
    const group = await studentGroupOf(this.prisma, student.id, semesterIds[0]);
    const [periods, enrollments] = await Promise.all([
      this.prisma.registrationPeriod.findMany({
        where: { semesterId: { in: semesterIds }, startDateTime: { lte: now }, endDateTime: { gte: now }, ...periodGroupWhere(group) },
        orderBy: { startDateTime: 'desc' },
        select: { semesterId: true, minCredits: true, maxCredits: true },
      }),
      this.prisma.studentEnrollment.findMany({
        where: { studentId: student.id, status: { notIn: ['CANCELLED', 'DROPPED'] } },
        select: { semesterId: true, items: { where: { status: 'ACTIVE' }, select: { courseId: true, course: { select: { credits: true } } } } },
      }),
    ]);
    // ساعات المقرر كما هي في خطة الطالب (creditsInPlan إن وُجدت)
    const creditsByCourse = new Map(courses.map((item) => [item.courseId, effectiveCredits(item)]));
    const semesterLimits = Object.fromEntries(await Promise.all(semesterIds.map(async (semesterId) => {
      const period = periods.find((item) => item.semesterId === semesterId);
      const maxCredits = period?.maxCredits ?? null;
      const minCredits = await minCreditsFor(this.prisma, semesterId, period?.minCredits);
      const registeredCredits = enrollments.filter((e) => e.semesterId === semesterId).flatMap((e) => e.items).reduce((sum, item) => sum + (creditsByCourse.get(item.courseId) ?? item.course.credits), 0);
      return [semesterId, { minCredits, maxCredits, registeredCredits }];
    })));
    const missingFor = (courseId: string, semesterId: string, prerequisites: Array<{ prerequisiteId: string; prerequisite: { code: string; nameAr: string } }>) => {
      const previous = new Set(enrollments.filter((e) => e.semesterId !== semesterId).flatMap((e) => e.items.map((item) => item.courseId)));
      return prerequisites.filter((item) => !previous.has(item.prerequisiteId)).map((item) => item.prerequisite.nameAr);
    };
    return {
      student: { id: student.id, universityId: student.universityId, name: [student.firstName, student.middleName, student.familyName].filter(Boolean).join(' '), programId: student.programId },
      plan: { id: plan.id, nameAr: plan.nameAr, programName: plan.program.nameAr, departmentName: plan.program.department?.nameAr ?? null, collegeName: planCollege.nameAr },
      semesterLimits,
      registrationBlocked: canRegisterCourses(student.status) ? null : REGISTER_BLOCKED_MESSAGE(student.status),
      unpaidInstallments: await unpaidForRegistration(this.prisma, student.id, student.semesterId),
      courses: courses.map((item) => ({ ...item, missingPrerequisites: missingFor(item.course.id, item.semesterId, effectivePrerequisites(item).map((prerequisite) => ({ prerequisiteId: prerequisite.id, prerequisite: { code: prerequisite.code ?? '', nameAr: prerequisite.nameAr } }))), course: { ...item.course, credits: effectiveCredits(item), sections: item.course.sections.filter((section) => section.semesterId === item.semesterId) } })),
    };
  }

  // Items created by an operation that then failed are kept as VOID (never deleted) and the seat is released.
  private async voidItems(itemIds: string[]) {
    if (!itemIds.length) return;
    const items = await this.prisma.enrollmentItem.findMany({ where: { id: { in: itemIds }, status: 'ACTIVE' }, select: { id: true, sectionId: true } });
    await this.prisma.$transaction([
      this.prisma.enrollmentItem.updateMany({ where: { id: { in: items.map((item) => item.id) } }, data: { status: 'VOID', droppedAt: new Date(), dropReason: 'تراجع تلقائي بسبب فشل العملية' } }),
      ...items.map((item) => this.prisma.courseSection.update({ where: { id: item.sectionId }, data: { enrolledCount: { decrement: 1 } } })),
    ]);
  }

  async registerDirectlyByAdvisor(universityId: string, advisorId: string, items: Array<{ courseId: string; sectionId: string }>, role = 'ADVISOR', reason?: string) {
    const student = await this.getStudentForAdvisorRegistration(universityId, advisorId, role);
    if (!canRegisterCourses(student.status)) return { success: false, errors: [REGISTER_BLOCKED_MESSAGE(student.status)] };
    if (!items.length) return { success: false, errors: [tr('students:selectAtLeastOneCourse')] };
    const sections = await Promise.all(items.map(({ sectionId }) => this.prisma.courseSection.findUnique({ where: { id: sectionId }, select: { id: true, semesterId: true } })));
    if (sections.some((section) => !section)) return { success: false, errors: [tr('students:aSelectedSectionDoesNotExist')] };
    const semesterIds = new Set(sections.map((section) => section!.semesterId));
    if (semesterIds.size !== 1) return { success: false, errors: [tr('students:registerOneSemesterAtATime')] };
    const semesterId = sections[0]!.semesterId;
    const lockedTerm = await semesterLock(this.prisma, semesterId);
    if (lockedTerm) return { success: false, errors: [tr('students:registrationTermClosed', { term: lockedTerm })] };
    const period = await this.prisma.registrationPeriod.findFirst({
      where: { semesterId, startDateTime: { lte: new Date() }, endDateTime: { gte: new Date() }, ...periodGroupWhere(await studentGroupOf(this.prisma, student.id, semesterId)) },
      orderBy: { startDateTime: 'desc' },
      select: { id: true },
    });
    if (!period) return { success: false, errors: [tr('students:semesterRegistrationPeriodClosed')] };

    let enrollment = await this.prisma.studentEnrollment.findUnique({ where: { studentId_semesterId: { studentId: student.id, semesterId } } });
    if (enrollment && enrollment.status !== 'DRAFT') return { success: false, errors: [tr('students:submittedRegistrationExists')] };
    if (!enrollment) enrollment = await this.prisma.studentEnrollment.create({ data: { studentId: student.id, semesterId } });

    const createdItemIds: string[] = [];
    for (const item of items) {
      try {
        const added = await this.addItem({ enrollmentId: enrollment.id, ...item }, undefined, advisorId);
        if (added && typeof added === 'object' && 'success' in added && added.success === false) {
          await this.voidItems(createdItemIds);
          return added;
        }
        if (added && typeof added === 'object' && 'id' in added && typeof added.id === 'string') createdItemIds.push(added.id);
      } catch (error) {
        await this.voidItems(createdItemIds);
        throw error;
      }
    }
    const result = await this.confirm(enrollment.id, advisorId, true, undefined, reason);
    // لم يثبت التسجيل: تُلغى المواد التي أضافتها هذه المحاولة كي يعيدها من جديد بلا تعارض.
    if ('success' in result && result.success === false) await this.voidItems(createdItemIds);
    return result;
  }

  async getMyRegistration(userId: string) {
    const student = await this.getStudentByUserId(userId);

    if (!student) {
      return {
        success: false,
        errors: ['Student record not found'],
      };
    }

    if (!student.studyPlanId) {
      return {
        success: false,
        errors: [tr(student.status === 'PENDING_REGISTRATION' ? 'students:planLockedPending' : 'students:accountHasNoStudyPlan')],
      };
    }

    if (!student.academicYearId) {
      return {
        success: false,
        errors: [tr('students:accountHasNoLevel')],
      };
    }

    if (!student.semesterId) {
      return {
        success: false,
        errors: [tr('students:accountHasNoSemester')],
      };
    }

    const [
      studyPlan,
      academicYear,
      semester,
      registrationPeriod,
      enrollment,
    ] = await Promise.all([
      this.prisma.studyPlan.findUnique({
        where: {
          id: student.studyPlanId,
        },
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
        where: {
          id: student.academicYearId,
        },
      }),

      this.prisma.semester.findUnique({
        where: {
          id: student.semesterId,
        },
      }),

      studentGroupOf(this.prisma, student.id, student.semesterId).then((group) => this.prisma.registrationPeriod
        .findFirst({
          where: {
            semesterId: student.semesterId!,
            startDateTime: { lte: new Date() },
            endDateTime: { gte: new Date() },
            ...periodGroupWhere(group),
          },
          orderBy: {
            startDateTime: 'desc',
          },
        })
        .then(
          (activePeriod) =>
            activePeriod ??
            this.prisma.registrationPeriod.findFirst({
              where: {
                semesterId: student.semesterId!,
                ...periodGroupWhere(group),
              },
              orderBy: {
                startDateTime: 'desc',
              },
            }),
        )),

      this.prisma.studentEnrollment.findUnique({
        where: {
          studentId_semesterId: {
            studentId: student.id,
            semesterId: student.semesterId,
          },
        },
        include: {
          items: {
            where: { status: 'ACTIVE' },
            include: {
              course: true,
              section: {
                include: {
                  teacher: true,
                  classroom: true,
                  schedules: true,
                },
              },
            },
            orderBy: {
              createdAt: 'asc',
            },
          },
          approvals: true,
        },
      }),
    ]);

    if (!studyPlan) {
      return {
        success: false,
        errors: ['Study plan not found'],
      };
    }

    if (!academicYear) {
      return {
        success: false,
        errors: ['Academic level not found'],
      };
    }

    if (!semester) {
      return {
        success: false,
        errors: ['Semester not found'],
      };
    }

    const university = studyPlan.program.college?.university ?? studyPlan.program.department?.college.university;
    if (!university) return { success: false, errors: ['College settings are not configured'] };

    const maxAllowedLevelNumber =
      academicYear.levelNumber +
      university.allowedFutureYears;

    const rawPlanCourses =
      placedOnly(await this.prisma.studyPlanCourse.findMany({
        where: {
          status: 'ACTIVE',
          studyPlanId: student.studyPlanId,
          course: {
            status: 'ACTIVE',
          },
        },
        include: {
          course: {
            include: {
              prerequisites: {
                include: {
                  prerequisite: true,
                },
              },
              sections: {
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
          academicYear: true,
          semester: true,
          prerequisites: { where: { isActive: true }, include: { prerequisite: true } },
        },
      }));

    const priorCourseIds = rawPlanCourses
      .filter((item) => item.academicYear.levelNumber < academicYear.levelNumber)
      .map((item) => item.courseId);
    const priorResults = priorCourseIds.length
      ? await this.prisma.courseResult.findMany({
          where: { studentId: student.id, courseId: { in: priorCourseIds } },
          select: { courseId: true, passed: true },
        })
      : [];
    const priorResultByCourse = new Map<string, { attempted: boolean; passed: boolean }>();
    for (const result of priorResults) {
      const prior = priorResultByCourse.get(result.courseId) ?? { attempted: false, passed: false };
      prior.attempted = true;
      prior.passed ||= result.passed;
      priorResultByCourse.set(result.courseId, prior);
    }

    const planCourses =
      rawPlanCourses
        .map((planCourse) => ({
          ...planCourse,
          retakeStatus: planCourse.academicYear.levelNumber >= academicYear.levelNumber
            ? (planCourse.academicYear.levelNumber > academicYear.levelNumber ? 'FUTURE' : 'CURRENT')
            : (priorResultByCourse.get(planCourse.courseId)?.passed ? 'PASSED' : priorResultByCourse.get(planCourse.courseId)?.attempted ? 'FAILED' : 'NOT_TAKEN'),
          retakeAllowed: planCourse.academicYear.levelNumber < academicYear.levelNumber
            ? !!priorResultByCourse.get(planCourse.courseId)?.attempted && !priorResultByCourse.get(planCourse.courseId)?.passed
            : planCourse.academicYear.levelNumber <= maxAllowedLevelNumber,
          // مستوى أعلى من المسموح: يراه الطالب ولا يسجّله.
          viewOnly: planCourse.academicYear.levelNumber > maxAllowedLevelNumber,
          course: {
            ...planCourse.course,
            // الساعات والمتطلبات السابقة كما هي في خطة الطالب (الخاصة بالخطة إن عُرّفت وإلا العامة)
            credits: effectiveCredits(planCourse),
            prerequisites: effectivePrerequisites(planCourse).map((prerequisite) => ({ prerequisiteId: prerequisite.id, prerequisite })),
            sections:
              planCourse.academicYear.levelNumber > maxAllowedLevelNumber ? [] : planCourse.course.sections.filter(
                (section) =>
                  section.semesterId === (planCourse.academicYear.levelNumber < academicYear.levelNumber ? student.semesterId : planCourse.semesterId),
              ),
          },
        }))
        .sort(
          (a, b) =>
            a.academicYear.levelNumber -
            b.academicYear.levelNumber ||
            a.semester.semesterNumber -
            b.semester.semesterNumber ||
            a.priority - b.priority,
        );

    const now = new Date();

    // المتخرج والمنسحب ومن في حكمهم: لا تُعرض مقررات للتسجيل، بل سبب المنع وسجله الدراسي.
    const registrationBlocked = canRegisterCourses(student.status) ? null : MY_REGISTER_BLOCKED_MESSAGE(student.status);
    const registrationOpen =
      !registrationBlocked &&
      !!registrationPeriod &&
      registrationPeriod.startDateTime <= now &&
      registrationPeriod.endDateTime >= now;

    // ساعات المقرر كما هي في خطة الطالب، مثل حساب الحد الأدنى والأعلى عند التثبيت.
    const creditsInPlan = new Map(rawPlanCourses.map((row) => [row.courseId, effectiveCredits(row)]));
    const totalRegisteredCredits =
      enrollment?.items.reduce(
        (total, item) =>
          total + (creditsInPlan.get(item.courseId) ?? item.course.credits),
        0,
      ) ?? 0;
    const minCredits = await minCreditsFor(this.prisma, student.semesterId, registrationPeriod?.minCredits);
    const unpaidInstallments = registrationBlocked ? [] : await unpaidForRegistration(this.prisma, student.id, student.semesterId);

    return {
      success: true,
      student,
      studyPlan,
      academicYear,
      semester,
      registrationPeriod: registrationBlocked || !registrationPeriod ? null : { ...registrationPeriod, minCredits },
      registrationOpen,
      registrationBlocked: student.status === 'PENDING_REGISTRATION' ? tr('students:planLockedPending') : registrationBlocked,
      // الخطة محجوبة عمّن لم يسدّد الدفعة المطلوبة للتسجيل.
      planCourses: registrationBlocked || unpaidInstallments.length ? [] : planCourses,
      // من انتهت دراسته ليس له تسجيل ولا جدول حالي.
      enrollment: studyEnded(student.status) ? null : enrollment,
      totalRegisteredCredits: studyEnded(student.status) ? 0 : totalRegisteredCredits,
      unpaidInstallments,
      registrationSettings: {
        minGpaForFutureYears: Number(
          university.minGpaForFutureYears,
        ),
        allowedFutureYears:
          university.allowedFutureYears,
        requiredElectiveCredits:
          university.requiredElectiveCredits,
        currentLevelNumber:
          academicYear.levelNumber,
        maxAllowedLevelNumber,
      },
    };
  }

  async createMyEnrollment(userId: string) {
    const student = await this.getStudentByUserId(userId);

    if (!student) {
      return {
        success: false,
        errors: ['Student record not found'],
      };
    }

    if (!canRegisterCourses(student.status)) return { success: false, errors: [MY_REGISTER_BLOCKED_MESSAGE(student.status)] };

    if (!student.semesterId) {
      return {
        success: false,
        errors: [tr('students:accountHasNoSemester')],
      };
    }

    const existingEnrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          studentId_semesterId: {
            studentId: student.id,
            semesterId: student.semesterId,
          },
        },
        include: {
          items: {
            where: { status: 'ACTIVE' },
            include: {
              course: true,
              section: {
                include: {
                  schedules: true,
                },
              },
            },
          },
          approvals: true,
        },
      });

    if (existingEnrollment) {
      return existingEnrollment;
    }

    const now = new Date();

    const registrationPeriod =
      await this.prisma.registrationPeriod.findFirst({
        where: {
          semesterId: student.semesterId,
          startDateTime: {
            lte: now,
          },
          endDateTime: {
            gte: now,
          },
          ...periodGroupWhere(await studentGroupOf(this.prisma, student.id, student.semesterId)),
        },
        orderBy: {
          startDateTime: 'desc',
        },
      });

    if (!registrationPeriod) {
      return {
        success: false,
        errors: [tr('students:registrationPeriodClosedNow')],
      };
    }

    const lockedTerm = await semesterLock(this.prisma, student.semesterId);
    if (lockedTerm) return { success: false, errors: [tr('students:registrationTermClosed', { term: lockedTerm })] };

    const enrollment =
      await this.prisma.studentEnrollment.create({
        data: {
          studentId: student.id,
          semesterId: student.semesterId,
        },
        include: {
          items: {
            where: { status: 'ACTIVE' },
            include: {
              course: true,
              section: {
                include: {
                  schedules: true,
                },
              },
            },
          },
          approvals: true,
        },
      });

    await this.auditLogs.create({
      action: 'CREATE_REGISTRATION',
      entity: 'StudentEnrollment',
      entityId: enrollment.id,
      userId,
      details: JSON.stringify({
        studentId: student.id,
        semesterId: student.semesterId,
      }),
    });

    return enrollment;
  }

  async addMyItem(
    userId: string,
    courseId: string,
    sectionId: string,
  ) {
    const student = await this.getStudentByUserId(userId);

    if (!student) {
      return {
        success: false,
        errors: ['Student record not found'],
      };
    }

    if (!canRegisterCourses(student.status)) return { success: false, errors: [MY_REGISTER_BLOCKED_MESSAGE(student.status)] };

    if (!student.semesterId) {
      return {
        success: false,
        errors: [tr('students:accountHasNoSemester')],
      };
    }

    let enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          studentId_semesterId: {
            studentId: student.id,
            semesterId: student.semesterId,
          },
        },
      });

    if (!enrollment) {
      const now = new Date();

      const registrationPeriod =
        await this.prisma.registrationPeriod.findFirst({
          where: {
            semesterId: student.semesterId,
            startDateTime: {
              lte: now,
            },
            endDateTime: {
              gte: now,
            },
            ...periodGroupWhere(await studentGroupOf(this.prisma, student.id, student.semesterId)),
          },
          orderBy: {
            startDateTime: 'desc',
          },
        });

      if (!registrationPeriod) {
        return {
          success: false,
          errors: [tr('students:registrationPeriodClosedNow')],
        };
      }

      const lockedTerm = await semesterLock(this.prisma, student.semesterId);
      if (lockedTerm) return { success: false, errors: [tr('students:registrationTermClosed', { term: lockedTerm })] };

      enrollment =
        await this.prisma.studentEnrollment.create({
          data: {
            studentId: student.id,
            semesterId: student.semesterId,
          },
        });

      await this.auditLogs.create({
        action: 'CREATE_REGISTRATION',
        entity: 'StudentEnrollment',
        entityId: enrollment.id,
        userId,
        details: JSON.stringify({
          studentId: student.id,
          semesterId: student.semesterId,
        }),
      });
    }

    return this.addItem(
      {
        enrollmentId: enrollment.id,
        courseId,
        sectionId,
      },
      userId,
    );
  }

  async confirmMyEnrollment(userId: string, reason?: string) {
    const student = await this.getStudentByUserId(userId);

    if (!student) {
      return {
        success: false,
        errors: ['Student record not found'],
      };
    }

    if (!student.semesterId) {
      return {
        success: false,
        errors: [tr('students:accountHasNoSemester')],
      };
    }

    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          studentId_semesterId: {
            studentId: student.id,
            semesterId: student.semesterId,
          },
        },
      });

    if (!enrollment) {
      return {
        success: false,
        errors: ['Enrollment not found'],
      };
    }

    return this.confirm(enrollment.id, userId, false, undefined, reason);
  }

  async dropMyItem(
    userId: string,
    enrollmentItemId: string,
  ) {
    const item =
      await this.prisma.enrollmentItem.findFirst({
        where: {
          id: enrollmentItemId,
          status: 'ACTIVE',
          enrollment: {
            student: {
              userId,
            },
          },
        },
      });

    if (!item) {
      return {
        success: false,
        errors: [
          'Enrollment item not found or does not belong to the current student',
        ],
      };
    }

    return this.dropItem(
      {
        enrollmentItemId,
      },
      userId,
    );
  }

  async create(dto: CreateStudentEnrollmentDto, actorUserId?: string) {
    await assertSemesterWritable(this.prisma, dto.semesterId);
    const enrollment = await this.prisma.studentEnrollment.create({
      data: {
        studentId: dto.studentId,
        semesterId: dto.semesterId,
      },
      include: {
        items: {
          where: { status: 'ACTIVE' },
          include: {
            course: true,
            section: true,
          },
        },
        approvals: true,
      },
    });

    await this.auditLogs.create({
      action: 'CREATE_ENROLLMENT',
      entity: 'StudentEnrollment',
      entityId: enrollment.id,
      userId: actorUserId,
      details: JSON.stringify({
        studentId: dto.studentId,
        semesterId: dto.semesterId,
      }),
    });

    return enrollment;
  }

  async addItem(
    dto: AddEnrollmentItemDto,
    userId?: string,
    actorUserId?: string,
  ) {
    if (userId) {
      const ownedEnrollment =
        await this.getOwnedEnrollment(
          userId,
          dto.enrollmentId,
        );

      if (!ownedEnrollment) {
        return {
          success: false,
          errors: [
            'Enrollment does not belong to the current student',
          ],
        };
      }
    }

    const editableValidation =
      await this.validation.validateEnrollmentEditable(
        dto.enrollmentId,
      );

    if (!editableValidation.valid) {
      return {
        success: false,
        errors: editableValidation.errors,
      };
    }

    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: dto.enrollmentId,
        },
        select: {
          id: true,
          semesterId: true,
        },
      });

    if (!enrollment) {
      return {
        success: false,
        errors: ['Enrollment not found'],
      };
    }

    const periodValidation =
      await this.validation.validateRegistrationPeriod(
        dto.enrollmentId,
      );

    if (!periodValidation.valid) {
      return {
        success: false,
        errors: periodValidation.errors,
      };
    }

    const eligibilityValidation =
      await this.validation.validateCourseEligibility(
        dto.enrollmentId,
        dto.courseId,
        dto.sectionId,
      );

    if (!eligibilityValidation.valid) {
      return {
        success: false,
        errors: eligibilityValidation.errors,
      };
    }

    const targetSemesterId =
      eligibilityValidation.planCourse?.semesterId;

    if (!targetSemesterId) {
      return {
        success: false,
        errors: [
          'Course placement semester could not be resolved',
        ],
      };
    }

    const sectionValidation =
      await this.validation.validateSection(
        dto.sectionId,
        targetSemesterId,
      );

    if (!sectionValidation.valid) {
      return {
        success: false,
        errors: sectionValidation.errors,
      };
    }

    const sectionCourseValidation =
      await this.validation.validateSectionCourse(
        dto.sectionId,
        dto.courseId,
      );

    if (!sectionCourseValidation.valid) {
      return {
        success: false,
        errors: sectionCourseValidation.errors,
      };
    }

    const existingItem =
      await this.prisma.enrollmentItem.findFirst({
        where: {
          enrollmentId: dto.enrollmentId,
          courseId: dto.courseId,
        },
      });

    if (existingItem?.status === 'ACTIVE') {
      return {
        success: false,
        errors: ['Course is already registered'],
      };
    }

    const prerequisiteValidation =
      await this.validation.validatePrerequisites(
        dto.enrollmentId,
        dto.courseId,
      );

    if (!prerequisiteValidation.valid) {
      return {
        success: false,
        errors: prerequisiteValidation.errors,
      };
    }

    const timeConflictValidation =
      await this.validation.validateTimeConflict(
        dto.enrollmentId,
        dto.sectionId,
      );

    if (!timeConflictValidation.valid) {
      return {
        success: false,
        errors: timeConflictValidation.errors,
      };
    }

    const maxCreditsValidation =
      await this.validation.validateMaxCredits(
        dto.enrollmentId,
        dto.courseId,
      );

    if (!maxCreditsValidation.valid) {
      return {
        success: false,
        errors: maxCreditsValidation.errors,
      };
    }

    const enrollmentItem =
      await this.prisma.$transaction(
        async (tx) => {
          const freshSection =
            await tx.courseSection.findUnique({
              where: {
                id: dto.sectionId,
              },
            });

          if (!freshSection) {
            throw new Error('Section not found');
          }

          if (freshSection.status !== 'OPEN') {
            throw new Error('Section is closed');
          }

          if (
            freshSection.enrolledCount >=
            freshSection.maxCapacity
          ) {
            throw new Error('Section is full');
          }

          const reservation = await tx.courseSection.updateMany({
            where: {
              id: dto.sectionId,
              status: 'OPEN',
              enrolledCount: { lt: freshSection.maxCapacity },
            },
            data: { enrolledCount: { increment: 1 } },
          });

          if (reservation.count !== 1) {
            throw new Error('Section is full');
          }

          // The (enrollment, course) pair is unique: a course the student dropped earlier is brought
          // back on its old row (the earlier drop stays in the audit log).
          const include = {
                course: true,
                section: {
                  include: {
                    schedules: true,
                  },
                },
              };
          const createdItem = existingItem
            ? await tx.enrollmentItem.update({
              where: { id: existingItem.id },
              data: {
                status: 'ACTIVE',
                sectionId: dto.sectionId,
                droppedAt: null,
                droppedById: null,
                dropReason: null,
              },
              include,
            })
            : await tx.enrollmentItem.create({
              data: {
                enrollmentId: dto.enrollmentId,
                courseId: dto.courseId,
                sectionId: dto.sectionId,
              },
              include: {
                course: true,
                section: {
                  include: {
                    schedules: true,
                  },
                },
              },
            });

          return createdItem;
        },
      );

    await this.auditLogs.create({
      action: 'ADD_COURSE',
      entity: 'EnrollmentItem',
      entityId: enrollmentItem.id,
      userId: actorUserId ?? userId,
      details: JSON.stringify({
        enrollmentId: dto.enrollmentId,
        courseId: dto.courseId,
        sectionId: dto.sectionId,
      }),
    });

    return enrollmentItem;
  }

  async confirm(
    enrollmentId: string,
    userId?: string,
    bypassAdvisorApproval = false,
    actorUserId?: string,
    reason?: string,
  ) {
    if (userId && !bypassAdvisorApproval) {
      const ownedEnrollment =
        await this.getOwnedEnrollment(
          userId,
          enrollmentId,
        );

      if (!ownedEnrollment) {
        return {
          success: false,
          errors: [
            'Enrollment does not belong to the current student',
          ],
        };
      }
    }

    const editableValidation =
      await this.validation.validateEnrollmentEditable(
        enrollmentId,
      );

    if (!editableValidation.valid) {
      return {
        success: false,
        errors: editableValidation.errors,
      };
    }

    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: enrollmentId,
        },
        include: {
          student: true,
          items: {
            where: { status: 'ACTIVE' },
            include: {
              course: true,
            },
          },
        },
      });

    if (!enrollment) {
      return {
        success: false,
        errors: ['Enrollment not found'],
      };
    }

    const periodValidation =
      await this.validation.validateRegistrationPeriod(
        enrollmentId,
      );

    if (!periodValidation.valid) {
      return {
        success: false,
        errors: periodValidation.errors,
      };
    }

    // أقل من الحد الأدنى: لا يُرفض التسجيل، بل يلزمه سبب مكتوب ويُحال إلى المشرف الأكاديمي.
    const load = await this.validation.creditLoad(enrollmentId);
    const belowMinReason = load.below ? cleanReason(reason) : null;
    if (load.below && !belowMinReason) {
      return {
        success: false,
        code: 'BELOW_MIN',
        minCredits: load.min,
        registeredCredits: load.registered,
        errors: [tr('students:belowMinNeedsReason', { registered: load.registered, min: load.min, missing: load.min - load.registered })],
      };
    }

    for (const item of enrollment.items) {
      const eligibilityValidation =
        await this.validation.validateCourseEligibility(
          enrollmentId,
          item.courseId,
          item.sectionId,
        );

      if (!eligibilityValidation.valid) {
        return {
          success: false,
          errors: eligibilityValidation.errors.map((error) => `${nameWithCode(item.course)}: ${error}`),
        };
      }

      const targetSemesterId =
        eligibilityValidation.planCourse?.semesterId;

      if (!targetSemesterId) {
        return {
          success: false,
          errors: [
            'Course placement semester could not be resolved',
          ],
        };
      }

      const sectionValidation =
        await this.validation.validateSection(
          item.sectionId,
          targetSemesterId,
          true,
        );

      if (!sectionValidation.valid) {
        return {
          success: false,
          errors: sectionValidation.errors,
        };
      }

      const sectionCourseValidation =
        await this.validation.validateSectionCourse(
          item.sectionId,
          item.courseId,
        );

      if (!sectionCourseValidation.valid) {
        return {
          success: false,
          errors: sectionCourseValidation.errors,
        };
      }

      const prerequisiteValidation =
        await this.validation.validatePrerequisites(
          enrollmentId,
          item.courseId,
        );

      if (!prerequisiteValidation.valid) {
        return {
          success: false,
          errors: prerequisiteValidation.errors,
        };
      }

      const timeConflictValidation =
        await this.validation.validateTimeConflict(
          enrollmentId,
          item.sectionId,
        );

      if (!timeConflictValidation.valid) {
        return {
          success: false,
          errors: timeConflictValidation.errors,
        };
      }
    }

    const mandatoryCoursesValidation =
      await this.validation.validateMandatoryCourses(
        enrollmentId,
      );

    if (!mandatoryCoursesValidation.valid) {
      return {
        success: false,
        errors: mandatoryCoursesValidation.errors,
      };
    }

    const registrationPeriod =
      periodValidation.registrationPeriod;

    if ((registrationPeriod?.advisorApprovalRequired || load.below) && !bypassAdvisorApproval) {
      let advisorId = enrollment.student.advisorId;

      if (!advisorId) {
        advisorId = await findSoleAdvisorForStudent(this.prisma, enrollment.student);

        if (!advisorId) {
          return {
            success: false,
            errors: [tr('students:noAdvisorAssigned')],
          };
        }

        await this.prisma.student.update({
          where: { id: enrollment.student.id },
          data: { advisorId },
        });
        await this.auditLogs.create({
          action: 'STUDENT_ADVISOR_AUTO_ASSIGNED',
          entity: 'Student',
          entityId: enrollment.student.id,
          userId: actorUserId ?? userId,
          details: JSON.stringify({ advisorId }),
        });
      }

      const existingApproval =
        await this.prisma.advisorApproval.findFirst({
          where: {
            enrollmentId,
          },
        });

      if (!existingApproval) {
        await this.prisma.advisorApproval.create({
          data: {
            enrollmentId,
            advisorId,
            status: 'PENDING',
          },
        });
      }

      const pendingEnrollment =
        await this.prisma.studentEnrollment.update({
          where: {
            id: enrollmentId,
          },
          data: {
            status: 'PENDING',
            belowMinReason,
          },
          include: {
            items: {
              where: { status: 'ACTIVE' },
              include: {
                course: true,
                section: {
                  include: {
                    schedules: true,
                  },
                },
              },
            },
            approvals: true,
          },
        });

      await this.auditLogs.create({
        action: 'CONFIRM_REGISTRATION',
        entity: 'StudentEnrollment',
        entityId: enrollmentId,
        userId: actorUserId ?? userId,
        details: JSON.stringify({
          status: 'PENDING',
          advisorApprovalRequired: true,
          ...(load.below ? { belowMin: { registered: load.registered, min: load.min, reason: belowMinReason } } : {}),
        }),
      });

      // المشرف صاحب الموافقة: يصله طلب التسجيل لحظة إرساله.
      await notifyAfter(this.prisma, [existingApproval?.advisorId ?? advisorId], {
        kind: 'REGISTRATION_PENDING',
        ...(load.below
          ? { title: trLater('students:belowMinRequestWaiting'), body: trLater('students:belowMinDetails', { student: studentLabel(enrollment.student), registered: load.registered, min: load.min, reason: belowMinReason ?? '' }) }
          : { title: trLater('students:aRegistrationRequestIsWaitingForYour'), body: trLater('students:studentCoursesLength', { student: studentLabel(enrollment.student), length: enrollment.items.length }) }),
        link: LINKS.advisorRegistrations,
      });

      return pendingEnrollment;
    }

    const confirmedEnrollment =
      await this.prisma.studentEnrollment.update({
        where: {
          id: enrollmentId,
        },
        data: {
          status: 'CONFIRMED',
          belowMinReason,
        },
        include: {
          items: {
            where: { status: 'ACTIVE' },
            include: {
              course: true,
              section: {
                include: {
                  schedules: true,
                },
              },
            },
          },
          approvals: true,
        },
      });

    await this.auditLogs.create({
      action: 'CONFIRM_REGISTRATION',
      entity: 'StudentEnrollment',
      entityId: enrollmentId,
      userId: actorUserId ?? userId,
      details: JSON.stringify({
        status: 'CONFIRMED',
        advisorApprovalRequired: false,
      }),
    });

    // ثبّته غير الطالب (المشرف بالتسجيل المباشر أو المسجّل): نُعلم الطالب.
    const confirmedBy = actorUserId ?? userId;
    if (confirmedBy && confirmedBy !== enrollment.student.userId) {
      await notifyAfter(this.prisma, [enrollment.student.userId], {
        kind: 'REGISTRATION_CONFIRMED',
        title: trLater('students:yourRegistrationHasBeenConfirmed'),
        body: trLater('students:coursesRegisteredForThisSemesterLength', { length: enrollment.items.length }),
        link: LINKS.studentRegistration,
      });
    }

    // سجّل غيرُ المشرف للطالب بأقل من الحد الأدنى: يصل المشرفَ إشعار بالساعات والسبب.
    if (load.below && enrollment.student.advisorId && enrollment.student.advisorId !== (actorUserId ?? userId)) {
      await notifyAfter(this.prisma, [enrollment.student.advisorId], {
        kind: 'REGISTRATION_BELOW_MIN',
        title: trLater('students:belowMinRegistered'),
        body: trLater('students:belowMinDetails', { student: studentLabel(enrollment.student), registered: load.registered, min: load.min, reason: belowMinReason ?? '' }),
        link: LINKS.advisorRegistrations,
      });
    }

    return confirmedEnrollment;
  }

  async dropItem(
    dto: DropEnrollmentItemDto,
    userId?: string,
    actorUserId?: string,
  ) {
    const item =
      await this.prisma.enrollmentItem.findUnique({
        where: {
          id: dto.enrollmentItemId,
        },
        include: {
          enrollment: {
            include: {
              student: true,
            },
          },
        },
      });

    if (!item || item.status !== 'ACTIVE') {
      return {
        success: false,
        errors: ['Enrollment item not found'],
      };
    }

    if (
      userId &&
      item.enrollment.student.userId !== userId
    ) {
      return {
        success: false,
        errors: [
          'Enrollment item does not belong to the current student',
        ],
      };
    }

    const editableValidation =
      await this.validation.validateEnrollmentEditable(
        item.enrollmentId,
      );

    if (!editableValidation.valid) {
      return {
        success: false,
        errors: editableValidation.errors,
      };
    }

    const periodValidation =
      await this.validation.validateRegistrationPeriod(
        item.enrollmentId,
      );

    if (!periodValidation.valid) {
      return {
        success: false,
        errors: periodValidation.errors,
      };
    }

    if (
      !periodValidation.registrationPeriod
        ?.dropAllowed
    ) {
      return {
        success: false,
        errors: ['Dropping courses is not allowed'],
      };
    }

    const deadline =
      periodValidation.registrationPeriod
        .addDropDeadline;

    if (
      deadline &&
      new Date() > deadline
    ) {
      return {
        success: false,
        errors: [tr('students:addDropDeadlinePassed')],
      };
    }

    const reason = dto.reason?.trim() || null;

    await this.prisma.$transaction([
      this.prisma.enrollmentItem.update({
        where: {
          id: dto.enrollmentItemId,
        },
        data: {
          status: 'DROPPED',
          droppedAt: new Date(),
          droppedById: actorUserId ?? userId ?? null,
          dropReason: reason,
        },
      }),

      this.prisma.courseSection.update({
        where: {
          id: item.sectionId,
        },
        data: {
          enrolledCount: {
            decrement: 1,
          },
        },
      }),
    ]);

    await this.auditLogs.create({
      action: 'DROP_COURSE',
      entity: 'EnrollmentItem',
      entityId: item.id,
      userId: actorUserId ?? userId,
      details: JSON.stringify({
        enrollmentId: item.enrollmentId,
        courseId: item.courseId,
        sectionId: item.sectionId,
        reason,
      }),
    });

    // حذفها المشرف أو المسجّل نيابة عن الطالب: نُعلم الطالب.
    const droppedBy = actorUserId ?? userId;
    if (droppedBy && droppedBy !== item.enrollment.student.userId) {
      await notifyAfter(this.prisma, [item.enrollment.student.userId], async () => {
        const course = await this.prisma.course.findUnique({ where: { id: item.courseId }, select: { nameAr: true, code: true } });
        return {
          kind: 'REGISTRATION_COURSE_DROPPED',
          title: trLater('students:aCourseWasRemovedFromYourRegistration'),
          body: [course ? nameWithCode(course) : null, reason].filter(Boolean).join(' — ') || null,
          link: LINKS.studentRegistration,
        };
      });
    }

    return {
      success: true,
      message: 'Course dropped successfully',
    };
  }

  // متابعة التسجيل الأكاديمي (اطلاع): ملخص الحالات وآخر التسجيلات بلا بيانات الطلاب الشخصية الحساسة.
  async monitor(filter: { semesterId?: string; status?: string } = {}) {
    const statuses = ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CONFIRMED', 'DROPPED', 'CANCELLED'] as const;
    const status = (statuses as readonly string[]).includes(filter.status ?? '') ? (filter.status as (typeof statuses)[number]) : undefined;
    const where = { ...(filter.semesterId ? { semesterId: filter.semesterId } : {}), ...(status ? { status } : {}) };
    const [grouped, rows, droppedItems] = await Promise.all([
      this.prisma.studentEnrollment.groupBy({ by: ['status'], where: filter.semesterId ? { semesterId: filter.semesterId } : {}, _count: { _all: true } }),
      this.prisma.studentEnrollment.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: 300,
        select: {
          id: true, status: true, semesterId: true, updatedAt: true, belowMinReason: true,
          student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } },
          items: { select: { status: true } },
        },
      }),
      this.prisma.enrollmentItem.count({ where: { status: 'DROPPED', ...(filter.semesterId ? { enrollment: { semesterId: filter.semesterId } } : {}) } }),
    ]);
    const semesterIds = [...new Set(rows.map((row) => row.semesterId))];
    const semesters = semesterIds.length
      ? await this.prisma.semester.findMany({ where: { id: { in: semesterIds } }, select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } } })
      : [];
    const semesterName = new Map(semesters.map((semester) => [semester.id, `${semester.academicYear.nameAr} - ${semester.nameAr}`]));
    return {
      byStatus: Object.fromEntries(grouped.map((group) => [group.status, group._count._all])),
      droppedItems,
      rows: rows.map((row) => ({
        id: row.id,
        status: row.status,
        updatedAt: row.updatedAt,
        belowMinReason: row.belowMinReason,
        universityId: row.student.universityId,
        studentName: row.student.fullName || [row.student.firstName, row.student.middleName, row.student.familyName].filter(Boolean).join(' '),
        semester: semesterName.get(row.semesterId) ?? '—',
        activeItems: row.items.filter((item) => item.status === 'ACTIVE').length,
        droppedItems: row.items.filter((item) => item.status === 'DROPPED').length,
      })),
    };
  }

  async findAll() {
    return this.prisma.studentEnrollment.findMany({
      include: {
        student: true,
        items: {
          where: { status: 'ACTIVE' },
          include: {
            course: true,
            section: true,
          },
        },
        approvals: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findByStudent(studentId: string, advisorId?: string) {
    // المشرف يرى تسجيلات طلاب نطاقه فقط
    if (advisorId && (await this.prisma.student.count({ where: { id: studentId, ...(await advisorStudentWhere(this.prisma, advisorId)) } })) === 0) {
      throw new NotFoundException('Student not found');
    }
    return this.prisma.studentEnrollment.findMany({
      where: {
        studentId,
      },
      include: {
        items: {
          where: { status: 'ACTIVE' },
          include: {
            course: true,
            section: true,
          },
        },
        approvals: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
