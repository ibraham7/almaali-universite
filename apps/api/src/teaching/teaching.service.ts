import { tr } from '../i18n/index.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { TimetableService } from '../timetable/timetable.service.js';
import { SchedulingService } from '../scheduling/scheduling.service.js';
import { HHMM, localToday, overlaps, tally, type Mark } from './attendance-calc.js';

export interface LectureInput { date?: string; startTime?: string; endTime?: string; topic?: string | null; marks?: Array<{ itemId: string; status: string }> }
const STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const nameOf = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
const STUDENT = { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } as const;
const ACTIVE_ITEM = { status: 'ACTIVE' as const, enrollment: { status: { in: ['APPROVED' as const, 'CONFIRMED' as const] } } };
const SECTION = {
  id: true, sectionNumber: true, semesterId: true, teacherId: true, course: { select: { code: true, nameAr: true } }, teacher: { select: { name: true } }, schedules: { select: { day: true, startTime: true, endTime: true } }, gradeSheet: { select: { status: true } },
} as const;
const SEMESTER = { id: true, nameAr: true, academicYear: { select: { nameAr: true, studyPlan: { select: { program: { select: { id: true, nameAr: true } } } } } } } as const;

@Injectable()
export class TeachingService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly timetable: TimetableService, private readonly scheduling: SchedulingService) {}

  private teacherOf(userId: string) { return this.prisma.teacher.findUnique({ where: { userId }, select: { id: true, name: true } }); }

  private async ownTeacher(userId: string) {
    const t = await this.teacherOf(userId);
    if (!t) throw new ForbiddenException(tr('academic:yourAccountIsNotLinkedToYour'));
    return t;
  }

  // الشعبة لا ترتبط بالفصل بعلاقة في المخطط، فيُضاف الفصل وبرنامجه هنا.
  private async withSemester<T extends { semesterId: string }>(rows: T[]) {
    const sems = new Map((await this.prisma.semester.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.semesterId))] } }, select: SEMESTER })).map((s) => [s.id, s]));
    return rows.flatMap((r) => { const semester = sems.get(r.semesterId); return semester ? [{ ...r, semester }] : []; });
  }

  /* ---------- المدرّس ---------- */

  async mine(actor: Actor) {
    const teacher = await this.teacherOf(actor.id);
    const table = await this.timetable.mine(actor.id);
    const canRecord = await this.access.has(actor, ['teaching.attendance.update']);
    const canWatch = await this.access.has(actor, ['teaching.attendance.view', 'teaching.attendance.manage']);
    if (!teacher) return { canWatch, teacher: null, termLabel: table.termLabel, entries: [], sections: [], canRecord };
    const rows = await this.prisma.courseSection.findMany({ where: { teacherId: teacher.id }, select: SECTION, orderBy: [{ createdAt: 'desc' }, { course: { code: 'asc' } }, { sectionNumber: 'asc' }] });
    return { canWatch, teacher: { name: teacher.name }, termLabel: table.termLabel, entries: table.teacherEntries, sections: await this.shape(await this.withSemester(rows)), canRecord };
  }

  async availability(actor: Actor) {
    const teacher = await this.teacherOf(actor.id);
    if (!teacher) return { teacher: null, saved: null };
    const s = await this.scheduling.myAvailability(teacher.name);
    return { teacher: { name: teacher.name }, saved: s && { availableDays: s.availableDays, preferredDays: s.preferredDays, availableTimes: s.availableTimes, preferredTimes: s.preferredTimes, blockedTimes: s.blockedTimes, note: s.note, byTeacher: s.source === 'TEACHER', updatedAt: s.updatedAt } };
  }

  async saveAvailability(actor: Actor, body: Parameters<SchedulingService['saveAvailability']>[1]) {
    const t = await this.ownTeacher(actor.id);
    await this.scheduling.saveAvailability(actor.id, body, { teacherId: t.id, teacherName: t.name });
    return this.availability(actor);
  }

  /* ---------- الشعب ---------- */

  private async shape(rows: Array<{ id: string; sectionNumber: string; course: { code: string; nameAr: string }; teacher: { name: string } | null; schedules: Array<{ day: string; startTime: string; endTime: string }>; semester: { nameAr: string; academicYear: { nameAr: string; studyPlan: { program: { nameAr: string } } } } }>) {
    const ids = rows.map((r) => r.id);
    const [students, lectures] = await Promise.all([
      this.prisma.enrollmentItem.groupBy({ by: ['sectionId'], where: { sectionId: { in: ids }, ...ACTIVE_ITEM }, _count: { _all: true } }),
      this.prisma.lecture.groupBy({ by: ['sectionId'], where: { sectionId: { in: ids } }, _count: { _all: true }, _max: { date: true } }),
    ]);
    const sm = new Map(students.map((s) => [s.sectionId, s._count._all])); const lm = new Map(lectures.map((l) => [l.sectionId, l]));
    return rows.map((r) => ({
      id: r.id, course: r.course.nameAr, code: r.course.code, sectionNumber: r.sectionNumber, teacher: r.teacher?.name ?? null, program: r.semester.academicYear.studyPlan.program.nameAr, semester: `${r.semester.academicYear.nameAr} — ${r.semester.nameAr}`,
      schedules: r.schedules, students: sm.get(r.id) ?? 0, lectures: lm.get(r.id)?._count._all ?? 0, lastLecture: lm.get(r.id)?._max.date ? iso(lm.get(r.id)!._max.date!) : null,
    }));
  }

  // فصول ضمن نطاق المستخدم وفيها شعب.
  async semesters(actor: Actor) {
    const rows = await this.prisma.semester.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, academicYear: { select: { nameAr: true, studyPlan: { select: { program: { select: { id: true, nameAr: true } } } } } } }, orderBy: { createdAt: 'desc' } });
    const used = new Set((await this.prisma.courseSection.findMany({ distinct: ['semesterId'], select: { semesterId: true } })).map((s) => s.semesterId));
    const allowed = new Map<string, boolean>(); const out: Array<{ id: string; label: string }> = [];
    for (const s of rows) {
      if (!used.has(s.id)) continue;
      const p = s.academicYear.studyPlan.program;
      if (!allowed.has(p.id)) allowed.set(p.id, await this.access.hasWithin(actor, ['teaching.attendance.view', 'teaching.attendance.manage'], { scopeType: 'PROGRAM', scopeId: p.id }));
      if (allowed.get(p.id)) out.push({ id: s.id, label: `${p.nameAr} — ${s.academicYear.nameAr} — ${s.nameAr}` });
    }
    return out;
  }

  async sections(actor: Actor, semesterId?: string) {
    if (!semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    const sem = await this.prisma.semester.findUnique({ where: { id: semesterId }, select: { academicYear: { select: { studyPlan: { select: { programId: true } } } } } });
    if (!sem) throw new NotFoundException(tr('common:theSemesterDoesNotExist'));
    if (!(await this.access.hasWithin(actor, ['teaching.attendance.view', 'teaching.attendance.manage'], { scopeType: 'PROGRAM', scopeId: sem.academicYear.studyPlan.programId }))) throw new ForbiddenException(tr('academic:thisSemesterIsOutsideYourScope'));
    return this.shape(await this.withSemester(await this.prisma.courseSection.findMany({ where: { semesterId }, select: SECTION, orderBy: [{ course: { code: 'asc' } }, { sectionNumber: 'asc' }] })));
  }

  // المدرّس على شعبته، أو صاحب الصلاحية ضمن نطاقه.
  private async open(actor: Actor, sectionId: string, write = false) {
    const row = await this.prisma.courseSection.findUnique({ where: { id: sectionId }, select: SECTION });
    const sec = row ? (await this.withSemester([row]))[0] : null;
    if (!sec) throw new NotFoundException(tr('common:theSectionDoesNotExist'));
    const target = { scopeType: 'PROGRAM' as const, scopeId: sec.semester.academicYear.studyPlan.program.id };
    const teacher = await this.teacherOf(actor.id);
    const own = Boolean(teacher && sec.teacherId === teacher.id) && (await this.access.has(actor, ['teaching.attendance.update']));
    const manage = await this.access.hasWithin(actor, ['teaching.attendance.manage'], target);
    if (!own && !manage && (write || !(await this.access.hasWithin(actor, ['teaching.attendance.view'], target)))) throw new ForbiddenException(tr('academic:thisIsNotOneOfYourSections'));
    const locked = sec.gradeSheet?.status === 'PUBLISHED';
    if (write && locked) throw new BadRequestException(tr('academic:theResultsOfThisSectionHaveBeen'));
    return { sec, canWrite: (own || manage) && !locked, locked };
  }

  async section(actor: Actor, id: string) {
    const { sec, canWrite, locked } = await this.open(actor, id);
    const [items, lectures] = await Promise.all([
      this.prisma.enrollmentItem.findMany({ where: { sectionId: id, ...ACTIVE_ITEM }, select: { id: true, enrollment: { select: { student: { select: STUDENT } } }, lectureMarks: { select: { status: true } } } }),
      this.prisma.lecture.findMany({ where: { sectionId: id }, orderBy: [{ date: 'desc' }, { startTime: 'desc' }], include: { marks: { select: { status: true, item: { select: { status: true } } } } } }),
    ]);
    return {
      ...(await this.shape([sec]))[0], canWrite, locked, today: localToday(),
      roster: items.map((i) => ({ itemId: i.id, universityId: i.enrollment.student.universityId, name: nameOf(i.enrollment.student), ...tally(i.lectureMarks.map((m) => m.status as Mark)) })).sort((a, b) => a.name.localeCompare(b.name, 'ar')),
      history: lectures.map((l) => ({ id: l.id, date: iso(l.date), startTime: l.startTime, endTime: l.endTime, topic: l.topic, by: l.recordedByName, ...tally(l.marks.filter((m) => m.item.status === 'ACTIVE').map((m) => m.status as Mark)) })),
    };
  }

  async lecture(actor: Actor, id: string) {
    const l = await this.prisma.lecture.findUnique({ where: { id }, include: { marks: true } });
    if (!l) throw new NotFoundException(tr('academic:theLectureDoesNotExist'));
    await this.open(actor, l.sectionId);
    return { id: l.id, date: iso(l.date), startTime: l.startTime, endTime: l.endTime, topic: l.topic, marks: Object.fromEntries(l.marks.map((m) => [m.enrollmentItemId, m.status])) };
  }

  async save(actor: Actor, sectionId: string, lectureId: string | null, body: LectureInput) {
    await this.open(actor, sectionId, true);
    const date = body.date ?? ''; const startTime = body.startTime ?? ''; const endTime = body.endTime ?? '';
    if (!DAY.test(date) || Number.isNaN(Date.parse(date)) || iso(new Date(date)) !== date) throw new BadRequestException(tr('academic:theLectureDateIsNotValid'));
    if (date > localToday()) throw new BadRequestException(tr('academic:attendanceCannotBeRecordedForALecture'));
    if (!HHMM.test(startTime) || !HHMM.test(endTime) || startTime >= endTime) throw new BadRequestException(tr('academic:theLectureTimeIsNotValidStart'));
    const items = await this.prisma.enrollmentItem.findMany({ where: { sectionId, ...ACTIVE_ITEM }, select: { id: true } });
    if (!items.length) throw new BadRequestException(tr('common:thereAreNoStudentsRegisteredInThis'));
    const given = new Map((body.marks ?? []).map((m) => [m.itemId, m.status]));
    if (items.some((i) => !STATUSES.includes(given.get(i.id) ?? ''))) throw new BadRequestException(tr('academic:setTheStatusOfEveryStudentBefore'));
    const day = new Date(`${date}T00:00:00Z`);
    const same = await this.prisma.lecture.findMany({ where: { sectionId, date: day, ...(lectureId ? { id: { not: lectureId } } : {}) }, select: { startTime: true, endTime: true } });
    if (same.some((s) => overlaps(s, { startTime, endTime }))) throw new BadRequestException(tr('academic:aLectureHasAlreadyBeenRecordedFor'));
    const user = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, username: true } });
    const data = { date: day, startTime, endTime, topic: (body.topic ?? '').trim().slice(0, 200) || null, recordedById: actor.id, recordedByName: user?.displayName || user?.username || null };
    return this.prisma.$transaction(async (tx) => {
      if (lectureId && !(await tx.lecture.count({ where: { id: lectureId, sectionId } }))) throw new NotFoundException(tr('academic:theLectureDoesNotExist'));
      const l = lectureId ? await tx.lecture.update({ where: { id: lectureId }, data }) : await tx.lecture.create({ data: { ...data, sectionId } });
      await tx.lectureMark.deleteMany({ where: { lectureId: l.id, enrollmentItemId: { in: items.map((i) => i.id) } } });
      await tx.lectureMark.createMany({ data: items.map((i) => ({ lectureId: l.id, enrollmentItemId: i.id, status: given.get(i.id) as Mark })) });
      await tx.auditLog.create({ data: { action: lectureId ? 'LECTURE_ATTENDANCE_UPDATED' : 'LECTURE_ATTENDANCE_RECORDED', entity: 'Lecture', entityId: l.id, userId: actor.id, details: JSON.stringify({ sectionId, date, startTime, absent: items.filter((i) => given.get(i.id) === 'ABSENT').length, students: items.length }) } });
      return { id: l.id };
    });
  }

  async remove(actor: Actor, id: string) {
    const l = await this.prisma.lecture.findUnique({ where: { id } });
    if (!l) throw new NotFoundException(tr('academic:theLectureDoesNotExist'));
    await this.open(actor, l.sectionId, true);
    await this.prisma.$transaction([
      this.prisma.lecture.delete({ where: { id } }),
      this.prisma.auditLog.create({ data: { action: 'LECTURE_ATTENDANCE_DELETED', entity: 'Lecture', entityId: id, userId: actor.id, details: JSON.stringify({ sectionId: l.sectionId, date: iso(l.date), startTime: l.startTime }) } }),
    ]);
    return { ok: true };
  }

  /* ---------- الطالب ---------- */

  async myAttendance(userId: string) {
    const st = await this.prisma.student.findUnique({ where: { userId }, select: { id: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    const items = await this.prisma.enrollmentItem.findMany({
      where: { ...ACTIVE_ITEM, enrollment: { ...ACTIVE_ITEM.enrollment, studentId: st.id }, result: null },
      select: { id: true, section: { select: SECTION }, lectureMarks: { select: { status: true, lecture: { select: { date: true, startTime: true, endTime: true, topic: true } } } } },
    });
    const names = new Map((await this.withSemester(items.map((i) => ({ semesterId: i.section.semesterId })))).map((x) => [x.semesterId, x.semester.nameAr]));
    return items.map((i) => ({
      id: i.id, course: i.section.course.nameAr, code: i.section.course.code, sectionNumber: i.section.sectionNumber, teacher: i.section.teacher?.name ?? null, semester: names.get(i.section.semesterId) ?? '', ...tally(i.lectureMarks.map((m) => m.status as Mark)),
      lectures: i.lectureMarks.map((m) => ({ date: iso(m.lecture.date), startTime: m.lecture.startTime, endTime: m.lecture.endTime, topic: m.lecture.topic, status: m.status })).sort((a, b) => b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime)),
    }));
  }
}
