import { tr } from '../i18n/index.js';
import { isMandatorySemesterNumber } from './semester-type.js';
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
import { assertPlanEditable } from '../study-plans/plan-status.js';

@Injectable()
export class SemestersService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async assertLevelAccess(academicYearId: string, actor: { id: string; role: string }) {
    if (actor.role !== 'ADVISOR') return;
    const level = await this.prisma.academicYear.findUnique({ where: { id: academicYearId }, select: { studyPlan: { select: { programId: true } } } });
    if (!level) throw new NotFoundException(tr('academic:theStudyLevelDoesNotExist'));
    if (!(await isProgramAllowedForAdvisor(this.prisma, actor.id, level.studyPlan.programId))) {
      throw new ForbiddenException(tr('academic:youDoNotHavePermissionToManage4'));
    }
  }

  private async assertStructureEditable(academicYearId: string) {
    const level = await this.prisma.academicYear.findUnique({ where: { id: academicYearId }, select: { studyPlanId: true } });
    if (level) await assertPlanEditable(this.prisma, level.studyPlanId);
  }

  private async resolveSemesterNumber(
    academicYearId: string,
    requestedSemesterNumber: number,
    excludeId?: string,
  ) {
    if (
      !Number.isInteger(requestedSemesterNumber) ||
      requestedSemesterNumber < 1
    ) {
      throw new BadRequestException(
        tr('academic:theSemesterNumberMustBeAWhole'),
      );
    }

    const duplicate = await this.prisma.semester.findFirst({
      where: {
        academicYearId,
        semesterNumber: requestedSemesterNumber,
        ...(excludeId
          ? {
              NOT: {
                id: excludeId,
              },
            }
          : {}),
      },
      select: {
        id: true,
      },
    });

    if (!duplicate) {
      return requestedSemesterNumber;
    }

    if (excludeId) {
      throw new BadRequestException(
        tr('academic:thisSemesterNumberIsAlreadyUsedIn'),
      );
    }

    const lastSemester = await this.prisma.semester.findFirst({
      where: {
        academicYearId,
      },
      orderBy: {
        semesterNumber: 'desc',
      },
      select: {
        semesterNumber: true,
      },
    });

    return (lastSemester?.semesterNumber ?? 0) + 1;
  }

  async create(data: {
    academicYearId: string;
    nameAr: string;
    nameEn?: string;
    semesterNumber: number;
    requireMandatoryCourses?: boolean;
    isActive?: boolean;
  }, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.assertLevelAccess(data.academicYearId, actor);
    await this.assertStructureEditable(data.academicYearId);
    const academicYear = await this.prisma.academicYear.findUnique({
      where: {
        id: data.academicYearId,
      },
      select: {
        id: true,
      },
    });

    if (!academicYear) {
      throw new NotFoundException(
        tr('academic:theStudyLevelDoesNotExist'),
      );
    }

    const semesterNumber = await this.resolveSemesterNumber(
      data.academicYearId,
      data.semesterNumber,
    );

    return this.prisma.semester.create({
      data: {
        academicYearId: data.academicYearId,
        nameAr: data.nameAr.trim(),
        nameEn: data.nameEn?.trim(),
        semesterNumber,
        requireMandatoryCourses: isMandatorySemesterNumber(semesterNumber),
        isActive: data.isActive ?? true,
      },
    });
  }

  async update(
    id: string,
    data: {
      nameAr?: string;
      nameEn?: string;
      semesterNumber?: number;
      requireMandatoryCourses?: boolean;
      isActive?: boolean;
    },
    actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' },
  ) {
    const semester = await this.prisma.semester.findUnique({
      where: { id },
    });

    if (!semester) {
      throw new NotFoundException(
        'Semester not found',
      );
    }
    await this.assertLevelAccess(semester.academicYearId, actor);
    // تفعيل/إيقاف الفصل (للتسجيل) إجراء تشغيلي مسموح حتى بعد الاعتماد، أما تغيير بنية الفصل فيتطلب مسودة.
    const structural = data.nameAr !== undefined || data.nameEn !== undefined || data.semesterNumber !== undefined;
    if (structural) await this.assertStructureEditable(semester.academicYearId);

    const semesterNumber =
      data.semesterNumber !== undefined
        ? await this.resolveSemesterNumber(
            semester.academicYearId,
            data.semesterNumber,
            id,
          )
        : undefined;

    return this.prisma.semester.update({
      where: { id },
      data: {
        ...(data.nameAr !== undefined
          ? {
              nameAr: data.nameAr.trim(),
            }
          : {}),
        ...(data.nameEn !== undefined
          ? {
              nameEn: data.nameEn.trim() || null,
            }
          : {}),
        ...(semesterNumber !== undefined
          ? {
              semesterNumber,
            }
          : {}),
        ...(semesterNumber !== undefined
          ? {
              requireMandatoryCourses: isMandatorySemesterNumber(semesterNumber),
            }
          : {}),
        ...(data.isActive !== undefined
          ? {
              isActive: data.isActive,
            }
          : {}),
      },
    });
  }

  async findAll(actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    const allowed = actor.role === 'ADVISOR'
      ? await getAdvisorAllowedProgramIds(this.prisma, actor.id)
      : null;
    return this.prisma.semester.findMany({
      ...(allowed ? { where: { academicYear: { studyPlan: { programId: { in: allowed } } } } } : {}),
      orderBy: [
        {
          academicYearId: 'asc',
        },
        {
          semesterNumber: 'asc',
        },
      ],
    });
  }

  async findById(id: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    const semester = await this.prisma.semester.findUnique({ where: { id }, select: { id: true, academicYearId: true } });
    if (!semester) return null;
    await this.assertLevelAccess(semester.academicYearId, actor);
    return this.prisma.semester.findUnique({ where: { id } });
  }

  async findByAcademicYear(academicYearId: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.assertLevelAccess(academicYearId, actor);
    return this.prisma.semester.findMany({
      where: {
        academicYearId,
      },
      orderBy: {
        semesterNumber: 'asc',
      },
    });
  }
}
