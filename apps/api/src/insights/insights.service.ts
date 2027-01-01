import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { standingOf, summarize, type ResultRow } from '../exams/standing-calc.js';
import { localToday, tally, type Mark } from '../teaching/attendance-calc.js';
import { risksOf, type Risk } from './risk-calc.js';

const KPI = 'oversight.kpi.view'; const WARN = 'oversight.early_warning.update';
const DEFAULT_ABSENCE = 15;
const ACTIVE_STUDENT = ['CONTINUING', 'PENDING_REGISTRATION'];
const CLOSED_REQUEST = ['COMPLETED', 'REJECTED', 'CANCELLED', 'ACCEPTED'] as const;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const nameOf = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
export interface Query { collegeId?: string; programId?: string; absence?: string; kind?: string; search?: string }

// مؤشرات أداء وإنذارات مبكرة ضمن نطاق المستخدم. لا تعرض أي بيانات مالية.
@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly settings: AcademicSettingsService) {}

  private async programs(actor: Actor, key: string) {
    const rows = await this.prisma.program.findMany({ select: { id: true, nameAr: true, collegeId: true, department: { select: { nameAr: true, collegeId: true, college: { select: { nameAr: true } } } }, college: { select: { nameAr: true } } } });
    const out: Array<{ id: string; name: string; collegeId: string | null; college: string }> = [];
    for (const p of rows) if (await this.access.hasWithin(actor, [key], { scopeType: 'PROGRAM', scopeId: p.id })) out.push({ id: p.id, name: p.nameAr, collegeId: p.collegeId ?? p.department?.collegeId ?? null, college: p.college?.nameAr ?? p.department?.college.nameAr ?? '' });
    return out;
  }

  private async setting(key: string, p: { id: string; collegeId: string | null }) { const v = await this.settings.resolve<number>(key, { programId: p.id, collegeId: p.collegeId }); return typeof v === 'number' ? v : null; }

  // كل ما يلزم للمؤشرات وللإنذارات، محسوباً مرة واحدة.
  private async collect(actor: Actor, key: string, q: Query) {
    const mine = await this.programs(actor, key);
    const programs = mine.filter((p) => (!q.collegeId || p.collegeId === q.collegeId) && (!q.programId || p.id === q.programId));
    const absenceFrom = Math.min(100, Math.max(1, Number(q.absence) || DEFAULT_ABSENCE));
    const students = await this.prisma.student.findMany({ where: { programId: { in: programs.map((p) => p.id) } }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, programId: true, semesterId: true, status: true, userId: true, advisorId: true } });
    const active = students.filter((s) => ACTIVE_STUDENT.includes(s.status)); const ids = active.map((s) => s.id);
    // الفصول الجارية = الفصول الحالية للطلاب المستمرين.
    const semesterIds = [...new Set(active.map((s) => s.semesterId).filter((x): x is string => !!x))];
    const [results, enrollments, marks] = await Promise.all([
      this.prisma.courseResult.findMany({ where: { studentId: { in: ids } }, select: { studentId: true, courseId: true, semesterId: true, gradePoint: true, passed: true, updatedAt: true, course: { select: { credits: true } }, semester: { select: { semesterNumber: true, academicYear: { select: { levelNumber: true } } } } } }),
      this.prisma.studentEnrollment.findMany({ where: { semesterId: { in: semesterIds }, status: { in: ['PENDING', 'APPROVED', 'CONFIRMED'] }, studentId: { in: ids } }, select: { studentId: true, semesterId: true } }),
      this.prisma.lectureMark.findMany({ where: { item: { status: 'ACTIVE', section: { semesterId: { in: semesterIds } }, enrollment: { studentId: { in: ids } } } }, select: { status: true, enrollmentItemId: true, item: { select: { course: { select: { nameAr: true } }, enrollment: { select: { studentId: true } } } } } }),
    ]);
    const limits = new Map(await Promise.all(programs.map(async (p) => [p.id, { deprivation: await this.setting('deprivationAbsencePercent', p), th: { minGpaGood: await this.setting('minGpaGood', p), probationGpa: await this.setting('probationGpa', p), maxProbationSemesters: await this.setting('maxProbationSemesters', p) } }] as const)));
    const byStudent = new Map<string, typeof results>(); for (const r of results) byStudent.set(r.studentId, [...(byStudent.get(r.studentId) ?? []), r]);
    const items = new Map<string, { studentId: string; course: string; marks: Mark[] }>();
    for (const m of marks) { const it = items.get(m.enrollmentItemId) ?? { studentId: m.item.enrollment.studentId, course: m.item.course.nameAr, marks: [] }; it.marks.push(m.status as Mark); items.set(m.enrollmentItemId, it); }
    const absences = new Map<string, Array<{ course: string; held: number; percent: number | null }>>();
    for (const it of items.values()) { const t = tally(it.marks); absences.set(it.studentId, [...(absences.get(it.studentId) ?? []), { course: it.course, held: t.held, percent: t.percent }]); }
    const registered = new Set(enrollments.map((e) => `${e.studentId}|${e.semesterId}`)); const opened = new Set(enrollments.map((e) => e.semesterId));
    const progOf = new Map(programs.map((p) => [p.id, p]));
    const risky = active.flatMap((s) => {
      const lim = limits.get(s.programId!)!;
      const rows: ResultRow[] = (byStudent.get(s.id) ?? []).map((r) => ({ courseId: r.courseId, credits: r.course.credits, gradePoint: Number(r.gradePoint), passed: r.passed, semesterId: r.semesterId, semesterOrder: r.semester.academicYear.levelNumber * 100 + r.semester.semesterNumber, at: r.updatedAt.getTime() }));
      const sums = summarize(rows); const st = standingOf(sums, lim.th); const last = sums[sums.length - 1];
      const risks = risksOf({ absences: absences.get(s.id) ?? [], absenceFrom, deprivation: lim.deprivation, standing: st.standing, streak: st.probationStreak, cumGpa: last?.cumGpa ?? null, failedLast: last ? rows.filter((r) => r.semesterId === last.semesterId && !r.passed).length : 0, registered: registered.has(`${s.id}|${s.semesterId}`), openedThisTerm: Boolean(s.semesterId && opened.has(s.semesterId)) });
      return risks.length ? [{ student: s, program: progOf.get(s.programId!)!, risks }] : [];
    });
    return { mine, programs, students, active, semesterIds, results, marks, risky, absenceFrom, limits };
  }

  async overview(actor: Actor, q: Query) {
    const c = await this.collect(actor, KPI, q); const now = new Date();
    const since = new Date(`${localToday()}T00:00:00Z`); since.setUTCDate(since.getUTCDate() - 14);
    const studentIds = c.students.map((s) => s.id);
    const [sections, requests, appeals] = await Promise.all([
      this.prisma.courseSection.findMany({ where: { semesterId: { in: c.semesterIds } }, select: { id: true, semesterId: true, teacherId: true, gradeSheet: { select: { status: true, entryDeadline: true } }, lectures: { where: { date: { gte: since } }, select: { id: true }, take: 1 }, _count: { select: { enrollmentItems: { where: { status: 'ACTIVE' } } } } } }),
      this.prisma.studentRequest.count({ where: { studentId: { in: studentIds }, dueAt: { lt: now }, status: { notIn: [...CLOSED_REQUEST] } } }),
      this.prisma.gradeAppeal.count({ where: { studentId: { in: studentIds }, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
    ]);
    const progBySem = new Map((await this.prisma.semester.findMany({ where: { id: { in: c.semesterIds } }, select: { id: true, academicYear: { select: { studyPlan: { select: { programId: true } } } } } })).map((s) => [s.id, s.academicYear.studyPlan.programId]));
    const live = sections.filter((s) => s._count.enrollmentItems > 0); const studentProg = new Map(c.students.map((s) => [s.id, s.programId]));
    const attended = (list: typeof c.marks) => pct(list.filter((m) => m.status === 'PRESENT' || m.status === 'LATE').length, list.filter((m) => m.status !== 'EXCUSED').length);
    // الشعبة التي نُشرت نتيجتها انتهت، فلا تُحسب ناقصة مدرّس أو محاضرات.
    const slice = (test: (programId: string | null | undefined) => boolean) => {
      const res = c.results.filter((r) => test(studentProg.get(r.studentId))); const secs = live.filter((s) => test(progBySem.get(s.semesterId))); const running = secs.filter((s) => s.gradeSheet?.status !== 'PUBLISHED'); const marks = c.marks.filter((m) => test(studentProg.get(m.item.enrollment.studentId)));
      return {
        students: c.active.filter((s) => test(s.programId)).length, passRate: pct(res.filter((r) => r.passed).length, res.length), attendance: attended(marks), atRisk: c.risky.filter((r) => test(r.student.programId)).length, high: c.risky.filter((r) => test(r.student.programId) && r.risks.some((x) => x.high)).length,
        sections: secs.length, noTeacher: running.filter((s) => !s.teacherId).length, noLectures: running.filter((s) => !s.lectures.length).length,
        sheetsPublished: secs.filter((s) => s.gradeSheet?.status === 'PUBLISHED').length, sheetsLate: secs.filter((s) => s.gradeSheet?.entryDeadline && s.gradeSheet.entryDeadline < now && ['DRAFT', 'RETURNED'].includes(s.gradeSheet.status)).length,
      };
    };
    const statuses = new Map<string, number>(); for (const s of c.students) statuses.set(s.status, (statuses.get(s.status) ?? 0) + 1);
    return {
      absenceFrom: c.absenceFrom, limitsMissing: c.programs.some((p) => { const l = c.limits.get(p.id)!; return l.deprivation === null || l.th.probationGpa === null; }),
      filters: { colleges: [...new Map(c.mine.filter((p) => p.collegeId).map((p) => [p.collegeId!, p.college])).entries()], programs: c.mine.map((p) => ({ id: p.id, name: p.name, collegeId: p.collegeId })) },
      totals: { ...slice(() => true), lateRequests: requests, openAppeals: appeals, byStatus: [...statuses].map(([status, count]) => ({ status, count })) },
      rows: c.programs.map((p) => ({ id: p.id, name: p.name, college: p.college, ...slice((x) => x === p.id) })).filter((r) => r.students || r.sections).sort((a, b) => b.high - a.high || b.atRisk - a.atRisk || a.name.localeCompare(b.name, 'ar')),
    };
  }

  async warnings(actor: Actor, q: Query) {
    const c = await this.collect(actor, KPI, q); const term = q.search?.trim();
    const canNotify = await this.access.has(actor, [WARN]);
    const sent = new Map((await this.prisma.auditLog.groupBy({ by: ['entityId'], where: { action: 'EARLY_WARNING_SENT', entityId: { in: c.risky.map((r) => r.student.id) } }, _max: { createdAt: true } })).map((a) => [a.entityId, a._max.createdAt]));
    const rows = c.risky.map((r) => ({ studentId: r.student.id, universityId: r.student.universityId, name: nameOf(r.student), program: r.program.name, hasAccount: Boolean(r.student.userId), high: r.risks.some((x) => x.high), risks: r.risks, lastSent: sent.get(r.student.id)?.toISOString().slice(0, 10) ?? null }))
      .filter((r) => (!q.kind || (q.kind === 'HIGH' ? r.high : r.risks.some((x) => x.kind === q.kind))) && (!term || r.name.includes(term) || r.universityId.includes(term)))
      .sort((a, b) => Number(b.high) - Number(a.high) || b.risks.length - a.risks.length || a.name.localeCompare(b.name, 'ar'));
    return { canNotify, total: rows.length, rows: rows.slice(0, 500) };
  }

  // تنبيه الطالب ومشرفه. تُحسب الأسباب من جديد على الخادم، ومن هو خارج النطاق أو بلا سبب لا يُنبَّه.
  async notify(actor: Actor, body: { studentIds?: string[]; absence?: string | number }) {
    if (!Array.isArray(body.studentIds) || !body.studentIds.length) throw new BadRequestException(tr('system:chooseTheStudents'));
    const wanted = new Set(body.studentIds.slice(0, 300)); const c = await this.collect(actor, WARN, { absence: String(body.absence ?? '') });
    const list = c.risky.filter((r) => wanted.has(r.student.id)); let students = 0;
    for (const r of list) {
      const reasons = (x: Risk[]) => x.map((y) => y.text).join('، ');
      await this.prisma.$transaction(async (tx) => {
        await notifyUsers(tx, [r.student.userId], { kind: 'EARLY_WARNING', title: trLater('system:academicAlert'), body: trLater('system:risksContactYourAcademicAdvisorOrYour', { risks: reasons(r.risks) }), link: '/student/academic-status' });
        await notifyUsers(tx, [r.student.advisorId], { kind: 'EARLY_WARNING', title: trLater('system:earlyWarningStudentUniversityid', { student: nameOf(r.student), universityId: r.student.universityId }), body: reasons(r.risks) });
        await tx.auditLog.create({ data: { action: 'EARLY_WARNING_SENT', entity: 'Student', entityId: r.student.id, userId: actor.id, details: JSON.stringify({ reasons: r.risks.map((x) => x.text) }) } });
      });
      if (r.student.userId) students += 1;
    }
    return { students, advisors: list.filter((r) => r.student.advisorId).length, skipped: wanted.size - list.length, noAccount: list.length - students };
  }
}
