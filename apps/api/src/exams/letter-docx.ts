import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { norm } from '../timetable/timetable-parse.js';

// تعبئة قالب Word لخطاب التكليف. الخانات تُكتب داخل القالب بين قوسين مزدوجين مثل {{اسم المدرّس}}،
// وWord يقسم النص الواحد إلى أجزاء كثيرة، لذلك يُبحث عن الخانة في نص الفقرة كاملاً لا في كل جزء.
export const FIELDS = ['رقم الخطاب', 'تاريخ الخطاب', 'اسم المدرّس', 'الكلية', 'الفصل', 'العام الدراسي', 'آخر موعد', 'المواد'] as const;
export const ROW_FIELDS = ['م', 'المادة', 'رمز المادة', 'الاختصاص', 'السنة'] as const;
export type LetterValues = Record<(typeof FIELDS)[number], string>;
export type LetterRow = Record<(typeof ROW_FIELDS)[number], string>;

const MAX_UNPACKED = 40 * 1024 * 1024;
const SLOT = /\{\{([^{}]{1,60})\}\}/g;
export const PARTS = /^word\/(?:document|header\d*|footer\d*)\.xml$/;
const ALIASES: Record<string, string> = { 'اسم المدرس': 'اسم المدرّس', المدرس: 'اسم المدرّس', 'اسم الدكتور': 'اسم المدرّس', المقررات: 'المواد', المقرر: 'المادة', 'اسم الماده': 'المادة', 'اسم المقرر': 'المادة', 'رمز المقرر': 'رمز المادة', 'السنه الدراسيه': 'السنة', 'الفصل الدراسي': 'الفصل', 'اخر موعد للتسليم': 'آخر موعد', التاريخ: 'تاريخ الخطاب', الرقم: 'رقم الخطاب', القسم: 'الاختصاص' };
const NAMES = new Map<string, string>([...FIELDS, ...ROW_FIELDS].map((n) => [norm(n), n]));
for (const [k, v] of Object.entries(ALIASES)) NAMES.set(norm(k), v);
const nameOf = (raw: string) => NAMES.get(norm(raw)) ?? null;
const isRow = (name: string | null) => (ROW_FIELDS as readonly string[]).includes(name ?? '');

export const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// eslint-disable-next-line no-control-regex
export const encode = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const text = (xml: string) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decode(m[1])).join('');
export const paragraphs = (xml: string, fn: (p: string) => string) => xml.replace(/<w:p(?: [^>]*[^/])?>[\s\S]*?<\/w:p>/g, fn);

function fillParagraph(p: string, value: (name: string) => string | undefined) {
  if (!text(p).includes('{{')) return p;
  const segs = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => ({ at: m.index, len: m[0].length, chars: [...decode(m[1])] as string[] }));
  const owner: Array<[number, number]> = []; segs.forEach((s, i) => s.chars.forEach((c, j) => { for (let k = 0; k < c.length; k++) owner.push([i, j]); }));
  for (const m of [...segs.map((s) => s.chars.join('')).join('').matchAll(SLOT)]) {
    const v = value(m[1]); if (v === undefined) continue;
    // القيمة مكان أول حرف من الخانة (فتأخذ تنسيقه)، وتُمحى بقية حروفها.
    for (let k = m.index; k < m.index + m[0].length; k++) { const [i, j] = owner[k]; segs[i].chars[j] = k === m.index ? v : ''; }
  }
  let out = p; for (const s of [...segs].reverse()) out = `${out.slice(0, s.at)}<w:t xml:space="preserve">${encode(s.chars.join('')).replace(/\n/g, '</w:t><w:br/><w:t xml:space="preserve">')}</w:t>${out.slice(s.at + s.len)}`;
  return out;
}

// صف الجدول الذي فيه خانات المواد يتكرر لكل مادة (الصف الداخلي فقط إن كان الجدول داخل جدول).
function repeatRows(xml: string, rows: LetterRow[]) {
  const tags = [...xml.matchAll(/<w:tr(?: [^>]*[^/])?>|<\/w:tr>/g)]; const open: Array<{ at: number; nested: boolean }> = []; const found: Array<[number, number]> = [];
  for (const t of tags) {
    if (t[0] !== '</w:tr>') { open.forEach((o) => { o.nested = true; }); open.push({ at: t.index, nested: false }); continue; }
    const o = open.pop(); if (o && !o.nested) found.push([o.at, t.index + t[0].length]);
  }
  let out = xml;
  for (const [a, b] of found.reverse()) {
    const row = out.slice(a, b); if (![...text(row).matchAll(SLOT)].some((m) => isRow(nameOf(m[1])))) continue;
    out = out.slice(0, a) + rows.map((r) => paragraphs(row, (p) => fillParagraph(p, (n) => { const name = nameOf(n); return isRow(name) ? r[name as keyof LetterRow] : undefined; }))).join('') + out.slice(b);
  }
  return out;
}

export function openDocx(data: Uint8Array) {
  if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error('الملف ليس بصيغة Word الحديثة ‎(.docx). احفظه من Word بهذه الصيغة ثم ارفعه.');
  let size = 0; let files: Record<string, Uint8Array>;
  try { files = unzipSync(data, { filter: (f) => { size += f.originalSize; if (size > MAX_UNPACKED) throw new Error('big'); return true; } }); } catch { throw new Error('تعذر فتح ملف Word: قد يكون تالفاً أو محمياً بكلمة سر أو كبيراً جداً.'); }
  if (!files['word/document.xml']) throw new Error('الملف ليس مستند Word.');
  if (Object.keys(files).some((n) => /vbaProject/i.test(n))) throw new Error('الملف يحتوي وحدات ماكرو. احفظه بصيغة ‎.docx بلا ماكرو.');
  return files;
}

// ما الخانات الموجودة في القالب، وما المكتوب خطأ، وما الناقص الذي لا يصح الخطاب بدونه.
export function inspectTemplate(data: Uint8Array) {
  const files = openDocx(data); const found = new Set<string>(); const unknown = new Set<string>();
  for (const [name, bytes] of Object.entries(files)) if (PARTS.test(name)) paragraphs(strFromU8(bytes), (p) => { for (const m of text(p).matchAll(SLOT)) { const n = nameOf(m[1]); if (n) found.add(n); else unknown.add(m[1].trim()); } return p; });
  const missing: string[] = ['اسم المدرّس', 'آخر موعد'].filter((n) => !found.has(n)); if (!found.has('المادة') && !found.has('المواد')) missing.push('المادة');
  return { found: [...found], unknown: [...unknown], missing };
}

export function fillTemplate(data: Uint8Array, values: LetterValues, rows: LetterRow[]) {
  const files = openDocx(data); const all = values as Record<string, string>;
  for (const name of Object.keys(files)) if (PARTS.test(name)) files[name] = strToU8(paragraphs(repeatRows(strFromU8(files[name]), rows), (p) => fillParagraph(p, (n) => { const k = nameOf(n); return k ? all[k] ?? [...new Set(rows.map((r) => r[k as keyof LetterRow]))].join('، ') : undefined; })));
  return Buffer.from(zipSync(files, { level: 6 }));
}

/* ---------- القالب المبدئي: يُستعمل إلى أن تُرفع نسخة الجامعة المعتمدة ---------- */
const run = (t: string, o: { b?: boolean; size?: number } = {}) => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${o.b ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${o.size ?? 26}"/><w:szCs w:val="${o.size ?? 26}"/><w:rtl/></w:rPr><w:t xml:space="preserve">${encode(t)}</w:t></w:r>`;
const para = (t: string, o: { b?: boolean; size?: number; center?: boolean; after?: number } = {}) => `<w:p><w:pPr><w:bidi/><w:spacing w:after="${o.after ?? 160}" w:line="320" w:lineRule="auto"/>${o.center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${run(t, o)}</w:p>`;
const WIDTHS = [700, 3400, 1500, 2400, 1400];
const cells = (t: string[], head = false) => `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${t.map((x, i) => `<w:tc><w:tcPr><w:tcW w:w="${WIDTHS[i]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>' : ''}<w:vAlign w:val="center"/></w:tcPr>${para(x, { b: head, size: 24, center: true, after: 60 })}</w:tc>`).join('')}</w:tr>`;
export function starterTemplate() {
  const line = (n: string) => `<w:${n} w:val="single" w:sz="6" w:space="0" w:color="8A97A6"/>`;
  const table = `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="9400" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(line).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${WIDTHS.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${cells(['م', 'المادة', 'الرمز', 'الاختصاص', 'السنة'], true)}${cells(['{{م}}', '{{المادة}}', '{{رمز المادة}}', '{{الاختصاص}}', '{{السنة}}'])}</w:tbl>`;
  const body = [
    para('جامعة المعالي الخاصة', { b: true, size: 34, center: true, after: 40 }), para('قسم الامتحانات', { b: true, size: 28, center: true, after: 240 }),
    para('الرقم: {{رقم الخطاب}}', { after: 40 }), para('التاريخ: {{تاريخ الخطاب}}', { after: 240 }),
    para('خطاب تكليف بإعداد الأسئلة الامتحانية', { b: true, size: 32, center: true, after: 240 }),
    para('إلى عضو هيئة التدريس: {{اسم المدرّس}}', { b: true }), para('بواسطة عمادة {{الكلية}}'), para('تحية طيبة وبعد،'),
    para('يُرجى إعداد الأسئلة الامتحانية للمواد المبيّنة أدناه لامتحانات {{الفصل}} من العام الدراسي {{العام الدراسي}}، وتسليمها إلى قسم الامتحانات في موعد أقصاه {{آخر موعد}}.', { after: 200 }),
    table, para('', { after: 80 }), para('وتفضلوا بقبول فائق الاحترام.', { after: 400 }), para('قسم الامتحانات', { b: true }),
  ].join('');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'; const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return Buffer.from(zipSync({
    '[Content_Types].xml': strToU8(`${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    '_rels/.rels': strToU8(`${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/document.xml': strToU8(`${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`),
  }));
}
