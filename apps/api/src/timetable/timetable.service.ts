import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service.js';
import { norm, parseTimetable, type ParsedLecture } from './timetable-parse.js';

export const MAX_TIMETABLE_FILE_BYTES = 5 * 1024 * 1024;
export interface TimetableFile { buffer: Buffer; originalname?: string }
export interface GroupMapping { collegeId?: string | null; departmentId?: string | null }
export interface TimetableConfirmOptions { termLabel?: string; mappings?: Record<string, GroupMapping>; createTeachers?: boolean }

const DAY_ORDER = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const entryOrder = (a: { day: string; startTime: string }, b: { day: string; startTime: string }) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.startTime.localeCompare(b.startTime);

@Injectable()
export class TimetableService {
  constructor(private readonly prisma: PrismaService) {}

  private read(file?: TimetableFile) {
    if (!file?.buffer?.length) throw new BadRequestException('لم يتم رفع ملف، اختر ملف Excel بامتداد .xlsx');
    if (file.buffer.length > MAX_TIMETABLE_FILE_BYTES) throw new BadRequestException('حجم الملف أكبر من 5 ميغابايت.');
    if (file.buffer.subarray(0, 2).toString() !== 'PK') throw new BadRequestException('الملف ليس ملف Excel بصيغة .xlsx.');
    let workbook: XLSX.WorkBook;
    try { workbook = XLSX.read(file.buffer, { type: 'buffer' }); } catch { throw new BadRequestException('تعذر قراءة ملف Excel، تأكد أنه غير تالف ولا محمي بكلمة سر.'); }
    const ws = workbook.Sheets[workbook.SheetNames[0]];
    if (!ws?.['!ref']) throw new BadRequestException('الورقة فارغة.');
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: null, blankrows: true });
    const parsed = parseTimetable(rows);
    if (!parsed.lectures.length) throw new BadRequestException('لم أجد محاضرات. تأكد أن الملف بصيغة «البرنامج الفصلي» (اليوم / اسم المحاضرة / اسم المحاضر / رقم القاعة).');
    return parsed;
  }

  // اقتراح ربط نص الجهة (كلية أو قسم) بكلية/قسم موجودين في النظام.
  private async suggest(labels: string[]) {
    const [colleges, departments] = await Promise.all([
      this.prisma.college.findMany({ where: { isActive: true }, select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.department.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, collegeId: true }, orderBy: { nameAr: 'asc' } }),
    ]);
    const strip = (text: string) => norm(text).replace(/^(كليه|قسم)\s+/, '');
    const suggestions = new Map<string, { collegeId: string; departmentId: string | null; text: string } | null>();
    for (const label of labels) {
      const key = strip(label);
      const college = colleges.find((c) => strip(c.nameAr) === key);
      const department = departments.find((d) => strip(d.nameAr) === key);
      if (/^قسم/.test(norm(label)) && department) suggestions.set(label, { collegeId: department.collegeId, departmentId: department.id, text: `${colleges.find((c) => c.id === department.collegeId)?.nameAr ?? ''} / ${department.nameAr}` });
      else if (college) suggestions.set(label, { collegeId: college.id, departmentId: null, text: college.nameAr });
      else if (department) suggestions.set(label, { collegeId: department.collegeId, departmentId: department.id, text: `${colleges.find((c) => c.id === department.collegeId)?.nameAr ?? ''} / ${department.nameAr}` });
      else suggestions.set(label, null);
    }
    return { colleges, departments, suggestions };
  }

  private async matchTeachers(lectures: ParsedLecture[]) {
    const teachers = await this.prisma.teacher.findMany({ select: { id: true, name: true } });
    const stripTitle = (name: string) => norm(name.replace(/^(?:(?:أ\.?\s*د\.?|ا\.?\s*د\.?|د\.?|أ\.?|ا\.?|م\.?)\s*)+/, ''));
    const byKey = new Map<string, string>();
    for (const t of teachers) byKey.set(stripTitle(t.name), t.id);
    const allKeys = new Map<string, string>();
    for (const l of lectures) l.teacherNames.forEach((name, i) => { if (!allKeys.has(l.teacherKeys[i])) allKeys.set(l.teacherKeys[i], name); });
    const matched = new Map<string, string>();
    const unmatched: Array<{ key: string; name: string }> = [];
    for (const [key, name] of allKeys) {
      const id = byKey.get(key);
      if (id) matched.set(key, id); else unmatched.push({ key, name });
    }
    return { matched, unmatched, total: allKeys.size };
  }

  async preview(file?: TimetableFile) {
    const parsed = this.read(file);
    const labels = [...new Set(parsed.lectures.map((l) => l.groupLabel))];
    const { colleges, departments, suggestions } = await this.suggest(labels);
    const teachers = await this.matchTeachers(parsed.lectures);
    const groups = labels.map((label) => ({
      label,
      lectures: parsed.lectures.filter((l) => l.groupLabel === label).length,
      years: [...new Set(parsed.lectures.filter((l) => l.groupLabel === label).map((l) => l.yearLevel))].sort(),
      suggestion: suggestions.get(label) ?? null,
    }));
    // الأوقات المعتمدة لكل فترة (تُعرض للمراجعة لأن الملف يكتبها بصيغ مشوّهة).
    const times = new Map<string, { day: string; slot: number; startTime: string; endTime: string; raw: Set<string>; groups: number }>();
    for (const t of parsed.slotTimes) {
      const key = `${t.day}|${t.slot}|${t.startTime}|${t.endTime}`;
      const cur = times.get(key) ?? { day: t.day, slot: t.slot, startTime: t.startTime, endTime: t.endTime, raw: new Set<string>(), groups: 0 };
      cur.raw.add(t.raw); cur.groups += 1; times.set(key, cur);
    }
    return {
      totalLectures: parsed.lectures.length,
      groups,
      colleges,
      departments,
      teachers: { total: teachers.total, matched: teachers.matched.size, unmatched: teachers.unmatched.map((t) => t.name) },
      times: [...times.values()].map((t) => ({ ...t, raw: [...t.raw] })).sort(entryOrder),
      warnings: parsed.warnings,
      sample: parsed.lectures.slice(0, 12),
    };
  }

  async confirm(file: TimetableFile | undefined, userId: string, options: TimetableConfirmOptions) {
    const termLabel = (options.termLabel ?? '').trim();
    if (!termLabel) throw new BadRequestException('اكتب اسم الفصل (مثل: الفصل الأول 2026-2027).');
    const parsed = this.read(file);
    const teachers = await this.matchTeachers(parsed.lectures);
    const teacherIdByKey = new Map(teachers.matched);
    if (options.createTeachers) {
      for (const t of teachers.unmatched) {
        const created = await this.prisma.teacher.create({ data: { name: t.name.replace(/\s*-\s*عملي\s*$/, '').trim() } });
        teacherIdByKey.set(t.key, created.id);
      }
    }
    const mappings = options.mappings ?? {};
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.timetableBatch.updateMany({ where: { isActive: true }, data: { isActive: false } });
      const batch = await tx.timetableBatch.create({ data: { termLabel, sourceName: file?.originalname ?? null, createdById: userId } });
      await tx.timetableEntry.createMany({
        data: parsed.lectures.map((l) => {
          const mapping = mappings[l.groupLabel];
          return {
            batchId: batch.id, groupLabel: l.groupLabel, collegeId: mapping?.collegeId ?? null, departmentId: mapping?.departmentId ?? null,
            yearLevel: l.yearLevel, track: l.track, courseName: l.courseName, teacherNames: l.teacherNames, teacherKeys: l.teacherKeys,
            teacherIds: l.teacherKeys.map((k) => teacherIdByKey.get(k)).filter((id): id is string => Boolean(id)),
            roomName: l.roomName, day: l.day, slot: l.slot, startTime: l.startTime, endTime: l.endTime, sourceRow: l.sourceRow,
          };
        }),
      });
      return batch;
    });
    return { batchId: result.id, termLabel, imported: parsed.lectures.length, unmappedGroups: [...new Set(parsed.lectures.map((l) => l.groupLabel))].filter((label) => !mappings[label]?.collegeId), warnings: parsed.warnings.length };
  }

  private async activeBatch() {
    return this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } });
  }

  private shape(entries: Array<{ id: string; groupLabel: string; yearLevel: number; track: string | null; courseName: string; teacherNames: string[]; roomName: string | null; day: string; slot: number; startTime: string; endTime: string }>) {
    return entries.sort(entryOrder).map((e) => ({ id: e.id, groupLabel: e.groupLabel, yearLevel: e.yearLevel, track: e.track, courseName: e.courseName, teacherNames: e.teacherNames, roomName: e.roomName, day: e.day, slot: e.slot, startTime: e.startTime, endTime: e.endTime }));
  }

  // جدول المستخدم الحالي: طالب (كليته وسنته) و/أو مدرس مرتبط بحسابه.
  async mine(userId: string) {
    const batch = await this.activeBatch();
    const [student, teacher] = await Promise.all([
      this.prisma.student.findUnique({ where: { userId }, select: { id: true, collegeId: true, departmentId: true, academicYearId: true } }),
      this.prisma.teacher.findUnique({ where: { userId }, select: { id: true, name: true } }),
    ]);
    if (!batch) return { termLabel: null, student: null, teacher: null, studentEntries: [], teacherEntries: [], note: 'لم يُنشر البرنامج الأسبوعي بعد.' };
    let studentEntries: ReturnType<TimetableService['shape']> = [];
    let note: string | null = null;
    if (student) {
      const year = student.academicYearId ? await this.prisma.academicYear.findUnique({ where: { id: student.academicYearId }, select: { levelNumber: true, nameAr: true } }) : null;
      if (!student.collegeId || !year) note = 'بيانات كليتك أو سنتك الدراسية غير مكتملة في حسابك، فلا يمكن تحديد جدولك. راجع شؤون الطلاب.';
      else {
        // قسم الطالب (إن وُجد) يطابق مجموعات الأقسام، وإلا كل مجموعات كليته.
        const entries = await this.prisma.timetableEntry.findMany({
          where: { batchId: batch.id, yearLevel: year.levelNumber, collegeId: student.collegeId, OR: [{ departmentId: null }, ...(student.departmentId ? [{ departmentId: student.departmentId }] : [])] },
        });
        studentEntries = this.shape(entries);
        if (!entries.length) note = 'لا توجد محاضرات منشورة لكليتك وسنتك (قد لا تكون الجهة مربوطة بكليتك بعد).';
      }
    }
    let teacherEntries: ReturnType<TimetableService['shape']> = [];
    if (teacher) {
      const key = norm(teacher.name.replace(/^(?:(?:أ\.?\s*د\.?|ا\.?\s*د\.?|د\.?|أ\.?|ا\.?|م\.?)\s*)+/, ''));
      teacherEntries = this.shape(await this.prisma.timetableEntry.findMany({ where: { batchId: batch.id, OR: [{ teacherIds: { has: teacher.id } }, { teacherKeys: { has: key } }] } }));
    }
    return { termLabel: batch.termLabel, student: student ? { id: student.id } : null, teacher: teacher ? { id: teacher.id, name: teacher.name } : null, studentEntries, teacherEntries, note };
  }

  // للموظفين: الجهات والسنوات والمدرسون المتاحة.
  async meta() {
    const batch = await this.activeBatch();
    if (!batch) return { batch: null, groups: [], teachers: [] };
    const entries = await this.prisma.timetableEntry.findMany({ where: { batchId: batch.id }, select: { groupLabel: true, yearLevel: true, track: true, teacherNames: true, teacherKeys: true } });
    const groups = new Map<string, Set<string>>();
    const teachers = new Map<string, { key: string; name: string; lectures: number }>();
    for (const e of entries) {
      const set = groups.get(e.groupLabel) ?? new Set<string>(); set.add(`${e.yearLevel}|${e.track ?? ''}`); groups.set(e.groupLabel, set);
      e.teacherNames.forEach((name, i) => { const key = e.teacherKeys[i]; const cur = teachers.get(key) ?? { key, name, lectures: 0 }; cur.lectures += 1; teachers.set(key, cur); });
    }
    return {
      batch: { id: batch.id, termLabel: batch.termLabel, createdAt: batch.createdAt, lectures: entries.length },
      groups: [...groups].map(([label, set]) => ({ label, years: [...set].map((v) => { const [y, t] = v.split('|'); return { yearLevel: Number(y), track: t || null }; }).sort((a, b) => a.yearLevel - b.yearLevel || (a.track ?? '').localeCompare(b.track ?? '')) })),
      teachers: [...teachers.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    };
  }

  async browse(query: { group?: string; year?: string; track?: string; teacher?: string }) {
    const batch = await this.activeBatch();
    if (!batch) return { termLabel: null, entries: [] };
    const where: Record<string, unknown> = { batchId: batch.id };
    if (query.teacher) where.teacherKeys = { has: query.teacher };
    else {
      if (!query.group) throw new BadRequestException('اختر الجهة (كلية/قسم) أو المدرس.');
      where.groupLabel = query.group;
      if (query.year) where.yearLevel = Number(query.year);
      if (query.track !== undefined && query.track !== '') where.track = query.track;
    }
    return { termLabel: batch.termLabel, entries: this.shape(await this.prisma.timetableEntry.findMany({ where })) };
  }
}
