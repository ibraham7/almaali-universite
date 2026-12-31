import { minCreditsSetting } from './min-credits.js';
import { tr, trTerm } from '../i18n/index.js';
import { assertSemesterWritable, calendarManagedTerm } from '../academic-calendar/term-lock.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import {
  getAdvisorAllowedProgramIds,
  isProgramAllowedForAdvisor,
} from '../advisors/advisor-scope.js';
import { CreateRegistrationPeriodDto } from './dto/create-registration-period.dto.js';

type UpdateRegistrationPeriodDto = Partial<CreateRegistrationPeriodDto>;

@Injectable()
export class RegistrationPeriodsService {
  constructor(private readonly prisma: PrismaService) {}

  private parseDate(value: string | Date, fieldName: string) {
    const date = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(tr('students:fieldnameIsNotValid', { fieldName: trTerm(fieldName) }));
    }

    return date;
  }

  private validateCredits(
    minCredits: number | null | undefined,
    maxCredits: number | null | undefined,
  ) {
    if (minCredits == null) {
      throw new BadRequestException(
        tr('students:theMinimumNumberOfHoursIsRequired'),
      );
    }

    if (maxCredits == null) {
      throw new BadRequestException(
        tr('students:theMaximumNumberOfHoursIsRequired'),
      );
    }

    if (!Number.isInteger(minCredits) || minCredits < 0) {
      throw new BadRequestException(
        tr('students:theMinimumNumberOfHoursMustBe'),
      );
    }

    if (!Number.isInteger(maxCredits) || maxCredits < 1) {
      throw new BadRequestException(
        tr('students:theMaximumNumberOfHoursMustBe'),
      );
    }

    if (minCredits > maxCredits) {
      throw new BadRequestException(
        tr('students:theMinimumNumberOfHoursCannotBe'),
      );
    }
  }

  private validateDates(
    startDateTime: Date,
    endDateTime: Date,
    addDropDeadline?: Date | null,
  ) {
    if (endDateTime <= startDateTime) {
      throw new BadRequestException(
        tr('students:theRegistrationPeriodMustEndAfterIt'),
      );
    }

    if (addDropDeadline && addDropDeadline < startDateTime) {
      throw new BadRequestException(
        tr('students:theAddDropDeadlineCannotBeBefore'),
      );
    }
  }

  private async ensureSemesterExists(semesterId: string, actor?: { id: string; role: string }) {
    const semester = await this.prisma.semester.findUnique({
      where: { id: semesterId },
      include: { academicYear: { include: { studyPlan: { select: { programId: true } } } } },
    });

    if (!semester) {
      throw new NotFoundException(tr('students:theSemesterDoesNotExist'));
    }
    if (actor?.role === 'ADVISOR') {
      const allowed = await isProgramAllowedForAdvisor(
        this.prisma,
        actor.id,
        semester.academicYear.studyPlan.programId,
      );
      if (!allowed) throw new ForbiddenException(tr('students:youDoNotHavePermissionToSet'));
    }
  }

  async create(dto: CreateRegistrationPeriodDto, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.ensureSemesterExists(dto.semesterId, actor);
    await assertSemesterWritable(this.prisma, dto.semesterId);
    const managed = await calendarManagedTerm(this.prisma, dto.semesterId);
    if (managed) throw new BadRequestException(tr('students:registrationDatesForThisSemesterAreManaged', { managed }));

    const startDateTime = this.parseDate(
      dto.startDateTime,
      'تاريخ بداية التسجيل',
    );

    const endDateTime = this.parseDate(
      dto.endDateTime,
      'تاريخ نهاية التسجيل',
    );

    const addDropDeadline = dto.addDropDeadline
      ? this.parseDate(
          dto.addDropDeadline,
          'موعد انتهاء الإضافة والحذف',
        )
      : null;

    const minCredits = (await minCreditsSetting(this.prisma, dto.semesterId)) ?? dto.minCredits;
    this.validateCredits(minCredits, dto.maxCredits);

    if (minCredits == null || dto.maxCredits == null) {
      throw new BadRequestException(
        tr('students:theMinimumAndMaximumHoursAreRequired'),
      );
    }

    this.validateDates(
      startDateTime,
      endDateTime,
      addDropDeadline,
    );

    return this.prisma.registrationPeriod.create({
      data: {
        semesterId: dto.semesterId,
        startDateTime,
        endDateTime,
        minCredits,
        maxCredits: dto.maxCredits,
        advisorApprovalRequired:
          dto.advisorApprovalRequired,
        dropAllowed: dto.dropAllowed,
        addDropDeadline,
        reason: dto.reason ?? null,
        studentGroup: dto.studentGroup ?? 'ALL',
      },
    });
  }

  async findAll(actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    const allowed = actor.role === 'ADVISOR'
      ? await getAdvisorAllowedProgramIds(this.prisma, actor.id)
      : null;
    const allowedSemesterIds = allowed
      ? (await this.prisma.semester.findMany({
          where: { academicYear: { studyPlan: { programId: { in: allowed } } } },
          select: { id: true },
        })).map((semester) => semester.id)
      : null;
    return this.prisma.registrationPeriod.findMany({
      ...(allowedSemesterIds ? { where: { semesterId: { in: allowedSemesterIds } } } : {}),
      orderBy: {
        startDateTime: 'desc',
      },
    });
  }

  async findBySemester(semesterId: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.ensureSemesterExists(semesterId, actor);

    const [periods, required, minSetting] = await Promise.all([
      this.prisma.registrationPeriod.findMany({ where: { semesterId }, orderBy: { startDateTime: 'desc' } }),
      this.prisma.semesterInstallment.count({ where: { semesterId, requiredForRegistration: true } }),
      minCreditsSetting(this.prisma, semesterId),
    ]);
    // فصل بلا دفعة مشروطة يفتح التسجيل لمن لم يسدّد، فتنبّه الصفحة إليه.
    return periods.map((period) => ({ ...period, minCredits: minSetting ?? period.minCredits, paymentRequired: required > 0 }));
  }

  // الحد الأدنى المعتمد في الإعدادات الأكاديمية لهذا الفصل. null يعني أنه يُكتب في فترة التسجيل.
  async minCreditsOf(semesterId: string, actor: { id: string; role: string }) {
    await this.ensureSemesterExists(semesterId, actor);
    return { minCredits: await minCreditsSetting(this.prisma, semesterId) };
  }

  async findOne(id: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    const period =
      await this.prisma.registrationPeriod.findUnique({
        where: { id },
      });

    if (!period) {
      throw new NotFoundException(
        tr('students:theRegistrationPeriodDoesNotExist'),
      );
    }
    await this.ensureSemesterExists(period.semesterId, actor);

    return period;
  }

  async update(
    id: string,
    dto: UpdateRegistrationPeriodDto,
    actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' },
  ) {
    const current = await this.findOne(id, actor);

    const semesterId =
      dto.semesterId ?? current.semesterId;

    await this.ensureSemesterExists(semesterId, actor);
    await assertSemesterWritable(this.prisma, semesterId, current.createdAt);

    const startDateTime = dto.startDateTime
      ? this.parseDate(
          dto.startDateTime,
          'تاريخ بداية التسجيل',
        )
      : current.startDateTime;

    const endDateTime = dto.endDateTime
      ? this.parseDate(
          dto.endDateTime,
          'تاريخ نهاية التسجيل',
        )
      : current.endDateTime;

    const addDropDeadline =
      dto.addDropDeadline === undefined
        ? current.addDropDeadline
        : dto.addDropDeadline
          ? this.parseDate(
              dto.addDropDeadline,
              'موعد انتهاء الإضافة والحذف',
            )
          : null;

    const minCredits =
      (await minCreditsSetting(this.prisma, semesterId)) ?? dto.minCredits ?? current.minCredits;

    const maxCredits =
      dto.maxCredits ?? current.maxCredits;

    this.validateCredits(minCredits, maxCredits);

    if (minCredits == null || maxCredits == null) {
      throw new BadRequestException(
        tr('students:theMinimumAndMaximumHoursAreRequired'),
      );
    }

    this.validateDates(
      startDateTime,
      endDateTime,
      addDropDeadline,
    );

    const reason =
      dto.reason === undefined ? current.reason : dto.reason;

    // التواريخ والفئة تُدار من التقويم الجامعي إن كان للفصل موعد تسجيل فيه؛ تبقى الساعات والإعدادات الأخرى قابلة للتعديل هنا.
    const managed = await calendarManagedTerm(this.prisma, semesterId);
    const same = (a: Date | null | undefined, b: Date | null | undefined) => (a?.getTime() ?? null) === (b?.getTime() ?? null);
    if (managed && (semesterId !== current.semesterId || !same(startDateTime, current.startDateTime) || !same(endDateTime, current.endDateTime) || !same(addDropDeadline, current.addDropDeadline) || (dto.studentGroup && dto.studentGroup !== current.studentGroup))) {
      throw new BadRequestException(tr('students:registrationDatesForThisSemesterAreManaged2', { managed }));
    }

    const updated = await this.prisma.registrationPeriod.update({
      where: { id },
      data: {
        semesterId,
        startDateTime,
        endDateTime,
        minCredits,
        maxCredits,
        advisorApprovalRequired:
          dto.advisorApprovalRequired ??
          current.advisorApprovalRequired,
        dropAllowed:
          dto.dropAllowed ?? current.dropAllowed,
        addDropDeadline,
        reason,
        studentGroup: dto.studentGroup ?? current.studentGroup,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'REGISTRATION_PERIOD_UPDATED',
        entity: 'RegistrationPeriod',
        entityId: id,
        userId: actor.id || undefined,
        details: JSON.stringify({
          startDateTime: updated.startDateTime,
          endDateTime: updated.endDateTime,
          reason: updated.reason,
        }),
      },
    });

    return updated;
  }

}
