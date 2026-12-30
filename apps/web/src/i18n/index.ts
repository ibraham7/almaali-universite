import i18next from 'i18next';
import arAccount from './locales/ar/account.json';
import arAuth from './locales/ar/auth.json';
import arCommon from './locales/ar/common.json';
import arNav from './locales/ar/nav.json';

// نظام الترجمة المركزي. كل نص ظاهر للمستخدم له مفتاح واحد وقيمتان في locales/ar و locales/en.
// تغيير اللغة يعيد تحميل الصفحة مرة واحدة، فتُبنى كل النصوص (حتى الثوابت خارج المكوّنات) باللغة الجديدة.
export type Language = 'ar' | 'en';

export const LANGUAGE_NAMES: Record<Language, string> = { ar: 'العربية', en: 'English' };
// اختيار اللغة ظاهر لمدير النظام الأعلى فقط حتى تكتمل ترجمة كل الصفحات، ثم يصير true للجميع.
export const LANGUAGE_OPEN_TO_ALL = false;

const STORAGE_KEY = 'ui_language';
const isLanguage = (value: unknown): value is Language => value === 'ar' || value === 'en';

function storedLanguage(): Language {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLanguage(value) ? value : 'ar';
  } catch {
    return 'ar';
  }
}

export const language: Language = storedLanguage();
export const isRtl = language === 'ar';
export const dir = isRtl ? 'rtl' : 'ltr';
// بداية السطر ونهايته كاتجاه فيزيائي، لما لا يقبل القيم المنطقية (MUI anchor، عناصر dir="ltr").
export const start = isRtl ? 'right' : 'left';
export const end = isRtl ? 'left' : 'right';

document.documentElement.lang = language;
document.documentElement.dir = dir;

// ملفات اللغات الأخرى وملفات الوحدات تُحمَّل عند الحاجة فقط.
const files = import.meta.glob<Record<string, string>>(['./locales/*/*.json', '!./locales/ar/{common,nav,auth,account}.json'], { import: 'default' });
const load = (lng: Language, namespace: string) => files[`./locales/${lng}/${namespace}.json`]();

const core = language === 'ar'
  ? { common: arCommon, nav: arNav, auth: arAuth, account: arAccount }
  : Object.fromEntries(await Promise.all(['common', 'nav', 'auth', 'account'].map(async (ns) => [ns, await load(language, ns)] as const)));

await i18next.init({
  lng: language,
  resources: { [language]: core },
  fallbackLng: false,
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false }, // React يهرّب النص بنفسه
});

// المفتاح كما في الملف العربي: الترجمة الناقصة أو المكتوبة خطأً يرفضها فحص الأنواع.
type Translate<Keys> = (key: keyof Keys & string, values?: Record<string, string | number | null | undefined>) => string;
const translate = i18next.t as (key: string, options: object) => string;
const translator = <Keys>(ns: string): Translate<Keys> => (key, values) => translate(key, { ...values, ns });

export const tc = translator<typeof arCommon>('common');
export const tNav = translator<typeof arNav>('nav');
export const tAuth = translator<typeof arAuth>('auth');
export const tAccount = translator<typeof arAccount>('account');

// لوحدة لها ملف مستقل: export const tr = await loadModule<typeof import('./locales/ar/finance.json')>('finance');
export async function loadModule<Keys>(ns: string): Promise<Translate<Keys>> {
  i18next.addResourceBundle(language, ns, await load(language, ns));
  return translator<Keys>(ns);
}

// لغة تنسيق التاريخ والأرقام: العربية كما كانت في كل صفحة، والإنجليزية بصيغة واحدة (يوم/شهر/سنة).
export const locale = (arabic = 'ar-SY-u-nu-latn') => (isRtl ? arabic : 'en-GB');
export const joinAnd = (items: readonly string[]) => items.join(isRtl ? ' و ' : ', ');
export const joinList = (items: readonly string[]) => items.join(isRtl ? '، ' : ', ');

// يحفظ اللغة في المتصفح (لصفحة الدخول والزيارة القادمة) ويعيد التحميل إن تغيّرت.
export function applyLanguage(next: unknown) {
  if (!isLanguage(next) || next === language) return;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    return; // بلا تخزين لا تثبت اللغة بعد التحميل، فلا نعيد التحميل بلا نهاية.
  }
  window.location.reload();
}
