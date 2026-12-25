import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fillTemplate, inspectTemplate, starterTemplate, type LetterRow, type LetterValues } from './letter-docx.js';

const doc = (body: string, extra: Record<string, string> = {}) => zipSync({ 'word/document.xml': strToU8(`<w:document><w:body>${body}</w:body></w:document>`), ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, strToU8(v)])) });
const p = (...runs: string[]) => `<w:p w:rsidR="1">${runs.map((r) => `<w:r><w:t>${r}</w:t></w:r>`).join('')}</w:p>`;
const values: LetterValues = { 'رقم الخطاب': '7', 'تاريخ الخطاب': '01/01/2027', 'اسم المدرّس': 'د. ليلى & <سعد>', الكلية: 'كلية العلوم', الفصل: 'الفصل الأول', 'العام الدراسي': '2026/2027', 'آخر موعد': '10/01/2027', المواد: 'جبر\nتحليل' };
const rows: LetterRow[] = [{ م: '1', المادة: 'جبر', 'رمز المادة': 'A1', الاختصاص: 'رياضيات', السنة: 'الأولى' }, { م: '2', المادة: 'تحليل', 'رمز المادة': '—', الاختصاص: 'رياضيات', السنة: 'الثانية' }];
const read = (b: Uint8Array, f = 'word/document.xml') => strFromU8(unzipSync(b)[f]);
const plain = (xml: string) => xml.replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '');

describe('قالب خطاب التكليف', () => {
  it('يملأ الخانة ولو قسمها Word إلى أجزاء، ويهرّب الرموز، ويقبل اختلاف التشكيل', () => {
    const xml = read(fillTemplate(doc(p('إلى {', '{اسم الم', 'درس}} المحترم') + p('موعد {{آخر موعد}} و{{اخر موعد}}')), values, rows));
    expect(plain(xml)).toBe('إلى د. ليلى &amp; &lt;سعد&gt; المحترمموعد 10/01/2027 و10/01/2027');
  });
  it('يكرر صف المواد فقط، ويترك رأس الجدول، ويملأ الجدول الداخلي', () => {
    const tr = (...c: string[]) => `<w:tr>${c.map((x) => `<w:tc>${x}</w:tc>`).join('')}</w:tr>`;
    const xml = read(fillTemplate(doc(`<w:tbl>${tr(`<w:tbl>${tr(p('المادة'))}${tr(p('{{م}}-{{المادة}}-{{السنة}}'))}</w:tbl>`)}</w:tbl>`), values, rows));
    expect(plain(xml)).toBe('المادة1-جبر-الأولى2-تحليل-الثانية'); expect(xml.match(/<w:tr>/g)?.length).toBe(4); expect(xml.match(/<\/w:tr>/g)?.length).toBe(4);
  });
  it('خارج الجدول تُجمع المواد، ويُملأ الترويس والتذييل', () => {
    const out = fillTemplate(doc(p('{{المواد}}') + p('{{الاختصاص}}'), { 'word/header1.xml': p('{{رقم الخطاب}}') }), values, rows);
    expect(plain(read(out))).toBe('جبر\nتحليلرياضيات'); expect(plain(read(out, 'word/header1.xml'))).toBe('7');
  });
  it('يكشف الخانات المجهولة والناقصة ويرفض غير Word', () => {
    expect(inspectTemplate(doc(p('{{اسم المدرّس}} {{شي غريب}}')))).toEqual({ found: ['اسم المدرّس'], unknown: ['شي غريب'], missing: ['آخر موعد', 'المادة'] });
    expect(() => inspectTemplate(strToU8('PK مو ملف'))).toThrow(/تعذر فتح/); expect(() => inspectTemplate(strToU8('%PDF'))).toThrow(/docx/); expect(() => inspectTemplate(zipSync({ a: strToU8('x') }))).toThrow(/ليس مستند/);
  });
  it('القالب المبدئي كامل، ولا يبقى فيه أي خانة بعد التعبئة', () => {
    expect(inspectTemplate(starterTemplate())).toMatchObject({ unknown: [], missing: [] });
    const t = plain(read(fillTemplate(starterTemplate(), values, rows))); expect(t).not.toContain('{{'); expect(t).toContain('تحليل');
  });
});
