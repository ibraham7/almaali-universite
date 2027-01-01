import { BadRequestException, Injectable } from '@nestjs/common';
import { semesterLock } from '../academic-calendar/term-lock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tr, trLater, trTerm, trTermLater, type Message } from '../i18n/index.js';
import { LINKS, notifyAfter } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { cleanReason } from '../registration-periods/min-credits.js';
import { levelFacts, levelState, type LevelFacts, type LevelRule, type LevelState } from './level-rules.js';
import { canRegisterCourses, STUDENT_STATUS_LABEL, type StudentStatus } from './student-status.js';

// ترفيع الطلاب بين السنوات حسب ساعات النجاح، وإعادة من وُضع في سنة أعلى من ساعاته إلى سنته المستحقة.
// النظام يحسب المستحقين، والموظف يراجع ثم ينفّذ: لا تتغير سنة أي طالب تلقائياً.

const IN_STUDY: StudentStatus[] = ['CONTINUING', 'PENDING_REGISTRATION', 'DEFERRED'];
const OPEN_ENROLLMENT = ['DRAFT', 'PENDING', 'APPROVED', 'CONFIRMED'] as const;

const select = {
  id: true, universityId: true, firstName: true, middleName: true, familyName: true, status: true, userId: true,
  studyPlanId: true, academicYearId: true, semesterId: true, collegeId: true, levelExceptionReason: true,
} satisfies Prisma.StudentSelect;
type Student = Prisma.StudentGetPayload<{ select: typeof select }> & { studyPlanId: string; academicYearId: string };
type PlanLevel = LevelFacts['plan']['levels'][number];
interface Entry { student: Student; fact: LevelFacts; current: PlanLevel; target: PlanLevel; state: LevelState; blocked: string | null }

@Injectable()
export class LevelPromotionService {
  constructor(private readonly prisma: PrismaService) {}

  private async entries(where: Prisma.StudentWhereInput = {}) {
    const students = await this.prisma.student.findMany({
      where: { ...where, status: { in: IN_STUDY }, studyPlanId: { not: null }, academicYearId: { not: null } },
      select, orderBy: { universityId: 'asc' },
    }) as Student[];
    const facts = await levelFacts(this.prisma, students);
    const found: Entry[] = [];
    for (const student of students) {
      const fact = facts.get(student.id);
      const current = fact?.plan.levels.find((level) => level.id === student.academicYearId);
      const target = fact?.plan.levels.find((level) => level.levelNumber === fact.earned.level);
      if (!fact || !current || !target) continue;
      const state = levelState(current.levelNumber, fact.earned);
      if (state !== 'OK') found.push({ student, fact, current, target, state, blocked: null });
    }
    const studying = await this.studyingNow(found.map((entry) => entry.student));
    for (const entry of found) entry.blocked = this.blockOf(entry, studying);
    return { found, facts };
  }

  // من له مقررات مسجلة في فصله الحالي لم تصدر علاماتها: تغيير سنته الآن يُخفي تسجيله الجاري.
  private async studyingNow(students: Student[]): Promise<Set<string>> {
    const semesterOf = new Map(students.map((student) => [student.id, student.semesterId]));
    const rows = await this.prisma.studentEnrollment.findMany({
      where: { studentId: { in: [...semesterOf.keys()] }, status: { in: [...OPEN_ENROLLMENT] }, items: { some: { status: 'ACTIVE', result: null } } },
      select: { studentId: true, semesterId: true },
    });
    const current = rows.filter((row) => semesterOf.get(row.studentId) === row.semesterId);
    const closed = new Map(await Promise.all([...new Set(current.map((row) => row.semesterId))].map(async (id) => [id, Boolean(await semesterLock(this.prisma, id))] as const)));
    return new Set(current.filter((row) => !closed.get(row.semesterId)).map((row) => row.studentId));
  }

  private blockOf({ student, target, state }: Entry, studying: Set<string>): string | null {
    if (studying.has(student.id)) return tr('students:levelHasOpenCourses');
    if (state === 'READY' && !canRegisterCourses(student.status)) return tr('students:levelOnlyContinuing', { status: trTerm(STUDENT_STATUS_LABEL[student.status as StudentStatus]) });
    if (!target.semesters.length) return tr('students:levelHasNoSemesters', { level: trTerm(target.nameAr) });
    return null;
  }

  async list() {
    const { found, facts } = await this.entries();
    const [colleges, programs] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.program.findMany({ select: { id: true, nameAr: true, department: { select: { nameAr: true } } } }),
    ]);
    const collegeName = new Map(colleges.map((item) => [item.id, item.nameAr]));
    const programName = new Map(programs.map((item) => [item.id, [item.department?.nameAr, item.nameAr].filter(Boolean).join(' — ')]));
    // الحدود السارية: البرامج المتطابقة في الحدود تُعرض مرة واحدة.
    const groups = new Map<string, { hours: LevelRule; programs: Set<string> }>();
    for (const { rule, plan } of facts.values()) {
      const last = plan.levels[plan.levels.length - 1].levelNumber;
      const hours = Object.fromEntries(Object.entries(rule).filter(([level]) => Number(level) <= last));
      const key = JSON.stringify(hours);
      if (!groups.has(key)) groups.set(key, { hours, programs: new Set() });
      groups.get(key)!.programs.add([collegeName.get(plan.collegeId ?? ''), programName.get(plan.programId)].filter(Boolean).join(' — '));
    }
    return {
      rules: [...groups.values()].map((group) => ({ hours: group.hours, programs: [...group.programs] })),
      rows: found.map(({ student, fact, current, target, state, blocked }) => ({
        id: student.id, universityId: student.universityId, name: [student.firstName, student.middleName, student.familyName].filter(Boolean).join(' '),
        status: student.status, collegeId: fact.plan.collegeId, college: collegeName.get(fact.plan.collegeId ?? '') ?? null, program: programName.get(fact.plan.programId) ?? null,
        state, hours: fact.hours, required: state === 'READY' ? fact.rule[target.levelNumber] : fact.rule[current.levelNumber] ?? fact.earned.next!.hours,
        currentLevel: current.nameAr, targetLevel: target.nameAr, exceptionReason: state === 'ABOVE' ? student.levelExceptionReason : null, blocked,
      })),
    };
  }

  // ترفيع المستحقين إلى السنة التي حققوا ساعاتها، في الفصل المختار منها (الأول افتراضياً).
  promote(studentIds: string[], semesterNumber: number, actorId: string) {
    return this.move('READY', studentIds, actorId, { semester: () => semesterNumber, action: 'STUDENTS_PROMOTED', title: 'students:levelPromotedTitle', body: 'students:levelPromotedBody' });
  }

  // إعادة من سنته أعلى من ساعات نجاحه إلى سنته المستحقة، في الفصل نفسه الذي هو فيه.
  correct(studentIds: string[], rawReason: string, actorId: string) {
    const reason = cleanReason(rawReason);
    if (!reason) throw new BadRequestException(tr('students:levelReasonRequired'));
    return this.move('ABOVE', studentIds, actorId, { semester: (entry) => entry.current.semesters.find((item) => item.id === entry.student.semesterId)?.semesterNumber ?? 1, action: 'STUDENTS_LEVEL_CORRECTED', title: 'students:levelCorrectedTitle', body: 'students:levelCorrectedBody', reason });
  }

  private async move(state: LevelState, studentIds: string[], actorId: string, how: { semester: (entry: Entry) => number; action: string; title: 'students:levelPromotedTitle' | 'students:levelCorrectedTitle'; body: 'students:levelPromotedBody' | 'students:levelCorrectedBody'; reason?: string }) {
    const ids = [...new Set(studentIds)];
    const { found } = await this.entries({ id: { in: ids } });
    const ready = found.filter((entry) => entry.state === state && !entry.blocked);
    const skipped = found.filter((entry) => entry.state === state && entry.blocked).map((entry) => ({ universityId: entry.student.universityId, reason: entry.blocked! }));
    const outdated = ids.length - ready.length - skipped.length;

    // مجموعة لكل (سنة حالية، فصل الوجهة): تُكتب دفعة واحدة، ومن تغيّرت سنته في هذه الأثناء لا يُمس.
    const groups = new Map<string, { from: PlanLevel; to: PlanLevel; semesterId: string; entries: Entry[] }>();
    for (const entry of ready) {
      const number = how.semester(entry);
      const semester = entry.target.semesters.find((item) => item.semesterNumber === number) ?? entry.target.semesters[0];
      const key = `${entry.current.id}|${semester.id}`;
      if (!groups.has(key)) groups.set(key, { from: entry.current, to: entry.target, semesterId: semester.id, entries: [] });
      groups.get(key)!.entries.push(entry);
    }
    const moved = await this.prisma.$transaction(async (tx) => {
      const done: Entry[] = [];
      for (const group of groups.values()) {
        const rows = await tx.student.updateManyAndReturn({
          where: { id: { in: group.entries.map((entry) => entry.student.id) }, academicYearId: group.from.id },
          data: { academicYearId: group.to.id, semesterId: group.semesterId, levelExceptionReason: null }, select: { id: true },
        });
        const changed = new Set(rows.map((row) => row.id));
        done.push(...group.entries.filter((entry) => changed.has(entry.student.id)));
      }
      if (!done.length) return done;
      await tx.studentDataChange.createMany({ data: done.map((entry) => ({ studentId: entry.student.id, field: 'academicYearId', oldValue: entry.current.id, newValue: entry.target.id, changedByUserId: actorId })) });
      await tx.auditLog.create({ data: {
        action: how.action, entity: 'Student', userId: actorId,
        details: JSON.stringify({ count: done.length, ...(how.reason ? { reason: how.reason } : {}), students: done.map((entry) => ({ universityId: entry.student.universityId, hours: entry.fact.hours, from: entry.current.nameAr, to: entry.target.nameAr })) }),
      } });
      return done;
    }, { timeout: 60_000 });

    const byLevel = new Map<string, Entry[]>();
    for (const entry of moved) byLevel.set(entry.target.nameAr, [...(byLevel.get(entry.target.nameAr) ?? []), entry]);
    for (const [level, entries] of byLevel) {
      const title: Message = trLater(how.title, { level: trTermLater(level) });
      await notifyAfter(this.prisma, entries.map((entry) => entry.student.userId), { kind: 'STUDENT_LEVEL_CHANGED', title, body: trLater(how.body), link: LINKS.studentAcademicStatus });
    }
    return { moved: moved.length, skipped, outdated: outdated + ready.length - moved.length };
  }
}
