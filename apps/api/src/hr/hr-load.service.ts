import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { HrCoreService, need, num, numOrNull, text } from './hr-core.service.js';
import { loadRows, loadStatus, minutes, round2, type LoadSection } from './hr-calc.js';

// تكليف منقول من البرنامج الأسبوعي: يُميَّز بهذه البادئة في sectionId ليُحدَّث بدل أن يتكرر.
const TT = 'timetable:';
const uniqueSlots = <T extends { day: string; startTime: string; endTime: string }>(list: T[]) => [...new Map(list.map((x) => [`${x.day}|${x.startTime}|${x.endTime}`, x])).values()];

// T087: العبء من شعب الفصل المسندة للمدرّس وجداولها، مع تكليفات إضافية يدوية وتعديل ساعات أي شعبة.
@Injectable()
export class HrLoadService {
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService) {}

  private async term(id?: string) {
    const t = id ? await this.prisma.universityTerm.findUnique({ where: { id }, include: { semesters: { select: { semesterId: true } } } }) : await this.prisma.universityTerm.findFirst({ where: { status: { in: ['OPEN', 'EXAMS', 'GRADING', 'READY', 'PREPARING'] } }, orderBy: { startDate: 'desc' }, include: { semesters: { select: { semesterId: true } } } });
    if (!t && id) throw new NotFoundException(tr('common:theSemesterDoesNotExist'));
    return t;
  }

  async compute(termId: string | undefined, where: object) {
    const term = await this.term(termId);
    const ended = await this.core.statusIds('ENDED');
    const [employees, ranks, types, batch] = await Promise.all([
      this.prisma.hrEmployee.findMany({ where: { AND: [where, { category: 'ACADEMIC' }, { OR: [{ statusId: { notIn: ended } }, ...(term ? [{ loads: { some: { termId: term.id } } }] : [])] }] }, include: { college: { select: { nameAr: true } }, department: { select: { nameAr: true } }, loads: { where: { termId: term?.id ?? '' }, orderBy: { createdAt: 'asc' } } }, orderBy: { fullName: 'asc' } }),
      this.core.lookups(['RANK']), this.core.names(['LOAD_TYPE']),
      this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, select: { id: true, termLabel: true } }),
    ]);
    const teacherIds = employees.map((e) => e.teacherId).filter((x): x is string => !!x);
    const semesterIds = term?.semesters.map((s) => s.semesterId) ?? [];
    const [sections, entries] = await Promise.all([
      semesterIds.length ? this.prisma.courseSection.findMany({ where: { teacherId: { in: teacherIds }, semesterId: { in: semesterIds } }, include: { course: { select: { nameAr: true, code: true, credits: true } }, schedules: true }, orderBy: [{ course: { nameAr: 'asc' } }, { sectionNumber: 'asc' }] }) : [],
      batch && teacherIds.length ? this.prisma.timetableEntry.findMany({ where: { batchId: batch.id, teacherIds: { hasSome: teacherIds } }, select: { teacherIds: true, day: true, startTime: true, endTime: true } }) : [],
    ]);
    const quotaOf = new Map(ranks.map((r) => [r.id, num(r.meta.quota)])); const rankName = new Map(ranks.map((r) => [r.id, r.nameAr]));
    const rows = employees.map((e) => {
      const override = new Map(e.loads.filter((l) => l.sectionId && !l.sectionId.startsWith(TT)).map((l) => [l.sectionId!, l]));
      const own: LoadSection[] = sections.filter((s) => s.teacherId === e.teacherId).map((s) => ({ id: s.id, title: `${s.course.nameAr} — شعبة ${s.sectionNumber}`, credits: s.course.credits, slots: s.schedules.map((x) => ({ day: x.day, start: x.startTime, end: x.endTime })), override: num(override.get(s.id)?.hours) }));
      const auto = loadRows(own);
      // تكليفات البرنامج الأسبوعي تُهمَل متى أُسندت له شعب فعلية، حتى لا تُحتسب مرتين.
      const manual = e.loads.filter((l) => !l.sectionId || (l.sectionId.startsWith(TT) && !own.length)).map((l) => ({ id: l.id, title: l.title, type: types.get(l.typeId ?? '') ?? null, typeId: l.typeId, hours: num(l.hours)!, note: l.note, fromTimetable: Boolean(l.sectionId) }));
      const total = round2([...auto, ...manual].reduce((a, r) => a + r.hours, 0));
      const quota = num(e.quotaHours) ?? quotaOf.get(e.rankId ?? '') ?? null;
      const tt = round2(uniqueSlots(entries.filter((x) => e.teacherId && x.teacherIds.includes(e.teacherId))).reduce((a, x) => a + Math.max(0, minutes(x.endTime) - minutes(x.startTime)), 0) / 60);
      return { employeeId: e.id, number: e.number, fullName: e.fullName, rank: rankName.get(e.rankId ?? '') ?? null, college: e.college?.nameAr ?? null, department: e.department?.nameAr ?? null, linked: Boolean(e.teacherId), quota, quotaSource: e.quotaHours != null ? 'OWN' : quota != null ? 'RANK' : null, sections: auto, manual, total, timetableHours: tt, ...loadStatus(total, quota) };
    });
    return { term: term ? { id: term.id, nameAr: term.nameAr, yearLabel: term.yearLabel, linkedSemesters: semesterIds.length } : null, timetable: batch ? { label: batch.termLabel } : null, rows };
  }

  async list(actor: Actor, q: { termId?: string; collegeId?: string; search?: string }) {
    const s = text(q.search, 100);
    const r = await this.compute(q.termId, { AND: [await this.core.scope(actor, 'hr.load.view'), q.collegeId ? { collegeId: q.collegeId } : {}, s ? { OR: [{ fullName: { contains: s, mode: 'insensitive' } }, { number: { contains: s } }] } : {}] });
    // مدرّسون لهم شعب في الفصل ولا ملف وظيفي لهم: عبؤهم لا يظهر حتى يُنشأ الملف.
    const term = r.term ? await this.term(r.term.id) : null;
    const missing = term?.semesters.length ? await this.prisma.teacher.findMany({ where: { hrEmployee: null, sections: { some: { semesterId: { in: term.semesters.map((x) => x.semesterId) } } } }, select: { name: true }, orderBy: { name: 'asc' } }) : [];
    return { ...r, withoutFile: missing.map((t) => t.name) };
  }
  forEmployee(id: string, termId?: string) { return this.compute(termId, { id }); }

  private async target(actor: Actor, employeeId: unknown, termId: unknown) {
    const e = await this.core.employee(actor, String(employeeId ?? ''), 'hr.load.manage');
    const term = await this.term(String(termId ?? '')); if (!term) throw new BadRequestException(tr('common:chooseTheSemester'));
    if (term.status === 'ARCHIVED') throw new BadRequestException(tr('hr:theSemesterIsArchivedSoItsLoad'));
    return { e, term };
  }

  // ساعات خاصة لشعبة محسوبة تلقائياً؛ الفارغ يعيدها للحساب التلقائي.
  async override(actor: Actor, b: { employeeId?: string; termId?: string; sectionId?: string; hours?: number | null; note?: string }) {
    const { e, term } = await this.target(actor, b.employeeId, b.termId);
    const s = await this.prisma.courseSection.findUnique({ where: { id: String(b.sectionId ?? '') }, include: { course: { select: { nameAr: true } } } });
    if (!s || !e.teacherId || s.teacherId !== e.teacherId || !term.semesters.some((x) => x.semesterId === s.semesterId)) throw new BadRequestException(tr('hr:theSectionIsNotAssignedToThis'));
    const hours = numOrNull(b.hours, 'الساعات', 0, 60); const title = `${s.course.nameAr} — شعبة ${s.sectionNumber}`; const key = { termId: term.id, employeeId: e.id, sectionId: s.id };
    const old = await this.prisma.hrLoadAssignment.findUnique({ where: { termId_employeeId_sectionId: key } });
    if (hours === null) { if (old) await this.prisma.hrLoadAssignment.delete({ where: { id: old.id } }); }
    else await this.prisma.hrLoadAssignment.upsert({ where: { termId_employeeId_sectionId: key }, create: { ...key, title, hours, note: text(b.note, 300), createdByName: await this.core.nameOf(actor.id) }, update: { hours, note: text(b.note, 300) } });
    await this.core.audit(actor, 'HR_LOAD_UPDATED', 'HrEmployee', e.id, `ساعات ${title} — ${e.fullName}`, [{ label: 'الساعات', from: old ? String(num(old.hours)) : 'تلقائي', to: hours === null ? 'تلقائي' : String(hours) }]);
    return { ok: true };
  }

  async saveManual(actor: Actor, id: string | null, b: { employeeId?: string; termId?: string; title?: string; typeId?: string; hours?: number; note?: string }) {
    const old = id ? await this.prisma.hrLoadAssignment.findUnique({ where: { id } }) : null; if (id && !old) throw new NotFoundException(tr('hr:theAssignmentDoesNotExist'));
    const { e, term } = await this.target(actor, old?.employeeId ?? b.employeeId, old?.termId ?? b.termId);
    const type = b.typeId ? await this.core.lookup('LOAD_TYPE', b.typeId, 'نوع التكليف') : null;
    const hours = numOrNull(b.hours, 'الساعات', 0.25, 60); if (hours === null) throw new BadRequestException(tr('common:theNumberOfHoursIsRequired'));
    const data = { title: need(b.title, 'المقرر أو التكليف', 200), typeId: type?.id ?? null, hours, note: text(b.note, 300) };
    if (old) await this.prisma.hrLoadAssignment.update({ where: { id: old.id }, data }); else await this.prisma.hrLoadAssignment.create({ data: { ...data, termId: term.id, employeeId: e.id, createdByName: await this.core.nameOf(actor.id) } });
    await this.core.audit(actor, old ? 'HR_LOAD_UPDATED' : 'HR_LOAD_CREATED', 'HrEmployee', e.id, `تكليف ${data.title} — ${e.fullName}`, [{ label: 'الساعات', from: old ? String(num(old.hours)) : 'غير محدد', to: String(hours) }]);
    return { ok: true };
  }
  async removeManual(actor: Actor, id: string) {
    const old = await this.prisma.hrLoadAssignment.findUnique({ where: { id } }); if (!old) throw new NotFoundException(tr('hr:theAssignmentDoesNotExist'));
    const { e } = await this.target(actor, old.employeeId, old.termId);
    await this.prisma.hrLoadAssignment.delete({ where: { id } });
    await this.core.audit(actor, 'HR_LOAD_DELETED', 'HrEmployee', e.id, `تكليف ${old.title} — ${e.fullName}`);
    return { ok: true };
  }

  // نقل تكليفات البرنامج الأسبوعي النشط إلى الفصل، لمن لا شعب مسندة له فيه. إعادة النقل تستبدل المنقول سابقاً.
  async fromTimetable(actor: Actor, termId: string) {
    const scope = await this.core.scope(actor, 'hr.load.manage'); const term = await this.term(termId); if (!term) throw new BadRequestException(tr('common:chooseTheSemester'));
    if (term.status === 'ARCHIVED') throw new BadRequestException(tr('hr:theSemesterIsArchivedSoItsLoad'));
    const batch = await this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }); if (!batch) throw new BadRequestException(tr('hr:thereIsNoActiveWeeklySchedule'));
    const employees = await this.prisma.hrEmployee.findMany({ where: { AND: [scope, { teacherId: { not: null } }] }, select: { id: true, teacherId: true, teacher: { select: { sections: { where: { semesterId: { in: term.semesters.map((s) => s.semesterId) } }, select: { id: true }, take: 1 } } } } });
    const entries = await this.prisma.timetableEntry.findMany({ where: { batchId: batch.id, teacherIds: { isEmpty: false } } });
    const by = await this.core.nameOf(actor.id); const data: Array<{ termId: string; employeeId: string; sectionId: string; title: string; hours: number; note: string; createdByName: string }> = []; let skipped = 0; const touched: string[] = [];
    for (const e of employees) {
      const mine = entries.filter((x) => x.teacherIds.includes(e.teacherId!)); if (!mine.length) continue;
      if (e.teacher?.sections.length) { skipped += 1; continue; }
      touched.push(e.id); const seen = new Set<string>();
      for (const course of [...new Set(mine.map((x) => x.courseName))]) {
        const slots = uniqueSlots(mine.filter((x) => x.courseName === course)).filter((x) => { const k = `${x.day}|${x.startTime}|${x.endTime}`; if (seen.has(k)) return false; seen.add(k); return true; });
        const hours = round2(slots.reduce((a, x) => a + Math.max(0, minutes(x.endTime) - minutes(x.startTime)), 0) / 60);
        if (hours > 0) data.push({ termId: term.id, employeeId: e.id, sectionId: `${TT}${course}`, title: course, hours, note: `من البرنامج الأسبوعي: ${batch.termLabel}`, createdByName: by });
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.hrLoadAssignment.deleteMany({ where: { termId: term.id, employeeId: { in: touched }, sectionId: { startsWith: TT } } });
      if (data.length) await tx.hrLoadAssignment.createMany({ data });
      await this.core.audit(actor, 'HR_LOAD_IMPORTED', 'UniversityTerm', term.id, `نقل العبء من البرنامج الأسبوعي إلى ${term.nameAr} ${term.yearLabel}: ${touched.length} مدرّس، ${data.length} تكليف`, [], tx);
    });
    return { teachers: touched.length, assignments: data.length, skipped };
  }
}
