import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fillDocument, plainText, readTemplate, suggestLinks, type FillData, type Links } from './document-docx.js';

const t = (s: string) => `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${s}</w:t></w:r>`;
const p = (...runs: string[]) => `<w:p><w:pPr><w:bidi/></w:pPr>${runs.map(t).join('')}</w:p>`;
const row = (...cells: string[]) => `<w:tr>${cells.map((c) => `<w:tc>${p(c)}</w:tc>`).join('')}</w:tr>`;
const docx = (body: string, extra: Record<string, string> = {}) => Buffer.from(zipSync(Object.fromEntries(Object.entries({
  '[Content_Types].xml': '<Types xmlns="x"><Default Extension="xml" ContentType="application/xml"/></Types>',
  'word/document.xml': `<w:document><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`, ...extra,
}).map(([k, v]) => [k, strToU8(v)]))));
const data = (links: Links, o: Partial<FillData> = {}): FillData => ({ links, values: {}, rows: [], manual: {}, qr: null, footer: null, ...o });
const byLabel = (f: Buffer) => Object.fromEntries(readTemplate(f).map((s) => [s.label, s.id]));

describe('reading an approved Word template', () => {
  it('finds dotted blanks with the words before them, even when Word splits the text into pieces', () => {
    const f = docx(p('بأن الطا', 'لب: ....', '...... الرقم الجامعي: ………… ') + p('كلية ____________ قسم ـــــــــــــــ') + p('توقيع المسجّل: ..............'));
    const slots = readTemplate(f); expect(slots.map((s) => s.label)).toEqual(['بأن الطالب', 'الرقم الجامعي', 'كلية', 'قسم', 'توقيع المسجّل']);
    expect(Object.values(suggestLinks(slots)).map((l) => l.source)).toEqual(['studentName', 'universityId', 'college', 'department', 'blank']);
  });
  it('treats an empty date as one blank and ignores ellipsis, slashes and links in the text', () => {
    const slots = readTemplate(docx(p('التاريخ: ..../..../20....') + p('حلب في   /   /  2026') + p('الطالب/ة وغير ذلك... انظر http://a.b/c/d و 30/12/2026 …')));
    expect(slots.map((s) => [s.label, s.kind])).toEqual([['التاريخ', 'BLANK'], ['حلب في', 'BLANK']]);
  });
  it('uses the previous cell as the label in a form table, and one slot per repeated name', () => {
    const slots = readTemplate(docx(`<w:tbl>${row('اسم الأم', '..........')}</w:tbl>${p('{{اسم الطالب}} ثم {{ اسم الطالب }}')}`));
    expect(slots.map((s) => s.label)).toEqual(['اسم الأم', 'اسم الطالب']);
  });
  it('counts a text box once although Word stores it twice', () => {
    const box = (x: string) => `<w:txbxContent>${p(x)}</w:txbxContent>`; const f = docx(`<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps">${box('الرقم: ........')}</mc:Choice><mc:Fallback>${box('الرقم: ........')}</mc:Fallback></mc:AlternateContent></w:r></w:p>${p('الكلية: ........')}`);
    const slots = readTemplate(f); expect(slots.map((s) => s.label)).toEqual(['الرقم', 'الكلية']);
    const xml = strFromU8(unzipSync(fillDocument(f, data({ [slots[0].id]: { source: 'number' } }, { values: { number: 'D-1' } })))['word/document.xml']); expect(xml.match(/D-1/g)).toHaveLength(2);
  });
});

describe('filling it', () => {
  it('puts each value in place, keeps the blank for hand writing when empty, and escapes the text', () => {
    const f = docx(p('الاسم: ........ الأم: ........ إلى: ........ العميد: ........ توقيع: ........')); const id = byLabel(f);
    const out = fillDocument(f, data({ [id['الاسم']]: { source: 'studentName' }, [id['الأم']]: { source: 'motherName' }, [id['إلى']]: { source: 'manual' }, [id['العميد']]: { source: 'fixed', text: 'د. سامر $& <ب>' }, [id['توقيع']]: { source: 'blank' } }, { values: { studentName: 'سارة & علي', motherName: '' }, manual: { [id['إلى']]: 'السفارة' } }));
    expect(plainText(out)).toBe('الاسم: سارة & علي الأم: ........ إلى: السفارة العميد: د. سامر $& <ب> توقيع: ........');
  });
  it('does not repeat a word the template already has, and never takes a job title for a college name', () => {
    const f = docx(p('في كلية ........ السنة: ........ وحالته الدراسية: ........ عميد الكلية: ........')); const slots = readTemplate(f); const links = suggestLinks(slots);
    expect(slots.map((s) => links[s.id]?.source)).toEqual(['college', 'level', 'status', undefined]);
    expect(plainText(fillDocument(f, data(links, { values: { college: 'كلية الهندسة', level: 'السنة الثانية', status: 'مقيّد' } })))).toBe('في كلية الهندسة السنة: السنة الثانية وحالته الدراسية: مقيّد عميد الكلية: ........');
  });
  it('never glues a value to the words around it, and keeps the place of each title on a form line', () => {
    const line = 'الاسم والكنية:....................الأب:..............الأم:..............'; const f = docx(p(line)); const id = byLabel(f);
    const links: Links = { [id['الاسم والكنية']]: { source: 'studentName' }, [id['الأب']]: { source: 'fatherName' }, [id['الأم']]: { source: 'motherName' } };
    const out = plainText(fillDocument(f, data(links, { values: { studentName: 'قدور', fatherName: 'قصي', motherName: 'ليلى' } })));
    expect(out).toMatch(/^الاسم والكنية: قدور {5,}الأب: قصي {3,}الأم: ليلى$/); expect(out.length).toBeLessThanOrEqual(line.length);
    const long = plainText(fillDocument(f, data(links, { values: { studentName: 'عبد الرحمن محمد نور الدين الحسيني', fatherName: 'قصي', motherName: 'ليلى' } })));
    expect(long).toBe('الاسم والكنية: عبد الرحمن محمد نور الدين الحسيني الأب: قصي الأم: ليلى');
  });
  it('separates words in a sentence without leaving wide gaps, and leaves brackets and punctuation alone', () => {
    const f = docx(p('تشهد الكلية بأن الطالب..............المولود في (..........) مسجّل لديها،..........، {{الكلية}}قسم')); const slots = readTemplate(f);
    const links: Links = Object.fromEntries(slots.map((s, i) => [s.id, { source: 'fixed', text: `ق${i}` }]));
    expect(plainText(fillDocument(f, data(links)))).toBe('تشهد الكلية بأن الطالب ق0 المولود في (ق1) مسجّل لديها،ق2، ق3 قسم');
  });
  it('repeats the marks row for every course and leaves other rows alone', () => {
    const f = docx(`<w:tbl>${row('المقرر', 'العلامة')}${row('{{المقرر}}', '{{العلامة}}')}</w:tbl>${p('الاسم: {{اسم الطالب}}')}`); const links = suggestLinks(readTemplate(f));
    const out = fillDocument(f, data(links, { values: { studentName: 'سارة' }, rows: [{ 'row.name': 'رياضيات', 'row.score': '80' }, { 'row.name': 'فيزياء', 'row.score': '70' }] }));
    expect(plainText(out).split('\n')).toEqual(['المقرر', 'العلامة', 'رياضيات', '80', 'فيزياء', '70', 'الاسم: سارة']);
    expect(plainText(fillDocument(f, data(links))).split('\n')).toEqual(['المقرر', 'العلامة', '', '', 'الاسم: ']);
  });
  it('adds the QR picture where linked or under the text, with its file and relation', () => {
    const f = docx(p('{{QR}}')); const qr = new Uint8Array([1, 2, 3]); const files = unzipSync(fillDocument(f, data(suggestLinks(readTemplate(f)), { qr })));
    expect(files['word/media/almaali-qr.png']).toEqual(qr); expect(strFromU8(files['word/_rels/document.xml.rels'])).toContain('media/almaali-qr.png'); expect(strFromU8(files['[Content_Types].xml'])).toContain('image/png'); expect(strFromU8(files['word/document.xml'])).toContain('r:embed="rIdAlmaaliQr"');
    const under = strFromU8(unzipSync(fillDocument(docx(p('نص')), data({}, { qr, footer: 'رمز التحقق: ABC' })))['word/document.xml']); expect(under.indexOf('رمز التحقق: ABC')).toBeLessThan(under.indexOf('<w:sectPr')); expect(under.indexOf('<w:drawing>')).toBeGreaterThan(under.indexOf('نص'));
  });
});
