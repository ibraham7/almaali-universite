import { tr } from '../i18n/index.js';
import { assertSemesterWritable } from '../academic-calendar/term-lock.js';
import { hiddenMarkSemesters } from '../finance/finance-gate.js';
import { EligibilityService } from './eligibility.service.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { findScale } from './grade-calc.js';

// مدة قبول التظلّم بعد نشر النتيجة (أيام). قيمة افتراضية مؤقتة بانتظار قرار الجامعة.
export const APPEAL_WINDOW_DAYS = 7;
const OPEN = ['SUBMITTED', 'UNDER_REVIEW'] as const;

const fullName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) =>
  s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

@Injectable()
export class AppealsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly eligibility: EligibilityService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'GradeAppeal', entityId, userId, details: JSON.stringify(details) } });
  }

  private async studentOf(userId: string) {
    const st = await this.prisma.student.findFirst({ where: { userId }, select: { id: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    return st;
  }

  // برنامج الفصل (يحدّد نطاق صلاحيات الموظف) وجامعته.
  private async scopeOfSemester(semesterId: string) {
    const sem = await this.prisma.semester.findUnique({
      where: { id: semesterId },
      include: { academicYear: { include: { studyPlan: { include: { program: { include: { college: true, department: { include: { college: true } } } } } } } } },
    });
    if (!sem) throw new NotFoundException(tr('common:theSemesterDoesNotExist'));
    const program = sem.academicYear.studyPlan.program;
    return { programId: program.id, universityId: program.college?.universityId ?? program.department?.college.universityId ?? '', label: `${sem.academicYear.levelNumber ? `المستوى ${sem.academicYear.levelNumber} - ` : ''}${sem.nameAr}` };
  }

  /* ---------- الطالب ---------- */

  async mine(userId: string) {
    const st = await this.studentOf(userId);
    const [all, appeals] = await Promise.all([
      this.prisma.courseResult.findMany({ where: { studentId: st.id }, include: { course: { select: { code: true, nameAr: true } }, semester: { select: { nameAr: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.gradeAppeal.findMany({ where: { studentId: st.id }, orderBy: { createdAt: 'desc' } }),
    ]);
    const hidden = await hiddenMarkSemesters(this.prisma, st.id);
    const results = all.filter((r) => !hidden.has(r.semesterId));
    const sheetIds = [...new Set(results.map((r) => r.sourceSheetId).filter((x): x is string => Boolean(x)))];
    const sheets = await this.prisma.gradeSheet.findMany({ where: { id: { in: sheetIds } }, select: { id: true, publishedAt: true } });
    const published = new Map(sheets.map((s) => [s.id, s.publishedAt]));
    const courses = new Map(all.map((r) => [r.courseId, r.course.nameAr]));
    return {
      windowDays: APPEAL_WINDOW_DAYS,
      marksHidden: results.length < all.length ? tr('students:marksHiddenUnpaid') : null,
      results: results.filter((r) => r.sourceSheetId).map((r) => {
        const at = published.get(r.sourceSheetId as string) ?? null;
        const open = appeals.find((a) => a.courseResultId === r.id && (OPEN as readonly string[]).includes(a.status));
        const expired = !at || Date.now() > at.getTime() + APPEAL_WINDOW_DAYS * 86400000;
        const done = appeals.some((a) => a.courseResultId === r.id && (a.status === 'ACCEPTED' || a.status === 'REJECTED'));
        return { id: r.id, courseCode: r.course.code, courseName: r.course.nameAr, semester: r.semester.nameAr, score: Number(r.score), gradeLabel: r.gradeLabel, passed: r.passed, publishedAt: at, canAppeal: !open && !expired && !done, openAppealId: open?.id ?? null, deadline: at ? new Date(at.getTime() + APPEAL_WINDOW_DAYS * 86400000) : null };
      }),
      appeals: appeals.filter((a) => !hidden.has(a.semesterId)).map((a) => ({ id: a.id, courseName: courses.get(a.courseId) ?? '—', status: a.status, reason: a.reason, oldScore: Number(a.oldScore), newScore: a.newScore == null ? null : Number(a.newScore), response: a.response, createdAt: a.createdAt, decidedAt: a.decidedAt })),
    };
  }

  async submit(userId: string, body: { courseResultId?: string; reason?: string }) {
    const st = await this.studentOf(userId);
    const reason = (body.reason ?? '').trim();
    if (reason.length < 10) throw new BadRequestException(tr('exams:enterTheAppealReasonAtLeast10'));
    if (reason.length > 1000) throw new BadRequestException(tr('exams:theAppealReasonIsTooLongLimit'));
    const result = await this.prisma.courseResult.findFirst({ where: { id: body.courseResultId ?? '', studentId: st.id } });
    if (!result || !result.sourceSheetId) throw new NotFoundException(tr('exams:theResultDoesNotExist'));
    if ((await hiddenMarkSemesters(this.prisma, st.id)).has(result.semesterId)) throw new ForbiddenException(tr('students:marksHiddenUnpaid'));
    await assertSemesterWritable(this.prisma, result.semesterId, result.createdAt);
    const sheet = await this.prisma.gradeSheet.findUnique({ where: { id: result.sourceSheetId }, select: { publishedAt: true } });
    if (!sheet?.publishedAt || Date.now() > sheet.publishedAt.getTime() + APPEAL_WINDOW_DAYS * 86400000) throw new ConflictException(tr('exams:theAppealPeriodHasEndedV0Days', { v0: APPEAL_WINDOW_DAYS }));
    const prior = await this.prisma.gradeAppeal.findFirst({ where: { courseResultId: result.id, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED'] } } });
    if (prior) throw new ConflictException(tr('exams:anAppealHasAlreadyBeenSubmittedFor'));
    const a = await this.prisma.gradeAppeal.create({ data: { studentId: st.id, courseResultId: result.id, courseId: result.courseId, semesterId: result.semesterId, sheetId: result.sourceSheetId, reason, oldScore: result.score } });
    await this.audit(userId, 'GRADE_APPEAL_SUBMITTED', a.id, { courseResultId: result.id, oldScore: Number(result.score) });
    return { id: a.id };
  }

  async withdraw(userId: string, id: string) {
    const st = await this.studentOf(userId);
    const res = await this.prisma.gradeAppeal.updateMany({ where: { id, studentId: st.id, status: 'SUBMITTED' }, data: { status: 'WITHDRAWN' } });
    if (res.count !== 1) throw new ConflictException(tr('exams:thisAppealCannotBeWithdrawnItsReview'));
    await this.audit(userId, 'GRADE_APPEAL_WITHDRAWN', id, {});
    return { status: 'WITHDRAWN' };
  }

  /* ---------- الموظفون ---------- */

  async list(actor: Actor, status?: string) {
    const rows = await this.prisma.gradeAppeal.findMany({
      where: status ? { status: status as never } : {},
      include: { student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } } },
      orderBy: { createdAt: 'desc' }, take: 300,
    });
    const courses = await this.prisma.course.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.courseId))] } }, select: { id: true, code: true, nameAr: true } });
    const cmap = new Map(courses.map((c) => [c.id, c]));
    const scopeCache = new Map<string, Promise<{ view: boolean; decide: boolean; label: string }>>();
    const scopeFor = (semesterId: string) => {
      if (!scopeCache.has(semesterId)) {
        scopeCache.set(semesterId, (async () => {
          const sc = await this.scopeOfSemester(semesterId);
          const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
          return { view: await has('results.appeals.view'), decide: await has('results.appeals.approve'), label: sc.label };
        })());
      }
      return scopeCache.get(semesterId) as Promise<{ view: boolean; decide: boolean; label: string }>;
    };
    const out = [];
    for (const r of rows) {
      const sc = await scopeFor(r.semesterId);
      if (!sc.view) continue;
      const c = cmap.get(r.courseId);
      out.push({
        id: r.id, status: r.status, studentId: r.student.universityId, studentName: fullName(r.student), courseCode: c?.code ?? '', courseName: c?.nameAr ?? '—', semester: sc.label,
        reason: r.reason, oldScore: Number(r.oldScore), newScore: r.newScore == null ? null : Number(r.newScore), response: r.response, createdAt: r.createdAt, decidedAt: r.decidedAt,
        canReview: r.status === 'SUBMITTED', canDecide: sc.decide && (OPEN as readonly string[]).includes(r.status),
      });
    }
    return out;
  }

  private async load(actor: Actor, id: string, key: 'results.appeals.view' | 'results.appeals.approve') {
    const a = await this.prisma.gradeAppeal.findUnique({ where: { id } });
    if (!a) throw new NotFoundException(tr('exams:theAppealDoesNotExist'));
    const sc = await this.scopeOfSemester(a.semesterId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
    if (!(await has(key))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThis'));
    return { a, sc };
  }

  async review(actor: Actor, id: string) {
    const { a } = await this.load(actor, id, 'results.appeals.view');
    const res = await this.prisma.gradeAppeal.updateMany({ where: { id: a.id, status: 'SUBMITTED' }, data: { status: 'UNDER_REVIEW', reviewedById: actor.id } });
    if (res.count !== 1) throw new ConflictException(tr('exams:theAppealStatusHasChangedRefreshThe'));
    await this.audit(actor.id, 'GRADE_APPEAL_REVIEW_STARTED', id, {});
    return { status: 'UNDER_REVIEW' };
  }

  async decide(actor: Actor, id: string, body: { accept?: boolean; newScore?: unknown; response?: string }) {
    const { a, sc } = await this.load(actor, id, 'results.appeals.approve');
    if (!(OPEN as readonly string[]).includes(a.status)) throw new ConflictException(tr('exams:theAppealIsAlreadyClosed'));
    const response = (body.response ?? '').trim();
    if (response.length < 3) throw new BadRequestException(tr('exams:enterTheCommitteesReplyToTheStudent'));
    if (body.accept !== true) {
      const res = await this.prisma.gradeAppeal.updateMany({ where: { id, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } }, data: { status: 'REJECTED', response, decidedById: actor.id, decidedAt: new Date() } });
      if (res.count !== 1) throw new ConflictException(tr('exams:theAppealStatusHasChangedRefreshThe'));
      await this.audit(actor.id, 'GRADE_APPEAL_REJECTED', id, { response });
      return { status: 'REJECTED' };
    }
    const n = typeof body.newScore === 'number' ? body.newScore : Number.NaN;
    if (!Number.isFinite(n) || n < 0 || n > 100 || Math.round(n * 100) / 100 !== n) throw new BadRequestException(tr('exams:theNewGradeMustBeBetween0'));
    if (n === Number(a.oldScore)) throw new BadRequestException(tr('exams:theNewGradeIsTheSameAs'));
    const result = await this.prisma.courseResult.findUnique({ where: { id: a.courseResultId } });
    if (!result) throw new ConflictException(tr('exams:theResultIsNoLongerPublishedIts'));
    const scales = await this.prisma.gradeScale.findMany({ where: { universityId: sc.universityId, isActive: true } });
    const m = findScale(scales, n);
    if (!m.scale) throw new BadRequestException(m.error);
    const pass = await this.eligibility.passPercentFor(a.semesterId);
    const passedNow = pass == null ? m.scale.passed : n >= pass;
    await this.prisma.$transaction([
      this.prisma.courseResult.update({ where: { id: result.id }, data: { score: n, gradeScaleId: m.scale.id, gradeLabel: m.scale.label, gradePoint: Number(m.scale.gradePoint), passed: passedNow } }),
      this.prisma.gradeAppeal.update({ where: { id }, data: { status: 'ACCEPTED', newScore: n, response, decidedById: actor.id, decidedAt: new Date() } }),
      this.prisma.auditLog.create({ data: { action: 'GRADE_APPEAL_ACCEPTED', entity: 'GradeAppeal', entityId: id, userId: actor.id, details: JSON.stringify({ courseResultId: result.id, oldScore: Number(a.oldScore), newScore: n, response }) } }),
      ...(a.sheetId ? [this.prisma.gradeSheetEvent.create({ data: { sheetId: a.sheetId, action: 'APPEAL_ACCEPTED', userId: actor.id, fromStatus: 'PUBLISHED', toStatus: 'PUBLISHED', note: `تظلّم مقبول: ${Number(a.oldScore)} ← ${n}` } })] : []),
    ]);
    return { status: 'ACCEPTED', gradeLabel: m.scale.label };
  }
}
