// تسميات الخادم الثابتة (أسماء الصلاحيات والحالات والإعدادات وأسباب التنبيه) داخل ردود الخادم، بالإنجليزية فقط.
// تُبدَّل القيمة إذا طابقت القاموس وكان حقلها للعرض فقط. ما يعود من الواجهة إلى الخادم ليُحفظ لا يُلمس،
// ولذلك لا تُترجم هنا الأسماء القابلة للتعديل (الأدوار والقوائم): تترجمها الواجهة عند عرضها.
import { AR, EN } from './locales/index.js';
import { currentLanguage } from './index.js';

type Pattern = { test: RegExp; names: string[]; english: string };

const SLOT = /\{\{(\w+)\}\}/g;
const ARABIC = /[\u0621-\u064A]/;
const EXACT = new Map<string, string>();
const PATTERNS: Pattern[] = [];
for (const [arabic, english] of [[AR.labels, EN.labels], [AR.terms, EN.terms]] as Array<[Record<string, string>, Record<string, string>]>) {
  for (const [key, text] of Object.entries(arabic)) {
    if (!text.includes('{{')) { if (!EXACT.has(text)) EXACT.set(text, english[key]); continue; }
    const names: string[] = [];
    const body = text.split(SLOT).map((part, i) => { if (i % 2) { names.push(part); return '(.+?)'; } return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('');
    PATTERNS.push({ test: new RegExp(`^${body}$`), names, english: english[key] });
  }
}

// حقول لا تحمل إلا تسمية يكتبها الكود.
const LABEL_FIELDS = new Set(['label', 'amountLabel', 'typeLabel', 'statusLabel', 'moduleLabel', 'panelLabel', 'kindLabel', 'gradeLabel', 'termLabel', 'scopeLabel', 'eventTypeLabel', 'timingLabel', 'audienceLabels', 'permissionName', 'party', 'newPages', 'one']);
// مسارات للقراءة فقط: كل نص فيها يطابق القاموس هو تسمية.
const READ_ONLY = /^\/(central(\/(modules|reports|quality))?(\/|$)|insights|access\/me$|exam-followup\/|hr\/reports|hr\/me\/updates$|requests\/types|hr-requests\/types|affairs\/(settings|reports)|academic-settings$|calendar\/(options|terms|stage-policies|policies|rules)|finance\/dashboard)/;
// تقرير مولّد الجداول وخيارات الموارد البشرية: كل ما تحت هذه الحقول تسميات.
const LABEL_TREES = /^(criteria|hard|relaxed|unplaced|kinds|categories|recordKinds)$/;
const HAS_TREES = /^\/(scheduling|hr\/options)/;
// تفصيل الراتب (غياب، تأخير، بدلات): يحسبه الخادم ولا يعود إليه.
const PAY_DETAILS = /^\/hr\/(payroll|me\/slips)(\/|$)/;
// قيم أدخلها مستخدم ويعدّلها في مكانها (ومنها أسئلة خانات قوالب الوثائق: تعود كاملة عند الحفظ).
const UNTOUCHED = /^\/(grade-scales|surveys|site(\/|$)|help(-center)?\/(guides|mine|versions)|affairs\/(documents\/templates|services))/;
// أسماء الأشخاص وما كتبوه لا يُترجم ولو طابق القاموس.
const PERSONAL = /^(name|displayName|fullName|\w*Name|nameAr|firstName|fatherName|birthPlace|reason|note|notes|body|message|address)$/;

// «مسجّل» في القاموس اسم دور، وفي حالة السند تعني أنه مقيّد.
const VOUCHER_STATUS = 'مسجّل';
export const statusLabel = (text: string): string => (currentLanguage() === 'en' ? (text === VOUCHER_STATUS ? 'Recorded' : translateLabel(text)) : text);

export const translateLabel = (text: string): string => {
  if (!ARABIC.test(text)) return text;
  const exact = EXACT.get(text);
  if (exact) return exact;
  for (const { test, names, english } of PATTERNS) {
    const found = test.exec(text);
    if (found) return english.replace(SLOT, (_, name: string) => translateLabel(found[names.indexOf(name) + 1]));
  }
  // قائمة تسميات مفصولة بفاصلة: تُترجم إذا عُرفت كل أجزائها.
  const parts = text.split('، ');
  if (parts.length > 1 && parts.length < 60) {
    const done = parts.map((part) => translateLabel(part));
    if (done.every((part) => !ARABIC.test(part))) return done.join(', ');
  }
  return text;
};

// خلية في ملف مصدَّر (Excel أو CSV): التسميات الثابتة بلغة من طلب الملف، وما كتبه المستخدم كما هو.
export const exportCell = <T>(cell: T): T => (typeof cell === 'string' && currentLanguage() === 'en' ? (translateLabel(cell) as T) : cell);

export function translateResponse(value: unknown, path: string): unknown {
  if (UNTOUCHED.test(path)) return value;
  const readOnly = READ_ONLY.test(path);
  const trees = HAS_TREES.test(path);
  const pay = PAY_DETAILS.test(path);
  // label: القيمة تسمية. tree: كل ما تحتها تسميات.
  const walk = (node: unknown, label: boolean, tree: boolean): unknown => {
    if (typeof node === 'string') return label || tree ? translateLabel(node) : node;
    if (Array.isArray(node)) return node.map((item) => walk(item, label, tree));
    if (!node || typeof node !== 'object' || Object.getPrototypeOf(node) !== Object.prototype) return node;
    // صلاحية من تعريفات الكود: اسمها ووصفها ثابتان.
    const permission = 'moduleLabel' in node || 'sensitive' in node;
    return Object.fromEntries(Object.entries(node).map(([field, item]) => {
      const fixed = LABEL_FIELDS.has(field) || (permission && (field === 'nameAr' || field === 'description'));
      if (readOnly && item === VOUCHER_STATUS && (field === 'status' || field === 'label')) return [field, 'Recorded'];
      return [field, walk(item, fixed || (readOnly && !PERSONAL.test(field)), tree || (trees && LABEL_TREES.test(field)) || (pay && field === 'details'))];
    }));
  };
  return walk(value, false, false);
}
