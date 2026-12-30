import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { EligibilityService } from './eligibility.service.js';
import { allocateSeats, overlaps, validateSlot } from './schedule-calc.js';

const ACTIVE_ENROLLMENT = ['APPROVED', 'CONFIRMED'] as const;
const day = (v: string | Date) => new Date(`${typeof v === 'string' ? v : v.toISOString().slice(0, 10)}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

interface SaveBody { courseId?: string; semesterId?: string; title?: string; date?: string; startTime?: string; endTime?: string; roomIds?: string[]; note?: string; allowStudentConflicts?: boolean }

@Injectable()
export class ScheduleService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly elig: EligibilityService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'ExamSession', entityId, userId, details: JSON.stringify(details) } });
  }

  private async checker(actor: Actor, semesterId: string) {
    const sc = await this.elig.scopeOfSemester(semesterId);
    return this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
  }

  /* ---------- القاعات (على مستوى الجامعة) ---------- */

  rooms() { return this.prisma.classroom.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, capacity: true } }); }

  async saveRoom(id: string | null, body: { name?: string; capacity?: number | null }, userId: string) {
    const name = (body.name ?? '').trim();
    if (name.length < 1 || name.length > 60) throw new BadRequestException(tr('common:theRoomNameIsRequiredUpTo'));
    const cap = body.capacity;
    if (cap != null && (!Number.isInteger(cap) || cap < 1 || cap > 2000)) throw new BadRequestException(tr('common:theCapacityMustBeAWholeNumber'));
    const row = id
      ? await this.prisma.classroom.update({ where: { id }, data: { name, capacity: cap ?? null } }).catch(() => { throw new NotFoundException(tr('common:theRoomDoesNotExist')); })
      : await this.prisma.classroom.create({ data: { name, capacity: cap ?? null } });
    await this.audit(userId, id ? 'EXAM_ROOM_UPDATED' : 'EXAM_ROOM_CREATED', row.id, { name, capacity: cap ?? null });
    return row;
  }

  /* ---------- الجدول ---------- */

  private async studentsOf(courseId: string, semesterId: string) {
    const items = await this.prisma.enrollmentItem.findMany({
      where: { courseId, status: 'ACTIVE', section: { semesterId }, enrollment: { status: { in: [...ACTIVE_ENROLLMENT] } } },
      select: { id: true, enrollment: { select: { studentId: true, student: { select: { universityId: true } } } } },
    });
    return items;
  }

  async list(actor: Actor, semesterId: string | undefined) {
    if (!semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    const has = await this.checker(actor, semesterId);
    const [view, update, manage, invigilation] = await Promise.all(['results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage'].map(has));
    // مسؤول المراقبين يحتاج قائمة المواعيد ليعيّن عليها (عرض فقط).
    if (!view && !update && !manage && !invigilation) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThis4'));
    const [sessions, sections] = await Promise.all([
      this.prisma.examSession.findMany({ where: { semesterId, status: { not: 'CANCELLED' } }, include: { rooms: { include: { classroom: true } }, _count: { select: { seats: true } } }, orderBy: [{ date: 'asc' }, { startTime: 'asc' }] }),
      this.prisma.courseSection.findMany({ where: { semesterId }, select: { course: { select: { id: true, code: true, nameAr: true } }, teacher: { select: { name: true } } } }),
    ]);
    const courses = new Map(sections.map((s) => [s.course.id, s.course]));
    const teachersOf = (courseId: string) => [...new Set(sections.flatMap((s) => (s.course.id === courseId && s.teacher ? [s.teacher.name] : [])))];
    const counts = await this.prisma.enrollmentItem.groupBy({ by: ['courseId'], _count: { _all: true }, where: { status: 'ACTIVE', section: { semesterId }, enrollment: { status: { in: [...ACTIVE_ENROLLMENT] } } } });
    const cmap = new Map(counts.map((c) => [c.courseId, c._count._all]));
    const scheduled = new Set(sessions.map((s) => s.courseId));
    return {
      caps: { canUpdate: update, canManage: manage },
      sessions: sessions.map((s) => ({
        id: s.id, courseId: s.courseId, courseCode: courses.get(s.courseId)?.code ?? '', courseName: courses.get(s.courseId)?.nameAr ?? '—', teachers: teachersOf(s.courseId), title: s.title, date: iso(s.date), startTime: s.startTime, endTime: s.endTime,
        status: s.status, note: s.note, students: cmap.get(s.courseId) ?? 0, seated: s._count.seats, rooms: s.rooms.map((r) => ({ id: r.classroomId, name: r.classroom.name, capacity: r.classroom.capacity })),
      })),
      unscheduled: [...courses.values()].filter((c) => !scheduled.has(c.id)).map((c) => ({ courseId: c.id, code: c.code, name: c.nameAr, teachers: teachersOf(c.id), students: cmap.get(c.id) ?? 0 })),
    };
  }

  private async validate(body: SaveBody, existingId: string | null) {
    const title = (body.title ?? '').trim();
    if (title.length < 2 || title.length > 40) throw new BadRequestException(tr('exams:theExamTitleIsRequiredSuchAs'));
    const slot = validateSlot(body.startTime, body.endTime);
    if (slot) throw new BadRequestException(slot);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date ?? '') || Number.isNaN(day(body.date as string).getTime())) throw new BadRequestException(tr('exams:theDateIsNotValidYyyyMm'));
    const roomIds = [...new Set(body.roomIds ?? [])];
    if (!roomIds.length) throw new BadRequestException(tr('exams:chooseAtLeastOneRoom'));
    const rooms = await this.prisma.classroom.findMany({ where: { id: { in: roomIds } } });
    if (rooms.length !== roomIds.length) throw new BadRequestException(tr('exams:aRoomDoesNotExist'));
    const noCap = rooms.find((r) => !r.capacity);
    if (noCap) throw new BadRequestException(tr('exams:setTheCapacityOfRoomNameFirst', { name: noCap.name }));
    const date = day(body.date as string);
    // تضارب القاعات: لا يجوز استعمال قاعة في موعد متقاطع.
    const others = await this.prisma.examSession.findMany({ where: { date, status: { not: 'CANCELLED' }, ...(existingId ? { NOT: { id: existingId } } : {}) }, include: { rooms: true } });
    for (const o of others) {
      if (!overlaps(body.startTime as string, body.endTime as string, o.startTime, o.endTime)) continue;
      const clash = o.rooms.find((r) => roomIds.includes(r.classroomId));
      if (clash) throw new ConflictException(tr('exams:roomNameIsBookedForAnotherExam', { name: rooms.find((r) => r.id === clash.classroomId)?.name }));
    }
    return { title, date, rooms, others };
  }

  // الطلاب الذين لديهم امتحان آخر متقاطع في الفصل نفسه.
  private async studentConflicts(courseId: string, semesterId: string, date: Date, start: string, end: string, others: Array<{ id: string; courseId: string; semesterId: string; startTime: string; endTime: string }>) {
    const clashing = others.filter((o) => o.semesterId === semesterId && o.courseId !== courseId && overlaps(start, end, o.startTime, o.endTime));
    if (!clashing.length) return 0;
    const mine = new Set((await this.studentsOf(courseId, semesterId)).map((i) => i.enrollment.studentId));
    const theirs = new Set<string>();
    for (const o of clashing) for (const i of await this.studentsOf(o.courseId, semesterId)) theirs.add(i.enrollment.studentId);
    return [...mine].filter((x) => theirs.has(x)).length;
  }

  async save(actor: Actor, id: string | null, body: SaveBody) {
    let courseId = body.courseId; let semesterId = body.semesterId;
    if (id) {
      const cur = await this.prisma.examSession.findUnique({ where: { id } });
      if (!cur) throw new NotFoundException(tr('exams:theExamDateDoesNotExist'));
      if (cur.status !== 'DRAFT') throw new ConflictException(tr('exams:theExamDateIsPublishedOrCancelled'));
      courseId = cur.courseId; semesterId = cur.semesterId;
    }
    if (!courseId || !semesterId) throw new BadRequestException(tr('exams:chooseTheCourseAndTheSemester'));
    const has = await this.checker(actor, semesterId);
    if (!(await has('results.exam_schedule.update'))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToPrepare'));
    const course = await this.prisma.courseSection.findFirst({ where: { courseId, semesterId }, select: { id: true } });
    if (!course) throw new BadRequestException(tr('exams:thisCourseHasNoSectionsInThe'));
    const v = await this.validate(body, id);
    const conflicts = await this.studentConflicts(courseId, semesterId, v.date, body.startTime as string, body.endTime as string, v.others);
    if (conflicts && body.allowStudentConflicts !== true) throw new ConflictException(tr('exams:studentsWhoHaveAnotherExamAtThe', { conflicts }));
    const data = { title: v.title, date: v.date, startTime: body.startTime as string, endTime: body.endTime as string, note: body.note?.trim().slice(0, 300) || null };
    const roomData = v.rooms.map((r) => ({ classroomId: r.id }));
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        if (id) { await tx.examSeat.deleteMany({ where: { sessionId: id } }); await tx.examSessionRoom.deleteMany({ where: { sessionId: id } }); }
        return id
          ? tx.examSession.update({ where: { id }, data: { ...data, rooms: { create: roomData } } })
          : tx.examSession.create({ data: { ...data, courseId: courseId as string, semesterId: semesterId as string, createdById: actor.id, rooms: { create: roomData } } });
      });
      await this.audit(actor.id, id ? 'EXAM_SESSION_UPDATED' : 'EXAM_SESSION_CREATED', row.id, { ...data, date: iso(v.date), rooms: v.rooms.map((r) => r.name), studentConflicts: conflicts });
      return { id: row.id, studentConflicts: conflicts };
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException(tr('exams:thereIsAnExamDateWithThe'));
      throw e;
    }
  }

  private async load(actor: Actor, id: string, key: string) {
    const s = await this.prisma.examSession.findUnique({ where: { id }, include: { rooms: { include: { classroom: true } } } });
    if (!s) throw new NotFoundException(tr('exams:theExamDateDoesNotExist'));
    const has = await this.checker(actor, s.semesterId);
    if (!(await has(key))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThis5'));
    return s;
  }

  // توزيع الطلاب المؤهلين على مقاعد القاعات المختارة (يُستبدل أي توزيع سابق).
  async allocate(actor: Actor, id: string) {
    const s = await this.load(actor, id, 'results.exam_schedule.update');
    if (s.status !== 'DRAFT') throw new ConflictException(tr('exams:withdrawPublicationBeforeReassigningSeats'));
    const items = (await this.studentsOf(s.courseId, s.semesterId)).sort((a, b) => a.enrollment.student.universityId.localeCompare(b.enrollment.student.universityId));
    const ev = await this.elig.evaluateItems(items.map((i) => i.id), s.semesterId);
    const eligible = items.filter((i) => ev.map.get(i.id)?.allowed !== false);
    const plan = allocateSeats(eligible.map((i) => i.id), s.rooms.map((r) => ({ id: r.classroomId, capacity: r.classroom.capacity ?? 0 })));
    if (plan.shortage > 0) throw new ConflictException(tr('exams:seatsMissingInTheRoomsShortageAdd', { shortage: plan.shortage }));
    await this.prisma.$transaction([
      this.prisma.examSeat.deleteMany({ where: { sessionId: id } }),
      this.prisma.examSeat.createMany({ data: plan.seats.map((x) => ({ sessionId: id, enrollmentItemId: x.key, classroomId: x.roomId, seatNumber: x.seat })) }),
    ]);
    await this.audit(actor.id, 'EXAM_SEATS_ALLOCATED', id, { seated: plan.seats.length, excluded: items.length - eligible.length });
    return { seated: plan.seats.length, excluded: items.length - eligible.length };
  }

  async seating(actor: Actor, id: string) {
    const s = await this.load(actor, id, 'results.exam_schedule.view');
    const seats = await this.prisma.examSeat.findMany({ where: { sessionId: id }, include: { classroom: { select: { name: true } } }, orderBy: [{ classroomId: 'asc' }, { seatNumber: 'asc' }] });
    const items = await this.prisma.enrollmentItem.findMany({ where: { id: { in: seats.map((x) => x.enrollmentItemId) } }, select: { id: true, enrollment: { select: { student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } } } } } });
    const imap = new Map(items.map((i) => [i.id, i.enrollment.student]));
    const nm = (st: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => st.fullName?.trim() || [st.firstName, st.middleName, st.familyName].filter(Boolean).join(' ');
    return { title: s.title, rows: seats.map((x) => { const st = imap.get(x.enrollmentItemId); return { room: x.classroom.name, seat: x.seatNumber, universityId: st?.universityId ?? '', name: st ? nm(st) : '' }; }).sort((a, b) => a.room.localeCompare(b.room) || a.seat - b.seat) };
  }

  async publish(actor: Actor, id: string) {
    const s = await this.load(actor, id, 'results.exam_schedule.manage');
    if (s.status !== 'DRAFT') throw new ConflictException(tr('exams:theExamDateIsNotADraft'));
    const seated = await this.prisma.examSeat.count({ where: { sessionId: id } });
    if (!seated) throw new BadRequestException(tr('exams:assignTheStudentsToSeatsBeforePublishing'));
    const r = await this.prisma.examSession.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    if (r.count !== 1) throw new ConflictException(tr('common:theStatusHasChangedRefreshThePage'));
    await this.audit(actor.id, 'EXAM_SESSION_PUBLISHED', id, { seated });
    return { status: 'PUBLISHED' };
  }

  async unpublish(actor: Actor, id: string) {
    const s = await this.load(actor, id, 'results.exam_schedule.manage');
    if (s.status !== 'PUBLISHED') throw new ConflictException(tr('exams:theExamDateIsNotPublished'));
    await this.prisma.examSession.update({ where: { id }, data: { status: 'DRAFT', publishedAt: null } });
    await this.audit(actor.id, 'EXAM_SESSION_UNPUBLISHED', id, {});
    return { status: 'DRAFT' };
  }

  async cancel(actor: Actor, id: string) {
    const s = await this.load(actor, id, 'results.exam_schedule.manage');
    if (s.status === 'CANCELLED') throw new ConflictException(tr('exams:theExamDateIsAlreadyCancelled'));
    await this.prisma.$transaction([this.prisma.examSeat.deleteMany({ where: { sessionId: id } }), this.prisma.examSession.update({ where: { id }, data: { status: 'CANCELLED' } })]);
    await this.audit(actor.id, 'EXAM_SESSION_CANCELLED', id, {});
    return { status: 'CANCELLED' };
  }
}
