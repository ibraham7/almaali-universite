import { norm } from '../timetable/timetable-parse.js';

// مصادر البيانات التي يمكن ربط خانات قالب الوثيقة بها. الاسم العربي هو ما يراه الموظف؛ المفتاح داخلي.
export interface SourceDef { key: string; label: string; group: string; sample: string; aliases?: string[] }
const G = { student: 'بيانات الطالب', study: 'البيانات الأكاديمية', doc: 'الوثيقة والطلب', row: 'جدول العلامات (صف يتكرر لكل مقرر)', other: 'غير ذلك' };

export const SOURCES: SourceDef[] = [
  { key: 'studentName', label: 'اسم الطالب الكامل', group: G.student, sample: 'أحمد محمد العلي', aliases: ['اسم الطالب', 'اسم الطالبة', 'اسم الطالب الثلاثي', 'الاسم الثلاثي', 'الاسم الكامل', 'الاسم والنسبة', 'الطالب', 'الطالبة', 'الطالب/ة', 'اسم الطالب/ة', 'بأن الطالب', 'بأن الطالبة', 'بأن الطالب/ة', 'الاسم'] },
  { key: 'firstName', label: 'الاسم الأول', group: G.student, sample: 'أحمد' },
  { key: 'fatherName', label: 'اسم الأب', group: G.student, sample: 'محمد', aliases: ['الأب', 'والده', 'والدها'] },
  { key: 'familyName', label: 'الكنية', group: G.student, sample: 'العلي', aliases: ['النسبة', 'العائلة'] },
  { key: 'motherName', label: 'اسم الأم', group: G.student, sample: 'فاطمة', aliases: ['الأم', 'والدته', 'والدتها', 'اسم الوالدة'] },
  { key: 'englishName', label: 'الاسم بالإنجليزية', group: G.student, sample: 'Ahmad Al Ali', aliases: ['الاسم باللغة الإنجليزية', 'Name', 'Student Name', 'Full Name'] },
  { key: 'universityId', label: 'الرقم الجامعي', group: G.student, sample: '26010001', aliases: ['رقم الطالب', 'صاحب الرقم الجامعي', 'رقمه الجامعي', 'رقمها الجامعي', 'صاحبة الرقم الجامعي'] },
  { key: 'nationalId', label: 'الرقم الوطني', group: G.student, sample: '01010000000' },
  { key: 'idOrPassport', label: 'رقم الهوية أو الجواز', group: G.student, sample: 'N0000000', aliases: ['رقم الهوية', 'رقم الجواز', 'رقم جواز السفر', 'رقم البطاقة'] },
  { key: 'meritNumber', label: 'رقم المفاضلة', group: G.student, sample: '100200' },
  { key: 'gender', label: 'الجنس', group: G.student, sample: 'ذكر' },
  { key: 'birthDate', label: 'تاريخ الميلاد', group: G.student, sample: '15/03/2006', aliases: ['تولد', 'مواليد', 'تاريخ الولادة', 'التولد'] },
  { key: 'birthPlace', label: 'مكان الولادة', group: G.student, sample: 'حلب', aliases: ['محل الولادة', 'مكان الميلاد'] },
  { key: 'nationality', label: 'الجنسية', group: G.student, sample: 'سوري' },
  { key: 'phone', label: 'رقم الهاتف', group: G.student, sample: '0900000000', aliases: ['الهاتف', 'الجوال', 'رقم الجوال', 'الموبايل'] },
  { key: 'universityEmail', label: 'البريد الجامعي', group: G.student, sample: 'student@example.edu', aliases: ['البريد الإلكتروني'] },

  { key: 'college', label: 'الكلية', group: G.study, sample: 'كلية الهندسة', aliases: ['كلية', 'في كلية', 'اسم الكلية'] },
  { key: 'department', label: 'القسم', group: G.study, sample: 'هندسة الحاسوب', aliases: ['قسم', 'الاختصاص', 'التخصص', 'اختصاص'] },
  { key: 'program', label: 'البرنامج', group: G.study, sample: 'بكالوريوس', aliases: ['الدرجة', 'الدرجة العلمية', 'برنامج', 'المرحلة'] },
  { key: 'level', label: 'السنة الدراسية للطالب', group: G.study, sample: 'السنة الثانية', aliases: ['السنة', 'السنة الدراسية', 'في السنة', 'المستوى'] },
  { key: 'levelTerm', label: 'فصل الطالب في خطته', group: G.study, sample: 'الفصل الأول' },
  { key: 'status', label: 'الحالة الدراسية', group: G.study, sample: 'مقيّد', aliases: ['الحالة', 'حالة القيد', 'حالة الطالب', 'وضع الطالب', 'حالته الدراسية', 'حالتها الدراسية'] },
  { key: 'admissionDate', label: 'تاريخ القبول', group: G.study, sample: '01/09/2026', aliases: ['تاريخ التسجيل', 'تاريخ الالتحاق', 'تاريخ القيد'] },
  { key: 'yearLabel', label: 'العام الدراسي الحالي', group: G.study, sample: '2026/2027', aliases: ['العام الدراسي', 'العام الجامعي', 'للعام الدراسي'] },
  { key: 'termName', label: 'الفصل الدراسي الحالي', group: G.study, sample: 'الفصل الأول', aliases: ['الفصل الدراسي', 'الفصل'] },
  { key: 'gpa', label: 'المعدل التراكمي', group: G.study, sample: '3.25', aliases: ['المعدل', 'معدله التراكمي', 'معدلها التراكمي', 'بمعدل'] },
  { key: 'earnedCredits', label: 'الساعات المنجزة', group: G.study, sample: '48', aliases: ['عدد الساعات المنجزة', 'الساعات المعتمدة المنجزة', 'مجموع الساعات'] },

  { key: 'number', label: 'رقم الوثيقة', group: G.doc, sample: 'DOC-27-0001', aliases: ['الرقم', 'رقم', 'العدد', 'رقم الكتاب', 'رقم الصادر'] },
  { key: 'date', label: 'تاريخ الإصدار', group: G.doc, sample: '27/12/2026', aliases: ['التاريخ', 'تاريخ', 'حلب في', 'في', 'تاريخ الوثيقة', 'حرر بتاريخ', 'حررت في', 'حرر في'] },
  { key: 'requestNumber', label: 'رقم الطلب', group: G.doc, sample: 'SR-27-0001' },
  { key: 'requestSubject', label: 'موضوع الطلب', group: G.doc, sample: 'وثيقة قيد للسفارة', aliases: ['الموضوع', 'الغرض', 'الغاية'] },
  { key: 'issuingBody', label: 'الجهة المصدرة', group: G.doc, sample: 'دائرة شؤون الطلاب' },
  { key: 'issuedBy', label: 'اسم الموظف الذي أصدرها', group: G.doc, sample: 'موظف شؤون الطلاب', aliases: ['اسم الموظف', 'الموظف المختص'] },
  { key: 'code', label: 'رمز التحقق (نص)', group: G.doc, sample: 'ABCDEFGHJKLMNPQR', aliases: ['رمز التحقق'] },
  { key: 'qr', label: 'رمز التحقق (صورة QR)', group: G.doc, sample: '', aliases: ['QR', 'رمز QR', 'باركود', 'كيو ار'] },

  { key: 'row.index', label: 'رقم السطر', group: G.row, sample: '1', aliases: ['م', 'ت', 'تسلسل', 'الرقم المتسلسل'] },
  { key: 'row.name', label: 'اسم المقرر', group: G.row, sample: 'الرياضيات 1', aliases: ['المقرر', 'المادة', 'اسم المادة'] },
  { key: 'row.code', label: 'رمز المقرر', group: G.row, sample: 'MATH101', aliases: ['رمز المادة'] },
  { key: 'row.credits', label: 'ساعات المقرر', group: G.row, sample: '3', aliases: ['الساعات', 'عدد الساعات', 'الساعات المعتمدة'] },
  { key: 'row.score', label: 'العلامة', group: G.row, sample: '85', aliases: ['الدرجة المستحقة', 'علامة المقرر', 'الدرجة رقماً'] },
  { key: 'row.grade', label: 'التقدير', group: G.row, sample: 'جيد جداً' },
  { key: 'row.passed', label: 'النتيجة (ناجح / راسب)', group: G.row, sample: 'ناجح', aliases: ['النتيجة'] },
  { key: 'row.semester', label: 'فصل المقرر', group: G.row, sample: 'الفصل الأول', aliases: ['فصل المادة'] },

  { key: 'fixed', label: 'نص ثابت أكتبه الآن', group: G.other, sample: '' },
  { key: 'student', label: 'يعبّئه الطالب عند تقديم الطلب', group: G.other, sample: '(يعبّئه الطالب)' },
  { key: 'manual', label: 'يكتبه الموظف عند الإصدار', group: G.other, sample: '(يكتبه الموظف)' },
  { key: 'blank', label: 'يُترك فارغاً (للتوقيع أو الكتابة باليد)', group: G.other, sample: '' },
];

export const SOURCE = new Map(SOURCES.map((s) => [s.key, s]));
export const isRowSource = (key: string) => key.startsWith('row.');
// الخانات التي تُترك للتوقيع والختم.
const SIGN = /توقيع|ختم|يعتمد|مصادقه|صادق/;
// «عميد الكلية» و«رئيس القسم» اسم شخص لا اسم الكلية: يختاره الموظف بنفسه.
const PERSON = /(^| )(عميد|رييس|رئيس|مدير|مديره|امين|وكيل|نايب|نائب|مسجل|المسجل|معاون)( |$)/;
const NAMES = new Map<string, string>();
for (const s of SOURCES) if (s.group !== G.other) for (const n of [s.label, ...(s.aliases ?? [])]) if (!NAMES.has(norm(n))) NAMES.set(norm(n), s.key);
export const keyOf = (name: string) => (SOURCE.has(name.trim()) ? name.trim() : NAMES.get(norm(name)) ?? null);

// اقتراح المصدر من نص الخانة: الاسم كاملاً أولاً، ثم آخر كلماته («مسجّل في كلية» ← الكلية).
export function suggest(label: string): string | null {
  const full = keyOf(label); if (full) return full; const words = norm(label).split(' ').filter(Boolean); if (!words.length) return null;
  if (SIGN.test(words.slice(-3).join(' '))) return 'blank';
  if (PERSON.test(words.slice(-3).join(' '))) return null;
  for (let n = Math.min(5, words.length); n >= 1; n -= 1) { const tail = words.slice(-n).join(' '); const hit = NAMES.get(tail) ?? (tail.startsWith('و') ? NAMES.get(tail.slice(1)) : undefined); if (hit && tail.length > 2) return hit; }
  return null;
}
