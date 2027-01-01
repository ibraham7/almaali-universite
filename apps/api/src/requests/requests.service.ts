import { tr, trLater, trTermLater, type Text } from '../i18n/index.js';
import { assertSemesterWritable } from '../academic-calendar/term-lock.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { hiddenMarkSemesters } from '../finance/finance-gate.js';
import { notifyUsers } from '../notifications/notify.js';
import { DEPT_LABEL, DEPT_PERMISSION, TYPES, TYPE_KEYS, VIEW_ALL_PERMISSION, type Dept, type ReqType } from './requests-defs.js';

interface CreateBody { type?: ReqType; courseIds?: string[]; kind?: string; note?: string }
export interface ReqData { courseIds?: string[]; courses?: Array<{ id: string; code: string; name: string }>; kind?: string; kindLabel?: string }

const fullName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');

@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  private async studentOf(userId: string) {
    const st = await this.prisma.student.findFirst({ where: { userId }, select: { id: true } });
    if (!st) throw new ForbiddenException(tr('common:noStudentFileIsLinkedToYour'));
    return st;
  }

  types() { return TYPE_KEYS.map((k) => ({ type: k, label: TYPES[k].label, help: TYPES[k].help, kinds: TYPES[k].kinds ?? null, needsCourses: !!TYPES[k].courses, steps: TYPES[k].steps.map((d) => ({ dept: d, label: DEPT_LABEL[d] })) })); }

  // المقررات التي يحق للطالب اختيارها لكل نوع (راسبة / مأخوذة / مسجّلة حالياً).
  async options(userId: string) {
    const st = await this.studentOf(userId);
    const hidden = await hiddenMarkSemesters(this.prisma, st.id);
    const results = (await this.prisma.courseResult.findMany({ where: { studentId: st.id }, include: { course: { select: { id: true, code: true, nameAr: true } }, semester: { select: { nameAr: true } } }, orderBy: { createdAt: 'desc' } })).filter((r) => !hidden.has(r.semesterId));
    const row = (r: (typeof results)[number]) => ({ id: r.courseId, code: r.course.code, name: r.course.nameAr, semester: r.semester.nameAr, score: Number(r.score), passed: r.passed });
    const latest = new Map<string, (typeof results)[number]>();
    for (const r of results) if (!latest.has(r.courseId)) latest.set(r.courseId, r);
    const items = await this.prisma.enrollmentItem.findMany({ where: { status: 'ACTIVE', enrollment: { studentId: st.id, status: { in: ['APPROVED', 'CONFIRMED'] } } }, include: { course: { select: { id: true, code: true, nameAr: true } }, enrollment: { select: { semesterId: true } }, result: { select: { id: true } } } });
    const sems = new Map((await this.prisma.semester.findMany({ where: { id: { in: [...new Set(items.map((i) => i.enrollment.semesterId))] } }, select: { id: true, nameAr: true } })).map((s) => [s.id, s.nameAr]));
    return {
      failed: [...latest.values()].filter((r) => !r.passed).map(row),
      taken: [...latest.values()].map(row),
      active: items.filter((i) => !i.result).map((i) => ({ id: i.courseId, code: i.course.code, name: i.course.nameAr, semester: sems.get(i.enrollment.semesterId) ?? '—', score: null, passed: null })),
    };
  }

  private async nextNumber() {
    const year = new Date().getFullYear();
    const n = (await this.prisma.studentForm.count({ where: { number: { startsWith: `R${year}-` } } })) + 1;
    return `R${year}-${String(n).padStart(5, '0')}`;
  }

  async create(userId: string, body: CreateBody) {
    const st = await this.studentOf(userId);
    const def = body.type ? TYPES[body.type] : undefined;
    if (!body.type || !def) throw new BadRequestException(tr('common:theRequestTypeIsNotValid'));
    const data: ReqData = {};
    if (def.kinds) {
      const k = def.kinds.find((x) => x.value === body.kind);
      if (!k) throw new BadRequestException(tr('students:chooseTheExamSessionType'));
      data.kind = k.value; data.kindLabel = k.label;
    }
    if (def.courses) {
      const ids = [...new Set(body.courseIds ?? [])];
      if (!ids.length) throw new BadRequestException(tr('students:chooseAtLeastOneCourse'));
      const allowed = (await this.options(userId))[def.courses];
      const picked = ids.map((id) => allowed.find((c) => c.id === id));
      if (picked.some((c) => !c)) throw new BadRequestException(tr('students:oneOfTheSelectedCoursesIsNot'));
      data.courseIds = ids; data.courses = picked.map((c) => ({ id: c!.id, code: c!.code, name: c!.name }));
    }
    const open = await this.prisma.studentForm.findMany({ where: { studentId: st.id, type: body.type, status: 'SUBMITTED' } });
    const overlap = open.some((o) => { const d = o.data as ReqData; return !def.courses || (d.courseIds ?? []).some((c) => data.courseIds?.includes(c)); });
    if (overlap) throw new ConflictException(tr('students:youAlreadyHaveASimilarRequestUnder'));
    const number = await this.nextNumber();
    const row = await this.prisma.studentForm.create({ data: { number, type: body.type, studentId: st.id, data: data as never, note: body.note?.trim().slice(0, 500) || null, steps: { create: def.steps.map((dept) => ({ dept })) } }, include: { steps: true } });
    // إشعار موظفي الجهات المعنية.
    await this.notifyApprovers(def.steps, trLater('students:newRequestLabel', { label: trTermLater(def.label) }), trLater('common:requestNumberNumber', { number }));
    return row;
  }

  private async notifyApprovers(depts: Dept[], title: Text, body: Text) {
    const keys = depts.map((d) => DEPT_PERMISSION[d]);
    const grants = await this.prisma.jobRolePermission.findMany({ where: { permission: { key: { in: keys } } }, select: { jobRole: { select: { assignments: { select: { userId: true } } } } } }).catch(() => []);
    const ids = grants.flatMap((g) => g.jobRole.assignments.map((a) => a.userId));
    if (ids.length) await notifyUsers(this.prisma, ids, { kind: 'STUDENT_REQUEST', title, body, link: '/student-requests' }).catch(() => undefined);
  }

  async mine(userId: string) {
    const st = await this.studentOf(userId);
    const rows = await this.prisma.studentForm.findMany({ where: { studentId: st.id }, include: { steps: true }, orderBy: { createdAt: 'desc' } });
    return rows.map((r) => this.shape(r));
  }

  async cancel(userId: string, id: string) {
    const st = await this.studentOf(userId);
    const r = await this.prisma.studentForm.findUnique({ where: { id }, include: { steps: true } });
    if (!r || r.studentId !== st.id) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (r.status !== 'SUBMITTED' || r.steps.some((s) => s.status !== 'PENDING')) throw new ConflictException(tr('common:aRequestWhoseReviewHasStartedCannot'));
    await this.prisma.studentForm.update({ where: { id }, data: { status: 'CANCELLED', decidedAt: new Date() } });
    return { ok: true };
  }

  private shape(r: { id: string; number: string; type: ReqType; status: string; data: unknown; note: string | null; createdAt: Date; decidedAt: Date | null; appliedNote: string | null; steps: Array<{ dept: string; status: string; decidedByName: string | null; decidedAt: Date | null; note: string | null }> }) {
    const def = TYPES[r.type];
    const order = def.steps;
    return { id: r.id, number: r.number, type: r.type, typeLabel: def.label, status: r.status, data: r.data as ReqData, note: r.note, createdAt: r.createdAt, decidedAt: r.decidedAt, appliedNote: r.appliedNote,
      steps: [...r.steps].sort((a, b) => order.indexOf(a.dept as Dept) - order.indexOf(b.dept as Dept)).map((s) => ({ dept: s.dept, label: DEPT_LABEL[s.dept as Dept] ?? s.dept, status: s.status, by: s.decidedByName, at: s.decidedAt, note: s.note })) };
  }

  /* ---------- الموظفون ---------- */

  private async myDepts(actor: Actor): Promise<{ depts: Dept[]; all: boolean }> {
    const depts: Dept[] = [];
    for (const d of Object.keys(DEPT_PERMISSION) as Dept[]) if (await this.access.has(actor, [DEPT_PERMISSION[d]])) depts.push(d);
    return { depts, all: await this.access.has(actor, [VIEW_ALL_PERMISSION]) };
  }

  async list(actor: Actor, q: { status?: string; type?: string; search?: string }) {
    const { depts, all } = await this.myDepts(actor);
    if (!depts.length && !all) throw new ForbiddenException(tr('students:youDoNotHavePermissionForStudent'));
    const rows = await this.prisma.studentForm.findMany({
      where: { ...(q.status ? { status: q.status as never } : {}), ...(q.type ? { type: q.type as never } : {}), ...(all ? {} : { steps: { some: { dept: { in: depts } } } }) },
      include: { steps: true }, orderBy: { createdAt: 'desc' }, take: 200,
    });
    const students = await this.prisma.student.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.studentId))] } }, select: { id: true, universityId: true, firstName: true, fullName: true, middleName: true, familyName: true } });
    const sm = new Map(students.map((s) => [s.id, s]));
    const term = q.search?.trim();
    return {
      myDepts: depts,
      rows: rows.map((r) => { const s = sm.get(r.studentId); return { ...this.shape(r), studentName: s ? fullName(s) : '—', universityId: s?.universityId ?? '—' }; })
        .filter((r) => !term || r.studentName.includes(term) || r.universityId.includes(term) || r.number.includes(term)),
    };
  }

  async decide(actor: Actor & { name?: string }, id: string, body: { dept?: Dept; approve?: boolean; note?: string }) {
    const dept = body.dept;
    if (!dept || !(dept in DEPT_PERMISSION)) throw new BadRequestException(tr('common:thePartyIsNotValid'));
    if (!(await this.access.has(actor, [DEPT_PERMISSION[dept]]))) throw new ForbiddenException(tr('common:youDoNotHavePermissionToDecide'));
    const note = body.note?.trim().slice(0, 500) || null;
    if (body.approve === false && !note) throw new BadRequestException(tr('common:giveTheRejectionReason'));
    const r = await this.prisma.studentForm.findUnique({ where: { id }, include: { steps: true } });
    if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    if (r.status !== 'SUBMITTED') throw new ConflictException(tr('common:theRequestIsClosed'));
    const step = r.steps.find((s) => s.dept === dept);
    if (!step) throw new BadRequestException(tr('common:thisPartyIsNotPartOfThis'));
    if (step.status !== 'PENDING') throw new ConflictException(tr('common:thisItemHasAlreadyBeenDecided'));
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { fullName: true, email: true } }).catch(() => null);
    const name = me?.fullName || me?.email || actor.id;
    let applied: string | null = null;
    // تنزيل مواد من فصل مغلق أكاديميًا غير مسموح.
    if (r.type === 'COURSE_DROP' && body.approve !== false) {
      const affected = await this.prisma.studentEnrollment.findMany({ where: { studentId: r.studentId, status: { in: ['APPROVED', 'CONFIRMED'] }, items: { some: { status: 'ACTIVE', courseId: { in: (r.data as ReqData).courseIds ?? [] } } } }, select: { semesterId: true, createdAt: true } });
      for (const e of affected) await assertSemesterWritable(this.prisma, e.semesterId, e.createdAt);
    }
    const finalStatus = await this.prisma.$transaction(async (tx) => {
      await tx.studentFormStep.update({ where: { id: step.id }, data: { status: body.approve === false ? 'REJECTED' : 'APPROVED', decidedById: actor.id, decidedByName: name, decidedAt: new Date(), note } });
      const steps = await tx.studentFormStep.findMany({ where: { requestId: id } });
      const status = steps.some((s) => s.status === 'REJECTED') ? 'REJECTED' : steps.every((s) => s.status === 'APPROVED') ? 'APPROVED' : 'SUBMITTED';
      if (status !== 'SUBMITTED') {
        if (status === 'APPROVED' && r.type === 'COURSE_DROP') applied = await this.applyDrop(tx, r.studentId, (r.data as ReqData).courseIds ?? [], r.number, actor.id);
        await tx.studentForm.update({ where: { id }, data: { status, decidedAt: new Date(), appliedNote: applied } });
      }
      return status;
    });
    if (finalStatus !== 'SUBMITTED') {
      const st = await this.prisma.student.findUnique({ where: { id: r.studentId }, select: { userId: true } });
      await notifyUsers(this.prisma, [st?.userId], { kind: 'STUDENT_REQUEST', title: trLater('common:v0YourRequestLabel', { v0: finalStatus === 'APPROVED' ? trLater('common:approved') : trLater('common:rejected'), label: trTermLater(TYPES[r.type as ReqType].label) }), body: trLater('common:requestNumberNumberV1', { number: r.number, v1: applied ? ` — ${applied}` : '' }), link: '/student/forms' }).catch(() => undefined);
    }
    return { status: finalStatus, applied };
  }

  // تنفيذ تنزيل المواد: بنود التسجيل الفعّالة للمقررات المطلوبة تصبح DROPPED.
  private async applyDrop(tx: Pick<PrismaService, 'enrollmentItem'>, studentId: string, courseIds: string[], number: string, userId: string) {
    const res = await tx.enrollmentItem.updateMany({ where: { courseId: { in: courseIds }, status: 'ACTIVE', enrollment: { studentId, status: { in: ['APPROVED', 'CONFIRMED'] } } }, data: { status: 'DROPPED', droppedAt: new Date(), droppedById: userId, dropReason: `طلب تنزيل مواد ${number}` } });
    return `نُزّلت ${res.count} مادة من التسجيل.`;
  }

  // بيانات النموذج المطبوع (للطالب صاحب الطلب أو للموظف).
  async form(actor: Actor, id: string) {
    const r = await this.prisma.studentForm.findUnique({ where: { id }, include: { steps: true } });
    if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    const st = await this.prisma.student.findUnique({ where: { id: r.studentId }, select: { id: true, userId: true, universityId: true, firstName: true, fullName: true, middleName: true, familyName: true, programId: true } });
    const prog = st?.programId ? await this.prisma.program.findUnique({ where: { id: st.programId }, select: { nameAr: true } }) : null;
    const own = st?.userId === actor.id;
    if (!own) { const m = await this.myDepts(actor); if (!m.depts.length && !m.all) throw new ForbiddenException(tr('common:youDoNotHavePermissionToView')); }
    return { ...this.shape(r), studentName: st ? fullName(st) : '—', universityId: st?.universityId ?? '—', program: prog?.nameAr ?? '—' };
  }
}
