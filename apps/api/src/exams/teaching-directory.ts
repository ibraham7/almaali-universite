import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { norm, teacherKey } from '../timetable/timetable-parse.js';

export const DIRECTORY_KEYS = ['results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage', 'results.sheets.view', 'results.sheets.update', 'results.reports.view'];
export interface DirectoryItem { teacher: string | null; course: string; code: string | null; college: string | null; specialty: string | null; year: number | null; track: string | null }
export interface DirectoryRow extends DirectoryItem { teacherSpecialty: string | null }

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
    if (old) { old.code ??= x.code; old.college ??= x.college; continue; }
    rows.set(id, { ...x, teacher: taught.get(key) ?? null, teacherSpecialty: t?.specialty ?? null });
  }
  const ar = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '', 'ar');
  return {
    // المقررات التي بلا مدرّس في آخر القائمة.
    rows: [...rows.values()].sort((a, b) => Number(!a.teacher) - Number(!b.teacher) || ar(a.teacher, b.teacher) || ar(a.course, b.course) || ar(a.specialty, b.specialty) || (a.year ?? 0) - (b.year ?? 0)),
    idle: [...known].filter(([k]) => !taught.has(k)).map(([, t]) => t).sort((a, b) => ar(a.name, b.name)),
  };
}

// المدرّسون ومقرراتهم واختصاصاتها للامتحانات: من البرنامج الأسبوعي المعتمد ومن شعب الفصل الحالي، بلا إدخال جديد.
@Injectable()
export class TeachingDirectoryService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  // فصول الفصل الجامعي الحالي، وإن لم تُربط به فصول بعد فكل الفصول الفعّالة.
  private async semesters() {
    const term = await this.prisma.universityTerm.findFirst({ where: { status: { in: ['OPEN', 'EXAMS', 'GRADING', 'READY', 'PREPARING'] } }, orderBy: { startDate: 'desc' }, include: { semesters: { select: { semesterId: true } } } });
    const ids = term?.semesters.map((s) => s.semesterId) ?? [];
    const rows = await this.prisma.semester.findMany({ where: ids.length ? { id: { in: ids } } : { isActive: true }, select: { id: true, academicYear: { select: { levelNumber: true, studyPlan: { select: { program: { select: { id: true, nameAr: true, collegeId: true, department: { select: { id: true, nameAr: true, collegeId: true } } } } } } } } } });
    return { label: term && ids.length ? (term.nameAr.includes(term.yearLabel) ? term.nameAr : `${term.nameAr} ${term.yearLabel}`) : null, years: new Map(rows.map((r) => [r.id, r.academicYear])) };
  }

  async list(actor: Actor) {
    const [term, batch] = await Promise.all([this.semesters(), this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, select: { id: true, termLabel: true } })]);
    const [entries, sections, teachers, colleges, departments, courses] = await Promise.all([
      batch ? this.prisma.timetableEntry.findMany({ where: { batchId: batch.id }, select: { groupLabel: true, collegeId: true, departmentId: true, yearLevel: true, track: true, courseName: true, teacherNames: true } }) : [],
      this.prisma.courseSection.findMany({ where: { semesterId: { in: [...term.years.keys()] } }, select: { semesterId: true, course: { select: { code: true, nameAr: true } }, teacher: { select: { name: true } } } }),
      this.prisma.teacher.findMany({ select: { name: true, specialization: true, hrEmployee: { select: { generalSpecialty: true, fineSpecialty: true } } } }),
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.department.findMany({ select: { id: true, nameAr: true, collegeId: true } }), this.prisma.course.findMany({ select: { code: true, nameAr: true } }),
    ]);
    const college = new Map(colleges.map((c) => [c.id, c.nameAr])); const department = new Map(departments.map((d) => [d.id, d]));
    // رمز المقرر من اسمه، إن لم يكن الاسم مشتركاً بين أكثر من مقرر.
    const codes = new Map<string, string | null>(); for (const c of courses) codes.set(norm(c.nameAr), codes.has(norm(c.nameAr)) ? null : c.code);
    const allowed = new Map<string, Promise<boolean>>();
    const can = (scopeType: 'UNIVERSITY' | 'COLLEGE' | 'DEPARTMENT', scopeId: string | null) => { const k = scopeId ?? ''; if (!allowed.has(k)) allowed.set(k, this.access.hasWithin(actor, DIRECTORY_KEYS, { scopeType, scopeId })); return allowed.get(k)!; };
    const scope = (dep: string | null | undefined, col: string | null | undefined) => (dep ? can('DEPARTMENT', dep) : col ? can('COLLEGE', col) : can('UNIVERSITY', null));
    const items: DirectoryItem[] = [];
    for (const e of entries) {
      if (!(await scope(e.departmentId, e.collegeId))) continue;
      const base = { course: e.courseName, code: codes.get(norm(e.courseName)) ?? null, college: e.collegeId ? college.get(e.collegeId) ?? null : null, specialty: e.departmentId ? department.get(e.departmentId)?.nameAr ?? e.groupLabel : e.groupLabel, year: e.yearLevel, track: e.track };
      for (const teacher of e.teacherNames.length ? e.teacherNames : [null]) items.push({ ...base, teacher });
    }
    for (const s of sections) {
      const y = term.years.get(s.semesterId)!; const p = y.studyPlan.program; const col = p.department?.collegeId ?? p.collegeId;
      if (!(await scope(p.department?.id, col))) continue;
      const name = col ? college.get(col) ?? null : null;
      items.push({ teacher: s.teacher?.name ?? null, course: s.course.nameAr, code: s.course.code, college: name, specialty: p.department?.nameAr ?? name ?? p.nameAr, year: y.levelNumber, track: null });
    }
    const merged = mergeDirectory(items, teachers.map((t) => ({ name: t.name, specialty: t.specialization || t.hrEmployee?.fineSpecialty || t.hrEmployee?.generalSpecialty || null })));
    // قائمة «بلا مقررات» تخص الجامعة كلها، فلا تُعرض لمن نطاقه كلية أو قسم.
    return { term: term.label, timetable: batch?.termLabel ?? null, rows: merged.rows, idle: (await can('UNIVERSITY', null)) ? merged.idle : [] };
  }
}
