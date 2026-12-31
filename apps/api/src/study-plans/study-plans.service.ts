import { tr } from '../i18n/index.js';
import { isMandatorySemesterNumber } from '../semesters/semester-type.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { getAdvisorAllowedProgramIds } from '../advisors/advisor-scope.js';
import { assertSelectable } from '../academic-structure/active-structure.js';
import { assertPlanEditable, cohortRange, planLabel } from './plan-status.js';
import { effectiveCredits, effectivePrerequisites } from './plan-course-rules.js';
import { pickPlanForAdmission } from './plan-selection.js';
import { checkDistribution } from './plan-distribution.js';
import { checkPlan, type CreditLimits } from './plan-checks.js';
import { parseQuotas, quotaRows, quotaTotal, type QuotaInput } from './plan-quotas.js';
import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';

@Injectable()
export class StudyPlansService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async assignedProgramIds(actor: { id: string; role: string }) {
    if (actor.role !== 'ADVISOR') return null;
    return getAdvisorAllowedProgramIds(this.prisma, actor.id);
  }

  private async assertProgramAccess(programId: string, actor: { id: string; role: string }) {
    const allowed = await this.assignedProgramIds(actor);
    if (allowed && !allowed.includes(programId)) {
      throw new ForbiddenException(tr('academic:youDoNotHavePermissionToManage5'));
    }
  }

  private async assertPlanAccess(id: string, actor: { id: string; role: string }) {
    const plan = await this.prisma.studyPlan.findUnique({ where: { id }, select: { id: true, programId: true } });
    if (!plan) throw new NotFoundException(tr('academic:theStudyPlanDoesNotExist'));
    await this.assertProgramAccess(plan.programId, actor);
    return plan;
  }

  async create(data: {
    programId: string;
    nameAr: string;
    nameEn?: string;
    cohortYear?: number | null;
    cohortToYear?: number | null;
    effectiveFrom?: string | null;
    graduationCredits?: number | null;
    quotas?: QuotaInput[];
  }, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.assertProgramAccess(data.programId, actor);
    await assertSelectable(this.prisma, { programId: data.programId });
    const { cohortYear, cohortToYear } = this.parseCohortRange(data.cohortYear, data.cohortToYear);
    const effectiveFrom = this.parseDate(data.effectiveFrom);
    const quotas = parseQuotas(data.quotas) ?? [];
    const graduationCredits = quotaTotal(quotas) || data.graduationCredits;
    const same = await this.prisma.studyPlan.findFirst({ where: { programId: data.programId, nameAr: data.nameAr.trim(), versionNumber: 1 }, select: { id: true } });
    if (same) throw new ConflictException(tr('academic:planNameTaken'));
    // الخطة الجديدة تُنشأ مسودة (إصدار 1) ولا تُستعمل لربط الطلاب إلا بعد الاعتماد.
    return this.prisma.studyPlan.create({
      data: {
        programId: data.programId,
        nameAr: data.nameAr.trim(),
        nameEn: data.nameEn?.trim(),
        status: 'DRAFT',
        cohortYear,
        cohortToYear,
        effectiveFrom,
        ...(typeof graduationCredits === 'number' ? { graduationCredits } : {}),
        ...(quotaTotal(quotas) ? { curriculumQuotas: { create: quotas.map((item) => ({ ...item, offeredPoolCredits: item.requiredCredits })) } } : {}),
      },
    });
  }

  // مدى الدفعات: «من دفعة» مطلوبة إن وُجدت «إلى دفعة»، والنهاية لا تسبق البداية. النهاية الفارغة = سارية حتى الآن.
  private parseCohortRange(from?: number | null, to?: number | null) {
    const cohortYear = this.parseCohort(from);
    const cohortToYear = this.parseCohort(to);
    if (cohortToYear !== null && cohortYear === null) throw new BadRequestException(tr('academic:setFromCohortAsWellOrLeave'));
    if (cohortYear !== null && cohortToYear !== null && cohortToYear < cohortYear) throw new BadRequestException(tr('academic:toCohortCannotBeBeforeFromCohort'));
    return { cohortYear, cohortToYear };
  }

  private parseCohort(value?: number | null) {
    if (value === undefined || value === null) return null;
    if (!Number.isInteger(value) || value < 2000 || value > 2100) throw new BadRequestException(tr('academic:cohortEnterTheAdmissionYearSuchAs'));
    return value;
  }

  private parseDate(value?: string | null) {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException(tr('academic:theStartDateOfApplicationIsNot'));
    return date;
  }

  // تعديل بيانات الخطة: للمسودة فقط. المعتمدة مقفلة (إصدار جديد بدل التعديل).
  async update(
    id: string,
    data: {
      nameAr?: string;
      nameEn?: string;
      cohortYear?: number | null;
      cohortToYear?: number | null;
      effectiveFrom?: string | null;
      graduationCredits?: number | null;
      quotas?: QuotaInput[];
    },
    actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' },
  ) {
    await this.assertPlanAccess(id, actor);
    await assertPlanEditable(this.prisma, id);
    let range: { cohortYear?: number | null; cohortToYear?: number | null } = {};
    if (data.cohortYear !== undefined || data.cohortToYear !== undefined) {
      const current = await this.prisma.studyPlan.findUniqueOrThrow({ where: { id }, select: { cohortYear: true, cohortToYear: true } });
      range = this.parseCohortRange(data.cohortYear !== undefined ? data.cohortYear : current.cohortYear, data.cohortToYear !== undefined ? data.cohortToYear : current.cohortToYear);
    }

    // ساعات المتطلبات تحدد ساعات التخرج: مجموعها هو ساعات التخرج دائماً. الصفر في كل الخانات = غير محددة.
    const quotas = parseQuotas(data.quotas);
    const graduationCredits = (quotas && quotaTotal(quotas)) || data.graduationCredits;

    return this.prisma.studyPlan.update({
      where: { id },

      data: {
        ...(data.nameAr !== undefined ? { nameAr: data.nameAr.trim() } : {}),
        ...(data.nameEn !== undefined ? { nameEn: data.nameEn.trim() || null } : {}),
        ...range,
        ...(data.effectiveFrom !== undefined ? { effectiveFrom: this.parseDate(data.effectiveFrom) } : {}),
        ...(graduationCredits !== undefined ? { graduationCredits } : {}),
        ...(quotas ? { curriculumQuotas: { upsert: quotas.map((item) => ({
          where: { studyPlanId_category_requirement: { studyPlanId: id, category: item.category, requirement: item.requirement } },
          update: { requiredCredits: item.requiredCredits },
          create: { ...item, offeredPoolCredits: item.requiredCredits },
        })) } } : {}),
      },
    });
  }

  // اعتماد المسودة: تصبح مقفلة ويستبدل بها إصدارها السابق (يبقى محفوظًا وطلابه عليه).
  async approve(id: string, actor: { id: string; role: string }) {
    await this.assertPlanAccess(id, actor);
    const plan = await this.prisma.studyPlan.findUnique({
      where: { id },
      include: {
        curriculumQuotas: true,
        academicYears: { orderBy: { levelNumber: 'asc' }, include: { semesters: { orderBy: { semesterNumber: 'asc' } } } },
        planCourses: { where: { status: 'ACTIVE' }, include: { course: { include: { prerequisites: { include: { prerequisite: true } } } }, prerequisites: { where: { isActive: true }, include: { prerequisite: true } } } },
      },
    });
    if (!plan) throw new NotFoundException(tr('academic:theStudyPlanDoesNotExist'));
    if (plan.status !== 'DRAFT') throw new BadRequestException(tr('academic:thisPlanIsAlreadyApproved'));
    const { blocking: problems } = checkPlan({
      graduationCredits: plan.graduationCredits, levels: plan.academicYears, quotas: plan.curriculumQuotas,
      courses: plan.planCourses.map((row) => ({ courseId: row.courseId, nameAr: row.course.nameAr, credits: effectiveCredits(row), requirement: row.requirement, category: row.category, semesterId: row.semesterId, prerequisites: effectivePrerequisites(row).map((item) => ({ courseId: item.id, nameAr: item.nameAr })) })),
    });
    if (problems.length) throw new BadRequestException(tr('academic:thePlanCannotBeApprovedV0', { v0: problems.join(tr('common:listSeparator')) }));
    if (plan.cohortYear) {
      // تداخل مدى الدفعات مع خطة معتمدة أخرى للبرنامج نفسه (النهاية الفارغة = مفتوحة). الخطة العامة لا تتعارض مع المحددة.
      const clash = await this.prisma.studyPlan.findFirst({
        where: {
          programId: plan.programId, status: 'APPROVED', planKey: { not: plan.planKey }, cohortYear: { not: null },
          AND: [
            ...(plan.cohortToYear ? [{ cohortYear: { lte: plan.cohortToYear } }] : []),
            { OR: [{ cohortToYear: null }, { cohortToYear: { gte: plan.cohortYear } }] },
          ],
        },
        select: { nameAr: true, versionNumber: true, cohortYear: true, cohortToYear: true },
      });
      if (clash) throw new ConflictException(tr('academic:theCohortsOfThisPlanCohorttoyearOverlap', { cohortToYear: cohortRange(plan.cohortYear, plan.cohortToYear), nameAr: clash.nameAr, versionNumber: clash.versionNumber, cohortToYear3: cohortRange(clash.cohortYear, clash.cohortToYear) }));
    }
    return this.prisma.$transaction(async (tx) => {
      const approved = await tx.studyPlan.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'APPROVED', approvedAt: new Date(), approvedById: actor.id || null } });
      if (approved.count !== 1) throw new ConflictException(tr('academic:thePlanStatusHasChangedRefreshThe'));
      await tx.studyPlan.updateMany({ where: { planKey: plan.planKey, status: 'APPROVED', id: { not: id } }, data: { status: 'SUPERSEDED' } });
      await tx.auditLog.create({ data: { action: 'STUDY_PLAN_APPROVED', entity: 'StudyPlan', entityId: id, userId: actor.id || null, details: JSON.stringify({ plan: planLabel(plan) }) } });
      return tx.studyPlan.findUniqueOrThrow({ where: { id } });
    });
  }

  // إصدار جديد: نسخة كاملة (مستويات، فصول، مقررات المنهاج) كمسودة. الإصدار الحالي لا يُلمس.
  async createVersion(id: string, actor: { id: string; role: string }) {
    await this.assertPlanAccess(id, actor);
    const source = await this.prisma.studyPlan.findUnique({
      where: { id },
      include: {
        academicYears: { include: { semesters: true } },
        planCourses: { where: { status: 'ACTIVE' }, include: { prerequisites: true } },
        curriculumEntries: true,
        curriculumQuotas: true,
      },
    });
    if (!source) throw new NotFoundException(tr('academic:theStudyPlanDoesNotExist'));
    if (source.status !== 'APPROVED') throw new BadRequestException(source.status === 'DRAFT' ? tr('academic:thisIsADraftEditItDirectly') : tr('academic:createTheNewVersionFromTheCurrent'));
    const open = await this.prisma.studyPlan.findFirst({ where: { planKey: source.planKey, status: 'DRAFT' }, select: { versionNumber: true } });
    if (open) throw new ConflictException(tr('academic:thereIsADraftVersionVersionnumberOf', { versionNumber: open.versionNumber }));
    const last = await this.prisma.studyPlan.findFirst({ where: { planKey: source.planKey }, orderBy: { versionNumber: 'desc' }, select: { versionNumber: true } });
    const versionNumber = (last?.versionNumber ?? source.versionNumber) + 1;

    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.studyPlan.create({
        data: {
          programId: source.programId, nameAr: source.nameAr, nameEn: source.nameEn, graduationCredits: source.graduationCredits,
          status: 'DRAFT', planKey: source.planKey, versionNumber, previousVersionId: source.id, cohortYear: source.cohortYear, cohortToYear: source.cohortToYear, effectiveFrom: null,
        },
      });
      const levelIds = new Map<string, string>();
      const semesterIds = new Map<string, string>();
      for (const level of source.academicYears) {
        const created = await tx.academicYear.create({ data: { studyPlanId: plan.id, nameAr: level.nameAr, nameEn: level.nameEn, levelNumber: level.levelNumber } });
        levelIds.set(level.id, created.id);
        for (const semester of level.semesters) {
          const copy = await tx.semester.create({ data: { academicYearId: created.id, nameAr: semester.nameAr, nameEn: semester.nameEn, semesterNumber: semester.semesterNumber, requireMandatoryCourses: isMandatorySemesterNumber(semester.semesterNumber), isActive: semester.isActive } });
          semesterIds.set(semester.id, copy.id);
        }
      }
      const planCourseIds = new Map<string, string>();
      for (const row of source.planCourses) {
        const copy = await tx.studyPlanCourse.create({ data: {
          studyPlanId: plan.id, academicYearId: row.academicYearId ? levelIds.get(row.academicYearId)! : null, semesterId: row.semesterId ? semesterIds.get(row.semesterId)! : null,
          courseId: row.courseId, priority: row.priority, requirement: row.requirement,
          category: row.category, creditsInPlan: row.creditsInPlan, ownPrerequisites: row.ownPrerequisites,
        } });
        planCourseIds.set(row.id, copy.id);
      }
      for (const row of source.planCourses) {
        for (const item of row.prerequisites.filter((entry) => entry.isActive)) {
          await tx.studyPlanCoursePrerequisite.create({ data: { planCourseId: planCourseIds.get(row.id)!, prerequisiteCourseId: item.prerequisiteCourseId } });
        }
      }
      for (const entry of source.curriculumEntries) {
        await tx.studyPlanCurriculumCourse.create({ data: { studyPlanId: plan.id, courseId: entry.courseId, category: entry.category, requirement: entry.requirement, sourceFile: entry.sourceFile, sourceRow: entry.sourceRow } });
      }
      for (const quota of source.curriculumQuotas) {
        await tx.studyPlanCurriculumQuota.create({ data: { studyPlanId: plan.id, category: quota.category, requirement: quota.requirement, requiredCredits: quota.requiredCredits, offeredPoolCredits: quota.offeredPoolCredits } });
      }
      await tx.auditLog.create({ data: { action: 'STUDY_PLAN_VERSION_CREATED', entity: 'StudyPlan', entityId: plan.id, userId: actor.id || null, details: JSON.stringify({ from: source.id, plan: planLabel({ ...source, versionNumber }) }) } });
      return plan;
    });
  }

  // هيكل الخطة كاملًا للعرض والمراجعة: مستويات ← فصول ← مقررات بخصائصها (نوع المتطلب، الساعات، المتطلبات السابقة) ومجاميع الساعات.
  async structure(id: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.assertPlanAccess(id, actor);
    const plan = await this.prisma.studyPlan.findUnique({
      where: { id },
      include: {
        curriculumQuotas: true,
        program: { select: { collegeId: true, nameAr: true, college: { select: { nameAr: true } }, department: { select: { nameAr: true, collegeId: true, college: { select: { nameAr: true } } } } } },
        academicYears: { orderBy: { levelNumber: 'asc' }, include: { semesters: { orderBy: { semesterNumber: 'asc' } } } },
        planCourses: {
          where: { status: 'ACTIVE' },
          orderBy: { priority: 'asc' },
          include: {
            course: { include: { prerequisites: { include: { prerequisite: true } } } },
            prerequisites: { where: { isActive: true }, include: { prerequisite: true } },
          },
        },
      },
    });
    if (!plan) throw new NotFoundException(tr('academic:theStudyPlanDoesNotExist'));
    const rows = plan.planCourses.map((row) => ({
      id: row.id, courseId: row.courseId, code: row.course.code, nameAr: row.course.nameAr, priority: row.priority,
      academicYearId: row.academicYearId, semesterId: row.semesterId,
      requirement: row.requirement, category: row.category, credits: effectiveCredits(row), courseCredits: row.course.credits, creditsInPlan: row.creditsInPlan,
      ownPrerequisites: row.ownPrerequisites,
      prerequisites: effectivePrerequisites(row).map((item) => ({ courseId: item.id, code: item.code, nameAr: item.nameAr })),
    }));
    const sum = (list: typeof rows) => list.reduce((total, row) => total + row.credits, 0);
    const byCategory = { UNIVERSITY: sum(rows.filter((row) => row.category === 'UNIVERSITY')), COLLEGE: sum(rows.filter((row) => row.category === 'COLLEGE')), PROGRAM: sum(rows.filter((row) => row.category === 'PROGRAM')), UNSPECIFIED: sum(rows.filter((row) => !row.category)) };
    const collegeId = plan.program.collegeId ?? plan.program.department?.collegeId ?? null;
    // النسب تُحسب من الساعات المطلوبة من الطالب إن حُددت، لا من كل الاختياري المطروح.
    const quotas = quotaRows(plan.curriculumQuotas, rows);
    const required = (category: 'UNIVERSITY' | 'COLLEGE' | 'PROGRAM') => quotas.filter((item) => item.category === category).reduce((total, item) => total + item.required, 0);
    const shares = quotaTotal(plan.curriculumQuotas) ? { UNIVERSITY: required('UNIVERSITY'), COLLEGE: required('COLLEGE'), PROGRAM: required('PROGRAM'), UNSPECIFIED: 0 } : byCategory;
    const [distribution, limits] = await Promise.all([this.distributionFor(plan.programId, collegeId, shares), this.creditLimitsFor(plan.programId, collegeId)]);
    const checks = checkPlan({ graduationCredits: plan.graduationCredits, levels: plan.academicYears, courses: rows, limits, quotas: plan.curriculumQuotas });
    const { academicYears, planCourses: _planCourses, curriculumQuotas: _quotas, ...header } = plan;
    void _planCourses; void _quotas;
    return {
      ...header,
      levels: academicYears.map((level) => ({
        id: level.id, nameAr: level.nameAr, nameEn: level.nameEn, levelNumber: level.levelNumber,
        semesters: level.semesters.map((semester) => {
          const courses = rows.filter((row) => row.semesterId === semester.id);
          return { id: semester.id, nameAr: semester.nameAr, nameEn: semester.nameEn, semesterNumber: semester.semesterNumber, isActive: semester.isActive, courses, credits: sum(courses), minCredits: limits?.[Math.min(semester.semesterNumber, 3) as 1 | 2 | 3]?.min ?? null };
        }),
      })),
      // مقررات أضيفت إلى الخطة ولم توزَّع على فصل بعد.
      unplaced: rows.filter((row) => row.semesterId === null),
      checks,
      // ساعات المتطلبات: المطلوب من الطالب مقابل المطروح في الخطة، لكل نوع.
      quotas,
      totals: {
        courses: rows.length, credits: sum(rows),
        byCategory,
      },
      distribution,
    };
  }

  // ضوابط توزيع الساعات (تحذير فقط): النسب المعتمدة السارية للبرنامج/الكلية، وأي عطل في قراءتها لا يعطّل عرض الخطة.
  private async distributionFor(programId: string, collegeId: string | null, byCategory: { UNIVERSITY: number; COLLEGE: number; PROGRAM: number; UNSPECIFIED: number }) {
    try {
      const settings = new AcademicSettingsService(this.prisma);
      const ctx = { programId, collegeId };
      const [universityMaxPercent, collegeMinPercent, collegeMaxPercent] = await Promise.all([
        settings.resolve<number>('maxUniversityRequirementsPercent', ctx),
        settings.resolve<number>('minCollegeRequirementsPercent', ctx),
        settings.resolve<number>('maxCollegeRequirementsPercent', ctx),
      ]);
      return checkDistribution(byCategory, { universityMaxPercent, collegeMinPercent, collegeMaxPercent });
    } catch {
      return null;
    }
  }

  // الحد الأدنى والأعلى لساعات كل فصل من الضوابط الأكاديمية (تنبيه فقط)، وأي عطل في قراءتها لا يعطّل عرض الخطة.
  private async creditLimitsFor(programId: string, collegeId: string | null): Promise<CreditLimits | null> {
    try {
      const settings = new AcademicSettingsService(this.prisma);
      const [min1, max1, min2, max2, max3] = await Promise.all([
        settings.resolve<number>('minCreditsPerSemester', { programId, collegeId, term: 'FIRST' }),
        settings.resolve<number>('maxCreditsPerSemester', { programId, collegeId, term: 'FIRST' }),
        settings.resolve<number>('minCreditsPerSemester', { programId, collegeId, term: 'SECOND' }),
        settings.resolve<number>('maxCreditsPerSemester', { programId, collegeId, term: 'SECOND' }),
        settings.resolve<number>('maxCreditsSummer', { programId, collegeId }),
      ]);
      return { 1: { min: min1, max: max1 }, 2: { min: min2, max: max2 }, 3: { min: null, max: max3 } };
    } catch {
      return null;
    }
  }

  // الخطة المناسبة لطالب جديد: آخر إصدار معتمد لدفعته، وإلا الخطة العامة (بلا دفعة) للبرنامج.
  async suggestForAdmission(programId: string, admissionYear?: number) {
    const plans = await this.prisma.studyPlan.findMany({ where: { programId, status: 'APPROVED' }, orderBy: [{ versionNumber: 'desc' }, { createdAt: 'desc' }] });
    return pickPlanForAdmission(plans, admissionYear);
  }

  async findAll(actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    const allowed = await this.assignedProgramIds(actor);
    const plans = await this.prisma.studyPlan.findMany({
      ...(allowed ? { where: { programId: { in: allowed } } } : {}),
      include: {
        program: {
          select: {
            nameAr: true,
            college: { select: { nameAr: true } },
            department: { select: { nameAr: true, college: { select: { nameAr: true } } } },
          },
        },
        _count: { select: { planCourses: { where: { status: 'ACTIVE' } } } },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
    const planIds = plans.map((plan) => plan.id);
    const [students, planCourses] = await Promise.all([
      this.prisma.student.groupBy({ by: ['studyPlanId'], where: { studyPlanId: { in: planIds } }, _count: { _all: true } }),
      this.prisma.studyPlanCourse.findMany({ where: { studyPlanId: { in: planIds }, status: 'ACTIVE' }, select: { studyPlanId: true, creditsInPlan: true, course: { select: { credits: true } } } }),
    ]);
    const byPlan = new Map(students.map((row) => [row.studyPlanId, row._count._all]));
    const credits = new Map<string, number>();
    for (const row of planCourses) credits.set(row.studyPlanId, (credits.get(row.studyPlanId) ?? 0) + effectiveCredits(row));
    return plans.map(({ _count, ...plan }) => ({ ...plan, coursesCount: _count.planCourses, studentsCount: byPlan.get(plan.id) ?? 0, totalCredits: credits.get(plan.id) ?? 0 }));
  }

  // سجل إصدارات الخطة: كل الإصدارات (المسودة والمعتمدة والقديمة) بتواريخها وعدد طلابها.
  async versions(id: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    const plan = await this.assertPlanAccess(id, actor);
    const found = await this.prisma.studyPlan.findUnique({ where: { id: plan.id }, select: { planKey: true } });
    const versions = await this.prisma.studyPlan.findMany({
      where: { planKey: found!.planKey }, orderBy: { versionNumber: 'asc' },
      select: { id: true, nameAr: true, status: true, versionNumber: true, cohortYear: true, cohortToYear: true, effectiveFrom: true, approvedAt: true, approvedById: true, createdAt: true },
    });
    const [students, approvers] = await Promise.all([
      this.prisma.student.groupBy({ by: ['studyPlanId'], where: { studyPlanId: { in: versions.map((item) => item.id) } }, _count: { _all: true } }),
      this.prisma.user.findMany({ where: { id: { in: versions.map((item) => item.approvedById).filter((value): value is string => Boolean(value)) } }, select: { id: true, displayName: true, username: true, email: true } }),
    ]);
    return versions.map((item) => {
      const approver = approvers.find((user) => user.id === item.approvedById);
      return { ...item, approvedByName: approver ? (approver.displayName ?? approver.username ?? approver.email) : null, studentsCount: students.find((row) => row.studyPlanId === item.id)?._count._all ?? 0 };
    });
  }

  async findById(id: string, actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' }) {
    await this.assertPlanAccess(id, actor);
    return this.prisma.studyPlan.findUnique({ where: { id } });
  }

  async findByProgram(
    programId: string,
    actor: { id: string; role: string } = { id: '', role: 'SYSTEM_ADMIN' },
  ) {
    await this.assertProgramAccess(programId, actor);
    return this.prisma.studyPlan.findMany({
      where: {
        programId,
      },

      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  // مرحلة التجريب فقط: يُفعَّل بالإعداد ALLOW_TEST_DELETE=true على السيرفر، ويُغلَق بإزالته (كحذف الطلاب).
  static deleteEnabled() {
    return process.env.ALLOW_TEST_DELETE === 'true';
  }

  // حذف خطة بكل محتواها (مستويات، فصول، مقررات، متطلبات). الحذف النهائي ممنوع عادةً بقاعدة البيانات؛ يُسمح به هنا فقط.
  // يُرفض إن كانت لفصول الخطة شعب أو تسجيلات أو نتائج أو فترات تسجيل (بياناتها حقيقية). الطلاب المرتبطون يُفك ارتباطهم فقط.
  async deleteForTest(id: string, confirm: string, user: { id: string; role: string }) {
    if (!StudyPlansService.deleteEnabled()) throw new ForbiddenException(tr('academic:deletingPlansIsDisabledItCanBe'));
    if (user.role !== 'SYSTEM_ADMIN') throw new ForbiddenException(tr('academic:onlyTheSystemAdministratorCanDeletePlans'));
    if ((confirm ?? '').trim() !== 'حذف') throw new BadRequestException(tr('common:typeTheWordToConfirm'));
    const plan = await this.prisma.studyPlan.findUnique({ where: { id }, select: { id: true, nameAr: true, versionNumber: true, status: true, academicYears: { select: { id: true, semesters: { select: { id: true } } } } } });
    if (!plan) throw new NotFoundException(tr('academic:thePlanDoesNotExist'));
    const semesterIds = plan.academicYears.flatMap((year) => year.semesters.map((semester) => semester.id));
    const [sections, enrollments, results, periods] = await Promise.all([
      this.prisma.courseSection.count({ where: { semesterId: { in: semesterIds } } }),
      this.prisma.studentEnrollment.count({ where: { semesterId: { in: semesterIds } } }),
      this.prisma.courseResult.count({ where: { semesterId: { in: semesterIds } } }),
      this.prisma.registrationPeriod.count({ where: { semesterId: { in: semesterIds } } }),
    ]);
    if (sections || enrollments || results || periods) {
      throw new ConflictException(tr('academic:thePlanCannotBeDeletedBecauseIts', { sections, enrollments, results, periods }));
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.allow_hard_delete', 'on', true)`;
      const unlinked = await tx.student.updateMany({ where: { studyPlanId: id }, data: { studyPlanId: null, academicYearId: null, semesterId: null } });
      await tx.studyPlan.updateMany({ where: { previousVersionId: id }, data: { previousVersionId: null } });
      await tx.studyPlanCoursePrerequisite.deleteMany({ where: { planCourse: { studyPlanId: id } } });
      await tx.studyPlanCourse.deleteMany({ where: { studyPlanId: id } });
      await tx.studyPlanCurriculumCourse.deleteMany({ where: { studyPlanId: id } });
      await tx.studyPlanCurriculumQuota.deleteMany({ where: { studyPlanId: id } });
      await tx.semester.deleteMany({ where: { id: { in: semesterIds } } });
      await tx.academicYear.deleteMany({ where: { studyPlanId: id } });
      await tx.studyPlan.delete({ where: { id } });
      await tx.auditLog.create({ data: { action: 'TEST_PHASE_DELETE_STUDY_PLAN', entity: 'StudyPlan', entityId: id, userId: user.id, details: JSON.stringify({ name: plan.nameAr, version: plan.versionNumber, status: plan.status, unlinkedStudents: unlinked.count }) } });
      return { deleted: true, unlinkedStudents: unlinked.count };
    });
  }
}
