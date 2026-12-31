import { exportCell } from '../i18n/display.js';
import { currentLanguage, tr, trTerm } from '../i18n/index.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeDigits } from '../students/student-data-validation.js';
import { planLabel } from '../study-plans/plan-status.js';

// استيراد المقررات (كتالوج المقررات) من Excel: معاينة ثم تأكيد. لا حذف نهائي: التحديث يعدّل الموجود، والمتطلبات السابقة تُضاف ولا تُزال.
export const MAX_COURSE_IMPORT_ROWS = 2000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

// أعمدة التعريف الأساسي للمقرر، ثم أعمدة الربط بالخطة (اختيارية): الكلية، القسم، البرنامج، الخطة، السنة، الفصل، نوع المتطلب.
export const COURSE_IMPORT_HEADERS = ['رمز المقرر', 'اسم المقرر', 'الاسم بالإنجليزية', 'الساعات المعتمدة', 'ECTS', 'النوع', 'طبيعة المقرر', 'الوصف', 'الحالة', 'المتطلبات السابقة', 'الكلية', 'القسم', 'البرنامج', 'الخطة', 'السنة', 'الفصل', 'نوع المتطلب'] as const;
type Key = 'code' | 'nameAr' | 'nameEn' | 'credits' | 'ects' | 'type' | 'requirement' | 'description' | 'status' | 'prerequisites' | 'college' | 'department' | 'program' | 'plan' | 'year' | 'semester' | 'category';
const ALIASES: Record<Key, string[]> = {
  code: ['رمز المقرر', 'رمز', 'الرمز', 'كود المقرر', 'كود', 'code', 'course code'],
  nameAr: ['اسم المقرر', 'اسم المقرر بالعربية', 'الاسم بالعربية', 'الاسم العربي', 'المقرر', 'namear', 'name', 'course name', 'arabic name'],
  nameEn: ['الاسم بالانجليزية', 'اسم المقرر بالانجليزية', 'الاسم الانجليزي', 'nameen', 'english name', 'name in english'],
  credits: ['الساعات المعتمدة', 'الساعات', 'عدد الساعات', 'ساعات', 'credits', 'credit hours'],
  ects: ['ects', 'رصيد ects', 'الرصيد الاوروبي'],
  type: ['النوع', 'نوع المقرر', 'type'],
  requirement: ['طبيعة المقرر', 'الطبيعة', 'اجباري اختياري', 'اجباري/اختياري', 'requirement', 'course nature'],
  description: ['الوصف', 'وصف المقرر', 'description'],
  status: ['الحالة', 'status'],
  prerequisites: ['المتطلبات السابقة', 'المتطلب السابق', 'المتطلبات', 'prerequisites'],
  college: ['الكلية', 'college'],
  department: ['القسم', 'department'],
  program: ['البرنامج', 'برنامج', 'program'],
  plan: ['الخطة', 'الخطة الدراسية', 'plan', 'study plan'],
  year: ['السنة', 'السنة الدراسية', 'المستوى', 'year', 'level'],
  semester: ['الفصل', 'الفصل الدراسي', 'semester'],
  category: ['نوع المتطلب', 'نوع المتطلب بالخطة', 'category', 'requirement type'],
};
const LINK_KEYS: Key[] = ['college', 'department', 'program', 'plan', 'year', 'semester', 'category'];
const REQUIRED: Key[] = ['code', 'nameAr', 'credits'];
const LABEL: Record<Key, string> = { code: 'رمز المقرر', nameAr: 'اسم المقرر', nameEn: 'الاسم بالإنجليزية', credits: 'الساعات', ects: 'ECTS', type: 'النوع', requirement: 'طبيعة المقرر', description: 'الوصف', status: 'الحالة', prerequisites: 'المتطلبات السابقة', college: 'الكلية', department: 'القسم', program: 'البرنامج', plan: 'الخطة', year: 'السنة', semester: 'الفصل', category: 'نوع المتطلب' };
const TYPE_LABEL: Record<string, string> = { THEORY: 'نظري', PRACTICAL: 'عملي', UNSPECIFIED: 'غير محدد' };
const REQ_LABEL: Record<string, string> = { MANDATORY: 'إجباري', ELECTIVE: 'اختياري' };
const CATEGORY_LABEL: Record<string, string> = { UNIVERSITY: 'جامعة', COLLEGE: 'كلية', PROGRAM: 'برنامج' };
type Category = 'UNIVERSITY' | 'COLLEGE' | 'PROGRAM';

export interface ImportFile { buffer: Buffer; originalname?: string }
export interface CourseRowError { rowNumber: number; code: string; column?: string; message: string }
export type RowAction = 'NEW' | 'UPDATE' | 'UNCHANGED' | 'SKIPPED' | 'ERROR';
export interface CoursePreviewRow { rowNumber: number; code: string; nameAr: string; action: RowAction; changes: string[]; prerequisites: string[] }
export type LinkStatus = 'NEW' | 'EXISTS' | 'ERROR';
export interface LinkPreviewRow { rowNumber: number; code: string; text: string; status: LinkStatus }
export interface CourseImportOptions { sheet?: string; updateExisting?: boolean; skipInvalid?: boolean }

interface Parsed {
  rowNumber: number; code: string; nameAr: string; nameEn?: string; credits: number; ects?: number | null; type?: 'THEORY' | 'PRACTICAL' | 'UNSPECIFIED'; requirement?: 'MANDATORY' | 'ELECTIVE';
  description?: string; status?: 'ACTIVE' | 'INACTIVE'; prerequisites: string[];
}
interface LinkRef { college: string; department: string; program: string; plan: string; year: string; semester: string; category?: Category }
interface LinkRow { rowNumber: number; code: string; ref: LinkRef; requirement?: 'MANDATORY' | 'ELECTIVE' }
interface ResolvedLink { row: LinkRow; planId: string; yearId: string | null; semesterId: string | null; text: string; existing: boolean }

const norm = (value: unknown) => String(value ?? '').toLowerCase().replace(/[ً-ٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s/]/gu, ' ').replace(/\s+/g, ' ').trim();
const ALIAS_INDEX = new Map<string, Key>(Object.entries(ALIASES).flatMap(([key, list]) => list.map((alias) => [norm(alias), key as Key] as const)));

@Injectable()
export class CourseImportsService {
  constructor(private readonly prisma: PrismaService) {}

  private cell(cell: XLSX.CellObject | undefined) {
    if (!cell || cell.v === undefined || cell.v === null) return '';
    if (typeof cell.v === 'number') return Number.isInteger(cell.v) ? String(cell.v) : String(cell.w ?? cell.v);
    return String(cell.v).trim();
  }

  private grid(file?: ImportFile, sheet?: string) {
    if (!file?.buffer?.length) throw new BadRequestException(tr('common:noFileWasUploadedChooseAnExcel'));
    if (file.buffer.length > MAX_FILE_BYTES) throw new BadRequestException(tr('academic:theFileIsLargerThan5Mb'));
    if (file.buffer.subarray(0, 2).toString() !== 'PK') throw new BadRequestException(tr('academic:theFileIsNotAnExcelXlsx'));
    let workbook: XLSX.WorkBook;
    try { workbook = XLSX.read(file.buffer, { type: 'buffer' }); } catch { throw new BadRequestException(tr('academic:theExcelFileCouldNotBeRead')); }
    const name = sheet && workbook.SheetNames.includes(sheet) ? sheet : workbook.SheetNames[0];
    const ws = workbook.Sheets[name];
    if (!ws?.['!ref']) throw new BadRequestException(tr('academic:theSheetIsEmpty'));
    const range = XLSX.utils.decode_range(ws['!ref']);
    const rows: string[][] = [];
    for (let r = range.s.r; r <= range.e.r; r += 1) {
      const row: string[] = [];
      for (let c = range.s.c; c <= range.e.c; c += 1) row.push(this.cell(ws[XLSX.utils.encode_cell({ r, c })]));
      rows.push(row);
    }
    return { sheetName: name, sheets: workbook.SheetNames, rows };
  }

  // الصف الأول الذي يحوي عمود الرمز واسم المقرر والساعات هو صف العناوين.
  private locate(rows: string[][]) {
    for (let index = 0; index < Math.min(rows.length, 15); index += 1) {
      const map = new Map<Key, number>();
      rows[index].forEach((value, column) => { const key = ALIAS_INDEX.get(norm(value)); if (key && !map.has(key)) map.set(key, column); });
      if (REQUIRED.every((key) => map.has(key))) return { headerRow: index, map };
    }
    const have = new Set<Key>();
    for (const row of rows.slice(0, 15)) row.forEach((value) => { const key = ALIAS_INDEX.get(norm(value)); if (key) have.add(key); });
    const missing = REQUIRED.filter((key) => !have.has(key)).map((key) => LABEL[key]);
    throw new BadRequestException(tr('academic:theHeaderRowWasNotFoundRequired', { v0: missing.length ? tr('academic:missingV0', { v0: missing.map((x) => trTerm(x)).join(tr('common:listSeparator')) }) : '' }));
  }

  private parse(rows: string[][]) {
    const { headerRow, map } = this.locate(rows);
    const errors: CourseRowError[] = [];
    const parsed: Parsed[] = [];
    const linkRows: LinkRow[] = [];
    const seen = new Map<string, number>();
    const firstByCode = new Map<string, Parsed>();
    const data = rows.slice(headerRow + 1).map((cells, offset) => ({ rowNumber: headerRow + offset + 2, cells })).filter((row) => row.cells.some((value) => value.trim() !== ''));
    if (data.length === 0) throw new BadRequestException(tr('academic:thereAreNoDataRowsBelowThe'));
    if (data.length > MAX_COURSE_IMPORT_ROWS) throw new BadRequestException(tr('academic:theMaximumIsV0RowsPerFile', { v0: MAX_COURSE_IMPORT_ROWS }));
    const get = (cells: string[], key: Key) => normalizeDigits((cells[map.get(key) ?? -1] ?? '').normalize('NFKC').trim());
    for (const { rowNumber, cells } of data) {
      const fail = (column: Key, message: string) => errors.push({ rowNumber, code: get(cells, 'code'), column: trTerm(LABEL[column]), message });
      const before = errors.length;
      const code = get(cells, 'code');
      const nameAr = get(cells, 'nameAr').replace(/\s+/g, ' ');
      if (!code) fail('code', tr('academic:theCourseCodeIsRequired')); else if (code.length > 50 || /[\u0000-\u001f]/.test(code)) fail('code', tr('academic:theCourseCodeIsNotValidUp'));
      if (!nameAr) fail('nameAr', tr('academic:theCourseNameIsRequired')); else if (nameAr.length > 255) fail('nameAr', tr('academic:theCourseNameIsLongerThan255'));
      const key = code.toLowerCase();
      // الرمز نفسه يتكرر في الملف عمداً عندما يُدرج المقرر في أكثر من خطة، بشرط أن يتطابق تعريفه الأساسي وأن يكون للصف المكرر بيانات ربط.
      let duplicateOf: Parsed | undefined;
      if (code) {
        if (seen.has(key)) {
          duplicateOf = firstByCode.get(key);
          const hasLinkCells = LINK_KEYS.some((k) => k !== 'category' && get(cells, k));
          if (!duplicateOf) fail('code', tr('academic:theCodeIsRepeatedInTheFile', { v0: seen.get(key) }));
          else if (!hasLinkCells) fail('code', tr('academic:theCodeIsRepeatedInTheFile2', { v0: seen.get(key) }));
          else if (duplicateOf.nameAr !== nameAr || String(duplicateOf.credits) !== String(Number(get(cells, 'credits')))) fail('code', tr('academic:theCodeIsRepeatedWithADefinition', { v0: seen.get(key) }));
        } else seen.set(key, rowNumber);
      }
      const creditsRaw = get(cells, 'credits');
      const credits = Number(creditsRaw);
      if (!creditsRaw) fail('credits', tr('common:theNumberOfHoursIsRequired')); else if (!Number.isInteger(credits) || credits < 1 || credits > 30) fail('credits', tr('academic:hoursAWholeNumberFrom1To'));
      const row: Parsed = { rowNumber, code, nameAr, credits, prerequisites: [] };
      const nameEn = get(cells, 'nameEn');
      if (nameEn) { if (nameEn.length > 255) fail('nameEn', tr('academic:theNameInEnglishIsLongerThan')); else row.nameEn = nameEn; }
      const ectsRaw = get(cells, 'ects');
      if (ectsRaw) { const ects = Number(ectsRaw); if (!Number.isFinite(ects) || ects < 0 || ects > 100) fail('ects', tr('academic:ectsANumberFrom0To100')); else row.ects = ects; }
      const type = norm(get(cells, 'type'));
      if (type) {
        if (['نظري', 'نظريه', 'theory', 'theoretical'].includes(type)) row.type = 'THEORY';
        else if (['عملي', 'عمليه', 'practical'].includes(type)) row.type = 'PRACTICAL';
        else if (['غير محدد', 'unspecified', 'not specified'].includes(type)) row.type = 'UNSPECIFIED';
        else fail('type', tr('academic:typeTheoryPracticalOrUnspecified'));
      }
      const requirement = norm(get(cells, 'requirement'));
      if (requirement) {
        if (['اجباري', 'اجباريه', 'mandatory'].includes(requirement)) row.requirement = 'MANDATORY';
        else if (['اختياري', 'اختياريه', 'elective'].includes(requirement)) row.requirement = 'ELECTIVE';
        else fail('requirement', tr('academic:courseNatureMandatoryOrElective'));
      }
      const description = get(cells, 'description');
      if (description) { if (description.length > 2000) fail('description', tr('academic:theDescriptionIsLongerThan2000Characters')); else row.description = description; }
      const status = norm(get(cells, 'status'));
      if (status) {
        if (['فعال', 'فعاله', 'active', 'نعم'].includes(status)) row.status = 'ACTIVE';
        else if (['غير فعال', 'غير فعاله', 'موقوف', 'inactive', 'لا'].includes(status)) row.status = 'INACTIVE';
        else fail('status', tr('academic:statusActiveOrInactive'));
      }
      row.prerequisites = [...new Set(get(cells, 'prerequisites').split(/[,،;؛|\n]+/).map((value) => value.trim()).filter(Boolean))];
      const categoryRaw = norm(get(cells, 'category'));
      let category: Category | undefined;
      if (categoryRaw) {
        if (['جامعه', 'متطلب جامعه', 'university'].includes(categoryRaw)) category = 'UNIVERSITY';
        else if (['كليه', 'متطلب كليه', 'college'].includes(categoryRaw)) category = 'COLLEGE';
        else if (['برنامج', 'متطلب برنامج', 'تخصص', 'program'].includes(categoryRaw)) category = 'PROGRAM';
        else fail('category', tr('academic:requirementTypeUniversityCollegeOrProgram'));
      }
      const ref: LinkRef = { college: get(cells, 'college'), department: get(cells, 'department'), program: get(cells, 'program'), plan: get(cells, 'plan'), year: get(cells, 'year'), semester: get(cells, 'semester'), category };
      const hasLink = LINK_KEYS.some((k) => k !== 'category' && ref[k as keyof LinkRef]);
      // المستوى والفصل فارغان معاً = يُضاف المقرر إلى الخطة ويوزَّع لاحقاً. واحد منهما وحده خطأ.
      if (hasLink && Boolean(ref.year) !== Boolean(ref.semester)) fail(ref.year ? 'semester' : 'year', tr('academic:setBothLevelAndSemester'));
      if (hasLink && !ref.college && !ref.program) fail('college', tr('academic:setTheCollegeOrProgramToLink'));
      if (errors.length === before) {
        if (duplicateOf) duplicateOf.prerequisites = [...new Set([...duplicateOf.prerequisites, ...row.prerequisites])];
        else { parsed.push(row); firstByCode.set(key, row); }
        if (hasLink) linkRows.push({ rowNumber, code, ref, requirement: row.requirement });
      }
    }
    return { parsed, linkRows, errors, headerRow, totalRows: data.length };
  }

  // يحلّ أعمدة الربط إلى (خطة، مستوى، فصل). الربط يتم مع إصدار مسودة فقط؛ الخطة المعتمدة مقفلة (يُقبل صف مطابق لربط موجود فيها دون أي تغيير).
  private async resolveLinks(linkRows: LinkRow[], existingCourseIds: Map<string, string>) {
    const errors: CourseRowError[] = [];
    const resolved: ResolvedLink[] = [];
    const preview: LinkPreviewRow[] = [];
    if (linkRows.length === 0) return { errors, resolved, preview };
    const [colleges, departments, programs, plans] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.department.findMany({ select: { id: true, nameAr: true, collegeId: true } }),
      this.prisma.program.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, collegeId: true, departmentId: true, department: { select: { collegeId: true } } } }),
      this.prisma.studyPlan.findMany({ where: { status: { in: ['DRAFT', 'APPROVED'] } }, select: { id: true, programId: true, nameAr: true, status: true, versionNumber: true, cohortYear: true, cohortToYear: true, academicYears: { select: { id: true, nameAr: true, levelNumber: true, semesters: { select: { id: true, nameAr: true, semesterNumber: true } } } } } }),
    ]);
    const existing = await this.prisma.studyPlanCourse.findMany({ where: { studyPlanId: { in: plans.map((plan) => plan.id) }, status: 'ACTIVE' }, select: { studyPlanId: true, academicYearId: true, semesterId: true, courseId: true } });
    // مفتاح بلا فصل: المقرر موجود في الخطة أينما كان مكانه.
    const anywhere = new Set(existing.map((e) => `${e.studyPlanId}|${e.courseId}`));
    const existingKeys = new Set(existing.map((e) => `${e.studyPlanId}|${e.academicYearId}|${e.semesterId}|${e.courseId}`));
    const seenLinks = new Map<string, number>();

    for (const row of linkRows) {
      const fail = (column: Key, message: string) => { errors.push({ rowNumber: row.rowNumber, code: row.code, column: trTerm(LABEL[column]), message }); preview.push({ rowNumber: row.rowNumber, code: row.code, text: message, status: 'ERROR' }); };
      const { ref } = row;
      const college = ref.college ? colleges.find((c) => norm(c.nameAr) === norm(ref.college)) : undefined;
      if (ref.college && !college) { fail('college', tr('academic:theCollegeCollegeDoesNotExistIn', { college: ref.college })); continue; }
      let department: (typeof departments)[number] | undefined;
      if (ref.department) {
        const list = departments.filter((d) => norm(d.nameAr) === norm(ref.department) && (!college || d.collegeId === college.id));
        if (list.length === 0) { fail('department', tr('academic:theDepartmentDepartmentDoesNotExistV1', { department: ref.department, v1: college ? tr('academic:inNamear', { nameAr: college.nameAr }) : '' })); continue; }
        if (list.length > 1) { fail('department', tr('academic:theDepartmentNameDepartmentIsRepeatedSet', { department: ref.department })); continue; }
        department = list[0];
      }
      const candidates = programs.filter((p) => {
        const programCollege = p.collegeId ?? p.department?.collegeId ?? null;
        if (college && programCollege !== college.id) return false;
        if (department && p.departmentId !== department.id) return false;
        if (ref.program && norm(p.nameAr) !== norm(ref.program)) return false;
        return true;
      });
      if (candidates.length === 0) { fail('program', tr('academic:noProgramMatchesTheCollegeDepartmentAnd')); continue; }
      if (candidates.length > 1) { fail('program', tr('academic:moreThanOneProgramMatchesTheDetails')); continue; }
      const program = candidates[0];
      const programPlans = plans.filter((plan) => plan.programId === program.id);
      let chosen = programPlans;
      if (ref.plan) {
        chosen = programPlans.filter((plan) => norm(plan.nameAr) === norm(ref.plan) || norm(planLabel(plan)) === norm(ref.plan));
        if (chosen.length > 1) chosen = chosen.filter((plan) => plan.status === 'DRAFT');
      } else {
        chosen = programPlans.filter((plan) => plan.status === 'DRAFT');
        if (chosen.length === 0) chosen = programPlans.filter((plan) => plan.status === 'APPROVED');
      }
      if (chosen.length === 0) { fail('plan', tr('academic:thereIsNoPlanV0ForThe', { v0: ref.plan ? tr('academic:namedPlan', { plan: ref.plan }) : '', nameAr: program.nameAr })); continue; }
      if (chosen.length > 1) { fail('plan', tr('academic:theProgramNamearHasMoreThanOne', { nameAr: program.nameAr })); continue; }
      const plan = chosen[0];
      const wantedYear = normalizeDigits(ref.year);
      const later = !ref.year && !ref.semester;
      const year = later ? null : plan.academicYears.find((y) => (/^\d+$/.test(wantedYear) ? y.levelNumber === Number(wantedYear) : norm(y.nameAr) === norm(ref.year)));
      if (year === undefined) { fail('year', tr('academic:theYearYearDoesNotExistIn', { year: ref.year, nameAr: plan.nameAr })); continue; }
      const wantedSemester = normalizeDigits(ref.semester);
      const semester = year === null ? null : year.semesters.find((x) => (/^\d+$/.test(wantedSemester) ? x.semesterNumber === Number(wantedSemester) : norm(x.nameAr) === norm(ref.semester)));
      if (semester === undefined) { fail('semester', tr('academic:theSemesterSemesterDoesNotExistIn', { semester: ref.semester, nameAr: year?.nameAr ?? '' })); continue; }

      const courseId = existingCourseIds.get(row.code.toLowerCase());
      const isExisting = !!courseId && (semester ? existingKeys.has(`${plan.id}|${year!.id}|${semester.id}|${courseId}`) : anywhere.has(`${plan.id}|${courseId}`));
      const programCollegeId = program.collegeId ?? program.department?.collegeId ?? null;
      const collegeName = colleges.find((c) => c.id === programCollegeId)?.nameAr;
      const departmentName = departments.find((d) => d.id === program.departmentId)?.nameAr;
      const text = [collegeName, departmentName, program.nameAr, planLabel(plan), ...(semester ? [year!.nameAr, semester.nameAr] : [tr('academic:notPlacedYet')])].filter(Boolean).join(' › ');
      if (!isExisting && plan.status !== 'DRAFT') { fail('plan', tr('academic:thePlanNamearIsApprovedAndLocked', { nameAr: plan.nameAr })); continue; }
      const dedupe = `${row.code.toLowerCase()}|${plan.id}|${semester?.id ?? ''}`;
      if (seenLinks.has(dedupe)) { fail('semester', tr('academic:theSameLinkIsRepeatedInThe', { v0: seenLinks.get(dedupe) })); continue; }
      seenLinks.set(dedupe, row.rowNumber);
      resolved.push({ row, planId: plan.id, yearId: year?.id ?? null, semesterId: semester?.id ?? null, text, existing: isExisting });
      preview.push({ rowNumber: row.rowNumber, code: row.code, text: `${text}${row.ref.category ? ` (${CATEGORY_LABEL[row.ref.category]})` : ''}`, status: isExisting ? 'EXISTS' : 'NEW' });
    }
    return { errors, resolved, preview };
  }

  // يقارن بالكتالوج الحالي ويقرر لكل صف: جديد، تحديث، بلا تغيير، متجاوز (موجود ولم يُطلب التحديث)، أو خطأ (متطلب غير موجود أو حلقة).
  private async plan(file: ImportFile | undefined, options: CourseImportOptions) {
    const { sheetName, sheets, rows } = this.grid(file, options.sheet);
    const { parsed, linkRows, errors, totalRows } = this.parse(rows);
    const existing = await this.prisma.course.findMany({ select: { id: true, code: true, nameAr: true, nameEn: true, credits: true, ects: true, type: true, requirement: true, description: true, status: true } });
    const byCode = new Map(existing.map((course) => [course.code.toLowerCase(), course]));
    const fileCodes = new Map(parsed.map((row) => [row.code.toLowerCase(), row]));
    const bad = new Set(errors.map((error) => error.rowNumber));
    const out: CoursePreviewRow[] = [];

    const edges = new Map<string, Set<string>>();
    const link = (from: string, to: string) => { const set = edges.get(from) ?? new Set(); set.add(to); edges.set(from, set); };
    for (const edge of await this.prisma.coursePrerequisite.findMany({ select: { course: { select: { code: true } }, prerequisite: { select: { code: true } } } })) link(edge.course.code.toLowerCase(), edge.prerequisite.code.toLowerCase());

    const decisions: Array<{ row: Parsed; action: RowAction; changes: string[]; found?: (typeof existing)[number] }> = [];
    for (const row of parsed) {
      const found = byCode.get(row.code.toLowerCase());
      let action: RowAction = 'NEW';
      const changes: string[] = [];
      if (found) {
        if (!options.updateExisting) action = 'SKIPPED';
        else {
          const diffs: Array<[Key, unknown, unknown]> = [['nameAr', found.nameAr, row.nameAr], ['credits', found.credits, row.credits]];
          if (row.nameEn !== undefined) diffs.push(['nameEn', found.nameEn ?? '', row.nameEn]);
          if (row.ects !== undefined) diffs.push(['ects', found.ects === null ? '' : Number(found.ects), row.ects]);
          if (row.type) diffs.push(['type', found.type, row.type]);
          if (row.requirement) diffs.push(['requirement', found.requirement, row.requirement]);
          if (row.description !== undefined) diffs.push(['description', found.description ?? '', row.description]);
          if (row.status) diffs.push(['status', found.status, row.status]);
          for (const [key, before, after] of diffs) if (String(before) !== String(after)) changes.push(`${LABEL[key]}: ${key === 'type' ? TYPE_LABEL[String(before)] : key === 'requirement' ? REQ_LABEL[String(before)] : String(before) || '—'} ← ${key === 'type' ? TYPE_LABEL[String(after)] : key === 'requirement' ? REQ_LABEL[String(after)] : String(after) || '—'}`);
          action = changes.length ? 'UPDATE' : 'UNCHANGED';
        }
      }
      decisions.push({ row, action, changes, found });
    }

    // المتطلبات: كل رمز يجب أن يكون موجودًا بالكتالوج أو بالملف، ولا يكون المقرر متطلبًا لنفسه، ولا تتشكل حلقة.
    const newEdges: Array<[string, string, number]> = [];
    for (const decision of decisions) {
      if (decision.action === 'SKIPPED') continue;
      const key = decision.row.code.toLowerCase();
      for (const raw of decision.row.prerequisites) {
        const target = raw.toLowerCase();
        if (target === key) { errors.push({ rowNumber: decision.row.rowNumber, code: decision.row.code, column: trTerm(LABEL.prerequisites), message: tr('academic:aCourseCannotBeItsOwnPrerequisite') }); decision.action = 'ERROR'; continue; }
        const inFile = fileCodes.get(target);
        if (!byCode.has(target) && !inFile) { errors.push({ rowNumber: decision.row.rowNumber, code: decision.row.code, column: trTerm(LABEL.prerequisites), message: tr('academic:thePrerequisiteRawExistsNeitherInThe', { raw }) }); decision.action = 'ERROR'; continue; }
        if (inFile && (bad.has(inFile.rowNumber))) { errors.push({ rowNumber: decision.row.rowNumber, code: decision.row.code, column: trTerm(LABEL.prerequisites), message: tr('academic:theRowOfThePrerequisiteRawIn', { raw }) }); decision.action = 'ERROR'; continue; }
        newEdges.push([key, target, decision.row.rowNumber]);
      }
    }
    for (const [from, to] of newEdges) link(from, to);
    const reaches = (start: string, goal: string) => {
      const stack = [start]; const visited = new Set<string>();
      while (stack.length) { const node = stack.pop()!; if (node === goal) return true; if (visited.has(node)) continue; visited.add(node); for (const next of edges.get(node) ?? []) stack.push(next); }
      return false;
    };
    for (const [from, to, rowNumber] of newEdges) {
      if (reaches(to, from)) {
        const decision = decisions.find((item) => item.row.rowNumber === rowNumber)!;
        if (decision.action !== 'ERROR') { errors.push({ rowNumber, code: decision.row.code, column: trTerm(LABEL.prerequisites), message: tr('academic:thePrerequisiteToItselfDependsOnThis', { to }) }); decision.action = 'ERROR'; }
      }
    }

    const links = await this.resolveLinks(linkRows.filter((row) => !bad.has(row.rowNumber)), new Map(existing.map((course) => [course.code.toLowerCase(), course.id])));
    errors.push(...links.errors);
    const errorRows = new Set(errors.map((error) => error.rowNumber));
    for (const decision of decisions) out.push({ rowNumber: decision.row.rowNumber, code: decision.row.code, nameAr: decision.row.nameAr, action: errorRows.has(decision.row.rowNumber) ? 'ERROR' : decision.action, changes: decision.changes, prerequisites: decision.row.prerequisites });
    for (const error of errors) if (!out.some((row) => row.rowNumber === error.rowNumber)) out.push({ rowNumber: error.rowNumber, code: error.code, nameAr: '', action: 'ERROR', changes: [], prerequisites: [] });
    out.sort((a, b) => a.rowNumber - b.rowNumber);
    const count = (action: RowAction) => out.filter((row) => row.action === action).length;
    return {
      sheet: sheetName, sheets, decisions, resolvedLinks: links.resolved, linkPreview: links.preview.sort((a, b) => a.rowNumber - b.rowNumber), rows: out, errors: errors.sort((a, b) => a.rowNumber - b.rowNumber),
      totals: { rows: totalRows, links: links.preview.filter((l) => l.status === 'NEW').length, linksExisting: links.preview.filter((l) => l.status === 'EXISTS').length, new: count('NEW'), update: count('UPDATE'), unchanged: count('UNCHANGED'), skipped: count('SKIPPED'), errors: new Set(errors.map((e) => e.rowNumber)).size },
    };
  }

  async preview(file: ImportFile | undefined, options: CourseImportOptions) {
    const { decisions: _decisions, resolvedLinks: _links, rows, ...rest } = await this.plan(file, options);
    void _decisions; void _links;
    return { ...rest, rows: rows.slice(0, 400), truncated: rows.length > 400 };
  }

  async confirm(file: ImportFile | undefined, userId: string, options: CourseImportOptions) {
    const plan = await this.plan(file, options);
    if (plan.errors.length > 0 && !options.skipInvalid) throw new BadRequestException(tr('academic:rowsWithErrorsInTheFileErrors', { errors: plan.totals.errors }));
    const actionable = plan.decisions.filter((decision) => ['NEW', 'UPDATE'].includes(decision.action) || (decision.action === 'UNCHANGED' && decision.row.prerequisites.length > 0));
    const errorRows = new Set(plan.errors.map((error) => error.rowNumber));
    const work = actionable.filter((decision) => !errorRows.has(decision.row.rowNumber));
    const linkWork = plan.resolvedLinks.filter((link) => !link.existing && !errorRows.has(link.row.rowNumber));
    if (work.length === 0 && linkWork.length === 0) throw new BadRequestException(tr('academic:nothingToImportEveryRowEitherExists'));
    const result = await this.prisma.$transaction(async (tx) => {
      const ids = new Map<string, string>();
      let created = 0; let updated = 0;
      for (const { row, action, found } of work) {
        if (action === 'NEW') {
          const course = await tx.course.create({ data: { code: row.code, nameAr: row.nameAr, nameEn: row.nameEn ?? null, credits: row.credits, ects: row.ects ?? null, type: row.type ?? 'UNSPECIFIED', requirement: row.requirement ?? 'MANDATORY', description: row.description ?? null, status: row.status ?? 'ACTIVE' }, select: { id: true } });
          ids.set(row.code.toLowerCase(), course.id); created += 1;
        } else if (found) {
          ids.set(row.code.toLowerCase(), found.id);
          if (action === 'UPDATE') {
            await tx.course.update({ where: { id: found.id }, data: { nameAr: row.nameAr, credits: row.credits, ...(row.nameEn !== undefined ? { nameEn: row.nameEn } : {}), ...(row.ects !== undefined ? { ects: row.ects } : {}), ...(row.type ? { type: row.type } : {}), ...(row.requirement ? { requirement: row.requirement } : {}), ...(row.description !== undefined ? { description: row.description } : {}), ...(row.status ? { status: row.status } : {}) } });
            updated += 1;
          }
        }
      }
      const codeToId = new Map((await tx.course.findMany({ select: { id: true, code: true } })).map((course) => [course.code.toLowerCase(), course.id]));
      const links: Array<{ courseId: string; prerequisiteId: string }> = [];
      for (const { row } of work) {
        const courseId = codeToId.get(row.code.toLowerCase());
        for (const raw of row.prerequisites) { const prerequisiteId = codeToId.get(raw.toLowerCase()); if (courseId && prerequisiteId) links.push({ courseId, prerequisiteId }); }
      }
      const added = links.length ? await tx.coursePrerequisite.createMany({ data: links, skipDuplicates: true }) : { count: 0 };

      // ربط المقررات بالخطط (مسودات فقط): الأولوية التالية في الفصل، والمقرر المُزال سابقاً من الفصل يُستعاد.
      let linked = 0;
      const nextPriority = new Map<string, number>();
      for (const link of linkWork) {
        const courseId = codeToId.get(link.row.code.toLowerCase());
        if (!courseId) continue;
        // المقرر مضاف إلى الخطة وينتظر التوزيع: يُنقل إلى الفصل المذكور في الملف بدل أن يتكرر.
        const active = await tx.studyPlanCourse.findFirst({ where: { studyPlanId: link.planId, courseId, status: 'ACTIVE', ...(link.semesterId ? { semesterId: null } : {}) }, select: { id: true } });
        if (active && !link.semesterId) continue;
        const slot = `${link.planId}|${link.semesterId ?? ''}`;
        if (!nextPriority.has(slot)) {
          const top = await tx.studyPlanCourse.aggregate({ where: { studyPlanId: link.planId, academicYearId: link.yearId, semesterId: link.semesterId, status: 'ACTIVE' }, _max: { priority: true } });
          nextPriority.set(slot, top._max.priority ?? 0);
        }
        const priority = (nextPriority.get(slot) ?? 0) + 1;
        nextPriority.set(slot, priority);
        const requirement = link.row.requirement ?? 'MANDATORY';
        const category = link.row.ref.category ?? null;
        if (active) {
          // صف مُزال من الفصل نفسه يحجز مكان المقرر، فيُفرَّغ مكانه ويبقى محفوظاً.
          await tx.studyPlanCourse.updateMany({ where: { studyPlanId: link.planId, semesterId: link.semesterId, courseId, status: 'REMOVED' }, data: { academicYearId: null, semesterId: null } });
          await tx.studyPlanCourse.update({ where: { id: active.id }, data: { academicYearId: link.yearId, semesterId: link.semesterId, priority } });
          linked += 1;
          continue;
        }
        const removed = await tx.studyPlanCourse.findFirst({ where: { studyPlanId: link.planId, academicYearId: link.yearId, semesterId: link.semesterId, courseId, status: 'REMOVED' }, select: { id: true } });
        if (removed) await tx.studyPlanCourse.update({ where: { id: removed.id }, data: { status: 'ACTIVE', priority, requirement, category, removedAt: null, removedById: null, removeReason: null } });
        else await tx.studyPlanCourse.create({ data: { studyPlanId: link.planId, academicYearId: link.yearId, semesterId: link.semesterId, courseId, priority, requirement, category, status: 'ACTIVE' } });
        linked += 1;
      }
      await tx.auditLog.create({ data: { action: 'COURSES_IMPORTED', entity: 'Course', userId, details: JSON.stringify({ created, updated, prerequisitesAdded: added.count, planLinksAdded: linked, skippedInvalid: errorRows.size, codes: work.map((item) => item.row.code).slice(0, 300) }) } });
      return { created, updated, prerequisitesAdded: added.count, planLinksAdded: linked };
    });
    return { ...result, skippedExisting: plan.totals.skipped, unchanged: plan.totals.unchanged, invalidRows: errorRows.size };
  }

  // تصدير الكتالوج بنفس أعمدة الاستيراد: صف لكل (مقرر × خطة مرتبطة)، فيظهر المقرر مع كليته وقسمه وخطته وسنته وفصله ونوع متطلبه. مقرر بلا خطة يظهر صفاً واحداً بأعمدة الربط فارغة.
  async export(): Promise<Buffer> {
    const courses = await this.prisma.course.findMany({
      orderBy: { code: 'asc' },
      select: {
        code: true, nameAr: true, nameEn: true, credits: true, ects: true, type: true, requirement: true, description: true, status: true,
        prerequisites: { select: { prerequisite: { select: { code: true } } } },
        planCourses: {
          where: { status: 'ACTIVE' },
          orderBy: [{ studyPlan: { nameAr: 'asc' } }, { academicYear: { levelNumber: 'asc' } }, { semester: { semesterNumber: 'asc' } }, { priority: 'asc' }],
          select: {
            requirement: true, category: true,
            studyPlan: { select: { nameAr: true, status: true, versionNumber: true, cohortYear: true, cohortToYear: true, program: { select: { nameAr: true, college: { select: { nameAr: true } }, department: { select: { nameAr: true, college: { select: { nameAr: true } } } } } } } },
            academicYear: { select: { nameAr: true, levelNumber: true } },
            semester: { select: { nameAr: true, semesterNumber: true } },
          },
        },
      },
    });
    const header = [...(COURSE_IMPORT_HEADERS as unknown as string[]), 'حالة الخطة'];
    const rows: string[][] = [header];
    const PLAN_STATUS: Record<string, string> = { DRAFT: 'مسودة', APPROVED: 'معتمدة', SUPERSEDED: 'قديمة' };
    for (const course of courses) {
      const base = [course.code, course.nameAr, course.nameEn ?? '', String(course.credits), course.ects === null ? '' : String(Number(course.ects)), TYPE_LABEL[course.type] ?? '', REQ_LABEL[course.requirement] ?? '', course.description ?? '', course.status === 'ACTIVE' ? 'فعّال' : 'غير فعّال', course.prerequisites.map((p) => p.prerequisite.code).join('، ')];
      if (course.planCourses.length === 0) { rows.push([...base, '', '', '', '', '', '', '', '']); continue; }
      for (const link of course.planCourses) {
        const program = link.studyPlan.program;
        const college = program.college?.nameAr ?? program.department?.college?.nameAr ?? '';
        rows.push([...base, college, program.department?.nameAr ?? '', program.nameAr, planLabel(link.studyPlan), link.academicYear ? String(link.academicYear.levelNumber) : '', link.semester ? String(link.semester.semesterNumber) : '', link.category ? CATEGORY_LABEL[link.category] : '', PLAN_STATUS[link.studyPlan.status] ?? '']);
      }
      // طبيعة المقرر داخل الخطة (إجباري/اختياري) قد تختلف عن العامة؛ نعرضها في عمود طبيعة المقرر للصف نفسه.
      const start = rows.length - course.planCourses.length;
      course.planCourses.forEach((link, index) => { rows[start + index][6] = REQ_LABEL[link.requirement] ?? rows[start + index][6]; });
    }
    const workbook = XLSX.utils.book_new();
    // أسماء المقررات والخطط تبقى كما أُدخلت: الملف يعود إلى الاستيراد.
    const FIXED = new Set([5, 6, 8, 16, 17]);
    const sheet = XLSX.utils.aoa_to_sheet(rows.map((row, index) => row.map((cell, column) => (index === 0 || FIXED.has(column) ? exportCell(cell) : cell))));
    sheet['!cols'] = [14, 34, 34, 18, 8, 12, 14, 40, 12, 26, 24, 24, 26, 34, 8, 8, 14, 12].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, sheet, exportCell('المقررات'));
    workbook.Workbook = { Views: [{ RTL: currentLanguage() === 'ar' }] };
    return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
  }

  // قالب جاهز: ورقة المقررات بمثالين، وورقة تعليمات.
  template(): Buffer {
    const sample = [
      COURSE_IMPORT_HEADERS as unknown as string[],
      ['CS101', 'مقدمة في البرمجة', 'Introduction to Programming', '3', '5', 'نظري', 'إجباري', 'مدخل إلى أساسيات البرمجة', 'فعّال', '', '', '', '', '', '', '', ''],
      ['CS102', 'مختبر البرمجة', 'Programming Lab', '1', '2', 'عملي', 'إجباري', '', 'فعّال', 'CS101', '', '', '', '', '', '', ''],
    ];
    const help = [
      ['الحقل', 'مطلوب؟', 'القيم / الملاحظات'],
      ['رمز المقرر', 'نعم', 'فريد لكل مقرر (حتى 50 حرفًا). إن كان موجودًا بالنظام يُتجاوز أو يُحدَّث حسب خيار الاستيراد.'],
      ['اسم المقرر', 'نعم', 'بالعربية (حتى 255 حرفًا).'],
      ['الاسم بالإنجليزية', 'لا', ''],
      ['الساعات المعتمدة', 'نعم', 'رقم صحيح من 1 إلى 30.'],
      ['ECTS', 'لا', 'رقم من 0 إلى 100.'],
      ['النوع', 'لا', 'نظري أو عملي أو غير محدد (الافتراضي: غير محدد).'],
      ['طبيعة المقرر', 'لا', 'إجباري أو اختياري (الافتراضي: إجباري).'],
      ['الوصف', 'لا', ''],
      ['الحالة', 'لا', 'فعّال أو غير فعّال (الافتراضي: فعّال).'],
      ['المتطلبات السابقة', 'لا', 'رموز مقررات مفصولة بفاصلة، ويجب أن تكون موجودة بالنظام أو بنفس الملف. تُضاف المتطلبات ولا تُحذف عبر الاستيراد.'],
      ['— أعمدة الربط بالخطة (اختيارية) —', '', 'اتركها فارغة لاستيراد تعريف المقرر فقط. هذه ليست خصائص ثابتة للمقرر: هي بيانات ربطه بالخطة الدراسية. عند تعبئتها يُربط المقرر بخطة البرنامج (مسودة فقط).'],
      ['الكلية', 'عند الربط', 'اسم الكلية كما في النظام (أو اكتب البرنامج وحده إن كان اسمه فريداً).'],
      ['القسم', 'لا', 'اسم القسم، لتمييز البرامج المتشابهة في كلية واحدة.'],
      ['البرنامج', 'لا', 'اسم البرنامج كما في النظام. اتركه فارغاً إن كان للكلية/القسم برنامج واحد فقط.'],
      ['الخطة', 'لا', 'اسم الخطة. مطلوب فقط إن كان للبرنامج أكثر من خطة؛ وإلا تُستعمل مسودة البرنامج (أو المعتمدة إن لم توجد مسودة، دون تعديلها).'],
      ['السنة', 'لا', 'رقم المستوى (1، 2، 3...) أو اسمه كما في الخطة. اترك السنة والفصل فارغين ليُضاف المقرر إلى الخطة ويوزَّع على الفصول لاحقاً.'],
      ['الفصل', 'مع السنة', 'رقم الفصل داخل السنة (1 أو 2) أو اسمه كما في الخطة.'],
      ['نوع المتطلب', 'لا', 'جامعة أو كلية أو برنامج. وطبيعة المقرر (إجباري/اختياري) في صف الربط تُطبَّق على المقرر داخل الخطة.'],
      ['تكرار الرمز', '', 'لإدراج المقرر نفسه في أكثر من كلية أو خطة: كرر الصف برمز المقرر نفسه وبياناته الأساسية نفسها (الاسم والساعات) وغيّر أعمدة الربط فقط. لا يتكرر تعريف المقرر.'],
    ];
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet(sample.map((row, index) => row.map((cell, column) => (index > 0 && column === 1 ? cell : exportCell(cell)))));
    sheet['!cols'] = [14, 34, 34, 18, 8, 12, 14, 40, 12, 26, 24, 24, 26, 30, 8, 8, 14].map((wch) => ({ wch }));
    const helpSheet = XLSX.utils.aoa_to_sheet(help.map((row) => row.map(exportCell)));
    helpSheet['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 90 }];
    XLSX.utils.book_append_sheet(workbook, sheet, exportCell('المقررات'));
    XLSX.utils.book_append_sheet(workbook, helpSheet, exportCell('تعليمات'));
    workbook.Workbook = { Views: [{ RTL: currentLanguage() === 'ar' }] };
    return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
  }
}
