import { tr } from '../i18n/index.js';
import { minCreditsFor } from '../registration-periods/min-credits.js';
import { periodGroupWhere, studentGroupOf } from '../registration-periods/student-group.js';
import { semesterLock } from '../academic-calendar/term-lock.js';
import { Injectable } from '@nestjs/common';
import { REGISTER_BLOCKED_MESSAGE, canRegisterCourses } from '../students/student-status.js';
import { placedOnly } from '../study-plans/plan-course-rules.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UNPAID_MESSAGE, missingRequiredInstallments } from '../finance/finance-gate.js';
import { nameWithCode } from '../courses/course-code.js';

@Injectable()
export class RegistrationValidationService {
  constructor(private readonly prisma: PrismaService) {}

  async validateEnrollmentEditable(enrollmentId: string) {
    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: enrollmentId,
        },
        select: {
          id: true,
          status: true,
          studentId: true,
          semesterId: true,
          createdAt: true,
          student: { select: { status: true } },
        },
      });

    if (!enrollment) {
      return {
        valid: false,
        errors: ['Enrollment not found'],
      };
    }

    // فصل مغلق أكاديميًا: التسجيل فيه للعرض فقط.
    const lockedTerm = await semesterLock(this.prisma, enrollment.semesterId, enrollment.createdAt);
    if (lockedTerm) {
      return { valid: false, errors: [tr('students:registrationTermClosedNoEdit', { term: lockedTerm })] };
    }

    // التسجيل لمن حالته «مستمر» فقط (المؤجل والمنسحب والمفصول والمرقّن قيده والمتخرج وقيد الاستكمال لا يسجّلون).
    if (enrollment.student && !canRegisterCourses(enrollment.student.status)) {
      return {
        valid: false,
        errors: [REGISTER_BLOCKED_MESSAGE(enrollment.student.status)],
      };
    }

    // التثبيت المالي: لا تسجيل مقررات قبل سداد الدفعة المطلوبة للفصل (إن وُجدت خطة دفعات له).
    const unpaid = (await missingRequiredInstallments(this.prisma, [enrollment.studentId], enrollment.semesterId)).get(enrollment.studentId);
    if (unpaid) return { valid: false, errors: [UNPAID_MESSAGE(unpaid)] };

    if (enrollment.status !== 'DRAFT') {
      return {
        valid: false,
        errors: [
          tr('students:registrationAlreadySubmitted'),
        ],
      };
    }

    return {
      valid: true,
      errors: [],
      enrollment,
    };
  }

  // قبل اعتماد المشرف: الدفعة المطلوبة مسدَّدة، والمقررات ما زالت ضمن المستوى المسموح (قد يتغيران بعد إرسال الطلب).
  async validateBeforeApproval(enrollmentId: string): Promise<string[]> {
    const enrollment = await this.prisma.studentEnrollment.findUnique({
      where: { id: enrollmentId },
      select: { studentId: true, semesterId: true, items: { where: { status: 'ACTIVE' }, select: { courseId: true, sectionId: true, course: { select: { code: true, nameAr: true } } } } },
    });
    if (!enrollment) return ['Enrollment not found'];
    const errors: string[] = [];
    const unpaid = (await missingRequiredInstallments(this.prisma, [enrollment.studentId], enrollment.semesterId)).get(enrollment.studentId);
    if (unpaid) errors.push(UNPAID_MESSAGE(unpaid));
    for (const item of enrollment.items) {
      const result = await this.validateCourseEligibility(enrollmentId, item.courseId, item.sectionId);
      if (!result.valid) errors.push(...result.errors.map((error) => `${nameWithCode(item.course)}: ${error}`));
    }
    return errors;
  }

  async validateSection(
    sectionId: string,
    semesterId?: string,
    alreadyReserved = false,
  ) {
    const section =
      await this.prisma.courseSection.findUnique({
        where: {
          id: sectionId,
        },
        include: {
          course: {
            include: {
              prerequisites: {
                include: {
                  prerequisite: true,
                },
              },
            },
          },
          schedules: true,
        },
      });

    if (!section) {
      return {
        valid: false,
        errors: ['Section not found'],
      };
    }

    if (section.status !== 'OPEN') {
      return {
        valid: false,
        errors: [tr('students:thisSectionIsClosed')],
      };
    }

    if (
      alreadyReserved
        ? section.enrolledCount > section.maxCapacity
        : section.enrolledCount >= section.maxCapacity
    ) {
      return {
        valid: false,
        errors: [tr('students:thisSectionIsFull')],
      };
    }

    if (
      semesterId &&
      section.semesterId !== semesterId
    ) {
      return {
        valid: false,
        errors: [
          'Section does not belong to the course placement semester',
        ],
      };
    }

    return {
      valid: true,
      errors: [],
      section,
    };
  }

  async validateSectionCourse(
    sectionId: string,
    courseId: string,
  ) {
    const section =
      await this.prisma.courseSection.findUnique({
        where: {
          id: sectionId,
        },
        select: {
          id: true,
          courseId: true,
        },
      });

    if (!section) {
      return {
        valid: false,
        errors: ['Section not found'],
      };
    }

    if (section.courseId !== courseId) {
      return {
        valid: false,
        errors: [
          'Selected section does not belong to the selected course',
        ],
      };
    }

    return {
      valid: true,
      errors: [],
    };
  }

  async validateCourseEligibility(
    enrollmentId: string,
    courseId: string,
    sectionId?: string,
  ) {
    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: enrollmentId,
        },
        include: {
          student: true,
        },
      });

    if (!enrollment) {
      return {
        valid: false,
        errors: ['Enrollment not found'],
      };
    }

    const student = enrollment.student;

    if (!student.studyPlanId) {
      return {
        valid: false,
        errors: [
          tr('students:accountHasNoStudyPlan'),
        ],
      };
    }

    if (!student.academicYearId) {
      return {
        valid: false,
        errors: [
          tr('students:accountHasNoLevel'),
        ],
      };
    }

    const [currentLevel, studyPlan, selectedSection] =
      await Promise.all([
        this.prisma.academicYear.findUnique({
          where: {
            id: student.academicYearId,
          },
          select: {
            id: true,
            studyPlanId: true,
            levelNumber: true,
          },
        }),

        this.prisma.studyPlan.findUnique({
          where: {
            id: student.studyPlanId,
          },
          select: {
            id: true,
            program: {
              select: {
                college: {
                  select: {
                    university: {
                      select: {
                        minGpaForFutureYears: true,
                        allowedFutureYears: true,
                        requiredElectiveCredits: true,
                      },
                    },
                  },
                },
                department: {
                  select: {
                    college: {
                      select: {
                        university: {
                          select: {
                            minGpaForFutureYears: true,
                            allowedFutureYears: true,
                            requiredElectiveCredits: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        }),

        sectionId
          ? this.prisma.courseSection.findUnique({
              where: {
                id: sectionId,
              },
              select: {
                id: true,
                courseId: true,
                semesterId: true,
              },
            })
          : Promise.resolve(null),
      ]);

    if (
      !currentLevel ||
      currentLevel.studyPlanId !== student.studyPlanId
    ) {
      return {
        valid: false,
        errors: [
          'Student academic level does not belong to the assigned study plan',
        ],
      };
    }

    if (!studyPlan) {
      return {
        valid: false,
        errors: ['Study plan not found'],
      };
    }

    if (sectionId && !selectedSection) {
      return {
        valid: false,
        errors: ['Section not found'],
      };
    }

    if (
      selectedSection &&
      selectedSection.courseId !== courseId
    ) {
      return {
        valid: false,
        errors: [
          'Selected section does not belong to the selected course',
        ],
      };
    }

    const settings = studyPlan.program.college?.university ?? studyPlan.program.department?.college.university;
    if (!settings) return { valid: false, errors: ['College settings are not configured'] };

    const maxAllowedLevelNumber =
      currentLevel.levelNumber +
      settings.allowedFutureYears;

    /*
     * القاعدة المعتمدة:
     * - المقرر يجب أن يكون ضمن خطة الطالب.
     * - المستوى الحالي مسموح.
     * - يمكن السماح بمستويات لاحقة حسب allowedFutureYears.
     * - priority للترتيب فقط ولا يمثل prerequisite.
     *
     * لا نطبق minGpaForFutureYears هنا حتى يوجد GPA محسوب فعليًا
     * من نتائج المقررات. لا نعتمد قيمة GPA يدوية أو وهمية.
     */
    const eligiblePlanCourses =
      placedOnly(await this.prisma.studyPlanCourse.findMany({
        where: {
          status: 'ACTIVE',
          studyPlanId: student.studyPlanId,
          courseId,
          ...(selectedSection
            ? {
                semesterId: selectedSection.semesterId,
              }
            : {}),
          academicYear: {
            levelNumber: {
              gte: currentLevel.levelNumber,
              lte: maxAllowedLevelNumber,
            },
          },
          course: {
            status: 'ACTIVE',
          },
        },
        include: {
          course: true,
          academicYear: true,
          semester: true,
        },
      }));

    if (eligiblePlanCourses.length === 0 && selectedSection && selectedSection.semesterId === enrollment.semesterId) {
      const [pastPlanCourses, attempts] = await Promise.all([
        this.prisma.studyPlanCourse.findMany({
          where: {
            status: 'ACTIVE',
            studyPlanId: student.studyPlanId,
            courseId,
            academicYear: { levelNumber: { lt: currentLevel.levelNumber } },
            course: { status: 'ACTIVE' },
          },
          include: { course: true, academicYear: true, semester: true },
          orderBy: [{ academicYear: { levelNumber: 'desc' } }, { semester: { semesterNumber: 'asc' } }],
        }),
        this.prisma.courseResult.findMany({
          where: { studentId: student.id, courseId },
          select: { passed: true },
        }),
      ]);
      if (pastPlanCourses.length && attempts.length && !attempts.some((attempt) => attempt.passed)) {
        return {
          valid: true,
          errors: [],
          planCourse: { ...pastPlanCourses[0], semesterId: enrollment.semesterId },
          currentLevelNumber: currentLevel.levelNumber,
          maxAllowedLevelNumber,
          universitySettings: {
            minGpaForFutureYears: Number(settings.minGpaForFutureYears),
            allowedFutureYears: settings.allowedFutureYears,
            requiredElectiveCredits: settings.requiredElectiveCredits,
          },
        };
      }
    }

    if (eligiblePlanCourses.length === 0) {
      return {
        valid: false,
        errors: [
          tr('students:courseOutsideYourLevels'),
        ],
      };
    }

    eligiblePlanCourses.sort(
      (a, b) =>
        a.academicYear.levelNumber -
          b.academicYear.levelNumber ||
        a.semester.semesterNumber -
          b.semester.semesterNumber ||
        a.priority - b.priority,
    );

    const planCourse = eligiblePlanCourses[0];

    return {
      valid: true,
      errors: [],
      planCourse,
      currentLevelNumber: currentLevel.levelNumber,
      maxAllowedLevelNumber,
      universitySettings: {
        minGpaForFutureYears: Number(
          settings.minGpaForFutureYears,
        ),
        allowedFutureYears:
          settings.allowedFutureYears,
        requiredElectiveCredits:
          settings.requiredElectiveCredits,
      },
    };
  }

  // ساعات المقررات كما هي في خطة الطالب: creditsInPlan إن وُجدت وإلا ساعات المقرر العامة.
  private async creditsInStudentPlan(enrollmentId: string, courses: Array<{ id: string; credits: number }>) {
    const credits = new Map(courses.map((course) => [course.id, course.credits]));
    const enrollment = await this.prisma.studentEnrollment.findUnique({ where: { id: enrollmentId }, select: { student: { select: { studyPlanId: true } } } });
    const studyPlanId = enrollment?.student?.studyPlanId;
    if (!studyPlanId || courses.length === 0) return credits;
    const overrides = await this.prisma.studyPlanCourse.findMany({
      where: { studyPlanId, courseId: { in: courses.map((course) => course.id) }, status: 'ACTIVE', creditsInPlan: { not: null } },
      select: { courseId: true, creditsInPlan: true },
    });
    for (const row of overrides) credits.set(row.courseId, row.creditsInPlan!);
    return credits;
  }

  async validatePrerequisites(
    enrollmentId: string,
    courseId: string,
  ) {
    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: enrollmentId,
        },
        select: {
          id: true,
          studentId: true,
          student: { select: { studyPlanId: true } },
        },
      });

    if (!enrollment) {
      return {
        valid: false,
        errors: ['Enrollment not found'],
      };
    }

    // متطلبات الخطة الخاصة (إن عُرّفت لهذا المقرر في خطة الطالب) وإلا متطلبات المقرر العامة.
    const planCourse = enrollment.student?.studyPlanId
      ? await this.prisma.studyPlanCourse.findFirst({
          where: { studyPlanId: enrollment.student.studyPlanId, courseId, status: 'ACTIVE' },
          select: { ownPrerequisites: true, prerequisites: { where: { isActive: true }, include: { prerequisite: true } } },
        })
      : null;

    const prerequisites = planCourse?.ownPrerequisites
      ? planCourse.prerequisites.map((item) => ({ courseId, prerequisiteId: item.prerequisiteCourseId, prerequisite: item.prerequisite }))
      : await this.prisma.coursePrerequisite.findMany({
          where: {
            courseId,
          },
          include: {
            prerequisite: true,
          },
        });

    if (prerequisites.length === 0) {
      return {
        valid: true,
        errors: [],
      };
    }

    /*
     * القاعدة المؤكدة من إدارة الجامعة:
     * لا يشترط النجاح في المتطلب السابق.
     * يكفي أن يكون الطالب قد سجله في تسجيل سابق.
     *
     * التسجيل الحالي لا يُحسب "سابقًا".
     *
     * قرار مؤقت محفوظ من المنطق السابق:
     * CANCELLED و DROPPED لا تُحسب حتى يتم تأكيد الإدارة.
     */
    const previouslyRegisteredItems =
      await this.prisma.enrollmentItem.findMany({
        where: {
          status: 'ACTIVE',
          enrollment: {
            id: {
              not: enrollmentId,
            },
            studentId: enrollment.studentId,
            status: {
              notIn: [
                'CANCELLED',
                'DROPPED',
              ],
            },
          },
        },
        select: {
          courseId: true,
        },
      });

    const registeredCourseIds = new Set(
      previouslyRegisteredItems.map(
        (item) => item.courseId,
      ),
    );

    const missingPrerequisites =
      prerequisites
        .filter(
          (item) =>
            !registeredCourseIds.has(
              item.prerequisiteId,
            ),
        )
        .map(
          (item) =>
            nameWithCode(item.prerequisite),
        );

    if (missingPrerequisites.length > 0) {
      return {
        valid: false,
        errors: [
          tr('students:passPrerequisitesFirst', { courses: missingPrerequisites }),
        ],
      };
    }

    return {
      valid: true,
      errors: [],
    };
  }

  async validateMandatoryCourses(
    enrollmentId: string,
  ) {
    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: enrollmentId,
        },
        include: {
          student: true,
          items: {
            where: { status: 'ACTIVE' },
            select: {
              courseId: true,
            },
          },
        },
      });

    if (!enrollment) {
      return {
        valid: false,
        errors: ['Enrollment not found'],
      };
    }

    const semester =
      await this.prisma.semester.findUnique({
        where: {
          id: enrollment.semesterId,
        },
        select: {
          id: true,
          requireMandatoryCourses: true,
        },
      });

    if (!semester) {
      return {
        valid: false,
        errors: ['Semester not found'],
      };
    }

    if (!semester.requireMandatoryCourses) {
      return {
        valid: true,
        errors: [],
      };
    }

    if (!enrollment.student.studyPlanId) {
      return {
        valid: false,
        errors: [
          tr('students:accountHasNoStudyPlan'),
        ],
      };
    }

    if (!enrollment.student.academicYearId) {
      return {
        valid: false,
        errors: [
          tr('students:accountHasNoLevel'),
        ],
      };
    }

    const mandatoryPlanCourses =
      await this.prisma.studyPlanCourse.findMany({
        where: {
          status: 'ACTIVE',
          studyPlanId:
            enrollment.student.studyPlanId,
          academicYearId:
            enrollment.student.academicYearId,
          semesterId:
            enrollment.semesterId,
          requirement: 'MANDATORY',
          course: {
            status: 'ACTIVE',
          },
        },
        include: {
          course: true,
        },
        orderBy: {
          priority: 'asc',
        },
      });

    if (mandatoryPlanCourses.length === 0) {
      return {
        valid: true,
        errors: [],
      };
    }

    const registeredCourseIds = new Set(
      enrollment.items.map(
        (item) => item.courseId,
      ),
    );

    const missingMandatoryCourses =
      mandatoryPlanCourses.filter(
        (planCourse) =>
          !registeredCourseIds.has(
            planCourse.courseId,
          ),
      );

    if (missingMandatoryCourses.length > 0) {
      return {
        valid: false,
        errors: [
          tr('students:mandatoryCoursesThisSemester', { courses: missingMandatoryCourses.map((item) => nameWithCode(item.course)) }),
        ],
      };
    }

    return {
      valid: true,
      errors: [],
    };
  }

  async validateTimeConflict(
    enrollmentId: string,
    sectionId: string,
  ) {
    const newSection =
      await this.prisma.courseSection.findUnique({
        where: {
          id: sectionId,
        },
        include: {
          schedules: true,
        },
      });

    if (!newSection) {
      return {
        valid: false,
        errors: ['Section not found'],
      };
    }

    const existingItems =
      await this.prisma.enrollmentItem.findMany({
        where: {
          enrollmentId,
          status: 'ACTIVE',
        },
        include: {
          section: {
            include: {
              schedules: true,
            },
          },
        },
      });

    for (const existingItem of existingItems) {
      if (
        existingItem.sectionId === sectionId
      ) {
        continue;
      }

      for (
        const newSchedule of
          newSection.schedules
      ) {
        for (
          const existingSchedule of
            existingItem.section.schedules
        ) {
          if (
            newSchedule.day ===
              existingSchedule.day &&
            newSchedule.startTime <
              existingSchedule.endTime &&
            newSchedule.endTime >
              existingSchedule.startTime
          ) {
            return {
              valid: false,
              errors: [
                tr('students:lectureTimeConflict'),
              ],
            };
          }
        }
      }
    }

    return {
      valid: true,
      errors: [],
    };
  }

  async validateRegistrationPeriod(
    enrollmentId: string,
  ) {
    const enrollment =
      await this.prisma.studentEnrollment.findUnique({
        where: {
          id: enrollmentId,
        },
        select: {
          id: true,
          semesterId: true,
          studentId: true,
        },
      });

    if (!enrollment) {
      return {
        valid: false,
        errors: ['Enrollment not found'],
      };
    }

    const now = new Date();

    const registrationPeriod =
      await this.prisma.registrationPeriod.findFirst({
        where: {
          ...periodGroupWhere(await studentGroupOf(this.prisma, enrollment.studentId, enrollment.semesterId)),
          semesterId: enrollment.semesterId,
          startDateTime: {
            lte: now,
          },
          endDateTime: {
            gte: now,
          },
        },
        orderBy: {
          startDateTime: 'desc',
        },
      });

    if (!registrationPeriod) {
      return {
        valid: false,
        errors: [
          tr('students:registrationPeriodClosedNow'),
        ],
      };
    }

    return {
      valid: true,
      errors: [],
      registrationPeriod,
    };
  }

  async validateMaxCredits(
    enrollmentId: string,
    courseId: string,
  ) {
    const periodValidation =
      await this.validateRegistrationPeriod(
        enrollmentId,
      );

    if (!periodValidation.valid) {
      return {
        valid: false,
        errors: periodValidation.errors,
      };
    }

    const registrationPeriod =
      periodValidation.registrationPeriod;

    if (!registrationPeriod?.maxCredits) {
      return {
        valid: true,
        errors: [],
      };
    }

    const course =
      await this.prisma.course.findUnique({
        where: {
          id: courseId,
        },
      });

    if (!course) {
      return {
        valid: false,
        errors: ['Course not found'],
      };
    }

    const registeredItems =
      await this.prisma.enrollmentItem.findMany({
        where: {
          enrollmentId,
          status: 'ACTIVE',
        },
        include: {
          course: true,
        },
      });

    const planCredits = await this.creditsInStudentPlan(enrollmentId, [course, ...registeredItems.map((item) => item.course)]);
    const creditsOf = (item: { id: string; credits: number }) => planCredits.get(item.id) ?? item.credits;

    const currentCredits =
      registeredItems.reduce(
        (total, item) =>
          total + creditsOf(item.course),
        0,
      );

    if (
      currentCredits + creditsOf(course) >
      registrationPeriod.maxCredits
    ) {
      return {
        valid: false,
        errors: [
          tr('students:maximumHoursExceeded', { max: registrationPeriod.maxCredits, current: currentCredits, course: creditsOf(course) }),
        ],
      };
    }

    return {
      valid: true,
      errors: [],
    };
  }

  // ساعات التسجيل الحالية (كما هي في خطة الطالب) مقابل الحد الأدنى المعتمد للفصل.
  async creditLoad(enrollmentId: string, date?: Date): Promise<{ registered: number; min: number; below: boolean }> {
    const enrollment = await this.prisma.studentEnrollment.findUnique({
      where: { id: enrollmentId },
      select: { semesterId: true, studentId: true, items: { where: { status: 'ACTIVE' }, select: { course: { select: { id: true, credits: true } } } } },
    });
    if (!enrollment) return { registered: 0, min: 0, below: false };
    const courses = enrollment.items.map((item) => item.course);
    const [credits, period] = await Promise.all([
      this.creditsInStudentPlan(enrollmentId, courses),
      studentGroupOf(this.prisma, enrollment.studentId, enrollment.semesterId).then((group) => this.prisma.registrationPeriod.findFirst({
        where: { semesterId: enrollment.semesterId, startDateTime: { lte: new Date() }, ...periodGroupWhere(group) },
        orderBy: { startDateTime: 'desc' },
        select: { minCredits: true },
      })),
    ]);
    const registered = courses.reduce((total, course) => total + (credits.get(course.id) ?? course.credits), 0);
    const min = await minCreditsFor(this.prisma, enrollment.semesterId, period?.minCredits, date);
    return { registered, min, below: registered < min };
  }
}
