import { isRtl } from '../../i18n';
import { tr } from './i18n';

// ملف Excel حقيقي (xlsx) من جدول واحد: ورقة من اليمين لليسار، والأرقام تبقى أرقاماً. الملف أرشيف zip بلا ضغط، فلا حاجة لمكتبة.
export type Cell = string | number;

// eslint-disable-next-line no-control-regex
export const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files: Array<[string, string | Uint8Array]>): Blob {
  const enc = new TextEncoder(); const parts: BlobPart[] = []; const central: BlobPart[] = []; let offset = 0; let centralSize = 0;
  for (const [path, text] of files) {
    const name = enc.encode(path), data = typeof text === 'string' ? enc.encode(text) : text, crc = crc32(data);
    // الحقول المشتركة بين ترويسة الملف والفهرس: الإصدار، الأعلام، بلا ضغط، تاريخ ثابت، المجموع، الحجمان، طول الاسم.
    const common = (v: DataView, at: number) => { v.setUint16(at, 20, true); v.setUint16(at + 8, 0x21, true); v.setUint32(at + 10, crc, true); v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true); v.setUint16(at + 22, name.length, true); };
    const local = new DataView(new ArrayBuffer(30)); local.setUint32(0, 0x04034b50, true); common(local, 4);
    const entry = new DataView(new ArrayBuffer(46)); entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); common(entry, 6); entry.setUint32(42, offset, true);
    parts.push(local.buffer as ArrayBuffer, name, data as BlobPart); central.push(entry.buffer as ArrayBuffer, name); offset += 30 + name.length + data.length; centralSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'; export const NS = 'http://schemas.openxmlformats.org'; export const MAIN = `${NS}/spreadsheetml/2006/main`; export const REL = `${NS}/officeDocument/2006/relationships`;
export function xlsxBlob(heads: string[], rows: Cell[][]): Blob {
  // النصوص تُكتب كنص صريح، فلا ينفّذ Excel ما يبدأ بعلامة معادلة.
  const cell = (c: Cell, bold: boolean) => (typeof c === 'number' && Number.isFinite(c) ? `<c><v>${c}</v></c>` : `<c t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(String(c))}</t></is></c>`);
  const line = (r: Cell[], bold = false) => `<row>${r.map((c) => cell(c, bold)).join('')}</row>`;
  const widths = heads.map((h, i) => Math.min(60, Math.max(10, h.length, ...rows.map((r) => String(r[i] ?? '').length)) + 3));
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="${xml(tr('sheetName'))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="${isRtl ? 1 : 0}" workbookViewId="0"/></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${line(heads, true)}${rows.map((r) => line(r)).join('')}</sheetData></worksheet>`],
  ]);
}
export const downloadXlsx = (title: string, heads: string[], rows: Cell[][]) => saveXlsx(title, xlsxBlob(heads, rows));
export function saveXlsx(title: string, blob: Blob) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${title.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
