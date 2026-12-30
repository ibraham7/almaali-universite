import { tr, trTerm } from '../i18n/index.js';
import { calendarDeadline } from '../academic-calendar/calendar-deadline.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { GradeEntryStatus, Prisma } from '../generated/prisma/client.js';
import { assertSemesterWritable, semesterLock } from '../academic-calendar/term-lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { EligibilityService } from './eligibility.service.js';
import { APPROVAL_STAGES, EDITABLE, computeTotal, findScale, normalizeComponents, validateScores, type Component, type Scores } from './grade-calc.js';

const ENTRY_STATUSES: GradeEntryStatus[] = ['NORMAL', 'ABSENT', 'DEPRIVED', 'POSTPONED', 'WITHDRAWN'];
const ACTIVE_ENROLLMENT = ['APPROVED', 'CONFIRMED'] as const;
const REVIEW_STATUSES = ['SUBMITTED', 'DEPT_APPROVED', 'DEAN_APPROVED', 'FINAL_APPROVED'] as const;

const studentName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) =>
  s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

interface Ctx {
  sheet: Prisma.GradeSheetGetPayload<Record<string, never>>;
  section: { id: string; sectionNumber: string; semesterId: string; course: { id: string; code: string; nameAr: string }; teacher: { id: string; name: string; userId: string | null } | null };
  programId: string;
  programName: string;
  semesterLabel: string;
  universityId: string;
}

// صلاحيات كل صفحة امتحانات تعرض قائمة الفصول.
const SEMESTER_KEYS: Record<string, string[] | undefined> = {
  grades: ['results.sheets.view', 'results.sheets.update', 'results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve', 'results.publication.manage'],
  eligibility: ['results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage'],
  schedule: ['results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage'],
  invigilation: ['results.invigilation.manage'],
  reports: ['results.reports.view'],
};

@Injectable()
export class GradeSheetsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly eligibility: EligibilityService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'GradeSheet', entityId, userId, details: JSON.stringify(details) } });
  }

  private async event(sheetId: string, action: string, userId: string, from: Ctx['sheet']['status'] | null, to: Ctx['sheet']['status'] | null, note?: string) {
    await this.prisma.gradeSheetEvent.create({ data: { sheetId, action, userId, fromStatus: from, toStatus: to, note: note ?? null } });
  }

  // سياق الشعبة: البرنامج الذي يحدّد النطاق (الفصل ← السنة ← الخطة ← البرنامج) وجامعته.
  private async contextFor(section: Ctx['section']): Promise<Pick<Ctx, 'programId' | 'programName' | 'semesterLabel' | 'universityId'>> {
    const semester = await this.prisma.semester.findUnique({
      where: { id: section.semesterId },
      include: { academicYear: { include: { studyPlan: { include: { program: { include: { college: true, department: { include: { college: true } } } } } } } } },
    });
    if (!semester) throw new NotFoundException(tr('exams:theSectionsSemesterDoesNotExist'));
    const program = semester.academicYear.studyPlan.program;
    const universityId = program.college?.universityId ?? program.department?.college.universityId;
    if (!universityId) throw new BadRequestException(tr('exams:theUniversityForThisProgramCouldNot'));
    return { programId: program.id, programName: program.nameAr, semesterLabel: `${semester.academicYear.levelNumber ? `المستوى ${semester.academicYear.levelNumber} - ` : ''}${semester.nameAr}`, universityId };
  }

  private async loadCtx(sheetId: string): Promise<Ctx> {
    const sheet = await this.prisma.gradeSheet.findUnique({ where: { id: sheetId } });
    if (!sheet) throw new NotFoundException(tr('exams:theGradeSheetDoesNotExist'));
    const section = await this.prisma.courseSection.findUnique({ where: { id: sheet.sectionId }, select: { id: true, sectionNumber: true, semesterId: true, course: { select: { id: true, code: true, nameAr: true } }, teacher: { select: { id: true, name: true, userId: true } } } });
    if (!section) throw new NotFoundException(tr('common:theSectionDoesNotExist'));
    return { sheet, section, ...(await this.contextFor(section)) };
  }

  // الصلاحيات الفعلية للمنفّذ على كشف بعينه (تُفرض في الخادم وتُعرض للواجهة).
  // بعد الإغلاق الأكاديمي للفصل يصبح الكشف للعرض فقط مهما كانت صلاحيات المنفّذ.
  private async capabilities(actor: Actor, ctx: Ctx) {
    // مهلة الإدخال: مهلة الكشف إن حُدّدت، وإلا نهاية موعد «رصد العلامات» في التقويم الجامعي.
    const cal = ctx.sheet.entryDeadline ? null : await calendarDeadline(this.prisma, ctx.section.semesterId, 'GRADE_ENTRY');
    const caps = { ...(await this.baseCapabilities(actor, ctx, ctx.sheet.entryDeadline ?? cal?.endAt ?? null)), calendarDeadline: cal?.endAt ?? null };
    const lockedTerm = await semesterLock(this.prisma, ctx.section.semesterId, ctx.sheet.createdAt);
    if (!lockedTerm) return { ...caps, lockedTerm: null as string | null };
    return { ...caps, canEnter: false, canSubmit: false, canEditStructure: false, canApprove: false, canReturn: false, canPublish: false, canUnpublish: false, canResolveSpecial: false, lockedTerm };
  }

  private async baseCapabilities(actor: Actor, ctx: Ctx, deadline: Date | null) {
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: ctx.programId });
    const [view, grades, manage, dept, dean, fin, publish, special] = await Promise.all(
      ['results.sheets.view', 'results.grades.create', 'results.sheets.update', 'results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve', 'results.publication.manage', 'results.special_status.update'].map(has),
    );
    const isTeacher = ctx.section.teacher?.userId === actor.id;
    const status = ctx.sheet.status;
    const deadlinePassed = Boolean(deadline && deadline.getTime() < Date.now());
    const mayEnter = manage || (isTeacher && grades);
    const stage = APPROVAL_STAGES[status];
    const stagePerms: Record<string, boolean> = { 'results.department_approval.approve': dept, 'results.dean_approval.approve': dean, 'results.final_approval.approve': fin };
    const stageAllowed = stage ? stagePerms[stage.permission] : false;
    const ownSubmission = ctx.sheet.submittedById === actor.id && actor.role !== 'SYSTEM_ADMIN';
    return {
      // «إدخال الدرجات» وحدها تخص شعب المدرّس، فلا تفتح كشوف غيره.
      anyAccess: isTeacher || view || manage || dept || dean || fin || publish || special,
      canEnter: EDITABLE.includes(status) && mayEnter && (!deadlinePassed || manage),
      canSubmit: EDITABLE.includes(status) && mayEnter && (!deadlinePassed || manage),
      canManage: manage,
      canEditStructure: manage && EDITABLE.includes(status),
      canApprove: Boolean(stage) && Boolean(stageAllowed) && !ownSubmission,
      approveLabel: stage?.label ?? null,
      canReturn: (REVIEW_STATUSES as readonly string[]).includes(status) && (Boolean(stageAllowed) || manage || (status === 'FINAL_APPROVED' && publish)),
      canPublish: status === 'FINAL_APPROVED' && publish,
      canUnpublish: status === 'PUBLISHED' && publish,
      canResolveSpecial: status === 'PUBLISHED' && special,
      deadlinePassed,
      isTeacher,
    };
  }

  /* ---------- أنواع الامتحانات ---------- */

  examTypes() { return this.prisma.examType.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }] }); }

  async createExamType(body: { code?: string; nameAr?: string; defaultMax?: number | null; sortOrder?: number }, userId: string) {
    const code = (body.code ?? '').trim().toUpperCase();
    const nameAr = (body.nameAr ?? '').trim();
    if (!/^[A-Z0-9_]{2,30}$/.test(code)) throw new BadRequestException(tr('exams:codeUppercaseEnglishLettersDigitsAndUnderscores'));
    if (nameAr.length < 2 || nameAr.length > 60) throw new BadRequestException(tr('exams:theTypeNameMustBeBetween2'));
    const defaultMax = body.defaultMax == null ? null : Number(body.defaultMax);
    if (defaultMax != null && (!Number.isFinite(defaultMax) || defaultMax <= 0 || defaultMax > 100)) throw new BadRequestException(tr('exams:theDefaultMarkMustBeBetween0'));
    if (await this.prisma.examType.findUnique({ where: { code } })) throw new ConflictException(tr('exams:thisCodeIsAlreadyUsed'));
    const row = await this.prisma.examType.create({ data: { code, nameAr, defaultMax, sortOrder: Number(body.sortOrder) || 0 } });
    await this.audit(userId, 'EXAM_TYPE_CREATED', row.id, { code, nameAr, defaultMax });
    return row;
  }

  async updateExamType(id: string, body: { nameAr?: string; defaultMax?: number | null; sortOrder?: number; isActive?: boolean }, userId: string) {
    const found = await this.prisma.examType.findUnique({ where: { id } });
    if (!found) throw new NotFoundException(tr('exams:theTypeDoesNotExist'));
    const data: Prisma.ExamTypeUpdateInput = {};
    if (body.nameAr !== undefined) { const n = body.nameAr.trim(); if (n.length < 2 || n.length > 60) throw new BadRequestException(tr('exams:theTypeNameMustBeBetween2')); data.nameAr = n; }
    if (body.defaultMax !== undefined) { const m = body.defaultMax == null ? null : Number(body.defaultMax); if (m != null && (!Number.isFinite(m) || m <= 0 || m > 100)) throw new BadRequestException(tr('exams:theDefaultMarkMustBeBetween0')); data.defaultMax = m; }
    if (body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder) || 0;
    if (typeof body.isActive === 'boolean') data.isActive = body.isActive;
    const row = await this.prisma.examType.update({ where: { id }, data });
    await this.audit(userId, 'EXAM_TYPE_UPDATED', id, body);
    return row;
  }

  /* ---------- القوائم والخيارات ---------- */

  // الفصول التي يعمل عليها المستخدم في هذه الصفحة فقط: ضمن نطاق صلاحيته، أو له فيها شعبة يدرّسها (لكشوف العلامات).
  async semesters(actor: Actor, page: string | undefined) {
    const keys = SEMESTER_KEYS[page ?? 'grades'];
    if (!keys) throw new BadRequestException(tr('exams:unknownPage'));
    const grouped = await this.prisma.courseSection.groupBy({ by: ['semesterId'] });
    const all = await this.prisma.semester.findMany({
      where: { id: { in: grouped.map((g) => g.semesterId) } },
      include: { academicYear: { include: { studyPlan: { include: { program: { select: { id: true, nameAr: true } } } } } } },
      orderBy: { createdAt: 'desc' },
    });
    const mine = keys === SEMESTER_KEYS.grades ? new Set((await this.prisma.courseSection.groupBy({ by: ['semesterId'], where: { teacher: { userId: actor.id } } })).map((g) => g.semesterId)) : new Set<string>();
    const programs = new Map<string, boolean>();
    for (const id of new Set(all.map((s) => s.academicYear.studyPlan.program.id))) {
      const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: id });
      programs.set(id, (await Promise.all(keys.map(has))).some(Boolean));
    }
    const semesters = all.filter((s) => mine.has(s.id) || programs.get(s.academicYear.studyPlan.program.id));
    return semesters.map((s) => ({ id: s.id, label: `${s.academicYear.studyPlan.program.nameAr} — ${s.academicYear.levelNumber ? `المستوى ${s.academicYear.levelNumber} — ` : ''}${s.nameAr}` }));
  }

  async list(actor: Actor, q: { semesterId?: string; status?: string }) {
    if (!q.semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    const sections = await this.prisma.courseSection.findMany({
      where: { semesterId: q.semesterId },
      select: { id: true, sectionNumber: true, semesterId: true, course: { select: { id: true, code: true, nameAr: true } }, teacher: { select: { id: true, name: true, userId: true } }, gradeSheet: true },
      orderBy: [{ course: { code: 'asc' } }, { sectionNumber: 'asc' }],
    });
    if (!sections.length) return { rows: [], programName: null };
    const base = await this.contextFor(sections[0] as Ctx['section']);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: base.programId });
    // «إدخال الدرجات» وحدها لا تُظهر إلا شعب المدرّس نفسه.
    const keys = ['results.sheets.view', 'results.sheets.update', 'results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve', 'results.publication.manage'];
    const anyKey = (await Promise.all(keys.map(has))).some(Boolean);
    const canManage = await has('results.sheets.update');
    const counts = await this.prisma.gradeEntry.groupBy({ by: ['sheetId'], _count: { _all: true }, where: { sheetId: { in: sections.map((s) => s.gradeSheet?.id).filter((x): x is string => Boolean(x)) } } });
    const complete = await this.prisma.gradeEntry.groupBy({ by: ['sheetId'], _count: { _all: true }, where: { sheetId: { in: counts.map((c) => c.sheetId) }, OR: [{ total: { not: null } }, { status: { not: 'NORMAL' } }] } });
    const total = new Map(counts.map((c) => [c.sheetId, c._count._all]));
    const done = new Map(complete.map((c) => [c.sheetId, c._count._all]));
    const rows = sections
      .filter((s) => anyKey || s.teacher?.userId === actor.id)
      .map((s) => ({
        sectionId: s.id, sheetId: s.gradeSheet?.id ?? null, status: s.gradeSheet?.status ?? null,
        courseCode: s.course.code, courseName: s.course.nameAr, sectionNumber: s.sectionNumber, teacherName: s.teacher?.name ?? null,
        students: s.gradeSheet ? total.get(s.gradeSheet.id) ?? 0 : 0, entered: s.gradeSheet ? done.get(s.gradeSheet.id) ?? 0 : 0,
        entryDeadline: s.gradeSheet?.entryDeadline ?? null, isMine: s.teacher?.userId === actor.id,
      }))
      .filter((r) => !q.status || r.status === q.status);
    return { rows, programName: base.programName, canManage };
  }

  /* ---------- إنشاء الكشوف ---------- */

  private async defaultComponents(): Promise<Component[]> {
    const types = await this.prisma.examType.findMany({ where: { isActive: true, defaultMax: { not: null } }, orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }] });
    if (!types.length) throw new BadRequestException(tr('exams:defineTheExamTypesAndTheirDefault'));
    const r = normalizeComponents(types.map((t) => ({ nameAr: t.nameAr, maxScore: Number(t.defaultMax) })));
    if (r.error) throw new BadRequestException(tr('exams:activeExamTypesError', { error: r.error }));
    return r.components;
  }

  private async rosterItems(sectionId: string) {
    return this.prisma.enrollmentItem.findMany({
      where: { sectionId, status: 'ACTIVE', enrollment: { status: { in: [...ACTIVE_ENROLLMENT] } } },
      select: { id: true },
    });
  }

  async createSheet(actor: Actor, body: { sectionId?: string; components?: unknown }) {
    const section = await this.prisma.courseSection.findUnique({ where: { id: body.sectionId ?? '' }, select: { id: true, sectionNumber: true, semesterId: true, course: { select: { id: true, code: true, nameAr: true } }, teacher: { select: { id: true, name: true, userId: true } }, gradeSheet: { select: { id: true } } } });
    if (!section) throw new NotFoundException(tr('common:theSectionDoesNotExist'));
    const base = await this.contextFor(section);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: base.programId });
    if (!(await has('results.sheets.update'))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToCreate'));
    if (section.gradeSheet) throw new ConflictException(tr('exams:theSectionAlreadyHasAGradeSheet'));
    await assertSemesterWritable(this.prisma, section.semesterId);
    let components: Component[];
    if (body.components) { const r = normalizeComponents(body.components); if (r.error) throw new BadRequestException(r.error); components = r.components; } else components = await this.defaultComponents();
    const items = await this.rosterItems(section.id);
    const sheet = await this.prisma.gradeSheet.create({ data: { sectionId: section.id, components: components as unknown as Prisma.InputJsonValue, createdById: actor.id, entries: { create: items.map((i) => ({ enrollmentItemId: i.id })) } } });
    await this.event(sheet.id, 'CREATED', actor.id, null, 'DRAFT');
    await this.audit(actor.id, 'GRADE_SHEET_CREATED', sheet.id, { sectionId: section.id, students: items.length });
    return { id: sheet.id };
  }

  async createBulk(actor: Actor, semesterId: string | undefined) {
    if (!semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    await assertSemesterWritable(this.prisma, semesterId);
    const sections = await this.prisma.courseSection.findMany({ where: { semesterId, gradeSheet: null }, select: { id: true } });
    let created = 0; const skipped: string[] = [];
    for (const s of sections) {
      try { await this.createSheet(actor, { sectionId: s.id }); created += 1; } catch (e) { if (e instanceof BadRequestException && created === 0 && skipped.length === 0) throw e; skipped.push(s.id); }
    }
    return { created, skipped: skipped.length };
  }

  /* ---------- التفاصيل ---------- */

  async detail(actor: Actor, sheetId: string) {
    let ctx = await this.loadCtx(sheetId);
    const caps0 = await this.capabilities(actor, ctx);
    if (!caps0.anyAccess) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThis3'));
    if (EDITABLE.includes(ctx.sheet.status)) await this.syncRoster(ctx.sheet.id, ctx.section.id);
    ctx = { ...ctx, sheet: (await this.prisma.gradeSheet.findUniqueOrThrow({ where: { id: sheetId } })) };
    const [entries, events] = await Promise.all([
      this.prisma.gradeEntry.findMany({ where: { sheetId }, include: { enrollmentItem: { select: { enrollment: { select: { student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } } } } } } } }),
      this.prisma.gradeSheetEvent.findMany({ where: { sheetId }, orderBy: { createdAt: 'asc' }, take: 200 }),
    ]);
    const userIds = [...new Set(events.map((e) => e.userId).filter((x): x is string => Boolean(x)))];
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, username: true } });
    const uname = new Map(users.map((u) => [u.id, u.displayName ?? u.username ?? '—']));
    const components = ctx.sheet.components as unknown as Component[];
    const caps = await this.capabilities(actor, ctx);
    const elig = await this.eligibility.evaluateItems(entries.map((e) => e.enrollmentItemId), ctx.section.semesterId);
    return {
      id: ctx.sheet.id, status: ctx.sheet.status, returnNote: ctx.sheet.returnNote, entryDeadline: ctx.sheet.entryDeadline, publishedAt: ctx.sheet.publishedAt,
      course: { code: ctx.section.course.code, name: ctx.section.course.nameAr, sectionNumber: ctx.section.sectionNumber }, teacherName: ctx.section.teacher?.name ?? null,
      programName: ctx.programName, semesterLabel: ctx.semesterLabel, components,
      entries: entries.map((e) => {
        const st = e.enrollmentItem.enrollment.student;
        const scores = (e.scores ?? {}) as Scores;
        return { id: e.id, universityId: st.universityId, name: studentName(st), status: e.status, scores, total: e.total == null ? null : Number(e.total), complete: computeTotal(components, e.status, scores).complete, eligible: elig.map.get(e.enrollmentItemId)?.allowed ?? true, eligibilityReasons: elig.map.get(e.enrollmentItemId)?.reasons ?? [] };
      }).sort((a, b) => a.universityId.localeCompare(b.universityId)),
      events: events.map((e) => ({ id: e.id, action: e.action, from: e.fromStatus, to: e.toStatus, note: e.note, by: e.userId ? uname.get(e.userId) ?? '—' : '—', at: e.createdAt })),
      caps,
    };
  }

  // مزامنة قائمة الطلاب مع التسجيل الفعلي أثناء الإدخال (طالب أُضيف/أُسقط).
  private async syncRoster(sheetId: string, sectionId: string) {
    const items = new Set((await this.rosterItems(sectionId)).map((i) => i.id));
    const existing = await this.prisma.gradeEntry.findMany({ where: { sheetId }, select: { id: true, enrollmentItemId: true, total: true, scores: true } });
    const have = new Set(existing.map((e) => e.enrollmentItemId));
    const toAdd = [...items].filter((id) => !have.has(id));
    const toRemove = existing.filter((e) => !items.has(e.enrollmentItemId) && e.total == null && Object.keys((e.scores ?? {}) as object).length === 0).map((e) => e.id);
    if (toAdd.length) await this.prisma.gradeEntry.createMany({ data: toAdd.map((enrollmentItemId) => ({ sheetId, enrollmentItemId })), skipDuplicates: true });
    if (toRemove.length) await this.prisma.gradeEntry.deleteMany({ where: { id: { in: toRemove } } });
  }

  /* ---------- الإدخال ---------- */

  private async requireCtx(actor: Actor, sheetId: string) {
    const ctx = await this.loadCtx(sheetId);
    const caps = await this.capabilities(actor, ctx);
    if (caps.lockedTerm) throw new ConflictException(tr('exams:lockedtermIsAcademicallyClosedItsGradeSheets', { lockedTerm: caps.lockedTerm }));
    return { ctx, caps };
  }

  async saveEntries(actor: Actor, sheetId: string, body: { entries?: Array<{ id?: string; status?: string; scores?: unknown }> }) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!EDITABLE.includes(ctx.sheet.status)) throw new ConflictException(tr('exams:theSheetIsLockedForEditingIn'));
    if (!caps.canEnter) throw new ForbiddenException(caps.deadlinePassed ? tr('exams:theEntryDeadlineHasPassed') : tr('exams:youDoNotHavePermissionToEnter'));
    const list = body.entries ?? [];
    if (!Array.isArray(list) || list.length === 0 || list.length > 500) throw new BadRequestException(tr('exams:send1To500Rows'));
    const components = ctx.sheet.components as unknown as Component[];
    const current = await this.prisma.gradeEntry.findMany({ where: { sheetId, id: { in: list.map((e) => e.id ?? '') } }, include: { enrollmentItem: { select: { enrollment: { select: { student: { select: { universityId: true } } } } } } } });
    const byId = new Map(current.map((e) => [e.id, e]));
    const updates: Array<{ id: string; status: GradeEntryStatus; scores: Scores; total: number | null; old: unknown; sid: string }> = [];
    for (const row of list) {
      const cur = row.id ? byId.get(row.id) : undefined;
      if (!cur) throw new BadRequestException(tr('exams:aRowDoesNotBelongToThis'));
      const status = (row.status ?? cur.status) as GradeEntryStatus;
      if (!ENTRY_STATUSES.includes(status)) throw new BadRequestException(tr('exams:theStudentStatusIsNotValid'));
      const v = validateScores(components, row.scores ?? cur.scores);
      if (v.error) throw new BadRequestException(`${cur.enrollmentItem.enrollment.student.universityId}: ${v.error}`);
      const scores = status === 'NORMAL' ? v.scores : {};
      const { total } = computeTotal(components, status, scores);
      const same = cur.status === status && JSON.stringify(cur.scores ?? {}) === JSON.stringify(scores);
      if (!same) updates.push({ id: cur.id, status, scores, total, old: { status: cur.status, scores: cur.scores, total: cur.total == null ? null : Number(cur.total) }, sid: cur.enrollmentItem.enrollment.student.universityId });
    }
    await this.prisma.$transaction([
      ...updates.map((u) => this.prisma.gradeEntry.update({ where: { id: u.id }, data: { status: u.status, scores: u.scores as unknown as Prisma.InputJsonValue, total: u.total } })),
      this.prisma.auditLog.createMany({ data: updates.map((u) => ({ action: 'GRADE_ENTRY_CHANGED', entity: 'GradeEntry', entityId: u.id, userId: actor.id, details: JSON.stringify({ sheetId, student: u.sid, old: u.old, new: { status: u.status, scores: u.scores, total: u.total } }) })) }),
    ]);
    return { saved: updates.length };
  }

  // تحويل الطلاب غير المؤهلين إلى «محروم» في الكشف (تُمسح علاماتهم، ويُسجَّل ذلك بالتدقيق).
  async applyEligibility(actor: Actor, sheetId: string) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canEnter) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToEdit2'));
    const entries = await this.prisma.gradeEntry.findMany({ where: { sheetId, status: 'NORMAL' }, include: { enrollmentItem: { select: { enrollment: { select: { student: { select: { universityId: true } } } } } } } });
    const elig = await this.eligibility.evaluateItems(entries.map((e) => e.enrollmentItemId), ctx.section.semesterId);
    const targets = entries.filter((e) => elig.map.get(e.enrollmentItemId)?.allowed === false);
    await this.prisma.$transaction([
      ...targets.map((e) => this.prisma.gradeEntry.update({ where: { id: e.id }, data: { status: 'DEPRIVED', scores: {}, total: null } })),
      this.prisma.auditLog.createMany({ data: targets.map((e) => ({ action: 'GRADE_ENTRY_CHANGED', entity: 'GradeEntry', entityId: e.id, userId: actor.id, details: JSON.stringify({ sheetId, student: e.enrollmentItem.enrollment.student.universityId, old: { status: e.status, scores: e.scores, total: e.total == null ? null : Number(e.total) }, new: { status: 'DEPRIVED' }, reasons: elig.map.get(e.enrollmentItemId)?.reasons }) })) }),
    ]);
    return { applied: targets.length };
  }

  async setComponents(actor: Actor, sheetId: string, raw: unknown) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canEditStructure) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToEdit3'));
    const r = normalizeComponents(raw);
    if (r.error) throw new BadRequestException(r.error);
    const next = r.components; const old = ctx.sheet.components as unknown as Component[];
    const removed = old.filter((c) => !next.some((n) => n.id === c.id));
    const entries = await this.prisma.gradeEntry.findMany({ where: { sheetId } });
    for (const e of entries) {
      const scores = (e.scores ?? {}) as Scores;
      for (const c of removed) if (typeof scores[c.id] === 'number') throw new BadRequestException(tr('exams:namearCannotBeDeletedBecauseMarksHave', { nameAr: c.nameAr }));
      for (const c of next) if (typeof scores[c.id] === 'number' && scores[c.id] > c.maxScore) throw new BadRequestException(tr('exams:marksEnteredInNamearExceedTheNew', { nameAr: c.nameAr, maxScore: c.maxScore }));
    }
    await this.prisma.$transaction([
      this.prisma.gradeSheet.update({ where: { id: sheetId }, data: { components: next as unknown as Prisma.InputJsonValue } }),
      ...entries.map((e) => { const { total } = computeTotal(next, e.status, (e.scores ?? {}) as Scores); return this.prisma.gradeEntry.update({ where: { id: e.id }, data: { total } }); }),
    ]);
    await this.audit(actor.id, 'GRADE_SHEET_COMPONENTS_CHANGED', sheetId, { old, new: next });
    await this.event(sheetId, 'COMPONENTS_CHANGED', actor.id, ctx.sheet.status, ctx.sheet.status);
    return { ok: true };
  }

  async setDeadline(actor: Actor, sheetId: string, value: string | null | undefined) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canManage) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToSet'));
    let date: Date | null = null;
    if (value) { date = new Date(value); if (Number.isNaN(date.getTime())) throw new BadRequestException(tr('common:theDateIsNotValid')); }
    await this.prisma.gradeSheet.update({ where: { id: sheetId }, data: { entryDeadline: date } });
    await this.audit(actor.id, 'GRADE_SHEET_DEADLINE_SET', sheetId, { from: ctx.sheet.entryDeadline, to: date });
    return { entryDeadline: date };
  }

  /* ---------- المراحل ---------- */

  private async transition(sheetId: string, from: Ctx['sheet']['status'], to: Ctx['sheet']['status'], actorId: string, action: string, extra: Prisma.GradeSheetUpdateInput = {}, note?: string) {
    const res = await this.prisma.gradeSheet.updateMany({ where: { id: sheetId, status: from }, data: { status: to, ...(extra as object) } });
    if (res.count !== 1) throw new ConflictException(tr('exams:theSheetStatusChangedDuringTheOperation'));
    await this.event(sheetId, action, actorId, from, to, note);
    await this.audit(actorId, `GRADE_SHEET_${action}`, sheetId, { from, to, note });
  }

  async submit(actor: Actor, sheetId: string) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canSubmit) throw new ForbiddenException(tr('exams:youCannotSubmitThisSheetWithIts'));
    await this.syncRoster(sheetId, ctx.section.id);
    const entries = await this.prisma.gradeEntry.findMany({ where: { sheetId } });
    if (!entries.length) throw new BadRequestException(tr('common:thereAreNoStudentsRegisteredInThis'));
    const components = ctx.sheet.components as unknown as Component[];
    const incomplete = entries.filter((e) => !computeTotal(components, e.status, (e.scores ?? {}) as Scores).complete).length;
    if (incomplete) throw new BadRequestException(tr('exams:studentsWithIncompleteGradesIncompleteCompleteThe', { incomplete }));
    const elig = await this.eligibility.evaluateItems(entries.map((e) => e.enrollmentItemId), ctx.section.semesterId);
    const denied = entries.filter((e) => e.status === 'NORMAL' && elig.map.get(e.enrollmentItemId)?.allowed === false).length;
    if (denied) throw new BadRequestException(tr('exams:studentsWhoAreNotEligibleToSit', { denied }));
    const scales = await this.prisma.gradeScale.findMany({ where: { universityId: ctx.universityId, isActive: true } });
    if (!scales.length) throw new BadRequestException(tr('exams:theUniversityHasNoActiveGradingScale'));
    const bad = entries.filter((e) => e.total != null && findScale(scales, Number(e.total)).error).map((e) => Number(e.total));
    if (bad.length) throw new BadRequestException(tr('exams:gradesThatDoNotMatchTheGrading', { v0: [...new Set(bad)].slice(0, 5).join(tr('common:listSeparator')) }));
    await this.transition(sheetId, ctx.sheet.status, 'SUBMITTED', actor.id, 'SUBMITTED', { submittedById: actor.id, submittedAt: new Date(), returnNote: null });
    return { status: 'SUBMITTED' };
  }

  async approve(actor: Actor, sheetId: string) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    const stage = APPROVAL_STAGES[ctx.sheet.status];
    if (!stage) throw new ConflictException(tr('exams:theSheetIsNotAtAnApproval'));
    if (!caps.canApprove) throw new ForbiddenException(ctx.sheet.submittedById === actor.id ? tr('exams:youCannotApproveASheetThatYou') : tr('exams:youDoNotHavePermissionForLabel', { label: trTerm(stage.label) }));
    await this.transition(sheetId, ctx.sheet.status, stage.next, actor.id, 'APPROVED');
    return { status: stage.next };
  }

  async returnSheet(actor: Actor, sheetId: string, note: string | undefined) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canReturn) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToReturn'));
    const text = (note ?? '').trim();
    if (text.length < 3) throw new BadRequestException(tr('exams:enterTheReasonForReturningIt'));
    await this.transition(sheetId, ctx.sheet.status, 'RETURNED', actor.id, 'RETURNED', { returnNote: text.slice(0, 500) }, text.slice(0, 500));
    return { status: 'RETURNED' };
  }

  async publish(actor: Actor, sheetId: string) {
    const { ctx, caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canPublish) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToPublish'));
    const entries = await this.prisma.gradeEntry.findMany({ where: { sheetId }, include: { enrollmentItem: { select: { id: true, courseId: true, enrollment: { select: { studentId: true } } } } } });
    const scales = await this.prisma.gradeScale.findMany({ where: { universityId: ctx.universityId, isActive: true } });
    const results: Prisma.CourseResultUncheckedCreateInput[] = [];
    const pass = await this.eligibility.passPercentFor(ctx.section.semesterId);
    for (const e of entries) {
      if (e.status !== 'NORMAL' || e.total == null) continue;
      const m = findScale(scales, Number(e.total));
      if (!m.scale) throw new BadRequestException(m.error);
      results.push({ enrollmentItemId: e.enrollmentItem.id, studentId: e.enrollmentItem.enrollment.studentId, courseId: e.enrollmentItem.courseId, semesterId: ctx.section.semesterId, gradeScaleId: m.scale.id, sourceSheetId: sheetId, score: Number(e.total), gradeLabel: m.scale.label, gradePoint: Number(m.scale.gradePoint), passed: pass == null ? m.scale.passed : Number(e.total) >= pass });
    }
    await this.prisma.$transaction([
      ...results.map((r) => this.prisma.courseResult.upsert({ where: { enrollmentItemId: r.enrollmentItemId }, create: r, update: { gradeScaleId: r.gradeScaleId, sourceSheetId: r.sourceSheetId, score: r.score, gradeLabel: r.gradeLabel, gradePoint: r.gradePoint, passed: r.passed } })),
      this.prisma.gradeSheet.update({ where: { id: sheetId }, data: { publishedAt: new Date() } }),
    ]);
    await this.transition(sheetId, 'FINAL_APPROVED', 'PUBLISHED', actor.id, 'PUBLISHED', {}, `${results.length} نتيجة`);
    return { status: 'PUBLISHED', results: results.length };
  }

  async unpublish(actor: Actor, sheetId: string, note: string | undefined) {
    const { caps } = await this.requireCtx(actor, sheetId);
    if (!caps.canUnpublish) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToWithdraw'));
    const text = (note ?? '').trim();
    if (text.length < 3) throw new BadRequestException(tr('exams:enterTheReasonForWithdrawingPublication'));
    // الحذف النهائي ممنوع افتراضياً في قاعدة البيانات؛ سحب النشر إجراء مقصود ومُدقَّق فيُسمح به داخل المعاملة فقط.
    const removed = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.allow_hard_delete', 'on', true)`;
      return tx.courseResult.deleteMany({ where: { sourceSheetId: sheetId } });
    });
    await this.transition(sheetId, 'PUBLISHED', 'FINAL_APPROVED', actor.id, 'UNPUBLISHED', { publishedAt: null }, text.slice(0, 500));
    return { status: 'FINAL_APPROVED', removed: removed.count };
  }

  // استكمال حالة خاصة (غائب/مؤجّل/محروم/منسحب) بعد نشر الكشف: إدخال العلامات وإصدار النتيجة مع سبب مسجّل.
  async resolveEntry(actor: Actor, sheetId: string, entryId: string, body: { scores?: unknown; note?: string }) {
    const ctx = await this.loadCtx(sheetId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: ctx.programId });
    if (!(await has('results.special_status.update'))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToComplete'));
    await assertSemesterWritable(this.prisma, ctx.section.semesterId, ctx.sheet.createdAt);
    if (ctx.sheet.status !== 'PUBLISHED') throw new ConflictException(tr('exams:completionIsDoneOnlyAfterTheSheet'));
    const note = (body.note ?? '').trim();
    if (note.length < 3) throw new BadRequestException(tr('exams:enterTheCompletionReasonForExampleMake'));
    const entry = await this.prisma.gradeEntry.findFirst({ where: { id: entryId, sheetId }, include: { enrollmentItem: { select: { id: true, courseId: true, enrollment: { select: { studentId: true, student: { select: { universityId: true } } } } } } } });
    if (!entry) throw new NotFoundException(tr('exams:theStudentsRowDoesNotExistIn'));
    if (entry.status === 'NORMAL') throw new ConflictException(tr('exams:thisStudentHasARegularGradeCompletion'));
    const components = ctx.sheet.components as unknown as Component[];
    const v = validateScores(components, body.scores);
    if (v.error) throw new BadRequestException(v.error);
    const { total, complete } = computeTotal(components, 'NORMAL', v.scores);
    if (!complete || total == null) throw new BadRequestException(tr('exams:enterAllTheGradeComponents'));
    const scales = await this.prisma.gradeScale.findMany({ where: { universityId: ctx.universityId, isActive: true } });
    const m = findScale(scales, total);
    if (!m.scale) throw new BadRequestException(m.error);
    const item = entry.enrollmentItem;
    const pass = await this.eligibility.passPercentFor(ctx.section.semesterId);
    const passedNow = pass == null ? m.scale.passed : total >= pass;
    await this.prisma.$transaction([
      this.prisma.gradeEntry.update({ where: { id: entry.id }, data: { status: 'NORMAL', scores: v.scores as unknown as Prisma.InputJsonValue, total } }),
      this.prisma.courseResult.upsert({
        where: { enrollmentItemId: item.id },
        create: { enrollmentItemId: item.id, studentId: item.enrollment.studentId, courseId: item.courseId, semesterId: ctx.section.semesterId, gradeScaleId: m.scale.id, sourceSheetId: sheetId, score: total, gradeLabel: m.scale.label, gradePoint: Number(m.scale.gradePoint), passed: passedNow },
        update: { gradeScaleId: m.scale.id, sourceSheetId: sheetId, score: total, gradeLabel: m.scale.label, gradePoint: Number(m.scale.gradePoint), passed: passedNow },
      }),
      this.prisma.auditLog.create({ data: { action: 'GRADE_SPECIAL_RESOLVED', entity: 'GradeEntry', entityId: entry.id, userId: actor.id, details: JSON.stringify({ sheetId, student: item.enrollment.student.universityId, oldStatus: entry.status, total, note }) } }),
      this.prisma.gradeSheetEvent.create({ data: { sheetId, action: 'SPECIAL_RESOLVED', userId: actor.id, fromStatus: 'PUBLISHED', toStatus: 'PUBLISHED', note: `${item.enrollment.student.universityId}: ${total} — ${note}`.slice(0, 500) } }),
    ]);
    return { total, gradeLabel: m.scale.label };
  }

  /* ---------- ربط الأساتذة بالحسابات ---------- */

  async teachers() {
    const rows = await this.prisma.teacher.findMany({ orderBy: { name: 'asc' }, include: { user: { select: { id: true, username: true, displayName: true } } } });
    return rows.map((t) => ({ id: t.id, name: t.name, user: t.user ? { id: t.user.id, name: t.user.displayName ?? t.user.username ?? '—' } : null }));
  }

  async linkTeacher(actor: Actor, teacherId: string, userId: string | null | undefined) {
    const t = await this.prisma.teacher.findUnique({ where: { id: teacherId } });
    if (!t) throw new NotFoundException(tr('exams:theInstructorDoesNotExist'));
    if (userId) {
      if (!(await this.prisma.user.findFirst({ where: { id: userId, role: { code: { not: 'STUDENT' } } }, select: { id: true } }))) throw new NotFoundException(tr('common:theUserDoesNotExist'));
      const taken = await this.prisma.teacher.findFirst({ where: { userId, NOT: { id: teacherId } } });
      if (taken) throw new ConflictException(tr('exams:thisAccountIsLinkedToAnotherInstructor'));
    }
    await this.prisma.teacher.update({ where: { id: teacherId }, data: { userId: userId ?? null } });
    await this.audit(actor.id, 'TEACHER_USER_LINKED', teacherId, { userId: userId ?? null });
    return { ok: true };
  }
}
