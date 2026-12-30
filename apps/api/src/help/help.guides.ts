import { currentLanguage } from '../i18n/index.js';
import { AR, EN } from '../i18n/locales/index.js';

// الأدلة الابتدائية: محتوى فعلي لكل لوحة يُنشر مرة واحدة عند ظهورها، ثم يديره مسؤول التوثيق من الواجهة.
// النصوص في locales/*/guides.json: «اللوحة_title» و«اللوحة_summary» ثم «اللوحة_رقم» لعنوان الموضوع و«اللوحة_رقم_text» لنصه.
// كل سطر فقرة، والأسطر المبدوءة برقم ونقطة خطوات متسلسلة. مفاتيح «old» نصوص نُشرت في إصدارات سابقة وما زالت محفوظة.
export interface StarterGuide { title: string; summary: string; topics: Array<[title: string, body: string]> }

const TEXTS: Record<string, string> = AR.guides;
const ENGLISH = new Map(Object.entries(TEXTS).map(([key, text]) => [text, (EN.guides as Record<string, string>)[key]]));

function starter(panel: string): StarterGuide {
  const topics: StarterGuide['topics'] = [];
  for (let i = 1; TEXTS[`${panel}_${i}`]; i += 1) topics.push([TEXTS[`${panel}_${i}`], TEXTS[`${panel}_${i}_text`]]);
  return { title: TEXTS[`${panel}_title`], summary: TEXTS[`${panel}_summary`], topics };
}
export const STARTER_GUIDES: Record<string, StarterGuide> = Object.fromEntries(Object.keys(TEXTS).filter((key) => key.endsWith('_title')).map((key) => [key.slice(0, -6), starter(key.slice(0, -6))]));

// ما بقي من الدليل كما نُشر أول مرة يُعرض بلغة القارئ، وما عدّله مسؤول التوثيق يظهر كما كتبه.
export const guideText = (text: string): string => (currentLanguage() === 'en' ? ENGLISH.get(text) ?? text : text);
