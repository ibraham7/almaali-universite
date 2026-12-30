// نظام الترجمة في الخادم. كل نص يراه المستخدم له مفتاح واحد وقيمتان في locales/ar و locales/en.
// اللغة تُقرأ من الطلب نفسه، وخارج الطلبات (المهام الدورية والتدقيق) تبقى العربية.
// ما يُحفظ في قاعدة البيانات يبقى عربياً كما كان: تغيير اللغة للعرض فقط.
import { AsyncLocalStorage } from 'node:async_hooks';
import { AR, EN } from './locales/index.js';

export type Language = 'ar' | 'en';
type Namespace = keyof typeof AR;
export type MessageKey = { [N in Namespace]: `${N}:${string & keyof (typeof AR)[N]}` }[Namespace];

// رسالة مؤجلة: تُحفظ بمفتاحها وقيمها فتُعرض لاحقاً بلغة من يقرؤها (الإشعارات).
export interface Message { key: MessageKey; params?: MessageParams }
interface TermMessage { term: string }
type Value = string | number | null | undefined | Message | TermMessage;
export type MessageParams = Record<string, Value | readonly Value[]>;
export type Text = string | Message;

const storage = new AsyncLocalStorage<Language>();
export const currentLanguage = (): Language => storage.getStore() ?? 'ar';
export const runWithLanguage = <T>(language: Language, fn: () => T): T => storage.run(language, fn);

// الواجهة ترسل «ar» أو «en» وحدها. ترويسة المتصفح الافتراضية (مثل en-US,en;q=0.9) ليست اختيار المستخدم، فتبقى العربية.
export function requestLanguage(request: { headers?: Record<string, string | string[] | undefined> } | undefined): Language {
  return request?.headers?.['accept-language'] === 'en' ? 'en' : 'ar';
}

const TABLES: Record<Language, Record<string, Record<string, string>>> = { ar: AR, en: EN };
const pairs = (arabic: Record<string, string>, english: Record<string, string>) => Object.entries(arabic).map(([key, text]) => [text, english[key]] as const);
const TERMS = new Map([...pairs(AR.labels, EN.labels), ...pairs(AR.terms, EN.terms)]);

function lookup(key: string, language: Language): string {
  const at = key.indexOf(':');
  const [namespace, name] = [key.slice(0, at), key.slice(at + 1)];
  return TABLES[language][namespace]?.[name] ?? TABLES.ar[namespace]?.[name] ?? key;
}

function show(value: Value | readonly Value[], language: Language): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map((item) => show(item, language)).join(lookup('common:listSeparator', language));
  if (typeof value !== 'object') return String(value);
  if ('term' in value) return translateTerm(value.term, language);
  return renderText(value as Message, language);
}

// تُستبدل الخانات المعروفة فقط، فيبقى أي نص آخر بين قوسين مزدوجين كما هو (خانات قوالب Word).
export function renderText(text: Text, language: Language): string {
  if (typeof text === 'string') return text;
  const params = text.params ?? {};
  return lookup(text.key, language).replace(/\{\{(\w+)\}\}/g, (slot, name: string) => (Object.hasOwn(params, name) ? show(params[name], language) : slot));
}

const translateTerm = (arabic: string, language: Language) => (language === 'ar' ? arabic : TERMS.get(arabic) ?? arabic);

// نص فوري بلغة صاحب الطلب.
export const tr = (key: MessageKey, params?: MessageParams): string => renderText({ key, params }, currentLanguage());
// نص مؤجل يُعرض بلغة قارئه.
export const trLater = (key: MessageKey, params?: MessageParams): Message => ({ key, params });
export const trNow = (text: Text): string => renderText(text, currentLanguage());
// أسماء الحقول والحالات الثابتة في الكود. ما ليس في القاموس (بيانات المستخدمين) يعود كما هو.
export const trTerm = (arabic: string | null | undefined): string => translateTerm(arabic ?? '', currentLanguage());
export const trTermLater = (arabic: string | null | undefined): TermMessage => ({ term: arabic ?? '' });

// ما يُحفظ مع الإشعار ليُعرض بلغة قارئه. النص العربي يُحفظ دائماً كما كان، فالإشعارات القديمة لا تتأثر.
export interface StoredTexts { title?: Message; body?: Message }
export function storeTexts(title: Text, body?: Text | null): { title: string; body: string | null; i18n?: StoredTexts } {
  const i18n: StoredTexts = {};
  if (typeof title !== 'string') i18n.title = title;
  if (body && typeof body !== 'string') i18n.body = body;
  return { title: renderText(title, 'ar'), body: body ? renderText(body, 'ar') : null, ...(i18n.title || i18n.body ? { i18n } : {}) };
}
export function readTexts<T extends { title: string; body?: string | null; i18n?: unknown }>(row: T, language: Language): Omit<T, 'i18n'> {
  const { i18n, ...rest } = row;
  const stored = i18n as StoredTexts | null | undefined;
  if (language === 'ar' || !stored) return rest;
  return { ...rest, title: stored.title ? renderText(stored.title, language) : rest.title, body: stored.body ? renderText(stored.body, language) : rest.body };
}
