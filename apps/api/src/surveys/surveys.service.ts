import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Survey } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { dateOrNull, day, need, text } from '../hr/hr-core.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { localToday } from '../teaching/attendance-calc.js';
import { checkAnswers, MIN_RESPONSES, summarizeQuestions, type A, type Q } from './survey-calc.js';

type Body = Record<string, unknown>;
const MANAGE = 'quality.surveys.manage'; const RESULTS = 'quality.results.view';
const KINDS = ['GENERAL', 'COURSE']; const AUDIENCES = ['STUDENTS', 'STAFF', 'ALL']; const TYPES = ['RATING', 'YESNO', 'CHOICE', 'TEXT'];
const ordered = { questions: { orderBy: { position: 'asc' } } } as const;
const SEC = { id: true, sectionNumber: true, course: { select: { nameAr: true } }, teacher: { select: { name: true } } } as const;

@Injectable()
export class SurveysService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  private whole(a: Actor, s: { collegeId: string | null }, keys: string[]) { return this.access.hasWithin(a, keys, s.collegeId ? { scopeType: 'COLLEGE', scopeId: s.collegeId } : { scopeType: 'UNIVERSITY', scopeId: null }); }
  private async managed(a: Actor, id: string) { const s = await this.prisma.survey.findUnique({ where: { id }, include: ordered }); if (!s) throw new NotFoundException(tr('quality:theSurveyDoesNotExist')); if (!(await this.whole(a, s, [MANAGE]))) throw new ForbiddenException(tr('quality:thisSurveyIsOutsideYourScope')); return s; }
  private isOpen(s: Pick<Survey, 'status' | 'opensOn' | 'closesOn'>) { const t = localToday(); return s.status === 'PUBLISHED' && (!s.opensOn || day(s.opensOn)! <= t) && (!s.closesOn || day(s.closesOn)! >= t); }
  private studentWhere(s: { collegeId: string | null }): Prisma.StudentWhereInput { return { status: { in: ['CONTINUING', 'PENDING_REGISTRATION'] }, ...(s.collegeId ? { collegeId: s.collegeId } : {}) }; }
  // شعب الفصل الجاري التي يقيّمها الطالب.
  private itemWhere(s: { collegeId: string | null }, semesterIds: string[]): Prisma.EnrollmentItemWhereInput { return { status: 'ACTIVE', section: { semesterId: { in: semesterIds } }, enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] }, student: this.studentWhere(s) } }; }

  /* ---------- الإدارة ---------- */
  async list(a: Actor) {
    const rows = await this.prisma.survey.findMany({ include: { _count: { select: { questions: true, responses: true } } }, orderBy: { createdAt: 'desc' } }); const colleges = await this.prisma.college.findMany({ select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }); const out = [];
    const anyResults = await this.access.has(a, [RESULTS]);
    for (const s of rows) {
      const manage = await this.whole(a, s, [MANAGE]); const results = s.kind === 'COURSE' ? anyResults : await this.whole(a, s, [RESULTS]); if (!manage && !results) continue;
      out.push({ id: s.id, title: s.title, intro: s.intro, kind: s.kind, audience: s.audience, collegeId: s.collegeId, college: colleges.find((c) => c.id === s.collegeId)?.nameAr ?? null, opensOn: day(s.opensOn), closesOn: day(s.closesOn), status: s.status, open: this.isOpen(s), questions: s._count.questions, responses: s._count.responses, canManage: manage, canResults: results && s.status !== 'DRAFT' });
    }
    return { canCreate: await this.access.has(a, [MANAGE]), colleges, rows: out };
  }
  private data(b: Body) {
    const kind = String(b.kind ?? 'GENERAL'); if (!KINDS.includes(kind)) throw new BadRequestException(tr('quality:theSurveyTypeIsNotValid'));
    const audience = kind === 'COURSE' ? 'STUDENTS' : String(b.audience ?? 'STUDENTS'); if (!AUDIENCES.includes(audience)) throw new BadRequestException(tr('quality:theGroupIsNotValid'));
    const opensOn = dateOrNull(b.opensOn, 'من'); const closesOn = dateOrNull(b.closesOn, 'إلى'); if (opensOn && closesOn && closesOn < opensOn) throw new BadRequestException(tr('quality:theClosingDateIsBeforeTheStart'));
    const collegeId = text(b.collegeId, 60); if (collegeId && audience !== 'STUDENTS') throw new BadRequestException(tr('quality:limitingToACollegeIsAvailableFor'));
    return { title: need(b.title, 'العنوان', 200), intro: text(b.intro, 1000), kind, audience, collegeId, opensOn, closesOn };
  }
  private questions(v: unknown) {
    if (!Array.isArray(v) || !v.length) throw new BadRequestException(tr('quality:addAtLeastOneQuestion')); if (v.length > 40) throw new BadRequestException(tr('quality:text40QuestionsAtMost'));
    return v.map((q: Body, position) => {
      const type = String(q?.type ?? ''); if (!TYPES.includes(type)) throw new BadRequestException(tr('quality:theTypeOfQuestionV0IsNot', { v0: position + 1 }));
      const options = type === 'CHOICE' ? [...new Set((Array.isArray(q.options) ? q.options : []).map((o) => String(o).trim().slice(0, 200)).filter(Boolean))] : []; if (type === 'CHOICE' && options.length < 2) throw new BadRequestException(tr('quality:questionV0AddAtLeastTwoOptions', { v0: position + 1 }));
      return { position, type, text: need(q.text, tr('quality:questionText', { number: position + 1 }), 500), options, required: Boolean(q.required) };
    });
  }
  async save(a: Actor, b: Body, id?: string) {
    const data = this.data(b); const questions = this.questions(b.questions); if (!(await this.whole(a, data, [MANAGE]))) throw new ForbiddenException(data.collegeId ? tr('quality:thisCollegeIsOutsideYourScope') : tr('quality:setTheCollegeWithinYourScope'));
    if (id && (await this.managed(a, id)).status !== 'DRAFT') throw new ConflictException(tr('quality:theSurveyHasBeenPublishedSoIts'));
    return this.prisma.$transaction(async (tx) => { if (id) await tx.surveyQuestion.deleteMany({ where: { surveyId: id } }); const q = { questions: { create: questions } }; const s = id ? await tx.survey.update({ where: { id }, data: { ...data, ...q } }) : await tx.survey.create({ data: { ...data, ...q } }); await tx.auditLog.create({ data: { action: id ? 'SURVEY_UPDATED' : 'SURVEY_CREATED', entity: 'Survey', entityId: s.id, userId: a.id, details: JSON.stringify({ title: s.title }) } }); return { id: s.id }; });
  }
  async one(a: Actor, id: string) { const s = await this.managed(a, id); return { ...s, opensOn: day(s.opensOn), closesOn: day(s.closesOn) }; }
  async remove(a: Actor, id: string) { const s = await this.managed(a, id); if (s.status !== 'DRAFT') throw new ConflictException(tr('quality:aSurveyCanBeDeletedOnlyWhile')); await this.prisma.survey.delete({ where: { id } }); return { ok: true }; }
  async setStatus(a: Actor, id: string, b: Body) {
    const s = await this.managed(a, id); const to = String(b.status ?? ''); if (!((s.status === 'DRAFT' && to === 'PUBLISHED') || (s.status === 'PUBLISHED' && to === 'CLOSED') || (s.status === 'CLOSED' && to === 'PUBLISHED'))) throw new ConflictException(tr('quality:theSurveyStatusCannotBeChangedThis'));
    if (to === 'PUBLISHED' && s.closesOn && day(s.closesOn)! < localToday()) throw new BadRequestException(tr('quality:theSurveyPeriodHasEndedChangeThe'));
    const users = s.status === 'DRAFT' ? await this.invited(s) : [];
    await this.prisma.$transaction(async (tx) => {
      const n = await tx.survey.updateMany({ where: { id, status: s.status }, data: { status: to } }); if (!n.count) throw new ConflictException(tr('quality:theSurveyStatusHasChangedRefreshThe'));
      if (this.isOpen({ ...s, status: to })) await notifyUsers(tx, users, { kind: 'SURVEY', title: trLater('quality:newSurvey'), body: s.title, link: '/surveys' });
      await tx.auditLog.create({ data: { action: `SURVEY_${to}`, entity: 'Survey', entityId: id, userId: a.id, details: JSON.stringify({ title: s.title }) } });
    }, { timeout: 30_000 }); return { ok: true, notified: users.length };
  }
  async extend(a: Actor, id: string, b: Body) { await this.managed(a, id); const closesOn = dateOrNull(b.closesOn, 'تاريخ الإغلاق'); if (closesOn && day(closesOn)! < localToday()) throw new BadRequestException(tr('quality:chooseTodayOrALaterDate')); await this.prisma.survey.update({ where: { id }, data: { closesOn } }); return { ok: true }; }

  private async currentSemesters(s: { collegeId: string | null }) { return (await this.prisma.student.findMany({ where: { ...this.studentWhere(s), semesterId: { not: null } }, distinct: ['semesterId'], select: { semesterId: true } })).map((x) => x.semesterId!); }
  private async invited(s: Survey): Promise<string[]> {
    const students = s.audience === 'STAFF' ? [] : await this.prisma.student.findMany({ where: { ...this.studentWhere(s), userId: { not: null }, ...(s.kind === 'COURSE' ? { enrollments: { some: { status: { in: ['APPROVED', 'CONFIRMED'] }, items: { some: { status: 'ACTIVE' } } } } } : {}) }, select: { userId: true } });
    const staff = s.audience === 'STUDENTS' ? [] : await this.prisma.user.findMany({ where: { status: 'ACTIVE', student: null }, select: { id: true } });
    return [...students.map((x) => x.userId!), ...staff.map((x) => x.id)];
  }

  // نتائج مجمّعة فقط. من نطاقه كلية أو قسم يرى شعب نطاقه في تقييم المقررات.
  async results(a: Actor, id: string) {
    const s = await this.prisma.survey.findUnique({ where: { id }, include: ordered }); if (!s || s.status === 'DRAFT') throw new NotFoundException(tr('quality:thisSurveyHasNoResults'));
    const whole = await this.whole(a, s, [RESULTS]); if (!whole && s.kind !== 'COURSE') throw new ForbiddenException(tr('quality:theResultsOfThisSurveyAreOutside'));
    let responses = await this.prisma.surveyResponse.findMany({ where: { surveyId: id }, include: { answers: true } }); const questions: Q[] = s.questions;
    let sections: Array<{ id: string; course: string; section: string; teacher: string | null; responses: number; average: number | null; summary: ReturnType<typeof summarizeQuestions> }> = [];
    if (s.kind === 'COURSE') {
      const secs = await this.prisma.courseSection.findMany({ where: { id: { in: [...new Set(responses.map((r) => r.sectionId!))] } }, select: { ...SEC, semesterId: true } });
      const prog = new Map((await this.prisma.semester.findMany({ where: { id: { in: [...new Set(secs.map((x) => x.semesterId))] } }, select: { id: true, academicYear: { select: { studyPlan: { select: { programId: true } } } } } })).map((x) => [x.id, x.academicYear.studyPlan.programId])); const ok = new Map<string, boolean>(); const seen = new Set<string>();
      for (const x of secs) { const p = prog.get(x.semesterId)!; if (!ok.has(p)) ok.set(p, whole || (await this.access.hasWithin(a, [RESULTS], { scopeType: 'PROGRAM', scopeId: p }))); if (ok.get(p)) seen.add(x.id); }
      responses = responses.filter((r) => seen.has(r.sectionId!));
      sections = secs.filter((x) => seen.has(x.id)).map((x) => {
        const rs = responses.filter((r) => r.sectionId === x.id); const ans = rs.flatMap((r) => r.answers as A[]); const scores = ans.filter((y) => y.score !== null); const show = rs.length >= MIN_RESPONSES;
        return { id: x.id, course: x.course.nameAr, section: x.sectionNumber, teacher: x.teacher?.name ?? null, responses: rs.length, average: show && scores.length ? Math.round((scores.reduce((n, y) => n + y.score!, 0) / scores.length) * 100) / 100 : null, summary: summarizeQuestions(questions, ans, rs.length) };
      }).sort((x, y) => x.course.localeCompare(y.course, 'ar') || x.section.localeCompare(y.section));
    }
    const invited = !whole ? null : s.kind === 'COURSE' ? await this.prisma.enrollmentItem.count({ where: this.itemWhere(s, await this.currentSemesters(s)) }) : (await this.invited(s)).length;
    return { title: s.title, kind: s.kind, min: MIN_RESPONSES, responses: responses.length, invited, summary: summarizeQuestions(questions, responses.flatMap((r) => r.answers as A[]), responses.length), sections };
  }

  /* ---------- المشارك ---------- */
  private async targets(a: Actor, s: Survey): Promise<Array<{ target: string; label: string | null }>> {
    const st = await this.prisma.student.findFirst({ where: { userId: a.id }, select: { id: true, status: true, collegeId: true, semesterId: true } });
    if (!st) return s.audience === 'STUDENTS' || a.role === 'STUDENT' ? [] : [{ target: '', label: null }];
    if (s.audience === 'STAFF' || !['CONTINUING', 'PENDING_REGISTRATION'].includes(st.status) || (s.collegeId && s.collegeId !== st.collegeId)) return [];
    if (s.kind !== 'COURSE') return [{ target: '', label: null }]; if (!st.semesterId) return [];
    const items = await this.prisma.enrollmentItem.findMany({ where: { status: 'ACTIVE', section: { semesterId: st.semesterId }, enrollment: { studentId: st.id, status: { in: ['APPROVED', 'CONFIRMED'] } } }, select: { section: { select: SEC } } });
    return items.map(({ section: x }) => ({ target: x.id, label: `${x.course.nameAr}${x.teacher ? ` — ${x.teacher.name}` : ''}` }));
  }
  async mine(a: Actor) {
    const out = [];
    for (const s of await this.prisma.survey.findMany({ where: { status: 'PUBLISHED' }, include: ordered, orderBy: { createdAt: 'desc' } })) {
      if (!this.isOpen(s)) continue; const targets = await this.targets(a, s); if (!targets.length) continue;
      const done = new Set((await this.prisma.surveyTicket.findMany({ where: { surveyId: s.id, userId: a.id } })).map((t) => t.target));
      out.push({ id: s.id, title: s.title, intro: s.intro, closesOn: day(s.closesOn), targets: targets.map((t) => ({ ...t, done: done.has(t.target) })), questions: s.questions.map((q) => ({ id: q.id, type: q.type, text: q.text, options: q.options, required: q.required })) });
    }
    return out;
  }
  async submit(a: Actor, id: string, b: Body) {
    const s = await this.prisma.survey.findUnique({ where: { id }, include: ordered }); if (!s || !this.isOpen(s)) throw new NotFoundException(tr('quality:theSurveyIsNotAvailable'));
    const target = String(b.target ?? ''); if (!(await this.targets(a, s)).some((t) => t.target === target)) throw new ForbiddenException(tr('quality:thisSurveyIsNotAddressedToYou'));
    const r = checkAnswers(s.questions, (b.answers ?? {}) as Record<string, unknown>); if ('error' in r) throw new BadRequestException(r.error);
    await this.prisma.$transaction(async (tx) => {
      const n = await tx.surveyTicket.createMany({ data: [{ surveyId: id, userId: a.id, target }], skipDuplicates: true }); if (!n.count) throw new ConflictException(tr('quality:youHaveAlreadyTakenPartInThis'));
      await tx.surveyResponse.create({ data: { surveyId: id, sectionId: target || null, answers: { create: r.answers } } });
    }); return { ok: true };
  }
}
