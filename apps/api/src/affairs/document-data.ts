import QRCode from 'qrcode';
import type { Prisma } from '../generated/prisma/client.js';
import { STUDENT_STATUS_LABEL } from '../students/student-status.js';
import { shownCode } from '../courses/course-code.js';
import { localToday } from '../teaching/attendance-calc.js';
import { latestPerCourse, summarize } from '../exams/standing-calc.js';
import { fillDocument, type Links, type Slot } from './document-docx.js';
import { SOURCE, SOURCES, isRowSource } from './document-sources.js';

// قيم المصادر لطالب محدد، ولا يُقرأ من القاعدة إلا ما تحتاجه الوثيقة.
export interface WordPayload { links: Links; values: Record<string, string>; rows: Array<Record<string, string>>; manual: Record<string, string>; addVerify: boolean }
export interface DocContext { issuingBody: string; number: string; code: string; requestNumber: string | null; requestSubject: string | null; issuedBy: string | null; now: Date }
type Db = Prisma.TransactionClient;
type Student = Prisma.StudentGetPayload<object>;

export const studentName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
// النص الرسمي في الوثيقة: المستمر «مقيّد»، وغيره باسم حالته (قيد استكمال التسجيل، مؤجل، منسحب...).
export const STATUS_TEXT: Record<string, string> = { ...STUDENT_STATUS_LABEL, CONTINUING: 'مقيّد' };
const dmy = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10).split('-').reverse().join('/') : '');
const RUNNING = ['OPEN', 'EXAMS', 'GRADING'];
const TERMS: Record<string, string> = { FIRST: 'الفصل الأول', SECOND: 'الفصل الثاني', SUMMER: 'الفصل الصيفي' };

export const keysOf = (links: Links) => new Set(Object.values(links).map((l) => l.source));

export async function collect(db: Db, s: Student, need: Set<string>, c: DocContext) {
  const has = (...k: string[]) => k.some((x) => need.has(x)); const today = localToday(c.now); const day = new Date(`${today}T00:00:00Z`);
  const [college, department, program, level, levelTerm, term, results] = await Promise.all([
    s.collegeId && has('college') ? db.college.findUnique({ where: { id: s.collegeId }, select: { nameAr: true } }) : null,
    s.departmentId && has('department') ? db.department.findUnique({ where: { id: s.departmentId }, select: { nameAr: true } }) : null,
    s.programId && has('program') ? db.program.findUnique({ where: { id: s.programId }, select: { nameAr: true } }) : null,
    s.academicYearId && has('level') ? db.academicYear.findUnique({ where: { id: s.academicYearId }, select: { nameAr: true } }) : null,
    s.semesterId && has('levelTerm') ? db.semester.findUnique({ where: { id: s.semesterId }, select: { nameAr: true } }) : null,
    // الفصل المفتوح، وإلا الذي يقع اليوم ضمن مدته.
    has('yearLabel', 'termName') ? db.universityTerm.findMany({ where: { OR: [{ status: { in: RUNNING as never } }, { startDate: { lte: day }, endDate: { gte: day }, status: { notIn: ['DRAFT', 'ARCHIVED'] as never } }] }, orderBy: { startDate: 'desc' }, select: { yearLabel: true, term: true, nameAr: true, status: true } }) : [],
    has('gpa', 'earnedCredits') || [...need].some(isRowSource) ? db.courseResult.findMany({ where: { studentId: s.id }, include: { course: { select: { code: true, nameAr: true, credits: true } }, semester: { select: { nameAr: true, semesterNumber: true, academicYear: { select: { levelNumber: true, nameAr: true } } } } } }) : [],
  ]);
  const marks = results.map((r) => ({ r, courseId: r.courseId, credits: r.course.credits, gradePoint: Number(r.gradePoint), passed: r.passed, semesterId: r.semesterId, semesterOrder: r.semester.academicYear.levelNumber * 100 + r.semester.semesterNumber, at: r.updatedAt.getTime() })).sort((a, b) => a.semesterOrder - b.semesterOrder || a.r.course.nameAr.localeCompare(b.r.course.nameAr, 'ar'));
  const now = term.find((t) => RUNNING.includes(t.status)) ?? term[0]; const last = summarize(marks).at(-1);
  const values: Record<string, string> = {
    studentName: studentName(s), firstName: s.firstName, fatherName: s.middleName ?? '', familyName: s.familyName, motherName: s.motherName ?? '', englishName: s.englishName ?? '', universityId: s.universityId, nationalId: s.nationalId ?? '',
    idOrPassport: s.idOrPassport ?? '', meritNumber: s.meritNumber ?? '', gender: s.gender ?? '', birthDate: dmy(s.dateOfBirth), birthPlace: s.birthPlace ?? '', nationality: s.nationality ?? '', phone: s.phone ?? '', universityEmail: s.universityEmail ?? '',
    college: college?.nameAr ?? '', department: department?.nameAr ?? '', program: program?.nameAr ?? '', level: level?.nameAr ?? '', levelTerm: levelTerm?.nameAr ?? '', status: STATUS_TEXT[s.status] ?? '', admissionDate: dmy(s.admissionDate),
    yearLabel: now?.yearLabel ?? '', termName: now ? TERMS[now.term] ?? now.nameAr : '', gpa: last?.cumGpa != null ? last.cumGpa.toFixed(2) : '', earnedCredits: marks.length ? String(latestPerCourse(marks).filter((m) => m.passed).reduce((a, m) => a + m.credits, 0)) : '',
    number: c.number, date: dmy(day), code: c.code, requestNumber: c.requestNumber ?? '', requestSubject: c.requestSubject ?? '', issuingBody: c.issuingBody, issuedBy: c.issuedBy ?? '',
  };
  const rows = marks.map(({ r }, i) => ({ 'row.index': String(i + 1), 'row.name': r.course.nameAr, 'row.code': shownCode(r.course.code) ?? '', 'row.credits': String(r.course.credits), 'row.score': r.score.toString(), 'row.grade': r.gradeLabel, 'row.passed': r.passed ? 'ناجح' : 'راسب', 'row.semester': `${r.semester.nameAr}، ${r.semester.academicYear.nameAr}` }));
  return { values: Object.fromEntries(Object.entries(values).filter(([k]) => need.has(k))), rows: [...need].some(isRowSource) ? rows : [] };
}

// ما هو مربوط ولا قيمة له في ملف الطالب.
export function missingOf(need: Set<string>, values: Record<string, string>, rows: unknown[]) {
  const out = [...need].filter((k) => SOURCE.has(k) && k !== 'qr' && k in values && !values[k].trim()).map((k) => SOURCE.get(k)!.label);
  if ([...need].some(isRowSource) && !rows.length) out.push('علامات الطالب');
  return out;
}

export const sampleData = (links: Links, slots: Slot[]) => ({
  values: Object.fromEntries(SOURCES.filter((s) => !isRowSource(s.key)).map((s) => [s.key, s.sample])),
  rows: [0, 1, 2].map((i) => Object.fromEntries(SOURCES.filter((s) => isRowSource(s.key)).map((s) => [s.key, s.key === 'row.index' ? String(i + 1) : s.sample]))),
  manual: Object.fromEntries(slots.filter((s) => ['manual', 'student'].includes(links[s.id]?.source)).map((s) => [s.id, SOURCE.get(links[s.id].source)!.sample])),
});

const origin = () => (process.env.CORS_ORIGINS ?? '').split(',').map((x) => x.trim()).find((x) => x.startsWith('http')) ?? 'https://uni.novanoai.online';
export async function buildWord(file: Uint8Array, w: WordPayload, number: string, code: string) {
  const used = keysOf(w.links); const footer = w.addVerify && !used.has('qr'); const qr = used.has('qr') || footer ? await QRCode.toBuffer(`${origin()}/verify/${code}`, { margin: 1, width: 300, errorCorrectionLevel: 'M' }) : null;
  return fillDocument(file, { links: w.links, values: w.values, rows: w.rows, manual: w.manual, qr, footer: footer ? `رقم الوثيقة: ${number} — رمز التحقق: ${code}` : null });
}
