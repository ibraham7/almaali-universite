import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { ExamAttendanceStatus, ExamIncidentType, InvigilatorRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { EligibilityService } from './eligibility.service.js';
import { overlaps, suggestedInvigilators } from './schedule-calc.js';

const INCIDENTS: ExamIncidentType[] = ['CHEATING', 'ILLNESS', 'DISRUPTION', 'ID_ISSUE', 'OTHER'];
const todayUtc = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

const nm = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) =>
  s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

@Injectable()
export class ExamDayService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly elig: EligibilityService) {}

  private async audit(userId: string, action: string, entityId: string, details: unknown) {
    await this.prisma.auditLog.create({ data: { action, entity: 'ExamSession', entityId, userId, details: JSON.stringify(details) } });
  }

  private async session(id: string) {
    const s = await this.prisma.examSession.findUnique({ where: { id } });
    if (!s) throw new NotFoundException(tr('exams:theExamDateDoesNotExist'));
    return s;
  }

  private async manage(actor: Actor, semesterId: string) {
    const sc = await this.elig.scopeOfSemester(semesterId);
    const has = await this.access.scopeChecker(actor, { scopeType: 'PROGRAM', scopeId: sc.programId });
    return has('results.invigilation.manage');
  }

  // قاعات يراقبها المنفّذ (عبر ربط الأستاذ بحسابه) في موعد.
  private async myRooms(actor: Actor, sessionId: string) {
    const rows = await this.prisma.examInvigilator.findMany({ where: { sessionId, teacher: { userId: actor.id } }, select: { classroomId: true } });
    return rows.map((r) => r.classroomId);
  }

  /* ---------- المراقبون ---------- */

  async invigilation(actor: Actor, sessionId: string) {
    const s = await this.session(sessionId);
    const canManage = await this.manage(actor, s.semesterId);
    const mine = await this.myRooms(actor, sessionId);
    if (!canManage && !mine.length) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThe3'));
    const [rooms, assigned, seats, teachers, att] = await Promise.all([
      this.prisma.examSessionRoom.findMany({ where: { sessionId }, include: { classroom: true } }),
      this.prisma.examInvigilator.findMany({ where: { sessionId }, include: { teacher: { select: { id: true, name: true } } } }),
      this.prisma.examSeat.groupBy({ by: ['classroomId'], _count: { _all: true }, where: { sessionId } }),
      canManage ? this.prisma.teacher.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }) : Promise.resolve([]),
      this.prisma.examAttendance.count({ where: { sessionId } }),
    ]);
    const seated = new Map(seats.map((x) => [x.classroomId, x._count._all]));
    const course = await this.prisma.course.findUnique({ where: { id: s.courseId }, select: { nameAr: true } });
    return {
      session: { id: s.id, title: s.title, course: course?.nameAr ?? '—', date: iso(s.date), startTime: s.startTime, endTime: s.endTime, status: s.status },
      canManage, recorded: att,
      rooms: rooms.filter((r) => canManage || mine.includes(r.classroomId)).map((r) => ({
        classroomId: r.classroomId, name: r.classroom.name, seated: seated.get(r.classroomId) ?? 0, suggested: suggestedInvigilators(seated.get(r.classroomId) ?? 0),
        isMine: mine.includes(r.classroomId),
        invigilators: assigned.filter((a) => a.classroomId === r.classroomId).map((a) => ({ id: a.id, teacherId: a.teacherId, name: a.teacher.name, role: a.role })),
      })),
      teachers,
    };
  }

  async assign(actor: Actor, sessionId: string, body: { classroomId?: string; teacherId?: string; role?: string }) {
    const s = await this.session(sessionId);
    if (!(await this.manage(actor, s.semesterId))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToAssign'));
    if (s.status === 'CANCELLED') throw new ConflictException(tr('exams:theExamDateIsCancelled'));
    const role: InvigilatorRole = body.role === 'HEAD' ? 'HEAD' : 'INVIGILATOR';
    const room = await this.prisma.examSessionRoom.findFirst({ where: { sessionId, classroomId: body.classroomId ?? '' } });
    if (!room) throw new BadRequestException(tr('exams:theRoomIsNotPartOfThis'));
    const teacher = await this.prisma.teacher.findUnique({ where: { id: body.teacherId ?? '' } });
    if (!teacher) throw new NotFoundException(tr('exams:theInstructorDoesNotExist'));
    // لا يُعيَّن مراقب في موعدين متقاطعين.
    const others = await this.prisma.examInvigilator.findMany({ where: { teacherId: teacher.id, NOT: { sessionId }, session: { date: s.date, status: { not: 'CANCELLED' } } }, include: { session: true } });
    if (others.some((o) => overlaps(s.startTime, s.endTime, o.session.startTime, o.session.endTime))) throw new ConflictException(tr('exams:nameIsAssignedToAnotherExamAt', { name: teacher.name }));
    if (role === 'HEAD' && (await this.prisma.examInvigilator.findFirst({ where: { sessionId, classroomId: room.classroomId, role: 'HEAD' } }))) throw new ConflictException(tr('exams:theRoomAlreadyHasAHeadInvigilator'));
    try {
      const row = await this.prisma.examInvigilator.create({ data: { sessionId, classroomId: room.classroomId, teacherId: teacher.id, role, assignedById: actor.id } });
      await this.audit(actor.id, 'EXAM_INVIGILATOR_ASSIGNED', sessionId, { teacher: teacher.name, classroomId: room.classroomId, role });
      return { id: row.id };
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException(tr('exams:thisInstructorIsAlreadyAssignedToThis'));
      throw e;
    }
  }

  async unassign(actor: Actor, sessionId: string, assignmentId: string) {
    const s = await this.session(sessionId);
    if (!(await this.manage(actor, s.semesterId))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToAssign'));
    const a = await this.prisma.examInvigilator.findFirst({ where: { id: assignmentId, sessionId }, include: { teacher: { select: { name: true } } } });
    if (!a) throw new NotFoundException(tr('exams:theAssignmentDoesNotExist'));
    await this.prisma.examInvigilator.delete({ where: { id: a.id } });
    await this.audit(actor.id, 'EXAM_INVIGILATOR_REMOVED', sessionId, { teacher: a.teacher.name, classroomId: a.classroomId });
    return { ok: true };
  }

  // مواعيد مراقبتي القادمة.
  async mine(actor: Actor) {
    const rows = await this.prisma.examInvigilator.findMany({ where: { teacher: { userId: actor.id }, session: { status: { not: 'CANCELLED' }, date: { gte: todayUtc() } } }, include: { session: true, classroom: { select: { name: true } } }, orderBy: { session: { date: 'asc' } } });
    const courses = await this.prisma.course.findMany({ where: { id: { in: rows.map((r) => r.session.courseId) } }, select: { id: true, nameAr: true } });
    const cm = new Map(courses.map((c) => [c.id, c.nameAr]));
    return rows.map((r) => ({ sessionId: r.sessionId, classroomId: r.classroomId, room: r.classroom.name, role: r.role, title: r.session.title, course: cm.get(r.session.courseId) ?? '—', date: iso(r.session.date), startTime: r.session.startTime, endTime: r.session.endTime, status: r.session.status }));
  }

  /* ---------- يوم الامتحان ---------- */

  private async recordAccess(actor: Actor, sessionId: string, classroomId: string) {
    const s = await this.session(sessionId);
    const canManage = await this.manage(actor, s.semesterId);
    const mine = (await this.myRooms(actor, sessionId)).includes(classroomId);
    if (!canManage && !mine) throw new ForbiddenException(tr('exams:youAreNotAnInvigilatorForThis'));
    return { s, canManage };
  }

  async room(actor: Actor, sessionId: string, classroomId: string) {
    const { s, canManage } = await this.recordAccess(actor, sessionId, classroomId);
    const seats = await this.prisma.examSeat.findMany({ where: { sessionId, classroomId }, orderBy: { seatNumber: 'asc' } });
    const ids = seats.map((x) => x.enrollmentItemId);
    const [items, att, incidents, room] = await Promise.all([
      this.prisma.enrollmentItem.findMany({ where: { id: { in: ids } }, select: { id: true, enrollment: { select: { student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } } } } } }),
      this.prisma.examAttendance.findMany({ where: { sessionId, enrollmentItemId: { in: ids } } }),
      this.prisma.examIncident.findMany({ where: { sessionId, classroomId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.classroom.findUnique({ where: { id: classroomId }, select: { name: true } }),
    ]);
    const im = new Map(items.map((i) => [i.id, i.enrollment.student]));
    const am = new Map(att.map((a) => [a.enrollmentItemId, a]));
    const open = s.status === 'PUBLISHED' && s.date.getTime() <= todayUtc().getTime();
    return {
      session: { id: s.id, title: s.title, date: iso(s.date), startTime: s.startTime, endTime: s.endTime, status: s.status }, room: room?.name ?? '', canRecord: open, canManage,
      students: seats.map((x) => { const st = im.get(x.enrollmentItemId); return { enrollmentItemId: x.enrollmentItemId, seat: x.seatNumber, universityId: st?.universityId ?? '', name: st ? nm(st) : '', status: am.get(x.enrollmentItemId)?.status ?? null }; }),
      incidents: incidents.map((i) => ({ id: i.id, type: i.type, description: i.description, enrollmentItemId: i.enrollmentItemId, at: i.createdAt })),
    };
  }

  async recordAttendance(actor: Actor, sessionId: string, body: { classroomId?: string; entries?: Array<{ enrollmentItemId?: string; status?: string }> }) {
    const classroomId = body.classroomId ?? '';
    const { s } = await this.recordAccess(actor, sessionId, classroomId);
    if (s.status !== 'PUBLISHED') throw new ConflictException(tr('exams:theExamDateIsNotPublished'));
    if (s.date.getTime() > todayUtc().getTime()) throw new ConflictException(tr('exams:theExamDayHasNotComeYet'));
    const list = body.entries ?? [];
    if (!list.length || list.length > 500) throw new BadRequestException(tr('exams:sendBetween1And500Students'));
    const seats = await this.prisma.examSeat.findMany({ where: { sessionId, classroomId }, select: { enrollmentItemId: true } });
    const allowed = new Set(seats.map((x) => x.enrollmentItemId));
    for (const e of list) {
      if (!e.enrollmentItemId || !allowed.has(e.enrollmentItemId)) throw new BadRequestException(tr('exams:aStudentIsNotInThisRoom'));
      if (e.status !== 'PRESENT' && e.status !== 'ABSENT') throw new BadRequestException(tr('exams:theAttendanceStatusIsNotValid'));
    }
    await this.prisma.$transaction(list.map((e) => this.prisma.examAttendance.upsert({
      where: { sessionId_enrollmentItemId: { sessionId, enrollmentItemId: e.enrollmentItemId as string } },
      create: { sessionId, enrollmentItemId: e.enrollmentItemId as string, status: e.status as ExamAttendanceStatus, recordedById: actor.id },
      update: { status: e.status as ExamAttendanceStatus, recordedById: actor.id },
    })));
    await this.audit(actor.id, 'EXAM_ATTENDANCE_RECORDED', sessionId, { classroomId, count: list.length, absent: list.filter((e) => e.status === 'ABSENT').length });
    return { saved: list.length };
  }

  async reportIncident(actor: Actor, sessionId: string, body: { classroomId?: string; type?: string; description?: string; enrollmentItemId?: string }) {
    const classroomId = body.classroomId ?? '';
    const { s } = await this.recordAccess(actor, sessionId, classroomId);
    if (s.status !== 'PUBLISHED') throw new ConflictException(tr('exams:theExamDateIsNotPublished'));
    if (!INCIDENTS.includes(body.type as ExamIncidentType)) throw new BadRequestException(tr('exams:theIncidentTypeIsNotValid'));
    const description = (body.description ?? '').trim();
    if (description.length < 5 || description.length > 1000) throw new BadRequestException(tr('exams:describeTheIncident5To1000Characters'));
    if (body.enrollmentItemId && !(await this.prisma.examSeat.findFirst({ where: { sessionId, classroomId, enrollmentItemId: body.enrollmentItemId } }))) throw new BadRequestException(tr('exams:theStudentIsNotInThisRoom'));
    const row = await this.prisma.examIncident.create({ data: { sessionId, classroomId, enrollmentItemId: body.enrollmentItemId ?? null, type: body.type as ExamIncidentType, description, reportedById: actor.id } });
    await this.audit(actor.id, 'EXAM_INCIDENT_REPORTED', sessionId, { incidentId: row.id, type: body.type, classroomId });
    return { id: row.id };
  }

  // ملخص اليوم لكل القاعات (لمن يملك التعيين).
  async summary(actor: Actor, sessionId: string) {
    const s = await this.session(sessionId);
    if (!(await this.manage(actor, s.semesterId))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionToView'));
    const [seats, att, inc] = await Promise.all([
      this.prisma.examSeat.count({ where: { sessionId } }),
      this.prisma.examAttendance.groupBy({ by: ['status'], _count: { _all: true }, where: { sessionId } }),
      this.prisma.examIncident.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
    ]);
    return { seated: seats, present: att.find((a) => a.status === 'PRESENT')?._count._all ?? 0, absent: att.find((a) => a.status === 'ABSENT')?._count._all ?? 0, incidents: inc.map((i) => ({ id: i.id, type: i.type, classroomId: i.classroomId, description: i.description, at: i.createdAt })) };
  }
}
