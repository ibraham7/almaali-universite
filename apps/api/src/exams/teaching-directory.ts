import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { norm, teacherKey } from '../timetable/timetable-parse.js';
import { shownCode } from '../courses/course-code.js';

export const DIRECTORY_KEYS = ['results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage', 'results.sheets.view', 'results.sheets.update', 'results.reports.view'];
export interface DirectoryItem { teacher: string | null; course: string; code: string | null; college: string | null; specialty: string | null; year: number | null; track: string | null; collegeId: string | null; departmentId: string | null; courseId: string | null }
// key: مفتاح ثابت للسطر (المدرّس والمقرر والاختصاص والسنة)، يُبنى عليه خطاب التكليف وسجل المتابعة.
export interface DirectoryRow extends DirectoryItem { key: string; teacherKey: string; teacherSpecialty: string | null }

const unit = (s: string | null) => norm(s).replace(/^(?:كليه|قسم)\s+/, '');
// ملف البرنامج يكتب أحياناً «غير محدد» أو لقباً بلا اسم مكان المحاضر: ليس اسماً.
const NOT_A_NAME = new Set(['غير محدد', 'لم يحدد', 'شاغر']);
const nameKey = (name: string | null) => { const key = name ? teacherKey(name) : ''; return NOT_A_NAME.has(key) ? '' : key; };
// المقرر نفسه قد يكون في البرنامج الأسبوعي وفي الشعب معاً: سطر واحد لكل مدرّس ومقرر واختصاص وسنة.
export function mergeDirectory(items: DirectoryItem[], teachers: Array<{ name: string; specialty: string | null }>) {
  const known = new Map(teachers.map((t) => [teacherKey(t.name), t])); const rows = new Map<string, DirectoryRow>(); const taught = new Map<string, string>();
  for (const x of items) {
    const key = nameKey(x.teacher); const t = known.get(key); if (key && !taught.has(key)) taught.set(key, t?.name ?? x.teacher!);
    const id = [key, norm(x.course), unit(x.specialty ?? x.college), x.year ?? '', norm(x.track)].join('|'); const old = rows.get(id);
    if (old) { for (const f of ['code', 'college', 'collegeId', 'departmentId', 'courseId'] as const) old[f] ??= x[f]; continue; }
    rows.set(id, { ...x, key: id, teacherKey: key, teacher: taught.get(key) ?? null, teacherSpecialty: t?.specialty ?? null });
  }
  const ar = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '', 'ar');
  return {
    // المقررات التي بلا مدرّس في آخر القائمة.
    rows: [...rows.values()].sort((a, b) => Number(!a.teacher) - Number(!b.teacher) || ar(a.teacher, b.teacher) || ar(a.course, b.course) || ar(a.specialty, b.specialty) || (a.year ?? 0) - (b.year ?? 0)),
    idle: [...known].filter(([k]) => !taught.has(k)).map(([, t]) => t).sort((a, b) => ar(a.name, b.name)),
  };
}

// هل السجل (قسم أو كلية، وإلا فالجامعة) ضمن نطاق المستخدم لإحدى هذه الصلاحيات؟ تُحفظ النتيجة لكل نطاق.
export function scopeGate(access: AccessControlService, actor: Actor, keys: string[]) {
  const seen = new Map<string, Promise<boolean>>();
  return (departmentId?: string | null, collegeId?: string | null) => {
    const id = departmentId ?? collegeId ?? ''; if (!seen.has(id)) seen.set(id, access.hasWithin(actor, keys, { scopeType: departmentId ? 'DEPARTMENT' : collegeId ? 'COLLEGE' : 'UNIVERSITY', scopeId: id || null })); return seen.get(id)!;
  };
}
const CURRENT = ['OPEN', 'EXAMS', 'GRADING', 'READY', 'PREPARING'] as const;

// المدرّسون ومقرراتهم واختصاصاتها للامتحانات: من البرنامج الأسبوعي المعتمد ومن شعب الفصل الحالي، بلا إدخال جديد.
@Injectable()
export class TeachingDirectoryService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  // فصول الفصل الجامعي الحالي، وإن لم تُربط به فصول بعد فكل الفصول الفعّالة.
  current() { return this.prisma.universityTerm.findFirst({ where: { status: { in: [...CURRENT] } }, orderBy: { startDate: 'desc' }, include: { semesters: { select: { semesterId: true } } } }); }

  private async semesters(termId?: string) {
    const now = await this.current(); const term = termId && termId !== now?.id ? await this.prisma.universityTerm.findUnique({ where: { id: termId }, include: { semesters: { select: { semesterId: true } } } }) : now;
    const ids = term?.semesters.map((s) => s.semesterId) ?? [];
    const rows = await this.prisma.semester.findMany({ where: ids.length || term?.id !== now?.id ? { id: { in: ids } } : { isActive: true }, select: { id: true, academicYear: { select: { levelNumber: true, studyPlan: { select: { program: { select: { id: true, nameAr: true, collegeId: true, department: { select: { id: true, nameAr: true, collegeId: true } } } } } } } } } });
    return { isCurrent: term?.id === now?.id, label: term && ids.length ? (term.nameAr.includes(term.yearLabel) ? term.nameAr : `${term.nameAr} ${term.yearLabel}`) : null, years: new Map(rows.map((r) => [r.id, r.academicYear])) };
  }

  // البرنامج الأسبوعي المعتمد يخص الفصل الحالي؛ لفصل آخر تُعتمد شعبه فقط.
  async list(actor: Actor, termId?: string, keys: string[] = DIRECTORY_KEYS) {
    const [term, active] = await Promise.all([this.semesters(termId), this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, select: { id: true, termLabel: true } })]);
    const batch = term.isCurrent ? active : null;
    const [entries, sections, teachers, colleges, departments, courses] = await Promise.all([
      batch ? this.prisma.timetableEntry.findMany({ where: { batchId: batch.id }, select: { groupLabel: true, collegeId: true, departmentId: true, yearLevel: true, track: true, courseName: true, teacherNames: true } }) : [],
      this.prisma.courseSection.findMany({ where: { semesterId: { in: [...term.years.keys()] } }, select: { semesterId: true, course: { select: { id: true, code: true, nameAr: true } }, teacher: { select: { name: true } } } }),
      this.prisma.teacher.findMany({ select: { name: true, specialization: true, hrEmployee: { select: { generalSpecialty: true, fineSpecialty: true } } } }),
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.department.findMany({ select: { id: true, nameAr: true, collegeId: true } }), this.prisma.course.findMany({ select: { id: true, code: true, nameAr: true } }),
    ]);
    const college = new Map(colleges.map((c) => [c.id, c.nameAr])); const department = new Map(departments.map((d) => [d.id, d]));
    // رمز المقرر من اسمه، إن لم يكن الاسم مشتركاً بين أكثر من مقرر.
    const byName = new Map<string, { id: string; code: string } | null>(); for (const c of courses) byName.set(norm(c.nameAr), byName.has(norm(c.nameAr)) ? null : c);
    const scope = scopeGate(this.access, actor, keys);
    const items: DirectoryItem[] = [];
    for (const e of entries) {
      if (!(await scope(e.departmentId, e.collegeId))) continue;
      const known = byName.get(norm(e.courseName)); const base = { course: e.courseName, code: shownCode(known?.code), courseId: known?.id ?? null, collegeId: e.collegeId, departmentId: e.departmentId, college: e.collegeId ? college.get(e.collegeId) ?? null : null, specialty: e.departmentId ? department.get(e.departmentId)?.nameAr ?? e.groupLabel : e.groupLabel, year: e.yearLevel, track: e.track };
      for (const teacher of e.teacherNames.length ? e.teacherNames : [null]) items.push({ ...base, teacher });
    }
    for (const s of sections) {
      const y = term.years.get(s.semesterId)!; const p = y.studyPlan.program; const col = p.department?.collegeId ?? p.collegeId;
      if (!(await scope(p.department?.id, col))) continue;
      const name = col ? college.get(col) ?? null : null;
      items.push({ teacher: s.teacher?.name ?? null, course: s.course.nameAr, code: shownCode(s.course.code), courseId: s.course.id, collegeId: col ?? null, departmentId: p.department?.id ?? null, college: name, specialty: p.department?.nameAr ?? name ?? p.nameAr, year: y.levelNumber, track: null });
    }
    const merged = mergeDirectory(items, teachers.map((t) => ({ name: t.name, specialty: t.specialization || t.hrEmployee?.fineSpecialty || t.hrEmployee?.generalSpecialty || null })));
    // قائمة «بلا مقررات» تخص الجامعة كلها، فلا تُعرض لمن نطاقه كلية أو قسم.
    return { term: term.label, timetable: batch?.termLabel ?? null, rows: merged.rows, idle: (await scope()) ? merged.idle : [] };
  }
}
