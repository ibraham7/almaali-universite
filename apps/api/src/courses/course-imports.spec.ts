import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { COURSE_IMPORT_HEADERS, CourseImportsService } from './course-imports.service.js';
import { runWithLanguage } from '../i18n/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const book = (rows: unknown[][], headers: readonly string[] = COURSE_IMPORT_HEADERS) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[...headers], ...rows]), 'Sheet1');
  return { buffer: Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })) };
};
const row = (code: string, name: string, credits: unknown, extra: Partial<Record<number, unknown>> = {}) => {
  const base: unknown[] = [code, name, '', credits, '', '', '', '', '', ''];
  for (const [index, value] of Object.entries(extra)) base[Number(index)] = value;
  return base;
};
const existing = (code: string, over: Record<string, unknown> = {}) => ({ id: `id-${code}`, code, nameAr: 'اسم قديم', nameEn: null, credits: 3, ects: null, type: 'THEORY', requirement: 'MANDATORY', description: null, status: 'ACTIVE', ...over });

function db(courses: unknown[] = [], edges: unknown[] = []) {
  const prisma: any = {
    course: { findMany: vi.fn().mockResolvedValue(courses), create: vi.fn(async ({ data }: any) => ({ id: `new-${data.code}` })), update: vi.fn().mockResolvedValue({}) },
    coursePrerequisite: { findMany: vi.fn().mockResolvedValue(edges), createMany: vi.fn(async ({ data }: any) => ({ count: data.length })) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  prisma.$transaction = vi.fn(async (work: (tx: unknown) => Promise<unknown>) => work(prisma));
  // after creating, the catalogue lookup inside the transaction returns everything known
  prisma.course.findMany.mockImplementation(async (args: any) => (args?.select?.id && !args?.select?.nameAr
    ? [...courses.map((c: any) => ({ id: c.id, code: c.code })), ...prisma.course.create.mock.calls.map((c: any) => ({ id: `new-${c[0].data.code}`, code: c[0].data.code }))]
    : courses));
  return prisma;
}
const service = (prisma: any) => new CourseImportsService(prisma as PrismaService);

describe('course import from Excel', () => {
  it('needs a real .xlsx with the code, name and credits columns, and reads Arabic digits', async () => {
    await expect(service(db()).preview(undefined, {})).rejects.toThrow('لم يتم رفع ملف');
    await expect(service(db()).preview({ buffer: Buffer.from('a,b\n1,2') }, {})).rejects.toThrow('ليس ملف Excel');
    await expect(service(db()).preview(book([['x']], ['عمود']), {})).rejects.toThrow('الأعمدة المطلوبة');
    const preview = await service(db()).preview(book([row('CS101', 'مقدمة', '٣')]), {});
    expect(preview.totals).toMatchObject({ rows: 1, new: 1, errors: 0 });
  });

  it('flags missing fields, bad credits, bad type/requirement/status, and duplicate codes inside the file', async () => {
    const result = await service(db()).preview(book([
      row('', 'بلا رمز', 3), row('A1', '', 3), row('A2', 'ساعات خاطئة', 0), row('A3', 'نوع', 3, { 5: 'x' }), row('A4', 'طبيعة', 3, { 6: 'ربما' }), row('A5', 'حالة', 3, { 8: 'قيد' }),
      row('D1', 'أول', 3), row('d1', 'مكرر', 3),
    ]), {});
    const messages = result.errors.map((e) => e.message).join('|');
    for (const part of ['رمز المقرر مطلوب', 'اسم المقرر مطلوب', 'الساعات', 'النوع', 'طبيعة المقرر', 'الحالة', 'مكرر في الملف']) expect(messages).toContain(part);
    expect(result.totals.errors).toBe(7);
    expect(result.totals.new).toBe(1);
  });

  it('existing codes are skipped unless updating is requested; an update lists the exact changes and ignores blank optional cells', async () => {
    const courses = [existing('CS101')];
    const file = book([row('CS101', 'اسم جديد', 4)]);
    expect((await service(db(courses)).preview(file, {})).totals).toMatchObject({ skipped: 1, new: 0 });
    const update = await service(db(courses)).preview(file, { updateExisting: true });
    expect(update.totals).toMatchObject({ update: 1 });
    expect(update.rows[0].changes.join(' ')).toContain('اسم المقرر: اسم قديم ← اسم جديد');
    expect(update.rows[0].changes.join(' ')).toContain('الساعات: 3 ← 4');
    expect(update.rows[0].changes.join(' ')).not.toContain('النوع');
    expect((await service(db(courses)).preview(book([row('CS101', 'اسم قديم', 3)]), { updateExisting: true })).totals.unchanged).toBe(1);
  });

  it('the English template can be filled in and imported back', async () => {
    const buffer = runWithLanguage('en', () => service(db()).template());
    const sheets = XLSX.read(buffer);
    expect(sheets.SheetNames).toEqual(['Courses', 'Instructions']);
    expect(JSON.stringify(XLSX.utils.sheet_to_json(sheets.Sheets.Instructions, { header: 1 }))).not.toMatch(/[\u0621-\u064A]/);
    const preview = await service(db()).preview({ buffer }, {});
    expect(preview.errors).toEqual([]);
    expect(preview.totals).toMatchObject({ rows: 2, new: 2, errors: 0 });
  });

  it('prerequisites must exist (catalogue or file), not be the course itself, and never form a cycle', async () => {
    const result = await service(db([existing('OLD')], [])).preview(book([
      row('A', 'أ', 3, { 9: 'OLD' }), row('B', 'ب', 3, { 9: 'A' }), row('C', 'ج', 3, { 9: 'ZZZ' }), row('D', 'د', 3, { 9: 'D' }),
      row('E', 'هـ', 3, { 9: 'F' }), row('F', 'و', 3, { 9: 'E' }),
    ]), {});
    const byCode = Object.fromEntries(result.rows.map((r) => [r.code, r.action]));
    expect(byCode).toMatchObject({ A: 'NEW', B: 'NEW', C: 'ERROR', D: 'ERROR' });
    expect(result.errors.map((e) => e.message).join('|')).toContain('غير موجود');
    expect(result.errors.map((e) => e.message).join('|')).toContain('لنفسه');
    expect(result.errors.map((e) => e.message).join('|')).toContain('حلقة');
    // a cycle through an existing edge is caught too
    const cyc = await service(db([existing('X')], [{ course: { code: 'X' }, prerequisite: { code: 'Y' } }, { course: { code: 'Y' }, prerequisite: { code: 'Z' } }])).preview(book([row('Z', 'ز', 3, { 9: 'X' })]), {});
    expect(cyc.errors.map((e) => e.message).join('|')).toContain('حلقة');
  });

  it('confirm refuses a file with errors unless invalid rows are skipped; it then creates, updates, adds prerequisites and audits', async () => {
    const courses = [existing('CS101')];
    const file = book([row('CS101', 'اسم جديد', 4), row('NEW1', 'جديد', 3, { 9: 'CS101' }), row('BAD', '', 3)]);
    const prisma = db(courses);
    await expect(service(prisma).confirm(file, 'u1', { updateExisting: true })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.course.create).not.toHaveBeenCalled();
    const result = await service(prisma).confirm(file, 'u1', { updateExisting: true, skipInvalid: true });
    expect(result).toMatchObject({ created: 1, updated: 1, prerequisitesAdded: 1, invalidRows: 1 });
    expect(prisma.course.create.mock.calls[0][0].data).toMatchObject({ code: 'NEW1', type: 'UNSPECIFIED', requirement: 'MANDATORY', status: 'ACTIVE' });
    expect(prisma.course.update).toHaveBeenCalledWith({ where: { id: 'id-CS101' }, data: expect.objectContaining({ nameAr: 'اسم جديد', credits: 4 }) });
    expect(prisma.coursePrerequisite.createMany).toHaveBeenCalledWith({ data: [{ courseId: 'new-NEW1', prerequisiteId: 'id-CS101' }], skipDuplicates: true });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'COURSES_IMPORTED', userId: 'u1' }) });
  });

  it('the downloadable template is itself a valid file for the importer', async () => {
    const template = service(db()).template();
    const result = await service(db()).preview({ buffer: template }, {});
    expect(result.totals).toMatchObject({ rows: 2, new: 2, errors: 0 });
    expect(result.rows[1].prerequisites).toEqual(['CS101']);
  });

  describe('plan links (college / department / program / year / semester / requirement type)', () => {
    const HEAD = [...COURSE_IMPORT_HEADERS];
    const linkRow = (code: string, over: Record<number, unknown> = {}) => {
      const base: unknown[] = [code, 'مقدمة', '', '3', '', '', '', '', '', '', 'كلية الهندسة', 'قسم الحاسوب', '', '', '1', '1', 'برنامج'];
      for (const [i, v] of Object.entries(over)) base[Number(i)] = v;
      return base;
    };
    const plan = (over: Record<string, unknown> = {}) => ({ id: 'plan1', programId: 'prog1', nameAr: 'خطة البرمجيات', status: 'DRAFT', versionNumber: 1, cohortYear: null, cohortToYear: null, academicYears: [{ id: 'y1', nameAr: 'السنة الأولى', levelNumber: 1, semesters: [{ id: 's1', nameAr: 'الفصل الأول', semesterNumber: 1 }, { id: 's2', nameAr: 'الفصل الثاني', semesterNumber: 2 }] }], ...over });
    function linkDb(over: { plans?: unknown[]; existingLinks?: unknown[]; programs?: unknown[] } = {}) {
      const prisma = db();
      prisma.college = { findMany: vi.fn().mockResolvedValue([{ id: 'c1', nameAr: 'كلية الهندسة' }, { id: 'c2', nameAr: 'كلية العلوم' }]) };
      prisma.department = { findMany: vi.fn().mockResolvedValue([{ id: 'd1', nameAr: 'قسم الحاسوب', collegeId: 'c1' }, { id: 'd2', nameAr: 'قسم الرياضيات', collegeId: 'c2' }]) };
      prisma.program = { findMany: vi.fn().mockResolvedValue(over.programs ?? [{ id: 'prog1', nameAr: 'بكالوريوس هندسة البرمجيات', collegeId: null, departmentId: 'd1', department: { collegeId: 'c1' } }, { id: 'prog2', nameAr: 'بكالوريوس الرياضيات', collegeId: null, departmentId: 'd2', department: { collegeId: 'c2' } }]) };
      prisma.studyPlan = { findMany: vi.fn().mockResolvedValue(over.plans ?? [plan(), plan({ id: 'plan2', programId: 'prog2', nameAr: 'خطة الرياضيات' })]) };
      prisma.studyPlanCourse = { findMany: vi.fn().mockResolvedValue(over.existingLinks ?? []), aggregate: vi.fn().mockResolvedValue({ _max: { priority: 4 } }), findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}) };
      return prisma;
    }

    it('links a new course to the draft plan of the program found by college and department', async () => {
      const prisma = linkDb();
      const preview = await service(prisma).preview(book([linkRow('CS101')], HEAD), {});
      expect(preview.errors).toEqual([]);
      expect(preview.linkPreview[0]).toMatchObject({ status: 'NEW' });
      expect(preview.linkPreview[0].text).toContain('بكالوريوس هندسة البرمجيات');
      expect(preview.totals).toMatchObject({ links: 1, new: 1 });
      const done = await service(prisma).confirm(book([linkRow('CS101')], HEAD), 'u1', {});
      expect(done.planLinksAdded).toBe(1);
      expect(prisma.studyPlanCourse.create).toHaveBeenCalledWith({ data: expect.objectContaining({ studyPlanId: 'plan1', academicYearId: 'y1', semesterId: 's1', courseId: 'new-CS101', priority: 5, category: 'PROGRAM', requirement: 'MANDATORY' }) });
    });

    it('the same course code may appear in several plans without repeating its definition', async () => {
      const prisma = linkDb();
      const rows = [linkRow('CS101'), linkRow('CS101', { 10: 'كلية العلوم', 11: 'قسم الرياضيات', 15: '2', 16: 'كلية' })];
      const preview = await service(prisma).preview(book(rows, HEAD), {});
      expect(preview.errors).toEqual([]);
      expect(preview.totals).toMatchObject({ new: 1, links: 2 });
      const done = await service(prisma).confirm(book(rows, HEAD), 'u1', {});
      expect(done).toMatchObject({ created: 1, planLinksAdded: 2 });
      expect(prisma.course.create).toHaveBeenCalledTimes(1);
    });

    it('rejects a repeated code with a different definition, or without link data', async () => {
      const prisma = linkDb();
      const diff = await service(prisma).preview(book([linkRow('CS101'), linkRow('CS101', { 1: 'اسم آخر', 10: 'كلية العلوم', 11: 'قسم الرياضيات' })], HEAD), {});
      expect(diff.errors[0].message).toContain('بتعريف مختلف');
      const bare = await service(prisma).preview(book([linkRow('CS101'), linkRow('CS101', { 10: '', 11: '', 14: '', 15: '', 16: '' })], HEAD), {});
      expect(bare.errors[0].message).toContain('التكرار مسموح فقط');
    });

    it('reports unknown college, locked plans and missing year/semester per row', async () => {
      const prisma = linkDb({ plans: [plan({ status: 'APPROVED' })] });
      const unknown = await service(prisma).preview(book([linkRow('A1', { 10: 'كلية غير موجودة' })], HEAD), {});
      expect(unknown.errors[0].message).toContain('غير موجودة');
      const locked = await service(prisma).preview(book([linkRow('A2')], HEAD), {});
      expect(locked.errors[0].message).toContain('معتمدة ومقفلة');
      const noSem = await service(prisma).preview(book([linkRow('A3', { 15: '' })], HEAD), {});
      expect(noSem.errors[0].column).toBe('الفصل');
      const badYear = await service(linkDb()).preview(book([linkRow('A4', { 14: '9' })], HEAD), {});
      expect(badYear.errors[0].message).toContain('غير موجودة في الخطة');
    });

    it('an existing link in an approved plan is accepted as already there (round trip of an export)', async () => {
      const prisma = linkDb({ plans: [plan({ status: 'APPROVED' })], existingLinks: [{ studyPlanId: 'plan1', academicYearId: 'y1', semesterId: 's1', courseId: 'id-CS101' }] });
      prisma.course.findMany.mockResolvedValue([existing('CS101', { nameAr: 'مقدمة' })]);
      const preview = await service(prisma).preview(book([linkRow('CS101')], HEAD), { updateExisting: true });
      expect(preview.errors).toEqual([]);
      expect(preview.linkPreview[0].status).toBe('EXISTS');
    });

    it('asks for the plan name when the program has several plans', async () => {
      const prisma = linkDb({ plans: [plan(), plan({ id: 'plan3', nameAr: 'خطة بديلة' })] });
      const preview = await service(prisma).preview(book([linkRow('A5')], HEAD), {});
      expect(preview.errors[0].message).toContain('أكثر من خطة');
      const picked = await service(prisma).preview(book([linkRow('A5', { 13: 'خطة بديلة' })], HEAD), {});
      expect(picked.errors).toEqual([]);
    });
  });
});
