import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AcademicSettingScope, AcademicTerm, CalendarEventType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { AcademicSettingsService, COLLEGE_TYPE_LABEL } from '../academic-settings/academic-settings.service.js';
import {
  AUDIENCES, AUDIENCE_LABEL, EVENT_LABEL, EVENT_TYPES, LOCKED, STATUS_LABEL, STATUS_ORDER, TIMING_LABEL, UNIVERSITY_ONLY,
  closingChecklist, manualTargets, readinessFor, renderTemplate,
  type Audience, type EventType, type NotifyTiming, type PolicyAction, type TermStatus,
} from './calendar.defs.js';
import { notifyUsers } from '../notifications/notify.js';
import { STUDENT_GROUPS, STUDENT_GROUP_LABEL, type StudentGroup } from '../registration-periods/student-group.js';

export const TERM_LABEL: Record<string, string> = { FIRST: 'الفصل الأول', SECOND: 'الفصل الثاني', SUMMER: 'الفصل الصيفي' };
const TERM_NUMBER: Record<string, number> = { FIRST: 1, SECOND: 2, SUMMER: 3 };
const SCOPES: AcademicSettingScope[] = ['UNIVERSITY', 'COLLEGE_TYPE', 'COLLEGE', 'PROGRAM'];
const TIMINGS: NotifyTiming[] = ['BEFORE_START', 'AT_START', 'BEFORE_END', 'AT_END'];
const ENTRY_STATUSES = ['DRAFT', 'RETURNED'];
const REVIEW_STATUSES = ['SUBMITTED', 'DEPT_APPROVED', 'DEAN_APPROVED', 'FINAL_APPROVED'];

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(day(s).getTime());

function when(value: unknown, label: string): Date {
  const d = typeof value === 'string' ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) throw new BadRequestException(`${label} غير صالح.`);
  return d;
}

const text = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessControlService,
    private readonly settings: AcademicSettingsService,
  ) {}

  private async audit(actor: Actor, action: string, entity: string, entityId: string, details: Record<string, unknown>) {
    await this.prisma.auditLog.create({ data: { action, entity, entityId, userId: actor.id || null, details: JSON.stringify(details) } });
  }

  /* ---------- مساعدات ---------- */

  // تسمية فصول الخطط: الكلية — البرنامج — الخطة — المستوى — الفصل.
  private async semesterLabels(ids?: string[]) {
    const rows = await this.prisma.semester.findMany({
      where: ids ? { id: { in: ids } } : { isActive: true, academicYear: { studyPlan: { status: { not: 'DRAFT' } } } },
      select: {
        id: true, nameAr: true, semesterNumber: true,
        academicYear: { select: { nameAr: true, levelNumber: true, studyPlan: { select: { nameAr: true, versionNumber: true, status: true, program: { select: { id: true, nameAr: true, college: { select: { id: true, nameAr: true } } } } } } } },
      },
    });
    return rows.map((s) => {
      const plan = s.academicYear.studyPlan;
      return {
        id: s.id,
        semesterNumber: s.semesterNumber,
        programId: plan.program.id,
        collegeId: plan.program.college?.id ?? null,
        label: [plan.program.college?.nameAr, plan.program.nameAr, `${plan.nameAr}${plan.versionNumber > 1 ? ` (إصدار ${plan.versionNumber})` : ''}`, s.academicYear.nameAr, s.nameAr].filter(Boolean).join(' — '),
        superseded: plan.status === 'SUPERSEDED',
      };
    }).sort((a, b) => a.label.localeCompare(b.label, 'ar'));
  }

  private async scopeLabeler() {
    const [colleges, programs] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.program.findMany({ select: { id: true, nameAr: true } }),
    ]);
    const c = new Map(colleges.map((x) => [x.id, x.nameAr]));
    const p = new Map(programs.map((x) => [x.id, x.nameAr]));
    return (scope: string, scopeId: string) => {
      if (scope === 'COLLEGE') return `كلية ${c.get(scopeId) ?? 'محذوفة'}`;
      if (scope === 'PROGRAM') return `برنامج ${p.get(scopeId) ?? 'محذوف'}`;
      if (scope === 'COLLEGE_TYPE') return COLLEGE_TYPE_LABEL[scopeId] ?? 'تصنيف كليات';
      return 'الجامعة كلها';
    };
  }

  private async term(id: string) {
    const t = await this.prisma.universityTerm.findUnique({ where: { id }, include: { semesters: { select: { semesterId: true } }, events: { orderBy: { startAt: 'asc' } } } });
    if (!t) throw new NotFoundException('الفصل الأكاديمي غير موجود.');
    return t;
  }

  private assertEditable(t: { status: string; nameAr: string }) {
    if (LOCKED.includes(t.status as TermStatus)) throw new ConflictException(`«${t.nameAr}» ${STATUS_LABEL[t.status as TermStatus]}، وبياناته للعرض فقط.`);
  }

  // الأدوار الوظيفية الفعلية للمستخدم: دوره الأساسي + الأدوار المسندة السارية + أدوار مفوّضة إليه.
  private async jobRoleIds(actor: Actor): Promise<Set<string>> {
    const now = new Date();
    const [base, assignments, delegations] = await Promise.all([
      this.prisma.jobRole.findFirst({ where: { legacyRole: actor.role as never, isActive: true }, select: { id: true } }),
      this.prisma.roleAssignment.findMany({ where: { userId: actor.id, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, select: { jobRoleId: true } }),
      this.prisma.delegation.findMany({ where: { toUserId: actor.id, status: 'ACTIVE', kind: 'ROLE', startsAt: { lte: now }, endsAt: { gt: now } }, select: { jobRoleId: true } }),
    ]);
    return new Set([base?.id, ...assignments.map((a) => a.jobRoleId), ...delegations.map((d) => d.jobRoleId)].filter((x): x is string => !!x));
  }

  private async policyMap() {
    const rows = await this.prisma.calendarEventPolicy.findMany();
    return new Map(rows.map((r) => [r.type as string, r]));
  }

  // T027: صلاحية الإجراء على نوع الموعد. القائمة الفارغة = يكفي امتلاك صلاحية الإجراء العامة.
  private async allowedTypes(actor: Actor, action: PolicyAction): Promise<Set<EventType>> {
    if (actor.role === 'SYSTEM_ADMIN') return new Set(EVENT_TYPES);
    const [policies, roles] = await Promise.all([this.policyMap(), this.jobRoleIds(actor)]);
    const field = action === 'create' ? 'createRoleIds' : action === 'update' ? 'updateRoleIds' : 'cancelRoleIds';
    return new Set(EVENT_TYPES.filter((t) => {
      const list = policies.get(t)?.[field] ?? [];
      return list.length === 0 || list.some((id) => roles.has(id));
    }));
  }

  private async assertTypeAllowed(actor: Actor, type: EventType, action: PolicyAction) {
    if (!(await this.allowedTypes(actor, action)).has(type)) {
      const verb = action === 'create' ? 'إنشاء' : action === 'update' ? 'تعديل أو تمديد' : 'إلغاء';
      throw new ForbiddenException(`دورك الوظيفي غير مخوّل بـ${verb} مواعيد «${EVENT_LABEL[type]}».`);
    }
  }

  /* ---------- الخيارات ---------- */

  async options() {
    const [semesters, links, colleges, programs, roles] = await Promise.all([
      this.semesterLabels(),
      this.prisma.universityTermSemester.findMany({ where: { term: { status: { notIn: ['CLOSED', 'ARCHIVED'] } } }, select: { semesterId: true, term: { select: { id: true, nameAr: true } } } }),
      this.prisma.college.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, type: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.program.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, collegeId: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.jobRole.findMany({ where: { isActive: true }, select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
    ]);
    const linked = new Map<string, Array<{ id: string; nameAr: string }>>();
    for (const l of links) linked.set(l.semesterId, [...(linked.get(l.semesterId) ?? []), l.term]);
    return {
      semesters: semesters.map((s) => ({ ...s, activeTerms: linked.get(s.id) ?? [] })),
      colleges,
      programs,
      collegeTypes: Object.entries(COLLEGE_TYPE_LABEL).map(([id, nameAr]) => ({ id, nameAr })),
      jobRoles: roles,
      eventTypes: EVENT_TYPES.map((id) => ({ id, label: EVENT_LABEL[id], universityOnly: UNIVERSITY_ONLY.includes(id) })),
      statuses: STATUS_ORDER.map((id) => ({ id, label: STATUS_LABEL[id] })),
      audiences: AUDIENCES.map((id) => ({ id, label: AUDIENCE_LABEL[id] })),
      timings: TIMINGS.map((id) => ({ id, label: TIMING_LABEL[id] })),
      terms: Object.entries(TERM_LABEL).map(([id, label]) => ({ id, label })),
      studentGroups: STUDENT_GROUPS.map((id) => ({ id, label: STUDENT_GROUP_LABEL[id] })),
    };
  }

  /* ---------- الفصول الأكاديمية ---------- */

  async list() {
    const rows = await this.prisma.universityTerm.findMany({
      orderBy: [{ startDate: 'desc' }],
      include: { _count: { select: { semesters: true, events: true } } },
    });
    return rows.map((t) => ({
      id: t.id, nameAr: t.nameAr, yearLabel: t.yearLabel, term: t.term, termLabel: TERM_LABEL[t.term] ?? '',
      startDate: iso(t.startDate), endDate: iso(t.endDate), status: t.status, statusLabel: STATUS_LABEL[t.status as TermStatus],
      semesters: t._count.semesters, events: t._count.events, closedAt: t.closedAt, archivedAt: t.archivedAt,
    }));
  }

  async create(actor: Actor, body: { nameAr?: string; yearLabel?: string; term?: string; startDate?: string; endDate?: string; note?: string; autoLink?: boolean }) {
    const yearLabel = text(body.yearLabel, 20);
    if (!/^\d{4}\/\d{4}$/.test(yearLabel)) throw new BadRequestException('اكتب العام الجامعي بالشكل 2026/2027.');
    const term = body.term as AcademicTerm;
    if (!TERM_LABEL[term]) throw new BadRequestException('اختر نوع الفصل.');
    if (!isDay(body.startDate) || !isDay(body.endDate)) throw new BadRequestException('حدّد تاريخ بداية الفصل ونهايته.');
    if (day(body.endDate) <= day(body.startDate)) throw new BadRequestException('نهاية الفصل يجب أن تكون بعد بدايته.');
    if (await this.prisma.universityTerm.findUnique({ where: { yearLabel_term: { yearLabel, term } } })) throw new ConflictException(`${TERM_LABEL[term]} للعام ${yearLabel} موجود مسبقًا.`);
    const nameAr = text(body.nameAr, 120) || `${TERM_LABEL[term]} ${yearLabel}`;
    let semesterIds: string[] = [];
    if (body.autoLink !== false) {
      const busy = new Set((await this.prisma.universityTermSemester.findMany({ where: { term: { status: { notIn: ['CLOSED', 'ARCHIVED'] } } }, select: { semesterId: true } })).map((x) => x.semesterId));
      semesterIds = (await this.semesterLabels()).filter((s) => s.semesterNumber === TERM_NUMBER[term] && !busy.has(s.id)).map((s) => s.id);
    }
    const created = await this.prisma.universityTerm.create({
      data: { nameAr, yearLabel, term, startDate: day(body.startDate), endDate: day(body.endDate), note: text(body.note) || null, createdById: actor.id || null, semesters: { create: semesterIds.map((semesterId) => ({ semesterId })) } },
    });
    await this.audit(actor, 'CALENDAR_TERM_CREATED', 'UniversityTerm', created.id, { name: nameAr, semesters: semesterIds.length });
    return { id: created.id, linked: semesterIds.length };
  }

  async update(actor: Actor, id: string, body: { nameAr?: string; startDate?: string; endDate?: string; note?: string }) {
    const t = await this.term(id);
    this.assertEditable(t);
    const startDate = body.startDate !== undefined ? (isDay(body.startDate) ? day(body.startDate) : null) : t.startDate;
    const endDate = body.endDate !== undefined ? (isDay(body.endDate) ? day(body.endDate) : null) : t.endDate;
    if (!startDate || !endDate) throw new BadRequestException('تاريخ غير صالح.');
    if (endDate <= startDate) throw new BadRequestException('نهاية الفصل يجب أن تكون بعد بدايته.');
    const nameAr = body.nameAr !== undefined ? text(body.nameAr, 120) : t.nameAr;
    if (!nameAr) throw new BadRequestException('اسم الفصل مطلوب.');
    await this.prisma.universityTerm.update({ where: { id }, data: { nameAr, startDate, endDate, note: body.note !== undefined ? text(body.note) || null : t.note } });
    await this.audit(actor, 'CALENDAR_TERM_UPDATED', 'UniversityTerm', id, { name: nameAr, from: `${iso(t.startDate)} → ${iso(t.endDate)}`, to: `${iso(startDate)} → ${iso(endDate)}` });
    return { ok: true };
  }

  async setSemesters(actor: Actor, id: string, semesterIds: unknown) {
    const t = await this.term(id);
    this.assertEditable(t);
    if (!Array.isArray(semesterIds) || semesterIds.some((x) => typeof x !== 'string')) throw new BadRequestException('قائمة الفصول غير صالحة.');
    const ids = [...new Set(semesterIds as string[])];
    if (ids.length && (await this.prisma.semester.count({ where: { id: { in: ids } } })) !== ids.length) throw new BadRequestException('بعض الفصول غير موجودة.');
    // فصل الخطة لا يتبع إلا فصلًا أكاديميًا واحدًا غير مغلق في الوقت نفسه.
    const clash = await this.prisma.universityTermSemester.findFirst({ where: { semesterId: { in: ids }, termId: { not: id }, term: { status: { notIn: ['CLOSED', 'ARCHIVED'] } } }, select: { term: { select: { nameAr: true } } } });
    if (clash) throw new ConflictException(`بعض الفصول المختارة مرتبطة حاليًا بـ«${clash.term.nameAr}». أزلها من هناك أولًا.`);
    const before = new Set(t.semesters.map((s) => s.semesterId));
    await this.prisma.$transaction([
      this.prisma.universityTermSemester.deleteMany({ where: { termId: id, semesterId: { notIn: ids } } }),
      this.prisma.universityTermSemester.createMany({ data: ids.filter((s) => !before.has(s)).map((semesterId) => ({ termId: id, semesterId })), skipDuplicates: true }),
    ]);
    await this.audit(actor, 'CALENDAR_TERM_SEMESTERS', 'UniversityTerm', id, { name: t.nameAr, count: ids.length, added: ids.filter((s) => !before.has(s)).length, removed: [...before].filter((s) => !ids.includes(s)).length });
    return { count: ids.length };
  }

  async detail(actor: Actor, id: string) {
    const t = await this.term(id);
    const [labels, scopeLabel, canCreate, canUpdate, canCancel, perms] = await Promise.all([
      this.semesterLabels(t.semesters.map((s) => s.semesterId)),
      this.scopeLabeler(),
      this.allowedTypes(actor, 'create'),
      this.allowedTypes(actor, 'update'),
      this.allowedTypes(actor, 'cancel'),
      Promise.all(['calendar.terms.manage', 'calendar.terms.approve', 'calendar.events.create', 'calendar.events.update', 'calendar.events.delete'].map((k) => this.access.has(actor, k === 'calendar.terms.manage' ? [k, 'academic.calendar.manage'] : [k]))),
    ]);
    const [manage, approve, evCreate, evUpdate, evCancel] = perms;
    const status = t.status as TermStatus;
    const locked = LOCKED.includes(status);
    const { next, prev } = manualTargets(status);
    const readiness = { semesters: t.semesters.length, validDates: t.endDate > t.startDate, events: t.events.map((e) => ({ type: e.type as EventType, isCancelled: e.isCancelled, startAt: e.startAt, endAt: e.endAt })) };
    return {
      id: t.id, nameAr: t.nameAr, yearLabel: t.yearLabel, term: t.term, termLabel: TERM_LABEL[t.term] ?? '',
      startDate: iso(t.startDate), endDate: iso(t.endDate), note: t.note, status, statusLabel: STATUS_LABEL[status],
      closedAt: t.closedAt, closeNote: t.closeNote, archivedAt: t.archivedAt, hasArchive: Boolean(t.archive),
      steps: STATUS_ORDER.map((s) => ({ id: s, label: STATUS_LABEL[s] })),
      semesters: labels,
      events: t.events.map((e) => ({
        id: e.id, type: e.type, typeLabel: EVENT_LABEL[e.type as EventType], title: e.title, description: e.description,
        startAt: e.startAt, endAt: e.endAt, scope: e.scope, scopeId: e.scopeId, scopeLabel: scopeLabel(e.scope, e.scopeId),
        studentGroup: e.studentGroup, studentGroupLabel: STUDENT_GROUP_LABEL[e.studentGroup as StudentGroup],
        isCancelled: e.isCancelled, cancelReason: e.cancelReason, originalEndAt: e.originalEndAt, extendedCount: e.extendedCount,
        canUpdate: !locked && !e.isCancelled && evUpdate && canUpdate.has(e.type as EventType),
        canCancel: !locked && !e.isCancelled && evCancel && canCancel.has(e.type as EventType),
      })),
      next: next ? { id: next, label: STATUS_LABEL[next], checks: readinessFor(next, readiness) } : null,
      prev: prev ? { id: prev, label: STATUS_LABEL[prev] } : null,
      can: {
        manage: manage && !locked,
        createTypes: !locked && evCreate ? EVENT_TYPES.filter((x) => canCreate.has(x)) : [],
        close: approve && status === 'GRADING',
        reopen: approve && status === 'CLOSED',
        archive: approve && status === 'CLOSED',
      },
    };
  }

  async move(actor: Actor, id: string, body: { to?: string; reason?: string }) {
    const t = await this.term(id);
    this.assertEditable(t);
    const { next, prev } = manualTargets(t.status as TermStatus);
    const to = body.to as TermStatus;
    if (to !== next && to !== prev) throw new BadRequestException('هذا الانتقال غير متاح من الحالة الحالية.');
    const reason = text(body.reason);
    if (to === prev && !reason) throw new BadRequestException('اذكر سبب إرجاع الفصل لحالة سابقة.');
    if (to === next) {
      const failed = readinessFor(to, { semesters: t.semesters.length, validDates: t.endDate > t.startDate, events: t.events.map((e) => ({ type: e.type as EventType, isCancelled: e.isCancelled, startAt: e.startAt, endAt: e.endAt })) }).filter((c) => !c.ok);
      if (failed.length) throw new BadRequestException(`لا يمكن الانتقال إلى «${STATUS_LABEL[to]}» قبل: ${failed.map((c) => c.label).join('، ')}.`);
    }
    await this.prisma.universityTerm.update({ where: { id }, data: { status: to } });
    await this.audit(actor, 'CALENDAR_TERM_STATUS', 'UniversityTerm', id, { name: t.nameAr, from: STATUS_LABEL[t.status as TermStatus], to: STATUS_LABEL[to], reason: reason || undefined });
    return { status: to };
  }

  /* ---------- الإغلاق الأكاديمي (T030) ---------- */

  // سجلات الفصل: ما أُنشئ في فصول الخطط المرتبطة بعد آخر إغلاق سابق لكل منها (فصل الخطة قد يتكرر عبر الأعوام).
  private async termWindow(termId: string, semesterIds: string[]) {
    const prior = await this.prisma.universityTermSemester.findMany({ where: { semesterId: { in: semesterIds }, termId: { not: termId }, term: { status: { in: ['CLOSED', 'ARCHIVED'] }, closedAt: { not: null } } }, select: { semesterId: true, term: { select: { closedAt: true } } } });
    const since = new Map<string, Date>();
    for (const p of prior) {
      const c = p.term.closedAt!;
      if (!since.get(p.semesterId) || c > since.get(p.semesterId)!) since.set(p.semesterId, c);
    }
    return semesterIds.map((semesterId) => ({ semesterId, ...(since.get(semesterId) ? { createdAt: { gt: since.get(semesterId) } } : {}) }));
  }

  private async closingInput(t: Awaited<ReturnType<CalendarService['term']>>) {
    const ids = t.semesters.map((s) => s.semesterId);
    const where = ids.length ? await this.termWindow(t.id, ids) : [];
    const sections = where.length
      ? await this.prisma.courseSection.findMany({ where: { OR: where, enrollmentItems: { some: { status: 'ACTIVE' } } }, select: { id: true, gradeSheet: { select: { status: true } } } })
      : [];
    const today = day(iso(new Date()));
    const [upcomingExamSessions, openAppeals, pendingEnrollments] = ids.length
      ? await Promise.all([
          this.prisma.examSession.count({ where: { semesterId: { in: ids }, status: 'PUBLISHED', date: { gte: today } } }),
          this.prisma.gradeAppeal.count({ where: { semesterId: { in: ids }, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
          this.prisma.studentEnrollment.count({ where: { OR: where, status: 'PENDING' } }),
        ])
      : [0, 0, 0];
    return {
      status: t.status as TermStatus,
      now: new Date(),
      termEnd: new Date(t.endDate.getTime() + 86_400_000),
      events: t.events.map((e) => ({ type: e.type as EventType, endAt: e.endAt, isCancelled: e.isCancelled })),
      upcomingExamSessions,
      sectionsWithStudents: sections.length,
      sheetsMissing: sections.filter((s) => !s.gradeSheet).length,
      sheetsInEntry: sections.filter((s) => s.gradeSheet && ENTRY_STATUSES.includes(s.gradeSheet.status)).length,
      sheetsInReview: sections.filter((s) => s.gradeSheet && REVIEW_STATUSES.includes(s.gradeSheet.status)).length,
      sheetsPublished: sections.filter((s) => s.gradeSheet?.status === 'PUBLISHED').length,
      openAppeals,
      pendingEnrollments,
    };
  }

  async closing(id: string) {
    const t = await this.term(id);
    const checks = closingChecklist(await this.closingInput(t));
    return { checks, ready: checks.every((c) => c.ok) };
  }

  async close(actor: Actor, id: string, body: { note?: string }) {
    const t = await this.term(id);
    if (t.status !== 'GRADING') throw new ConflictException('الإغلاق متاح فقط في مرحلة رصد العلامات واعتمادها.');
    const failed = closingChecklist(await this.closingInput(t)).filter((c) => !c.ok);
    if (failed.length) throw new BadRequestException(`لا يمكن إغلاق الفصل قبل: ${failed.map((c) => c.label + (c.detail ? ` (${c.detail})` : '')).join('، ')}.`);
    const note = text(body.note);
    await this.prisma.universityTerm.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date(), closedById: actor.id || null, closeNote: note || null } });
    await this.audit(actor, 'CALENDAR_TERM_CLOSED', 'UniversityTerm', id, { name: t.nameAr, note: note || undefined });
    return { status: 'CLOSED' };
  }

  async reopen(actor: Actor, id: string, body: { reason?: string }) {
    const t = await this.term(id);
    if (t.status !== 'CLOSED') throw new ConflictException('إعادة الفتح متاحة فقط لفصل مغلق لم يُؤرشف بعد.');
    const reason = text(body.reason);
    if (!reason) throw new BadRequestException('اذكر سبب إعادة فتح الفصل.');
    const clash = await this.prisma.universityTermSemester.findFirst({ where: { semesterId: { in: t.semesters.map((s) => s.semesterId) }, termId: { not: id }, term: { status: { notIn: ['CLOSED', 'ARCHIVED'] } } }, select: { term: { select: { nameAr: true } } } });
    if (clash) throw new ConflictException(`لا يمكن إعادة الفتح: فصول هذا الفصل مرتبطة الآن بـ«${clash.term.nameAr}».`);
    await this.prisma.universityTerm.update({ where: { id }, data: { status: 'GRADING', closedAt: null, closedById: null } });
    await this.audit(actor, 'CALENDAR_TERM_REOPENED', 'UniversityTerm', id, { name: t.nameAr, reason });
    return { status: 'GRADING' };
  }

  /* ---------- الأرشفة (T031) ---------- */

  async archive(actor: Actor, id: string) {
    const t = await this.term(id);
    if (t.status !== 'CLOSED') throw new ConflictException('الأرشفة متاحة بعد اعتماد الإغلاق الأكاديمي فقط.');
    const snapshot = await this.snapshot(t);
    await this.prisma.universityTerm.update({ where: { id }, data: { status: 'ARCHIVED', archivedAt: new Date(), archivedById: actor.id || null, archive: snapshot as unknown as Prisma.InputJsonValue } });
    await this.audit(actor, 'CALENDAR_TERM_ARCHIVED', 'UniversityTerm', id, { name: t.nameAr, results: snapshot.summary.results, sections: snapshot.summary.sections });
    return { status: 'ARCHIVED', summary: snapshot.summary };
  }

  private async snapshot(t: Awaited<ReturnType<CalendarService['term']>>) {
    const ids = t.semesters.map((s) => s.semesterId);
    const where = ids.length ? await this.termWindow(t.id, ids) : [];
    const [labels, scopeLabel] = await Promise.all([this.semesterLabels(ids), this.scopeLabeler()]);
    const none = { id: '__none__' };
    const [enrollments, sections, results] = await Promise.all([
      this.prisma.studentEnrollment.findMany({
        where: where.length ? { OR: where } : none,
        select: { status: true, studentId: true, semesterId: true, student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } }, items: { where: { status: 'ACTIVE' }, select: { course: { select: { code: true, credits: true } } } } },
        orderBy: { student: { universityId: 'asc' } },
      }),
      this.prisma.courseSection.findMany({
        where: where.length ? { OR: where } : none,
        select: { sectionNumber: true, semesterId: true, maxCapacity: true, status: true, course: { select: { code: true, nameAr: true, credits: true } }, teacher: { select: { name: true } }, gradeSheet: { select: { status: true, publishedAt: true } }, _count: { select: { enrollmentItems: { where: { status: 'ACTIVE' } } } } },
        orderBy: [{ course: { code: 'asc' } }, { sectionNumber: 'asc' }],
      }),
      this.prisma.courseResult.findMany({
        where: where.length ? { OR: where } : none,
        select: { semesterId: true, score: true, gradeLabel: true, gradePoint: true, passed: true, student: { select: { universityId: true, fullName: true } }, course: { select: { code: true, nameAr: true, credits: true } } },
        orderBy: [{ student: { universityId: 'asc' } }, { course: { code: 'asc' } }],
      }),
    ]);
    const semName = new Map(labels.map((l) => [l.id, l.label]));
    const byStatus: Record<string, number> = {};
    enrollments.forEach((e) => { byStatus[e.status] = (byStatus[e.status] ?? 0) + 1; });
    const sheetStatus: Record<string, number> = {};
    sections.forEach((s) => { const k = s.gradeSheet?.status ?? 'NONE'; sheetStatus[k] = (sheetStatus[k] ?? 0) + 1; });
    return {
      generatedAt: new Date().toISOString(),
      term: { nameAr: t.nameAr, yearLabel: t.yearLabel, termLabel: TERM_LABEL[t.term] ?? '', startDate: iso(t.startDate), endDate: iso(t.endDate), closedAt: t.closedAt, closeNote: t.closeNote },
      semesters: labels.map((l) => l.label),
      events: t.events.map((e) => ({ type: EVENT_LABEL[e.type as EventType], title: e.title, startAt: e.startAt, endAt: e.endAt, scope: scopeLabel(e.scope, e.scopeId), students: STUDENT_GROUP_LABEL[e.studentGroup as StudentGroup], cancelled: e.isCancelled })),
      summary: {
        students: new Set(enrollments.map((e) => e.studentId)).size,
        enrollments: enrollments.length,
        enrollmentsByStatus: byStatus,
        sections: sections.length,
        sheetsByStatus: sheetStatus,
        results: results.length,
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
      },
      enrollments: enrollments.map((e) => ({
        semester: semName.get(e.semesterId) ?? '', universityId: e.student.universityId,
        studentName: e.student.fullName || [e.student.firstName, e.student.middleName, e.student.familyName].filter(Boolean).join(' '),
        status: e.status, courses: e.items.map((i) => i.course.code).join('، '), credits: e.items.reduce((n, i) => n + i.course.credits, 0),
      })),
      sections: sections.map((s) => ({ semester: semName.get(s.semesterId) ?? '', courseCode: s.course.code, courseName: s.course.nameAr, credits: s.course.credits, section: s.sectionNumber, teacher: s.teacher?.name ?? '', students: s._count.enrollmentItems, capacity: s.maxCapacity, sheetStatus: s.gradeSheet?.status ?? null })),
      results: results.map((r) => ({ semester: semName.get(r.semesterId) ?? '', universityId: r.student.universityId, studentName: r.student.fullName ?? '', courseCode: r.course.code, courseName: r.course.nameAr, credits: r.course.credits, score: Number(r.score), gradeLabel: r.gradeLabel, gradePoint: Number(r.gradePoint), passed: r.passed })),
    };
  }

  async archiveData(id: string) {
    const t = await this.prisma.universityTerm.findUnique({ where: { id }, select: { archive: true, nameAr: true } });
    if (!t) throw new NotFoundException('الفصل الأكاديمي غير موجود.');
    if (!t.archive) throw new NotFoundException('لم يُؤرشف هذا الفصل بعد.');
    return t.archive;
  }

  async history(id: string) {
    const rows = await this.prisma.auditLog.findMany({ where: { entity: { in: ['UniversityTerm', 'CalendarEvent'] }, OR: [{ entityId: id }, { details: { contains: `"termId":"${id}"` } }] }, orderBy: { createdAt: 'desc' }, take: 200 });
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId).filter((x): x is string => !!x))] } }, select: { id: true, displayName: true, username: true } });
    const name = new Map(users.map((u) => [u.id, u.displayName ?? u.username ?? '']));
    return rows.map((r) => ({ id: r.id, action: r.action, at: r.createdAt, by: r.userId ? name.get(r.userId) ?? '' : 'النظام', details: (() => { try { return JSON.parse(r.details ?? '{}'); } catch { return {}; } })() }));
  }

  /* ---------- مزامنة فترات التسجيل مع الموعد المركزي ---------- */

  // لكل فئة طلاب (الجميع/المستجدون/القدامى) فترة تسجيل خاصة بها في كل فصل خطة مرتبط.
  async applyRegistration(actor: Actor, id: string) {
    const t = await this.term(id);
    this.assertEditable(t);
    if (!t.events.some((e) => e.type === 'REGISTRATION' && !e.isCancelled)) throw new BadRequestException('أضف موعد التسجيل أولًا.');
    const r = await this.syncRegistration(t);
    await this.audit(actor, 'CALENDAR_REGISTRATION_APPLIED', 'UniversityTerm', id, { name: t.nameAr, updated: r.updated, created: r.created, skipped: r.skipped.length, groups: r.groups });
    return { updated: r.updated, created: r.created, skipped: r.skipped };
  }

  // تُستدعى تلقائيًا بعد أي تغيير على مواعيد التسجيل أو الإضافة والحذف، فتبقى فترات التسجيل مطابقة للتقويم دائمًا.
  private async autoSyncRegistration(termId: string, type: string) {
    if (type !== 'REGISTRATION' && type !== 'ADD_DROP') return null;
    const t = await this.term(termId);
    if (LOCKED.includes(t.status as TermStatus) || !t.events.some((e) => e.type === 'REGISTRATION' && !e.isCancelled)) return null;
    const r = await this.syncRegistration(t);
    return { updated: r.updated, created: r.created, skipped: r.skipped.length };
  }

  private async syncRegistration(t: Awaited<ReturnType<CalendarService['term']>>) {
    const reg = t.events.filter((e) => e.type === 'REGISTRATION' && !e.isCancelled);
    const addDrop = t.events.filter((e) => e.type === 'ADD_DROP' && !e.isCancelled);
    const groups = STUDENT_GROUPS.filter((g) => reg.some((e) => e.studentGroup === g));
    const windows = groups.map((g) => {
      const own = reg.filter((e) => e.studentGroup === g);
      const ad = addDrop.filter((e) => g === 'ALL' || e.studentGroup === g || e.studentGroup === 'ALL');
      return {
        group: g,
        start: new Date(Math.min(...own.map((e) => e.startAt.getTime()))),
        end: new Date(Math.max(...own.map((e) => e.endAt.getTime()))),
        deadline: ad.length ? new Date(Math.max(...ad.map((e) => e.endAt.getTime()))) : null,
      };
    });
    const reason = `موحّد من التقويم الجامعي: ${t.nameAr}`;
    const labels = await this.semesterLabels(t.semesters.map((s) => s.semesterId));
    let updated = 0; let created = 0; const skipped: string[] = [];
    for (const s of labels) {
      const periods = await this.prisma.registrationPeriod.findMany({ where: { semesterId: s.id }, orderBy: { createdAt: 'desc' } });
      const used = new Set<string>();
      for (const w of windows) {
        // فترة الفئة نفسها، وإن لم توجد وكان التقويم يفصل الفئات تُحوَّل فترة «الجميع» السابقة لهذه الفئة كي لا تبقى مفتوحة للجميع.
        const current = periods.find((p) => p.studentGroup === w.group && !used.has(p.id))
          ?? (!groups.includes('ALL') ? periods.find((p) => p.studentGroup === 'ALL' && !used.has(p.id)) : undefined);
        const data = { startDateTime: w.start, endDateTime: w.end, studentGroup: w.group, reason, ...(w.deadline ? { addDropDeadline: w.deadline } : {}) };
        if (current) {
          used.add(current.id);
          await this.prisma.registrationPeriod.update({ where: { id: current.id }, data });
          updated += 1;
          continue;
        }
        const template = periods[0];
        let min = template?.minCredits ?? null;
        let max = template?.maxCredits ?? null;
        if (min == null || max == null) {
          const ctx = { programId: s.programId, collegeId: s.collegeId, term: t.term };
          const [a, b] = await Promise.all([this.settings.resolve<number>('minCreditsPerSemester', ctx), this.settings.resolve<number>(t.term === 'SUMMER' ? 'maxCreditsSummer' : 'maxCreditsPerSemester', ctx)]);
          min = typeof a === 'number' ? a : null;
          max = typeof b === 'number' ? b : null;
        }
        if (min == null || max == null || min > max) { skipped.push(`${s.label}${w.group === 'ALL' ? '' : ` (${STUDENT_GROUP_LABEL[w.group]})`}`); continue; }
        const p = await this.prisma.registrationPeriod.create({ data: { semesterId: s.id, ...data, addDropDeadline: w.deadline, minCredits: min, maxCredits: max, advisorApprovalRequired: template?.advisorApprovalRequired ?? false, dropAllowed: template?.dropAllowed ?? true } });
        used.add(p.id);
        created += 1;
      }
      // فترة أنشأها التقويم لفئة لم يعد لها موعد تسجيل (أُلغي موعدها) تُغلق فورًا.
      const now = new Date();
      for (const p of periods) {
        if (used.has(p.id) || groups.includes(p.studentGroup as StudentGroup) || !p.reason?.startsWith('موحّد من التقويم الجامعي') || p.endDateTime <= now) continue;
        await this.prisma.registrationPeriod.update({ where: { id: p.id }, data: { endDateTime: now < p.startDateTime ? p.startDateTime : now, reason: `${reason} (أُلغي موعد هذه الفئة)` } });
        updated += 1;
      }
    }
    return { updated, created, skipped, groups: groups.map((g) => STUDENT_GROUP_LABEL[g]).join('، ') };
  }

  /* ---------- المواعيد (T027) ---------- */

  private async validScope(scope: unknown, scopeId: unknown, type: EventType): Promise<{ scope: AcademicSettingScope; scopeId: string }> {
    const s = (scope ?? 'UNIVERSITY') as AcademicSettingScope;
    if (!SCOPES.includes(s)) throw new BadRequestException('نطاق غير صالح.');
    if (UNIVERSITY_ONLY.includes(type) && s !== 'UNIVERSITY') throw new BadRequestException(`مواعيد «${EVENT_LABEL[type]}» موحّدة لجميع الكليات، فنطاقها الجامعة كلها.`);
    if (s === 'UNIVERSITY') return { scope: s, scopeId: '' };
    const id = typeof scopeId === 'string' ? scopeId : '';
    if (s === 'COLLEGE_TYPE' && !COLLEGE_TYPE_LABEL[id]) throw new BadRequestException('اختر تصنيف الكليات.');
    if (s === 'COLLEGE' && !(await this.prisma.college.findUnique({ where: { id } }))) throw new BadRequestException('اختر الكلية.');
    if (s === 'PROGRAM' && !(await this.prisma.program.findUnique({ where: { id } }))) throw new BadRequestException('اختر البرنامج.');
    return { scope: s, scopeId: id };
  }

  private group(v: unknown, fallback: StudentGroup = 'ALL'): StudentGroup {
    if (v === undefined || v === null || v === '') return fallback;
    if (!STUDENT_GROUPS.includes(v as StudentGroup)) throw new BadRequestException('فئة الطلاب غير صالحة.');
    return v as StudentGroup;
  }

  async createEvent(actor: Actor, termId: string, body: { type?: string; title?: string; description?: string; startAt?: string; endAt?: string; scope?: string; scopeId?: string; studentGroup?: string }) {
    const t = await this.term(termId);
    this.assertEditable(t);
    const type = body.type as EventType;
    if (!EVENT_TYPES.includes(type)) throw new BadRequestException('اختر نوع الموعد.');
    await this.assertTypeAllowed(actor, type, 'create');
    const startAt = when(body.startAt, 'وقت البداية');
    const endAt = when(body.endAt, 'وقت النهاية');
    if (endAt <= startAt) throw new BadRequestException('نهاية الموعد يجب أن تكون بعد بدايته.');
    const scope = await this.validScope(body.scope, body.scopeId, type);
    const studentGroup = this.group(body.studentGroup);
    const title = text(body.title, 150) || (studentGroup === 'ALL' ? EVENT_LABEL[type] : `${EVENT_LABEL[type]} — ${STUDENT_GROUP_LABEL[studentGroup]}`);
    const e = await this.prisma.calendarEvent.create({ data: { termId, type: type as CalendarEventType, title, description: text(body.description, 1000) || null, startAt, endAt, ...scope, studentGroup, createdById: actor.id || null } });
    await this.audit(actor, 'CALENDAR_EVENT_CREATED', 'CalendarEvent', e.id, { termId, term: t.nameAr, type: EVENT_LABEL[type], title });
    return { id: e.id, registrationSync: await this.autoSyncRegistration(termId, type) };
  }

  private async event(id: string) {
    const e = await this.prisma.calendarEvent.findUnique({ where: { id }, include: { term: { select: { id: true, nameAr: true, status: true } } } });
    if (!e) throw new NotFoundException('الموعد غير موجود.');
    this.assertEditable(e.term);
    if (e.isCancelled) throw new ConflictException('الموعد ملغى.');
    return e;
  }

  async updateEvent(actor: Actor, id: string, body: { title?: string; description?: string; startAt?: string; endAt?: string; scope?: string; scopeId?: string; studentGroup?: string; reason?: string }) {
    const e = await this.event(id);
    await this.assertTypeAllowed(actor, e.type as EventType, 'update');
    const startAt = body.startAt !== undefined ? when(body.startAt, 'وقت البداية') : e.startAt;
    const endAt = body.endAt !== undefined ? when(body.endAt, 'وقت النهاية') : e.endAt;
    if (endAt <= startAt) throw new BadRequestException('نهاية الموعد يجب أن تكون بعد بدايته.');
    const scope = body.scope !== undefined ? await this.validScope(body.scope, body.scopeId, e.type as EventType) : { scope: e.scope, scopeId: e.scopeId };
    const extended = endAt.getTime() > e.endAt.getTime();
    if (extended && !text(body.reason)) throw new BadRequestException('اذكر سبب تمديد الموعد.');
    const data = {
      title: body.title !== undefined ? text(body.title, 150) || e.title : e.title,
      description: body.description !== undefined ? text(body.description, 1000) || null : e.description,
      startAt, endAt, ...scope, studentGroup: this.group(body.studentGroup, e.studentGroup as StudentGroup), updatedById: actor.id || null,
      ...(extended ? { originalEndAt: e.originalEndAt ?? e.endAt, extendedCount: e.extendedCount + 1 } : {}),
    };
    await this.prisma.calendarEvent.update({ where: { id }, data });
    await this.audit(actor, extended ? 'CALENDAR_EVENT_EXTENDED' : 'CALENDAR_EVENT_UPDATED', 'CalendarEvent', id, { termId: e.term.id, term: e.term.nameAr, title: data.title, ...(extended ? { from: e.endAt.toISOString(), to: endAt.toISOString() } : {}), reason: text(body.reason) || undefined });
    return { ok: true, extended, registrationSync: await this.autoSyncRegistration(e.term.id, e.type) };
  }

  async cancelEvent(actor: Actor, id: string, body: { reason?: string }) {
    const e = await this.event(id);
    await this.assertTypeAllowed(actor, e.type as EventType, 'cancel');
    const reason = text(body.reason);
    if (!reason) throw new BadRequestException('اذكر سبب الإلغاء.');
    await this.prisma.calendarEvent.update({ where: { id }, data: { isCancelled: true, cancelReason: reason, updatedById: actor.id || null } });
    await this.audit(actor, 'CALENDAR_EVENT_CANCELLED', 'CalendarEvent', id, { termId: e.term.id, term: e.term.nameAr, title: e.title, reason });
    return { ok: true, registrationSync: await this.autoSyncRegistration(e.term.id, e.type) };
  }

  /* ---------- صلاحيات أنواع المواعيد ---------- */

  async policies() {
    const map = await this.policyMap();
    return EVENT_TYPES.map((type) => {
      const p = map.get(type);
      return { type, label: EVENT_LABEL[type], createRoleIds: p?.createRoleIds ?? [], updateRoleIds: p?.updateRoleIds ?? [], cancelRoleIds: p?.cancelRoleIds ?? [] };
    });
  }

  async savePolicies(actor: Actor, rows: unknown) {
    if (!Array.isArray(rows)) throw new BadRequestException('بيانات غير صالحة.');
    const roleIds = new Set((await this.prisma.jobRole.findMany({ select: { id: true } })).map((r) => r.id));
    const clean = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && roleIds.has(x)))] : []);
    for (const row of rows as Array<Record<string, unknown>>) {
      const type = row.type as EventType;
      if (!EVENT_TYPES.includes(type)) continue;
      const data = { createRoleIds: clean(row.createRoleIds), updateRoleIds: clean(row.updateRoleIds), cancelRoleIds: clean(row.cancelRoleIds), updatedById: actor.id || null };
      await this.prisma.calendarEventPolicy.upsert({ where: { type: type as CalendarEventType }, update: data, create: { type: type as CalendarEventType, ...data } });
    }
    await this.audit(actor, 'CALENDAR_POLICIES_UPDATED', 'CalendarEventPolicy', '', { count: rows.length });
    return this.policies();
  }

  /* ---------- قواعد الإشعارات (T028) ---------- */

  async rules() {
    const rows = await this.prisma.calendarNotificationRule.findMany({ orderBy: { createdAt: 'asc' } });
    return rows.map((r) => ({ ...r, eventTypeLabel: r.eventType ? EVENT_LABEL[r.eventType as EventType] : 'كل المواعيد', timingLabel: TIMING_LABEL[r.timing as NotifyTiming], audienceLabels: r.audiences.map((a) => AUDIENCE_LABEL[a as Audience] ?? '') }));
  }

  private ruleData(body: Record<string, unknown>) {
    const name = text(body.name, 120);
    const title = text(body.title, 200);
    if (!name) throw new BadRequestException('اكتب اسمًا للقاعدة.');
    if (!title) throw new BadRequestException('اكتب عنوان الإشعار.');
    const eventType = body.eventType ? (body.eventType as EventType) : null;
    if (eventType && !EVENT_TYPES.includes(eventType)) throw new BadRequestException('نوع الموعد غير صالح.');
    const audiences = Array.isArray(body.audiences) ? [...new Set(body.audiences.filter((a): a is Audience => AUDIENCES.includes(a as Audience)))] : [];
    if (!audiences.length) throw new BadRequestException('اختر فئة مستهدفة واحدة على الأقل.');
    const timing = body.timing as NotifyTiming;
    if (!TIMINGS.includes(timing)) throw new BadRequestException('اختر توقيت الإرسال.');
    const offsetDays = timing === 'BEFORE_START' || timing === 'BEFORE_END' ? Number(body.offsetDays) : 0;
    if (!Number.isInteger(offsetDays) || offsetDays < 0 || offsetDays > 60) throw new BadRequestException('عدد الأيام بين 0 و60.');
    return { name, title, body: text(body.body, 1000) || null, eventType: eventType as CalendarEventType | null, audiences, timing, offsetDays, isActive: body.isActive !== false };
  }

  async createRule(actor: Actor, body: Record<string, unknown>) {
    const data = this.ruleData(body);
    const r = await this.prisma.calendarNotificationRule.create({ data: { ...data, createdById: actor.id || null } });
    await this.audit(actor, 'CALENDAR_RULE_CREATED', 'CalendarNotificationRule', r.id, { name: data.name });
    return { id: r.id };
  }

  async updateRule(actor: Actor, id: string, body: Record<string, unknown>) {
    const current = await this.prisma.calendarNotificationRule.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('القاعدة غير موجودة.');
    const data = this.ruleData({ ...current, ...body });
    await this.prisma.calendarNotificationRule.update({ where: { id }, data });
    await this.audit(actor, 'CALENDAR_RULE_UPDATED', 'CalendarNotificationRule', id, { name: data.name, active: data.isActive });
    return { ok: true };
  }

  async deleteRule(actor: Actor, id: string) {
    const current = await this.prisma.calendarNotificationRule.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('القاعدة غير موجودة.');
    await this.prisma.calendarNotificationRule.delete({ where: { id } });
    await this.audit(actor, 'CALENDAR_RULE_DELETED', 'CalendarNotificationRule', id, { name: current.name });
    return { ok: true };
  }

  // إرسال تجريبي للمستخدم نفسه بأقرب موعد مطابق، لمعاينة النص.
  async testRule(actor: Actor, id: string) {
    const r = await this.prisma.calendarNotificationRule.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('القاعدة غير موجودة.');
    const e = await this.prisma.calendarEvent.findFirst({ where: { isCancelled: false, ...(r.eventType ? { type: r.eventType } : {}), endAt: { gte: new Date() } }, orderBy: { startAt: 'asc' }, include: { term: { select: { nameAr: true } } } });
    const left = e ? Math.max(0, Math.ceil(((r.timing === 'BEFORE_END' || r.timing === 'AT_END' ? e.endAt : e.startAt).getTime() - Date.now()) / 86_400_000)) : r.offsetDays;
    const v = e ? { title: e.title, term: e.term.nameAr, startAt: e.startAt, endAt: e.endAt, offsetDays: left } : { title: r.eventType ? EVENT_LABEL[r.eventType as EventType] : 'موعد تجريبي', term: 'الفصل الحالي', startAt: new Date(), endAt: new Date(Date.now() + 7 * 86_400_000), offsetDays: r.offsetDays };
    const title = `تجربة: ${renderTemplate(r.title, v)}`;
    const body = r.body ? renderTemplate(r.body, v) : null;
    await notifyUsers(this.prisma, [actor.id], { kind: 'CALENDAR', title, body, link: '/academic-calendar' });
    if (e) {
      const [n, me] = await Promise.all([
        this.prisma.affairsNotification.findFirst({ where: { userId: actor.id, kind: 'CALENDAR', title }, orderBy: { createdAt: 'desc' }, select: { id: true } }),
        this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, username: true } }),
      ]);
      await this.prisma.calendarNotificationLog.create({ data: {
        termId: e.termId, eventId: e.id, ruleId: r.id, ruleName: r.name, eventType: e.type, eventTitle: e.title, timing: r.timing, title, body,
        audience: 'TEST', userId: actor.id, recipientKey: actor.id, recipientName: me?.displayName || me?.username || '', recipientRef: me?.username ?? null,
        status: 'SENT', notificationId: n?.id ?? null, isTest: true,
      } });
    }
    return { title, body };
  }

  /* ---------- سجل إشعارات التقويم ---------- */

  async notificationLog(termId: string, q: { eventId?: string; status?: string; read?: string; audience?: string; search?: string; page?: string }) {
    const t = await this.term(termId);
    const where: string[] = ['l."termId" = $1'];
    const params: unknown[] = [termId];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (q.eventId) add('l."eventId" = ?', q.eventId);
    if (q.status === 'SENT' || q.status === 'FAILED') add('l."status" = ?', q.status);
    if (q.audience && [...AUDIENCES, 'TEST'].includes(q.audience as Audience)) add('l."audience" = ?', q.audience);
    if (q.search?.trim()) add('(l."recipientName" ILIKE ? OR coalesce(l."recipientRef", \'\') ILIKE $' + (params.length + 1) + ')', `%${q.search.trim()}%`);
    if (q.read === 'read') where.push('n."isRead" = true');
    if (q.read === 'unread') where.push('l."status" = \'SENT\' AND coalesce(n."isRead", false) = false');
    const from = `FROM "CalendarNotificationLog" l LEFT JOIN "AffairsNotification" n ON n."id" = l."notificationId" WHERE ${where.join(' AND ')}`;
    const pageSize = 100;
    const page = Math.max(1, Number(q.page) || 1);
    const [[sum], rows] = await Promise.all([
      this.prisma.$queryRawUnsafe<Array<{ total: bigint; sent: bigint; failed: bigint; read: bigint }>>(
        `SELECT count(*) AS total, count(*) FILTER (WHERE l."status" = 'SENT') AS sent, count(*) FILTER (WHERE l."status" = 'FAILED') AS failed, count(*) FILTER (WHERE n."isRead") AS read ${from}`, ...params),
      this.prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT l.*, n."isRead" AS "isRead", n."readAt" AS "readAt" ${from} ORDER BY l."sentAt" DESC, l."recipientName" ASC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, ...params),
    ]);
    const events = new Map(t.events.map((e) => [e.id, e]));
    const audienceLabel = (a: string) => (a === 'TEST' ? 'إرسال تجريبي' : AUDIENCE_LABEL[a as Audience] ?? '');
    return {
      summary: { total: Number(sum.total), sent: Number(sum.sent), failed: Number(sum.failed), read: Number(sum.read), unread: Number(sum.sent) - Number(sum.read) },
      page, pageSize,
      events: t.events.map((e) => ({ id: e.id, title: e.title, typeLabel: EVENT_LABEL[e.type as EventType], extendedCount: e.extendedCount })),
      audiences: [...AUDIENCES.map((id) => ({ id, label: AUDIENCE_LABEL[id] })), { id: 'TEST', label: 'إرسال تجريبي' }],
      rows: rows.map((r) => {
        const e = events.get(r.eventId as string);
        const timing = r.timing as NotifyTiming | null;
        const anchor = r.anchorAt as Date | null;
        const current = e && timing ? (timing === 'BEFORE_END' || timing === 'AT_END' ? e.endAt : e.startAt) : null;
        return {
          id: r.id, sentAt: r.sentAt, eventId: r.eventId, eventTitle: r.eventTitle, eventTypeLabel: EVENT_LABEL[r.eventType as EventType] ?? '',
          ruleName: r.ruleName, timingLabel: timing ? TIMING_LABEL[timing] : '', anchorAt: anchor,
          // أُرسل على موعد سابق ثم مُدّد أو عُدّل الموعد بعده
          beforeChange: Boolean(anchor && current && anchor.getTime() !== current.getTime()),
          title: r.title, body: r.body, audience: r.audience, audienceLabel: audienceLabel(r.audience as string),
          recipientName: r.recipientName, recipientRef: r.recipientRef,
          status: r.status, statusLabel: r.status === 'SENT' ? 'ناجح' : 'فاشل', failReason: r.failReason,
          isRead: r.status === 'SENT' ? Boolean(r.isRead) : null, readAt: r.readAt ?? null, isTest: r.isTest,
        };
      }),
    };
  }
}
