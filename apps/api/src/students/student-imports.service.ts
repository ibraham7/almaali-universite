import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service.js';
import { aboveEarned } from './level-rules.js';
import { IMPORT_FIELDS, IMPORT_LIMITS, IMPORT_RULES_AR } from './student-import-fields.js';
import { digitVariants, isDigitsOnly, isPersonName, isPlaceName, isSyrianMobile, isSyrianNationalId, normalizeDigits, normalizeGender, normalizeText } from './student-data-validation.js';
import { withRoles } from '../access-control/account-types.js';

export const STUDENT_IMPORT_HEADERS = [
  'الرقم الجامعي', 'الاسم الأول', 'اسم الأب', 'اسم العائلة', 'الاسم بالإنجليزية',
  'الجنس', 'تاريخ الميلاد', 'الجنسية', 'رقم الهوية أو جواز السفر',
  'البريد الجامعي', 'رقم الهاتف', 'الكلية', 'القسم', 'البرنامج',
  'الخطة الدراسية', 'المستوى الأكاديمي', 'الفصل الدراسي', 'حالة الطالب',
  'بريد المشرف', 'تاريخ القبول', 'اسم الأم', 'الرقم الوطني', 'رقم الاكتتاب', 'مكان الولادة',
] as const;

const SILENT = '\u0000silent';

interface ImportFile { buffer: Buffer; originalname: string }
export interface ImportError { rowNumber: number; universityId: string; column?: string; message: string }
export interface ImportOptions {
  sheet?: string; headerRow?: number; mapping?: Record<string, number | null>;
  // مصدر الرقم الجامعي: عمود بالملف (الأصل)، أو رقم الاكتتاب، أو توليد تلقائي ببادئة وتسلسل
  universityIdSource?: { mode: 'column' | 'applicationNumber' | 'generate' | 'byCollege'; prefix?: string; digits?: number; year?: number };
  defaults?: { collegeId?: string; departmentId?: string; programId?: string; studyPlanId?: string; academicYearId?: string; semesterId?: string };
  // الرقم الوطني الذي ليس 11 رقماً لا يمنع استيراد الطالب: يُتجاهل ويُستكمل لاحقاً (باختيار المستخدم)
  ignoreInvalidNationalId?: boolean;
}
interface ParsedRow { rowNumber: number; cells: string[] }
export interface ImportChange { field: string; label: string; before: string; after: string }

// عمود كل حقل بالسجل المحوَّل (نفس ترتيب الأعمدة بـ STUDENT_IMPORT_HEADERS) واسمه بالعربي للعرض
const IMPORT_COLUMN: Record<string, number> = {
  firstName: 1, middleName: 2, familyName: 3, englishName: 4, gender: 5,
  dateOfBirth: 6, nationality: 7, idOrPassport: 8, universityEmail: 9,
  phone: 10, collegeId: 11, departmentId: 12, programId: 13,
  studyPlanId: 14, academicYearId: 15, semesterId: 16, status: 17,
  advisorId: 18, admissionDate: 19, motherName: 20, nationalId: 21,
  applicationNumber: 22, birthPlace: 23, meritNumber: 24,
};
const IMPORT_LABEL: Record<string, string> = {
  firstName: 'الاسم الأول', middleName: 'اسم الأب', familyName: 'اسم العائلة', englishName: 'الاسم بالإنجليزية',
  gender: 'الجنس', dateOfBirth: 'تاريخ الميلاد', nationality: 'الجنسية', idOrPassport: 'رقم الهوية أو جواز السفر',
  universityEmail: 'البريد الجامعي', phone: 'رقم الهاتف', collegeId: 'الكلية', departmentId: 'القسم', programId: 'البرنامج',
  studyPlanId: 'الخطة الدراسية', academicYearId: 'المستوى الأكاديمي', semesterId: 'الفصل الدراسي', status: 'حالة الطالب',
  advisorId: 'المشرف', admissionDate: 'تاريخ القبول', motherName: 'اسم الأم', nationalId: 'الرقم الوطني',
  applicationNumber: 'رقم الاكتتاب', birthPlace: 'مكان الولادة', meritNumber: 'رقم المفاضلة',
};
// أقصى عدد طلاب تُسجَّل تفاصيل تغييراتهم بسجل التدقيق (الباقي يُسجَّل عدده فقط)
const AUDIT_CHANGE_LIMIT = 300;

// قيمة قابلة للمقارنة: الفراغ = لا قيمة، والتاريخ = يوم فقط
function comparable(value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === 'string' ? value.trim() : value;
}

@Injectable()
export class StudentImportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ===== قراءة الملف (أي ورقة، أي صف بداية، أي ترتيب أعمدة) =====
  private static normalizeHeader(value: string) {
    return String(value ?? '')
      .toLowerCase()
      .replace(/[ً-ٟـ]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  // رقم الترتيب من نص مثل «السنة الأولى» أو «الفصل الثاني» أو «1» أو «٣»
  private static ordinalOf(text: string): number | null {
    const value = StudentImportsService.normalizeHeader(normalizeDigits(String(text ?? '')));
    const digit = /(?:^|\s)(\d{1,2})(?:\s|$)/.exec(value);
    if (digit) return Number(digit[1]);
    const stems: Array<[string, number]> = [['اول', 1], ['ثان', 2], ['ثالث', 3], ['رابع', 4], ['خامس', 5], ['سادس', 6], ['سابع', 7], ['ثامن', 8]];
    for (const word of value.split(' ')) {
      const clean = word.replace(/^ال/, '');
      const hit = stems.find(([stem]) => clean.startsWith(stem));
      if (hit) return hit[1];
    }
    return null;
  }

  private static columnLetter(index: number) {
    let n = index; let out = '';
    do { out = String.fromCharCode(65 + (n % 26)) + out; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return out;
  }

  private static cellText(cell: XLSX.CellObject | undefined) {
    if (!cell || cell.v === undefined || cell.v === null) return '';
    if (cell.v instanceof Date) {
      const d = cell.v;
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
    if (typeof cell.v === 'number') return Number.isInteger(cell.v) ? String(cell.v) : String(cell.w ?? cell.v);
    return String(cell.v).trim();
  }

  private openWorkbook(file?: ImportFile) {
    if (!file?.buffer?.length) throw new BadRequestException(tr('common:noFileWasUploadedChooseAnExcel'));
    // يُفحص محتوى الملف لا اسمه: ملفات الواتساب والتنزيلات قد يكون اسمها غير منتهٍ بـ .xlsx
    if (file.buffer.subarray(0, 2).toString() !== 'PK') {
      throw new BadRequestException(tr('students:theFileIsNotAnExcelXlsx'));
    }
    try { return XLSX.read(file.buffer, { type: 'buffer', cellDates: true }); }
    catch { throw new BadRequestException(tr('students:theExcelFileCouldNotBeRead')); }
  }

  private sheetGrid(workbook: XLSX.WorkBook, sheetName: string) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet?.['!ref']) return [] as string[][];
    const bounds = XLSX.utils.decode_range(sheet['!ref']);
    if (bounds.e.c + 1 > IMPORT_LIMITS.maxColumns) {
      throw new BadRequestException(tr('students:theNumberOfColumnsInSheetSheetname', { sheetName, maxColumns: IMPORT_LIMITS.maxColumns }));
    }
    if (bounds.e.r + 1 > IMPORT_LIMITS.maxRows + 50) {
      throw new BadRequestException(tr('students:theNumberOfRowsInSheetSheetname', { sheetName, maxRows: IMPORT_LIMITS.maxRows }));
    }
    const grid: string[][] = [];
    for (let r = 0; r <= bounds.e.r; r++) {
      const row: string[] = [];
      for (let c = 0; c <= bounds.e.c; c++) row.push(StudentImportsService.cellText(sheet[XLSX.utils.encode_cell({ r, c })]));
      grid.push(row);
    }
    return grid;
  }

  private detectHeaderRow(grid: string[][]) {
    const aliases = new Set(IMPORT_FIELDS.flatMap((field) => field.aliases.map((alias) => StudentImportsService.normalizeHeader(alias))));
    let best = -1; let bestScore = 0; let firstNonEmpty = -1;
    for (let r = 0; r < Math.min(grid.length, 20); r++) {
      const filled = grid[r].filter(Boolean).length;
      if (filled && firstNonEmpty < 0) firstNonEmpty = r;
      const score = grid[r].filter((cell) => cell && aliases.has(StudentImportsService.normalizeHeader(cell))).length;
      if (score > bestScore) { bestScore = score; best = r; }
    }
    return (bestScore >= 2 ? best : Math.max(firstNonEmpty, 0)) + 1; // رقم الصف كما يظهر في Excel
  }

  private suggestMapping(headers: string[]) {
    const normalized = headers.map((header) => StudentImportsService.normalizeHeader(header));
    const used = new Set<number>();
    const mapping: Record<string, number | null> = {};
    for (const field of IMPORT_FIELDS) mapping[field.key] = null;
    const pass = (test: (header: string, alias: string) => boolean) => {
      for (const field of IMPORT_FIELDS) {
        if (mapping[field.key] !== null) continue;
        const aliasList = field.aliases.map((alias) => StudentImportsService.normalizeHeader(alias));
        const index = normalized.findIndex((header, i) => header && !used.has(i) && aliasList.some((alias) => test(header, alias)));
        if (index >= 0) { mapping[field.key] = index; used.add(index); }
      }
    };
    pass((header, alias) => header === alias);
    pass((header, alias) => alias.length >= 5 && header.includes(alias));
    return mapping;
  }

  inspect(file: ImportFile | undefined, options: { sheet?: string; headerRow?: number } = {}) {
    const workbook = this.openWorkbook(file);
    const sheets = workbook.SheetNames.map((name) => ({
      name, rowCount: Math.max((workbook.Sheets[name]?.['!ref'] ? XLSX.utils.decode_range(workbook.Sheets[name]['!ref']!).e.r + 1 : 0), 0),
    }));
    const sheet = options.sheet && workbook.SheetNames.includes(options.sheet)
      ? options.sheet : (sheets.find((item) => item.rowCount > 0)?.name ?? workbook.SheetNames[0]);
    if (!sheet) throw new BadRequestException(tr('students:theFileDoesNotContainAnyWorksheet'));
    const grid = this.sheetGrid(workbook, sheet);
    if (!grid.some((row) => row.some(Boolean))) throw new BadRequestException(tr('students:theWorksheetSheetIsEmpty', { sheet }));
    const headerRow = options.headerRow && options.headerRow >= 1 ? options.headerRow : this.detectHeaderRow(grid);
    const headers = (grid[headerRow - 1] ?? []).map((value) => value.trim());
    const dataRows = grid.slice(headerRow).filter((row) => row.some(Boolean));
    return {
      sheets, sheet, headerRow, dataRowCount: dataRows.length,
      columns: headers.map((header, index) => ({
        index, letter: StudentImportsService.columnLetter(index), header,
        samples: dataRows.slice(0, 3).map((row) => row[index] ?? '').filter(Boolean),
      })).filter((column) => column.header || column.samples.length),
      suggestedMapping: this.suggestMapping(headers),
      fields: IMPORT_FIELDS.map(({ key, label, required, group }) => ({ key, label, required, group })),
      rules: IMPORT_RULES_AR,
      limits: IMPORT_LIMITS,
    };
  }

  private parse(file: ImportFile | undefined, options: ImportOptions) {
    const workbook = this.openWorkbook(file);
    const info = this.inspect(file, { sheet: options.sheet, headerRow: options.headerRow });
    const grid = this.sheetGrid(workbook, info.sheet);
    const mapping = options.mapping ?? info.suggestedMapping;
    const columnHeaders = new Map(info.columns.map((column) => [column.index, column.header || `العمود ${column.letter}`]));
    const fileErrors: ImportError[] = [];
    const universityIdColumn = mapping.universityId;
    const uniMode = options.universityIdSource?.mode ?? 'column';
    if (uniMode === 'generate' && !normalizeText(options.universityIdSource?.prefix ?? '')) {
      fileErrors.push({ rowNumber: 0, universityId: '', column: trTerm('الرقم الجامعي'), message: tr('students:enterAPrefixForTheGeneratedUniversity') });
    }
    if (uniMode === 'byCollege') {
      const year = options.universityIdSource?.year;
      if (!Number.isInteger(year) || (year as number) < 2000 || (year as number) > 2099) {
        fileErrors.push({ rowNumber: 0, universityId: '', column: trTerm('الرقم الجامعي'), message: tr('students:enterAFourDigitAdmissionYearSuch') });
      }
      if (!options.defaults?.collegeId) {
        fileErrors.push({ rowNumber: 0, universityId: '', column: trTerm('الرقم الجامعي'), message: tr('students:chooseTheCollegeToGenerateTheUniversity') });
      }
    }
    if (uniMode === 'column' && (universityIdColumn === null || universityIdColumn === undefined)) {
      fileErrors.push({ rowNumber: 0, universityId: '', column: trTerm('الرقم الجامعي'), message: tr('students:theUniversityIdFieldIsNotLinked') });
    }
    const unmappedRequired = IMPORT_FIELDS.filter((field) => field.required && field.key !== 'universityId' && (mapping[field.key] === null || mapping[field.key] === undefined));
    for (const field of unmappedRequired) {
      fileErrors.push({ rowNumber: 0, universityId: '', column: trTerm(field.label), message: tr('students:theRequiredFieldLabelIsNotLinked', { label: trTerm(field.label) }) });
    }
    const records = grid.slice(info.headerRow).map((values, index) => ({
      rowNumber: info.headerRow + index + 1,
      cells: IMPORT_FIELDS.map((field) => {
        const column = mapping[field.key];
        return column === null || column === undefined ? '' : String(values[column] ?? '').trim();
      }),
    })).filter((row) => row.cells.some(Boolean));
    if (!records.length) throw new BadRequestException(tr('students:thereAreNoDataRowsAfterThe'));
    if (records.length > IMPORT_LIMITS.maxRows) {
      throw new BadRequestException(tr('students:theNumberOfStudentsInTheFile', { length: records.length, maxRows: IMPORT_LIMITS.maxRows }));
    }
    return {
      records, fileErrors, mapping, columnHeaders,
      unmappedRequiredKeys: new Set(unmappedRequired.map((field) => field.key)),
    };
  }

  private parseDate(value: string, label: string, errors: string[]): Date | null {
    if (!value) return null;
    let iso = value.trim();
    const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(iso);
    if (dmy) iso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      errors.push(tr('students:labelUseYyyyMmDdOrDd', { label: trTerm(label), value }));
      return null;
    }
    const date = new Date(`${iso}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
      errors.push(tr('students:labelTheDateIsNotValidValue', { label: trTerm(label), value }));
      return null;
    }
    return date;
  }

  private async validate(file: ImportFile | undefined, options: ImportOptions = {}) {
    const { records: parsed, fileErrors, columnHeaders, mapping, unmappedRequiredKeys } = this.parse(file, options);
    const uniMode = options.universityIdSource?.mode ?? 'column';
    if (uniMode === 'applicationNumber') for (const row of parsed) row.cells[0] = normalizeDigits(row.cells[22].trim());
    const fieldByLabel = new Map(IMPORT_FIELDS.map((field) => [field.label, field]));
    const columnOf = (label: string) => {
      const field = fieldByLabel.get(label) ?? IMPORT_FIELDS.find((item) => trTerm(item.label) === label);
      const index = field ? mapping[field.key] : null;
      return index === null || index === undefined ? trTerm(label) : `${columnHeaders.get(index) ?? trTerm(label)}`;
    };
    const [colleges, departments, programs, plans, years, semesters, advisors, existing] = await Promise.all([
      this.prisma.college.findMany(), this.prisma.department.findMany(),
      this.prisma.program.findMany(), this.prisma.studyPlan.findMany({ where: { status: 'APPROVED' } }),
      this.prisma.academicYear.findMany(), this.prisma.semester.findMany(),
      this.prisma.user.findMany({ where: { ...withRoles(['ADVISOR']), status: 'ACTIVE' }, select: { id: true, email: true } }),
      this.prisma.student.findMany({ where: { OR: [
        { universityId: { in: parsed.map((row) => row.cells[0]).filter(Boolean) } },
        { nationalId: { in: parsed.flatMap((row) => row.cells[21] ? digitVariants(row.cells[21]) : []) } },
        // رقم الاكتتاب رقم وزاري فريد لكل طالب: يعرّفنا بالطالب الموجود حين لا يتضمن الملف الرقم الوطني
        { applicationNumber: { in: parsed.map((row) => normalizeDigits(row.cells[22].trim())).filter(Boolean) } },
      ] }, orderBy: { createdAt: 'asc' } }),
    ]);
    if (uniMode !== 'column') {
      const prefix = normalizeText(options.universityIdSource?.prefix ?? '');
      let counter = 0;
      let prefixForNew = prefix;
      let sequenceDigits = Math.min(Math.max(Math.trunc(options.universityIdSource?.digits ?? 4), 1), 10);
      if (uniMode === 'byCollege') {
        // الرقم = السنة (خانتان) + رمز الكلية (رقمان) + تسلسل 3 خانات. التسلسل لكل (سنة، كلية).
        const year = options.universityIdSource?.year;
        const collegeCode = colleges.find((item) => item.id === options.defaults?.collegeId)?.code ?? '';
        if (!collegeCode) fileErrors.push({ rowNumber: 0, universityId: '', column: trTerm('الرقم الجامعي'), message: tr('students:theSelectedCollegeHasNoCodeAdd') });
        prefixForNew = `${String(year ?? '').slice(-2)}${collegeCode}`;
        sequenceDigits = 3;
      }
      if (uniMode === 'generate' || uniMode === 'byCollege') {
        const [takenNow, takenBefore] = await Promise.all([
          this.prisma.student.findMany({ where: { universityId: { startsWith: prefixForNew } }, select: { universityId: true } }),
          this.prisma.studentNumberHistory.findMany({ where: { universityId: { startsWith: prefixForNew } }, select: { universityId: true } }),
        ]);
        // الأرقام السابقة (بعد النقل بين الكليات) لا يُعاد إصدارها
        const taken = [...takenNow, ...takenBefore];
        for (const item of taken) {
          if (uniMode === 'byCollege' && item.universityId.length !== prefixForNew.length + sequenceDigits) continue;
          const suffix = Number(item.universityId.slice(prefixForNew.length));
          if (Number.isInteger(suffix) && suffix > counter) counter = suffix;
        }
      }
      for (const row of parsed) {
        const nationalKey = normalizeDigits(row.cells[21].trim());
        const applicationKey = normalizeDigits(row.cells[22].trim());
        const owner = (nationalKey ? existing.find((item) => item.nationalId && normalizeDigits(item.nationalId) === nationalKey) : undefined)
          ?? (applicationKey ? existing.find((item) => item.applicationNumber && normalizeDigits(item.applicationNumber) === applicationKey) : undefined);
        // الطالب الموجود (بنفس الرقم الوطني أو رقم الاكتتاب) يحتفظ برقمه الجامعي حتى لا يتكرر عند إعادة الاستيراد
        if (owner) row.cells[0] = owner.universityId;
        else if (uniMode === 'generate' || uniMode === 'byCollege') {
          counter += 1;
          if (uniMode === 'byCollege' && counter > 999) {
            fileErrors.push({ rowNumber: row.rowNumber, universityId: '', column: trTerm('الرقم الجامعي'), message: tr('students:theSequenceHasPassed999ForThis') });
            continue;
          }
          row.cells[0] = `${prefixForNew}${String(counter).padStart(sequenceDigits, '0')}`;
        }
      }
    }
    const seen = new Set<string>();
    const existingById = new Map(existing.map((item) => [item.universityId, item]));
    const existingByApplication = new Map<string, (typeof existing)[number]>();
    for (const item of existing) {
      const key = item.applicationNumber ? normalizeDigits(item.applicationNumber) : '';
      if (key && !existingByApplication.has(key)) existingByApplication.set(key, item);
    }
    const seenApplicationNumbers = new Set<string>();
    const existingByNationalId = new Map(existing.filter((item) => item.nationalId).map((item) => [normalizeDigits(item.nationalId!), item]));
    const nameById = (list: Array<{ id: string; nameAr: string }>, id: unknown) => list.find((item) => item.id === id)?.nameAr;
    // نص القيمة كما تظهر للمستخدم بالمعاينة (أسماء بدل المعرّفات)
    const show = (key: string, value: unknown): string => {
      const plain = comparable(value);
      if (plain === null) return '—';
      const lookups: Record<string, Array<{ id: string; nameAr: string }>> = {
        collegeId: colleges, departmentId: departments, programId: programs, studyPlanId: plans, academicYearId: years, semesterId: semesters,
      };
      if (lookups[key]) return nameById(lookups[key], plain) ?? String(plain);
      if (key === 'advisorId') return advisors.find((item) => item.id === plain)?.email ?? String(plain);
      return String(plain);
    };
    const errors: ImportError[] = [...fileErrors];
    let rowsWithErrors = 0;
    let duplicateCount = 0;
    let invalidNationalIdCount = 0;
    const seenNationalIds = new Set<string>();
    const valid: Array<{ rowNumber: number; isUpdate: boolean; providedColumns: boolean[]; changes: ImportChange[]; data: {
      universityId: string; firstName: string; middleName: string | null; familyName: string;
      fullName: string; meritNumber: string | null; motherName: string; nationalId: string | null; applicationNumber: string; birthPlace: string | null;
      englishName: string | null; gender: string | null; dateOfBirth: Date | null;
      nationality: string | null; idOrPassport: string | null; universityEmail: string | null;
      phone: string | null; collegeId: string | null; departmentId: string | null;
      programId: string | null; studyPlanId: string | null; academicYearId: string | null;
      semesterId: string | null; status: string; advisorId: string | null; admissionDate: Date | null;
    }; college: string; program: string }> = [];

    // عمود مربوط لكن فارغ بكل الصفوف: يُبلَّغ عنه مرة واحدة بدل خطأ لكل صف
    const emptyColumns = new Set<string>();
    IMPORT_FIELDS.forEach((field, index) => {
      const column = mapping[field.key];
      if (field.required && column !== null && column !== undefined && parsed.every((row) => !row.cells[index])) {
        emptyColumns.add(field.key);
        errors.push({ rowNumber: 0, universityId: '', column: columnOf(field.label), message: field.key === 'universityId'
          ? tr('students:theColumnIsEmptyInEveryRow')
          : tr('students:theColumnIsEmptyInEveryRow2') });
      }
    });
    const defaults = options.defaults ?? {};
    for (const [label, list, id] of [['الكلية', colleges, defaults.collegeId], ['القسم', departments, defaults.departmentId], ['البرنامج', programs, defaults.programId]] as const) {
      const item = (list as Array<{ id: string; nameAr: string; isActive?: boolean }>).find((entry) => entry.id === id);
      if (item && item.isActive === false) errors.push({ rowNumber: 0, universityId: '', message: tr('students:labelNamearIsDeactivatedActivateItOr', { label: trTerm(label), nameAr: item.nameAr }) });
    }
    const ignored = new Map<string, number>();
    const defaultNames = {
      college: colleges.find((item) => item.id === defaults.collegeId)?.nameAr ?? '',
      department: departments.find((item) => item.id === defaults.departmentId)?.nameAr ?? '',
      program: programs.find((item) => item.id === defaults.programId)?.nameAr ?? '',
      plan: plans.find((item) => item.id === defaults.studyPlanId)?.nameAr ?? '',
      year: years.find((item) => item.id === defaults.academicYearId)?.nameAr ?? '',
      semester: semesters.find((item) => item.id === defaults.semesterId)?.nameAr ?? '',
    };
    for (const row of parsed) {
      const [universityId, firstName, middleName, familyName, englishName, gender, birth, nationality,
        idOrPassport, universityEmail, phoneCell, collegeRaw, departmentRaw, programCell, planCell,
        yearCell, semesterCell, status, advisorEmail, admitted, motherName, nationalId,
        applicationNumber, birthPlace, meritNumber] = row.cells;
      // خلية واحدة بصيغة «الكلية - القسم» (مثل عمود «الرغبة المقبولة»): نفصلها فنأخذ الكلية والقسم منها.
      // تُطبَّق فقط حين يُربط عمود واحد من الاثنين، وبصيغة جزأين بينهما شرطة أو / أو |.
      let collegeCell = collegeRaw;
      let departmentCell = departmentRaw;
      if (Boolean(collegeRaw) !== Boolean(departmentRaw)) {
        const parts = (collegeRaw || departmentRaw).split(/\s+[-–—]\s+|\s*[/|]\s*/).map((part) => part.trim()).filter(Boolean);
        if (parts.length === 2) {
          [collegeCell, departmentCell] = parts;
          row.cells[11] = collegeCell;
          row.cells[12] = departmentCell;
        }
      }
      // رقم الهاتف المخزّن كرقم بـ Excel يفقد الصفر الأول (9 أرقام تبدأ بـ 9)
      const phone = /^9\d{8}$/.test(normalizeDigits(phoneCell)) ? `0${normalizeDigits(phoneCell)}` : phoneCell;
      const knownStudent = existingById.get(normalizeText(universityId));
      // القيم الافتراضية تُطبَّق على الطلاب الجدد فقط، ولا تغيّر خطة طالب موجود
      const collegeName = collegeCell || (knownStudent ? '' : defaultNames.college);
      const departmentName = departmentCell || (knownStudent ? '' : defaultNames.department);
      const programName = programCell || (knownStudent ? '' : defaultNames.program);
      const planName = planCell || (knownStudent ? '' : defaultNames.plan);
      const yearName = yearCell || (knownStudent ? '' : defaultNames.year);
      const semesterName = semesterCell || (knownStudent ? '' : defaultNames.semester);
      const normalizedUniversityId = normalizeText(universityId);
      const normalizedFirstName = normalizeText(firstName);
      const normalizedMiddleName = normalizeText(middleName);
      const normalizedFamilyName = normalizeText(familyName);
      const normalizedMotherName = normalizeText(motherName);
      const normalizedNationalId = normalizeDigits(nationalId.trim());
      const normalizedApplicationNumber = normalizeDigits(applicationNumber.trim());
      const normalizedGender = normalizeGender(gender);
      const problems: string[] = [];
      const previous = existingById.get(normalizedUniversityId);
      const values = {
        middleName: normalizedMiddleName || previous?.middleName || '',
        motherName: normalizedMotherName || previous?.motherName || '',
        nationalId: normalizedNationalId || (previous?.nationalId ? normalizeDigits(previous.nationalId) : ''),
        applicationNumber: normalizedApplicationNumber || (previous?.applicationNumber ? normalizeDigits(previous.applicationNumber) : ''),
        birthPlace: normalizeText(birthPlace) || previous?.birthPlace || '',
      };
      if (normalizedFamilyName.length > 100) problems.push(tr('students:familyNameLongerThanAllowed100Characters'));
      for (const [label, key, value, max] of [
        ['الرقم الجامعي', 'universityId', normalizedUniversityId, 50], ['الاسم الأول', 'firstName', normalizedFirstName, 100],
        ['اسم الأب', 'middleName', values.middleName, 100],
        ['اسم الأم', 'motherName', values.motherName, 100], ['رقم الاكتتاب', 'applicationNumber', values.applicationNumber, 100],
      ] as const) {
        const uniUnmapped = key === 'universityId' && uniMode === 'column' && (mapping.universityId === null || mapping.universityId === undefined);
        if (!value && !unmappedRequiredKeys.has(key) && !uniUnmapped) {
          // العمود الفارغ بكل الصفوف أُبلغ عنه مرة واحدة: يبقى الصف غير صالح دون تكرار الرسالة
          problems.push(emptyColumns.has(key) ? SILENT : tr('students:labelRequiredToCreateTheStudentsAccount', { label: trTerm(label) }));
        }
        if (value.length > max) problems.push(tr('students:labelLongerThanAllowedMaxCharacters', { label: trTerm(label), max }));
      }
      if (values.nationalId && !isSyrianNationalId(values.nationalId)) {
        invalidNationalIdCount++;
        if (options.ignoreInvalidNationalId) {
          // نتجاهل القيمة غير الصالحة ونُبقي الرقم الموجود بالمنظومة (إن وُجد)
          values.nationalId = previous?.nationalId && isSyrianNationalId(normalizeDigits(previous.nationalId)) ? normalizeDigits(previous.nationalId) : '';
        }
      }
      if (values.nationalId.length > 100) problems.push(tr('students:nationalIdNumberLongerThanAllowed100'));
      if (values.birthPlace.length > 100) problems.push(tr('students:placeOfBirthLongerThanAllowed100'));
      if (universityEmail.length > 200) problems.push(tr('students:universityEmailLongerThanAllowed200Characters'));
      if (phone.length > 50) problems.push(tr('students:phoneNumberLongerThanAllowed50Characters'));
      for (const [label, value] of [['الاسم الأول', normalizedFirstName], ['اسم الأب', values.middleName],
        ['اسم العائلة', normalizedFamilyName], ['اسم الأم', values.motherName]] as const) {
        if (value && !isPersonName(value)) problems.push(tr('students:labelUseLettersSpacesHyphensOrApostrophes', { label: trTerm(label) }));
      }
      if (englishName && !isPersonName(englishName)) problems.push(tr('students:nameInEnglishContainsCharactersThatAre'));
      if (values.nationalId && !isDigitsOnly(values.nationalId)) problems.push(tr('common:nationalIdNumberDigitsOnly'));
      else if (values.nationalId && !isSyrianNationalId(values.nationalId)) problems.push(tr('students:nationalIdNumberEnter11DigitsThe', { length: values.nationalId.length, v1: values.nationalId.length >= 3 && values.nationalId.length <= 10 ? tr('students:digits') : tr('students:digits2') }));
      if (values.applicationNumber && !isDigitsOnly(values.applicationNumber)) problems.push(tr('common:subscriptionNumberDigitsOnly'));
      if (phone && !isSyrianMobile(phone)) problems.push(tr('students:phoneNumberEnterALocalSyrianNumber'));
      if (gender && !normalizedGender) problems.push(tr('students:genderUseMaleOrFemale'));
      if (nationality && !isPersonName(nationality)) problems.push(tr('students:nationalityUseLettersAndSpacesOnly'));
      if (values.birthPlace && !isPlaceName(values.birthPlace)) problems.push(tr('students:placeOfBirthEnterAValidPlace'));
      const repeatedInFile = Boolean(normalizedUniversityId && seen.has(normalizedUniversityId));
      if (repeatedInFile) problems.push(tr('students:universityIdRepeatedInTheFile'));
      seen.add(normalizedUniversityId);
      const repeatedNationalInFile = Boolean(values.nationalId && seenNationalIds.has(values.nationalId));
      if (repeatedNationalInFile) problems.push(tr('students:nationalIdNumberRepeatedInTheFile'));
      if (repeatedInFile || repeatedNationalInFile) duplicateCount++;
      if (values.nationalId) seenNationalIds.add(values.nationalId);
      const existingStudent = existingById.get(normalizedUniversityId);
      const repeatedApplicationInFile = Boolean(values.applicationNumber && seenApplicationNumbers.has(values.applicationNumber));
      if (repeatedApplicationInFile) { problems.push(tr('students:subscriptionNumberRepeatedInTheFile')); if (!repeatedInFile && !repeatedNationalInFile) duplicateCount++; }
      if (values.applicationNumber) seenApplicationNumbers.add(values.applicationNumber);
      const applicationOwner = values.applicationNumber ? existingByApplication.get(values.applicationNumber) : undefined;
      if (applicationOwner && applicationOwner.universityId !== normalizedUniversityId) problems.push(tr('students:subscriptionNumberRegisteredToAnotherStudentIn'));
      const nationalOwner = existingByNationalId.get(values.nationalId);
      if (nationalOwner && nationalOwner.universityId !== normalizedUniversityId) problems.push(tr('students:nationalIdNumberRegisteredToAnotherStudent'));
      if (universityEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(universityEmail)) problems.push(tr('students:universityEmailNotValid'));
      const dateOfBirth = birth ? this.parseDate(birth, 'تاريخ الميلاد', problems) : existingStudent?.dateOfBirth ?? null;
      const admissionDate = admitted ? this.parseDate(admitted, 'تاريخ القبول', problems) : existingStudent?.admissionDate ?? null;

      const resolve = <T extends { id: string; nameAr: string }>(name: string, entries: T[], parentId: string | null, parentKey: keyof T | undefined, label: string, fallbackId?: string | null, ordinal = false, skipWhenNoParent = false) => {
        if (!name) {
          if (!fallbackId) return null;
          const previous = entries.find((entry) => entry.id === fallbackId);
          if (!previous || (parentKey && previous[parentKey] !== parentId)) {
            problems.push(tr('students:labelEnterAValueThatMatchesThe', { label: trTerm(label) }));
            return null;
          }
          return fallbackId;
        }
        if (parentKey && !parentId) {
          // الخطة غير محددة (تُحدَّد عند اعتماد التسجيل): تُتجاهل هذه الخلية ويُنبَّه المستخدم بدل اعتبارها خطأ
          if (skipWhenNoParent) { ignored.set(label, (ignored.get(label) ?? 0) + 1); return null; }
          problems.push(tr('students:labelChooseTheAcademicLevelFirst', { label: trTerm(label) }));
          return null;
        }
        const scoped = entries.filter((entry) => !parentKey || entry[parentKey] === parentId);
        // مطابقة متدرجة: اسم مطابق تماماً، ثم بعد توحيد الحروف والمسافات، ثم الترتيب (الأولى = 1)، ثم احتواء فريد
        const norm = StudentImportsService.normalizeHeader;
        const attempts: Array<(entry: T) => boolean> = [
          (entry) => entry.nameAr === name,
          (entry) => norm(entry.nameAr) === norm(name),
          ...(ordinal ? [(entry: T) => { const a = StudentImportsService.ordinalOf(name); return a !== null && a === StudentImportsService.ordinalOf(entry.nameAr); }] : []),
          (entry) => norm(name).length >= 3 && (norm(entry.nameAr).includes(norm(name)) || norm(name).includes(norm(entry.nameAr))),
        ];
        let matches: T[] = [];
        for (const attempt of attempts) { matches = scoped.filter(attempt); if (matches.length === 1) break; if (matches.length > 1) break; }
        if (matches.length !== 1) problems.push(tr('students:labelTheValueNameDoesNotExist', { label: trTerm(label), name }));
        return matches.length === 1 ? matches[0].id : null;
      };
      const collegeId = resolve(collegeName, colleges, null, undefined, 'الكلية', existingStudent?.collegeId);
      const departmentId = resolve(departmentName, departments, collegeId, 'collegeId', 'القسم', existingStudent?.departmentId);
      let programId: string | null = null;
      if (departmentId) programId = resolve(programName, programs, departmentId, 'departmentId', 'البرنامج', existingStudent?.programId, false, true);
      else if (programName) ignored.set('البرنامج', (ignored.get('البرنامج') ?? 0) + 1);
      // الكلية/القسم/البرنامج المعطّلة لا تُعتمد لطلاب جدد (الطالب الموجود الباقي فيها لا يتأثر).
      const offCollege = (id: string | null) => colleges.find((item) => item.id === id && item.isActive === false);
      const checkActive = (label: string, id: string | null, current: string | null | undefined, name: string | undefined) => {
        if (id && id !== current && name) problems.push(tr('students:labelNameIsDeactivatedSoStudentsCannot', { label: trTerm(label), name }));
      };
      const dep = departments.find((item) => item.id === departmentId);
      const prog = programs.find((item) => item.id === programId);
      checkActive('الكلية', collegeId, existingStudent?.collegeId, offCollege(collegeId)?.nameAr);
      checkActive('القسم', departmentId, existingStudent?.departmentId, dep && (dep.isActive === false || offCollege(dep.collegeId)) ? dep.nameAr : undefined);
      checkActive('البرنامج', programId, existingStudent?.programId, prog && (prog.isActive === false || (prog.departmentId && departments.find((item) => item.id === prog.departmentId)?.isActive === false) || offCollege(prog.collegeId ?? dep?.collegeId ?? null)) ? prog.nameAr : undefined);
      const studyPlanId = resolve(planName, plans, programId, 'programId', 'الخطة الدراسية', existingStudent?.studyPlanId, false, true);
      const academicYearId = resolve(yearName, years, studyPlanId, 'studyPlanId', 'المستوى الأكاديمي', existingStudent?.academicYearId, true, true);
      const semesterId = resolve(semesterName, semesters, academicYearId, 'academicYearId', 'الفصل الدراسي', existingStudent?.semesterId, true, true);
      const matchingAdvisors = advisorEmail ? advisors.filter((person) => person.email.toLowerCase() === advisorEmail.toLowerCase()) : [];
      if (advisorEmail && matchingAdvisors.length !== 1) problems.push(tr('students:advisorsEmailItDoesNotExistOr'));

      if (problems.length) {
        rowsWithErrors++;
        for (const problem of problems) {
          if (problem === SILENT) continue;
          const separator = problem.indexOf(':');
          const label = separator > 0 ? problem.slice(0, separator) : '';
          errors.push({ rowNumber: row.rowNumber, universityId, column: label ? columnOf(label) : undefined, message: separator > 0 ? problem.slice(separator + 1).trim() : problem });
        }
      } else {
        const providedColumns = row.cells.map(Boolean);
        const data = { universityId: normalizedUniversityId, firstName: normalizedFirstName, middleName: values.middleName, familyName: normalizedFamilyName || previous?.familyName || '',
            meritNumber: meritNumber?.trim() || existingStudent?.meritNumber || null,
            fullName: [normalizedFirstName, values.middleName, normalizedFamilyName || previous?.familyName].filter(Boolean).join(' '),
            motherName: values.motherName, nationalId: values.nationalId || null,
            applicationNumber: values.applicationNumber, birthPlace: values.birthPlace || null,
            englishName: englishName ? normalizeText(englishName) : existingStudent?.englishName || null, gender: normalizedGender || existingStudent?.gender || null, dateOfBirth,
            nationality: nationality || existingStudent?.nationality || null, idOrPassport: idOrPassport || existingStudent?.idOrPassport || null,
            universityEmail: universityEmail || existingStudent?.universityEmail || null, phone: phone ? normalizeDigits(phone) : existingStudent?.phone || null,
            collegeId, departmentId, programId, studyPlanId, academicYearId,
            semesterId, status: existingStudent?.status ?? 'PENDING_REGISTRATION', advisorId: matchingAdvisors[0]?.id ?? existingStudent?.advisorId ?? null,
            admissionDate };
        // مقارنة الطالب الموجود بالملف: فقط الأعمدة التي فيها قيمة بالملف، والفرق الفعلي بالقيمة
        const changes: ImportChange[] = [];
        if (existingStudent) {
          for (const [field, column] of Object.entries(IMPORT_COLUMN)) {
            if (!providedColumns[column] || field === 'status') continue; // الحالة لا تتغير بالاستيراد بل من «تغيير الحالة»
            const before = (existingStudent as Record<string, unknown>)[field];
            const after = (data as Record<string, unknown>)[field];
            if (comparable(before) !== comparable(after)) changes.push({ field, label: IMPORT_LABEL[field], before: show(field, before), after: show(field, after) });
          }
        }
        valid.push({ rowNumber: row.rowNumber, isUpdate: Boolean(existingStudent), providedColumns, changes, college: collegeName, program: programName, data });
      }
    }

    const notes = [...ignored].map(([label, count]) => tr('students:labelWasIgnoredInCountRowsBecause', { label: trTerm(label), count }));
    if (options.ignoreInvalidNationalId && invalidNationalIdCount) {
      notes.push(tr('students:rowsInWhichTheNationalIdNumber', { invalidNationalIdCount }));
    }
    const above = await this.aboveHours(valid);
    if (above) notes.push(tr('students:levelImportNote', { count: above }));
    const globalErrors = errors.filter((item) => item.rowNumber === 0).length;
    const actionOf = (item: (typeof valid)[number]) => !item.isUpdate ? 'إضافة' : item.changes.length ? 'تحديث' : 'مطابق';
    return {
      total: parsed.length, validCount: valid.length,
      newCount: valid.filter((item) => !item.isUpdate).length,
      updateCount: valid.filter((item) => item.isUpdate && item.changes.length).length,
      unchangedCount: valid.filter((item) => item.isUpdate && !item.changes.length).length,
      invalidNationalIdCount,
      errorCount: rowsWithErrors + globalErrors, notes, problemCount: errors.length, duplicateCount, errors,
      rows: valid.map((item) => ({ rowNumber: item.rowNumber, universityId: item.data.universityId,
        name: [item.data.firstName, item.data.middleName, item.data.familyName].filter(Boolean).join(' '),
        college: item.college, program: item.program, action: actionOf(item), changes: item.changes })),
      valid,
    };
  }

  // من يضعه الملف في سنة أعلى من ساعات نجاحه المسجلة: تنبيه فقط، فقد يكون سجله السابق خارج النظام.
  private async aboveHours(valid: Array<{ isUpdate: boolean; changes: ImportChange[]; data: { universityId: string; studyPlanId: string | null; academicYearId: string | null } }>) {
    const placed = valid.filter((item) => item.data.studyPlanId && item.data.academicYearId && (!item.isUpdate || item.changes.some((change) => change.field === 'academicYearId')));
    if (!placed.length) return 0;
    const ids = new Map((await this.prisma.student.findMany({ where: { universityId: { in: placed.map((item) => item.data.universityId) } }, select: { id: true, universityId: true } })).map((item) => [item.universityId, item.id]));
    const byLevel = new Map<string, typeof placed>();
    for (const item of placed) byLevel.set(item.data.academicYearId!, [...(byLevel.get(item.data.academicYearId!) ?? []), item]);
    let count = 0;
    for (const [levelId, items] of byLevel) count += (await aboveEarned(this.prisma, items.map((item) => ({ id: ids.get(item.data.universityId) ?? item.data.universityId, studyPlanId: item.data.studyPlanId! })), levelId)).size;
    return count;
  }

  async preview(file?: ImportFile, options: ImportOptions = {}) {
    const { valid, ...publicResult } = await this.validate(file, options);
    return publicResult;
  }

  async confirm(file: ImportFile | undefined, actingUserId: string, options: ImportOptions = {}) {
    const result = await this.validate(file, options);
    if (result.errors.length) throw new BadRequestException(tr('students:theFileHasErrorsCorrectThemAnd'));
    let imported = 0;
    let updated = 0;
    let unchanged = 0;
    const changeLog: Array<{ universityId: string; changes: ImportChange[] }> = [];
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const row of result.valid) {
          if (!row.isUpdate) {
            await tx.student.create({ data: row.data });
            imported++;
          } else if (!row.changes.length) {
            // مطابق تماماً لما بالمنظومة: لا كتابة ولا تغيير بتاريخ التعديل
            unchanged++;
          } else {
            // نحدّث الحقول التي تغيّرت فعلاً فقط
            const updateData: Record<string, unknown> = {};
            for (const change of row.changes) updateData[change.field] = (row.data as Record<string, unknown>)[change.field];
            if (row.changes.some((change) => ['firstName', 'middleName', 'familyName'].includes(change.field))) updateData.fullName = row.data.fullName;
            await tx.student.update({ where: { universityId: row.data.universityId }, data: updateData });
            updated++;
            changeLog.push({ universityId: row.data.universityId, changes: row.changes });
          }
        }
        await tx.auditLog.create({ data: {
          action: 'STUDENTS_IMPORTED', entity: 'Student', userId: actingUserId,
          details: JSON.stringify({
            imported, updated, unchanged, count: result.total,
            changes: changeLog.slice(0, AUDIT_CHANGE_LIMIT),
            ...(changeLog.length > AUDIT_CHANGE_LIMIT ? { changesOmitted: changeLog.length - AUDIT_CHANGE_LIMIT } : {}),
          }),
        } });
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Student data changed; preview the file again');
      }
      throw error;
    }
    return { total: result.total, imported, updated, unchanged, errors: 0, duplicates: result.duplicateCount };
  }
}
