import { tr } from '../i18n/index.js';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService } from '../access-control/access-control.service.js';
import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';
import { hiddenMarkSemesters } from '../finance/finance-gate.js';
import { EligibilityService } from './eligibility.service.js';
import { latestPerCourse, standingOf, summarize, type ResultRow, type Standing, type Thresholds } from './standing-calc.js';

interface Actor { id: string; email: string; role: string }
const KEY = 'results.reports.view';
const num = (v: unknown) => Number(v);

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly settings: AcademicSettingsService, private readonly elig: EligibilityService) {}

  private async thresholds(programId: string, collegeId: string | null): Promise<Thresholds> {
    const get = async (k: string) => { const v = await this.settings.resolve<number>(k, { programId, collegeId }); return typeof v === 'number' ? v : null; };
    const [minGpaGood, probationGpa, maxProbationSemesters] = await Promise.all([get('minGpaGood'), get('probationGpa'), get('maxProbationSemesters')]);
    return { minGpaGood, probationGpa, maxProbationSemesters };
  }

  private rowsOf(results: Array<{ courseId: string; semesterId: string; gradePoint: unknown; passed: boolean; updatedAt: Date; course: { credits: number }; semester: { semesterNumber: number; academicYear: { levelNumber: number } } }>): ResultRow[] {
    return results.map((r) => ({ courseId: r.courseId, credits: r.course.credits, gradePoint: num(r.gradePoint), passed: r.passed, semesterId: r.semesterId, semesterOrder: r.semester.academicYear.levelNumber * 100 + r.semester.semesterNumber, at: r.updatedAt.getTime() }));
  }

  private async checkScope(actor: Actor, programId: string | null) {
    if (!programId) throw new ForbiddenException(tr('exams:theStudentIsNotLinkedToA'));
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: programId });
    if (!(await has(KEY))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToView2'));
  }

  // إحصائيات مقررات فصل: عدد الطلاب، المنشور، نسبة النجاح، المتوسط، التوزيع.
  async semesterStats(actor: Actor, semesterId: string) {
    const sc = await this.elig.scopeOfSemester(semesterId);
    await this.checkScope(actor, sc.programId);
    const results = await this.prisma.courseResult.findMany({ where: { semesterId }, include: { course: { select: { code: true, nameAr: true } } } });
    const enrolled = await this.prisma.enrollmentItem.groupBy({ by: ['sectionId'], _count: { _all: true }, where: { status: 'ACTIVE', enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] } }, section: { semesterId } } });
    const sections = await this.prisma.courseSection.findMany({ where: { semesterId }, select: { id: true, courseId: true } });
    const secCourse = new Map(sections.map((s) => [s.id, s.courseId]));
    const enrolledBy = new Map<string, number>();
    for (const e of enrolled) { const c = secCourse.get(e.sectionId); if (c) enrolledBy.set(c, (enrolledBy.get(c) ?? 0) + e._count._all); }
    const byCourse = new Map<string, typeof results>();
    for (const r of results) byCourse.set(r.courseId, [...(byCourse.get(r.courseId) ?? []), r]);
    const courseIds = new Set<string>([...byCourse.keys(), ...enrolledBy.keys()]);
    const courses = await this.prisma.course.findMany({ where: { id: { in: [...courseIds] } }, select: { id: true, code: true, nameAr: true } });
    const rows = courses.map((c) => {
      const rs = byCourse.get(c.id) ?? [];
      const scores = rs.map((r) => num(r.score));
      const dist: Record<string, number> = {};
      for (const r of rs) dist[r.gradeLabel] = (dist[r.gradeLabel] ?? 0) + 1;
      return {
        courseId: c.id, code: c.code, name: c.nameAr, enrolled: enrolledBy.get(c.id) ?? 0, published: rs.length,
        passed: rs.filter((r) => r.passed).length,
        passRate: rs.length ? Math.round((rs.filter((r) => r.passed).length / rs.length) * 1000) / 10 : null,
        average: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null,
        min: scores.length ? Math.min(...scores) : null, max: scores.length ? Math.max(...scores) : null, distribution: dist,
      };
    }).sort((a, b) => a.code.localeCompare(b.code));
    return { semesterName: sc.semesterName, rows };
  }

  // الوضع الأكاديمي لطلاب فصل: المعدل الفصلي والتراكمي والوضع (بحسب حدود الجامعة إن أُدخلت).
  async standingList(actor: Actor, semesterId: string) {
    const sc = await this.elig.scopeOfSemester(semesterId);
    await this.checkScope(actor, sc.programId);
    const th = await this.thresholds(sc.programId, sc.collegeId);
    const inSem = await this.prisma.courseResult.findMany({ where: { semesterId }, select: { studentId: true }, distinct: ['studentId'] });
    const ids = inSem.map((r) => r.studentId);
    const [students, results] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: ids } }, select: { id: true, universityId: true, fullName: true, firstName: true, familyName: true } }),
      this.prisma.courseResult.findMany({ where: { studentId: { in: ids } }, include: { course: { select: { credits: true } }, semester: { select: { semesterNumber: true, academicYear: { select: { levelNumber: true } } } } } }),
    ]);
    const by = new Map<string, typeof results>();
    for (const r of results) by.set(r.studentId, [...(by.get(r.studentId) ?? []), r]);
    const rows = students.map((s) => {
      const rows2 = this.rowsOf(by.get(s.id) ?? []);
      const sums = summarize(rows2);
      const cur = sums.find((x) => x.semesterId === semesterId) ?? null;
      const upTo = cur ? sums.filter((x) => x.order <= cur.order) : sums;
      const st = standingOf(upTo, th);
      return { studentId: s.id, universityId: s.universityId, name: s.fullName ?? `${s.firstName} ${s.familyName}`.trim(), semesterGpa: cur?.gpa ?? null, cumGpa: cur?.cumGpa ?? null, semesterCredits: cur?.credits ?? 0, earnedCredits: latestPerCourse(rows2.filter((x) => !cur || x.semesterOrder <= cur.order)).filter((x) => x.passed).reduce((a, x) => a + x.credits, 0), standing: st.standing as Standing, probationStreak: st.probationStreak };
    }).sort((a, b) => a.universityId.localeCompare(b.universityId));
    return { semesterName: sc.semesterName, thresholdsSet: th.probationGpa != null, rows };
  }

  // own: يراه الطالب نفسه، فلا تظهر له علامات فصل عليه فيه دفعة مستحقة، ولا معدل أو ساعات تدل عليها.
  private async buildTranscript(studentId: string, own = false) {
    const st = await this.prisma.student.findUnique({ where: { id: studentId }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, programId: true, collegeId: true } });
    if (!st) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    const program = st.programId ? await this.prisma.program.findUnique({ where: { id: st.programId }, select: { nameAr: true } }) : null;
    const results = await this.prisma.courseResult.findMany({ where: { studentId }, include: { course: { select: { code: true, nameAr: true, credits: true } }, semester: { select: { nameAr: true, semesterNumber: true, academicYear: { select: { nameAr: true, levelNumber: true } } } } } });
    const hidden = own ? await hiddenMarkSemesters(this.prisma, studentId) : new Set<string>();
    const visible = results.filter((r) => !hidden.has(r.semesterId));
    const marksHidden = visible.length < results.length;
    const rows = this.rowsOf(visible);
    const sums = summarize(rows);
    const th = st.programId ? await this.thresholds(st.programId, st.collegeId) : { minGpaGood: null, probationGpa: null, maxProbationSemesters: null };
    const stand = standingOf(sums, th);
    const latest = latestPerCourse(rows);
    const semesters = sums.map((s) => {
      const items = visible.filter((r) => r.semesterId === s.semesterId).sort((a, b) => a.course.code.localeCompare(b.course.code));
      const sem = items[0]?.semester;
      return { semesterId: s.semesterId, name: sem ? `${sem.academicYear.nameAr} - ${sem.nameAr}` : '', gpa: s.gpa, cumGpa: s.cumGpa, credits: s.credits, earned: s.earned, courses: items.map((r) => ({ code: r.course.code, name: r.course.nameAr, credits: r.course.credits, score: num(r.score), label: r.gradeLabel, gradePoint: num(r.gradePoint), passed: r.passed })) };
    });
    return {
      student: { id: st.id, universityId: st.universityId, name: st.fullName ?? [st.firstName, st.middleName, st.familyName].filter(Boolean).join(' '), program: program?.nameAr ?? null },
      marksHidden: marksHidden ? tr('students:marksHiddenUnpaid') : null,
      semesters, cumGpa: marksHidden ? null : sums.length ? sums[sums.length - 1].cumGpa : null, earnedCredits: marksHidden ? null : latest.filter((x) => x.passed).reduce((a, x) => a + x.credits, 0),
      standing: marksHidden ? null : stand.standing, probationStreak: marksHidden ? 0 : stand.probationStreak, generatedAt: new Date().toISOString(),
    };
  }

  // الملف الشخصي والدراسي: بيانات الطالب + مقرراته الحالية + سجل دراسته. بيانات التواصل والهوية تظهر للطالب نفسه فقط.
  private async buildProfile(studentId: string, own: boolean) {
    const st = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!st) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    const college = st.collegeId ? await this.prisma.college.findUnique({ where: { id: st.collegeId }, select: { nameAr: true } }) : null;
    const department = st.departmentId ? await this.prisma.department.findUnique({ where: { id: st.departmentId }, select: { nameAr: true } }) : null;
    const program = st.programId ? await this.prisma.program.findUnique({ where: { id: st.programId }, select: { nameAr: true } }) : null;
    const plan = st.studyPlanId ? await this.prisma.studyPlan.findUnique({ where: { id: st.studyPlanId }, select: { nameAr: true } }) : null;
    const level = st.academicYearId ? await this.prisma.academicYear.findUnique({ where: { id: st.academicYearId }, select: { nameAr: true } }) : null;
    const advisor = st.advisorId ? await this.prisma.user.findUnique({ where: { id: st.advisorId }, select: { displayName: true, email: true } }) : null;
    const transcript = await this.buildTranscript(studentId, own);
    const items = await this.prisma.enrollmentItem.findMany({
      where: { status: 'ACTIVE', enrollment: { studentId, status: { in: ['APPROVED', 'CONFIRMED'] } }, result: null },
      select: { course: { select: { code: true, nameAr: true, credits: true } }, section: { select: { sectionNumber: true, semesterId: true, teacher: { select: { name: true } } } } },
    });
    const semNames = new Map((await this.prisma.semester.findMany({ where: { id: { in: [...new Set(items.map((i) => i.section.semesterId))] } }, select: { id: true, nameAr: true } })).map((x) => [x.id, x.nameAr]));
    const name = st.fullName ?? [st.firstName, st.middleName, st.familyName].filter(Boolean).join(' ');
    return {
      personal: {
        name, englishName: st.englishName, universityId: st.universityId, motherName: st.motherName, birthPlace: st.birthPlace,
        dateOfBirth: st.dateOfBirth?.toISOString() ?? null, gender: st.gender, nationality: st.nationality,
        ...(own ? { nationalId: st.nationalId, phone: st.phone, email: st.universityEmail } : {}),
      },
      academic: {
        status: st.status, college: college?.nameAr ?? null, department: department?.nameAr ?? null, program: program?.nameAr ?? null, plan: plan?.nameAr ?? null, level: level?.nameAr ?? null,
        admissionDate: st.admissionDate?.toISOString() ?? null, advisor: advisor ? (advisor.displayName ?? advisor.email) : null,
      },
      currentCourses: items.map((i) => ({ code: i.course.code, name: i.course.nameAr, credits: i.course.credits, section: i.section.sectionNumber, semester: semNames.get(i.section.semesterId) ?? '', teacher: i.section.teacher?.name ?? null })),
      transcript,
    };
  }

  async profileForStaff(actor: Actor, studentId: string) {
    const st = await this.prisma.student.findUnique({ where: { id: studentId }, select: { programId: true } });
    if (!st) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    await this.checkScope(actor, st.programId);
    return this.buildProfile(studentId, false);
  }

  async profileMine(userId: string) {
    const st = await this.prisma.student.findFirst({ where: { userId }, select: { id: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    return this.buildProfile(st.id, true);
  }

  async transcriptForStaff(actor: Actor, studentId: string) {
    const st = await this.prisma.student.findUnique({ where: { id: studentId }, select: { programId: true } });
    if (!st) throw new NotFoundException(tr('common:theStudentDoesNotExist'));
    await this.checkScope(actor, st.programId);
    return this.buildTranscript(studentId);
  }

  async transcriptMine(userId: string) {
    const st = await this.prisma.student.findFirst({ where: { userId }, select: { id: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    return this.buildTranscript(st.id, true);
  }

  async searchStudents(actor: Actor, q: string) {
    const term = q.trim();
    if (term.length < 2) return [];
    const found = await this.prisma.student.findMany({ where: { OR: [{ universityId: { contains: term } }, { fullName: { contains: term, mode: 'insensitive' } }, { firstName: { contains: term, mode: 'insensitive' } }, { familyName: { contains: term, mode: 'insensitive' } }] }, select: { id: true, universityId: true, fullName: true, firstName: true, familyName: true, programId: true }, take: 30 });
    const cache = new Map<string, boolean>();
    const out: Array<{ id: string; universityId: string; name: string }> = [];
    for (const s of found) {
      if (!s.programId) continue;
      if (!cache.has(s.programId)) { const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: s.programId }); cache.set(s.programId, await has(KEY)); }
      if (cache.get(s.programId)) out.push({ id: s.id, universityId: s.universityId, name: s.fullName ?? `${s.firstName} ${s.familyName}`.trim() });
    }
    return out;
  }
}
