import { strFromU8, strToU8, zipSync } from 'fflate';
import { PARTS, decode, encode, openDocx, paragraphs, text } from '../exams/letter-docx.js';
import { norm } from '../timetable/timetable-parse.js';
import { isRowSource, suggest } from './document-sources.js';

// تعبئة قالب Word لوثيقة. الخانة إما اسم بين قوسين مزدوجين {{اسم الطالب}}، أو فراغ منقّط «........» كما في النماذج الورقية.
export type SlotKind = 'NAMED' | 'BLANK';
export interface Slot { id: string; label: string; context: string; kind: SlotKind }
// للخانة التي يعبّئها الطالب: السؤال كما يراه، ونوع الحقل، وهل هو إلزامي.
export interface FieldLink { source: string; text?: string; label?: string; type?: 'text' | 'long' | 'number' | 'date' | 'choice'; required?: boolean; options?: string[] }
export type Links = Record<string, FieldLink>;
export interface FillData { links: Links; values: Record<string, string>; rows: Array<Record<string, string>>; manual: Record<string, string>; qr: Uint8Array | null; footer: string | null }

const DOT = '[.…_]';
// بالترتيب: اسم بين قوسين، تاريخ فارغ (.../.../20...)، ثم نقاط أو شرطات متتالية أو تمطيط طويل.
const FIND = new RegExp(`\\{\\{([^{}]{1,80})\\}\\}|(?:${DOT}|[ \\u00A0]){1,20}/(?:${DOT}|[ \\u00A0]){1,20}/(?:[ \\u00A0]*20\\d{2}|[ \\u00A0]*(?:20)?${DOT}+(?:20)?|[ \\u00A0]*20(?=\\D|$))?|${DOT}(?:[ \\u00A0]?${DOT}){3,}|…{2,}|ـ{6,}`, 'g');
const OPEN = '\uE000'; const CLOSE = '\uE001'; const TOKEN = /\uE000(\d+)\uE001/g;
const tidy = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();
const labelOf = (s: string) => { const t = tidy(s).replace(/^[\s:：،,.;\-–—)(\]\[»«"']+|[\s:：،,;\-–—(\[«"']+$/g, ''); const last = t.split(/[.،؛,:]\s+/).pop() ?? t; return last.length > 60 ? last.split(' ').slice(-6).join(' ') : last; };

// القيمة لا تلتصق بما قبلها وما بعدها، وفي سطور النماذج («الاسم: ..... الأب: .....») تحجز عرض النقاط نفسه فيبقى كل عنوان في مكانه.
interface Mark { id: string; original: string; kind: SlotKind; before: string; para: string; lead: boolean; trail: boolean; keep: boolean }

const isTitle = (s: string) => /[:：]$/.test(tidy(s)) && tidy(s).split(' ').length <= 4;
// عرض تقريبي بوحدة النقطة، وهي بعرض المسافة في الخطوط المعتادة. يميل إلى الزيادة كي لا يطول السطر عن أصله.
// i18n-data: حرف التمطيط، للمقارنة فقط.
const TATWEEL = '\u0640';
// i18n-data: مجموعات حروف لتقدير العرض، لا تُعرض.
const WIDE = 'سشصضطظ'; const NARROW = 'اأإآلرزذد:.،'; const MARK = /\p{M}/u;
const widthOf = (s: string) => [...s].reduce((sum, c) => sum + (c === '…' ? 3.6 : c === '_' ? 2 : c === TATWEEL ? 0.75 : c === '.' || c === ' ' || c === '/' ? 1 : MARK.test(c) ? 0 : WIDE.includes(c) ? 3 : NARROW.includes(c) ? 1.3 : 2.1), 0);

// يستبدل كل خانة برمز داخلي في مكانها، ويعيد قائمة الخانات. كل ما بعدها استبدال نصي بسيط داخل عنصر نص واحد.
function mark(files: Record<string, Uint8Array>) {
  const marks: Mark[] = []; const slots = new Map<string, Slot>(); const out: Record<string, string> = {};
  const names = Object.keys(files).filter((n) => PARTS.test(n)).sort((a, b) => Number(b.includes('document')) - Number(a.includes('document')) || a.localeCompare(b));
  for (const part of names) {
    const xml = strFromU8(files[part]); let blank = 0; let previous = '';
    // مربع النص محفوظ في Word مرتين (نسخة حديثة وأخرى احتياطية): فراغات النسختين خانة واحدة.
    const twins = [...xml.matchAll(/<mc:Choice[ >][\s\S]*?<\/mc:Choice>\s*<mc:Fallback>/g)].map((m) => { const start = m.index + m[0].length; return { from: m.index, mid: start, to: xml.indexOf('</mc:Fallback>', start), ids: [] as string[], n: 0 }; });
    out[part] = xml.replace(/<w:p(?: [^>]*[^/])?>[\s\S]*?<\/w:p>/g, (p: string, at: number) => {
      const segs = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => ({ at: m.index, len: m[0].length, chars: decode(m[1]).split('') }));
      const full = segs.map((s) => s.chars.join('')).join(''); const hits = [...full.matchAll(FIND)].map((m) => ({ m, lead: m[1] ? 0 : m[0].length - m[0].trimStart().length, size: m[1] ? m[0].length : m[0].trim().length })).filter((h) => h.size >= 3);
      if (!hits.length) { if (tidy(full)) previous = tidy(full); return p; }
      const form = isTitle(full.slice(0, hits[0].m.index + hits[0].lead)); const owner: Array<[number, number]> = []; segs.forEach((s, i) => s.chars.forEach((_, j) => owner.push([i, j]))); let end = 0;
      for (const [h, { m, lead, size }] of hits.entries()) {
        const from = m.index + lead; const original = full.slice(from, from + size); const pos = at + segs[owner[from][0]].at; const twin = twins.find((t) => pos >= t.from && pos < t.to);
        let id: string; let label: string; let kind: SlotKind;
        if (m[1]) { id = `n:${norm(m[1]) || m[1].trim()}`; label = tidy(m[1]); kind = 'NAMED'; }
        else {
          kind = 'BLANK'; label = labelOf(full.slice(end, from)) || (end === 0 ? labelOf(previous) : '');
          if (twin && pos >= twin.mid && twin.ids[twin.n]) id = twin.ids[twin.n++]; else { id = `b:${part.replace(/^word\/|\.xml$/g, '')}:${blank++}`; if (twin && pos < twin.mid) twin.ids.push(id); }
        }
        if (!slots.has(id)) slots.set(id, { id, label: label || 'فراغ بلا عنوان', context: tidy(full).slice(0, 160), kind });
        const token = `${OPEN}${marks.length}${CLOSE}`; const next = full.slice(from + size, hits[h + 1] ? hits[h + 1].m.index + hits[h + 1].lead : undefined);
        marks.push({
          id, original, kind, before: full.slice(0, from).match(/([\p{L}]+)[ \u00A0]+$/u)?.[1] ?? '', para: `${part}:${at}`,
          lead: (kind === 'BLANK' ? /[\p{L}\p{N}:：]$/u : /[:：]$/).test(full.slice(0, from)) && full[from - 1] !== TATWEEL, trail: /^[\p{L}\p{N}(]/u.test(next) && next[0] !== TATWEEL, keep: kind === 'BLANK' && form && isTitle(next),
        });
        for (let k = from; k < from + size; k++) { const [i, j] = owner[k]; segs[i].chars[j] = k === from ? token : ''; }
        end = m.index + m[0].length;
      }
      if (tidy(full)) previous = tidy(full);
      let done = p; for (const s of [...segs].reverse()) done = `${done.slice(0, s.at)}<w:t xml:space="preserve">${encode(s.chars.join(''))}</w:t>${done.slice(s.at + s.len)}`;
      return done;
    });
  }
  return { marks, slots: [...slots.values()], parts: out };
}

export function readTemplate(data: Uint8Array): Slot[] { return mark(openDocx(data)).slots; }

// ربط مقترح: من اسم الخانة إن عُرف، وما لا يُعرف يبقى بلا ربط ليختاره الموظف. القالب بلا أي خانة مقرر لا يُقترح له مصدر صف.
export function suggestLinks(slots: Slot[]): Links {
  const links: Links = {};
  for (const s of slots) { const source = suggest(s.label); if (source && !(s.kind === 'BLANK' && isRowSource(source))) links[s.id] = { source }; }
  return links;
}

const QR_FILE = 'almaali-qr.png';
const drawing = (rel: string, n: number) => { const e = 900000; return `<w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${e}" cy="${e}"/><wp:docPr id="${9000 + n}" name="QR ${n}" descr="رمز التحقق من الوثيقة"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${9000 + n}" name="${QR_FILE}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${e}" cy="${e}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`; };

function repeatRows(xml: string, marks: Mark[], d: FillData) {
  const tags = [...xml.matchAll(/<w:tr(?: [^>]*[^/])?>|<\/w:tr>/g)]; const open: Array<{ at: number; nested: boolean }> = []; const found: Array<[number, number]> = [];
  for (const t of tags) {
    if (t[0] !== '</w:tr>') { open.forEach((o) => { o.nested = true; }); open.push({ at: t.index, nested: false }); continue; }
    const o = open.pop(); if (o && !o.nested) found.push([o.at, t.index + t[0].length]);
  }
  const source = (n: string) => d.links[marks[Number(n)].id]?.source ?? ''; let out = xml;
  for (const [a, b] of found.reverse()) {
    const row = out.slice(a, b); if (![...row.matchAll(TOKEN)].some((m) => isRowSource(source(m[1])))) continue;
    out = out.slice(0, a) + (d.rows.length ? d.rows : [{}]).map((r: Record<string, string>) => row.replace(TOKEN, (all, n: string) => (isRowSource(source(n)) ? encode(r[source(n)] ?? '') : all))).join('') + out.slice(b);
  }
  return out;
}

export function fillDocument(data: Uint8Array, d: FillData) {
  const files = openDocx(data); const { marks, parts } = mark(files); const xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'; let images = 0; let anyQr = false;
  for (const [part, marked] of Object.entries(parts)) {
    let usesQr = false; const rel = 'rIdAlmaaliQr'; let xml = marked;
    const over = new Map<string, number>(); const picture = () => { if (!d.qr) return ''; usesQr = true; images += 1; return `</w:t>${drawing(rel, images)}<w:t xml:space="preserve">`; };
    xml = repeatRows(xml, marks, d).replace(TOKEN, (_, n: string) => {
      const m = marks[Number(n)]; const link = d.links[m.id]; const empty = m.kind === 'BLANK' ? encode(m.original) : ''; if (!link || link.source === 'blank') return empty;
      if (link.source === 'qr') return picture();
      let value = link.source === 'fixed' ? link.text : link.source === 'manual' || link.source === 'student' ? d.manual[m.id] : isRowSource(link.source) ? [...new Set(d.rows.map((r) => r[link.source]).filter(Boolean))].join('، ') : d.values[link.source];
      // «في كلية {{الكلية}}» وقيمتها «كلية الهندسة»: لا تتكرر الكلمة المكتوبة أصلاً في القالب.
      if (m.before && value && link.source !== 'fixed' && link.source !== 'manual' && link.source !== 'student') { const [first, ...rest] = value.trim().split(/\s+/); if (rest.length && norm(first) === norm(m.before)) value = rest.join(' '); }
      const shown = value?.trim(); if (!shown) return empty;
      let gap = m.trail ? 1 : 0;
      if (m.keep) { // ما زاد من قيمة طويلة يُؤخذ من فراغ الخانات التالية في السطر نفسه.
        const spare = Math.floor(widthOf(m.original) - widthOf(shown) - (m.lead ? 1 : 0) - (over.get(m.para) ?? 0)); over.set(m.para, Math.max(0, gap - spare)); gap = Math.max(gap, spare);
      }
      return `${m.lead ? ' ' : ''}${encode(shown).replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">')}${' '.repeat(gap)}`;
    });
    if (part === 'word/document.xml' && d.footer) {
      const run = (inner: string) => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr>${inner}</w:r>`; const para = (inner: string) => `<w:p><w:pPr><w:bidi/><w:spacing w:before="60" w:after="0"/><w:jc w:val="center"/></w:pPr>${inner}</w:p>`;
      const block = para(run(`<w:t xml:space="preserve">${picture()}</w:t>`)) + para(run(`<w:t xml:space="preserve">${encode(d.footer)}</w:t>`)); const at = Math.max(xml.lastIndexOf('<w:sectPr'), -1); const close = xml.lastIndexOf('</w:body>');
      // خصائص الصفحة تأتي آخر عنصر في المتن؛ إن كانت داخل فقرة فالإضافة قبل إغلاق المتن.
      const cut = at > xml.lastIndexOf('</w:p>') ? at : close; xml = xml.slice(0, cut) + block + xml.slice(cut);
    }
    files[part] = strToU8(xml);
    if (usesQr) {
      anyQr = true; const relPath = `word/_rels/${part.slice(5)}.rels`; const line = `<Relationship Id="${rel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${QR_FILE}"/>`; const old = files[relPath] ? strFromU8(files[relPath]) : '';
      files[relPath] = strToU8(old.includes('</Relationships>') ? old.replace('</Relationships>', `${line}</Relationships>`) : `${xmlHead}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${line}</Relationships>`);
    }
  }
  if (anyQr && d.qr) {
    files[`word/media/${QR_FILE}`] = d.qr; const types = strFromU8(files['[Content_Types].xml']);
    if (!/<Default [^>]*Extension="png"/i.test(types)) files['[Content_Types].xml'] = strToU8(types.replace(/<Types[^>]*>/, (t) => `${t}<Default Extension="png" ContentType="image/png"/>`));
  }
  return Buffer.from(zipSync(files, { level: 6 }));
}

export const plainText = (data: Uint8Array) => { const xml = strFromU8(openDocx(data)['word/document.xml']); const lines: string[] = []; paragraphs(xml, (p) => { lines.push(text(p)); return p; }); return lines.join('\n'); };
