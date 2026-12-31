import { tr } from '../i18n';
import { isRtl, joinList } from '../../../i18n';
import { HEAD, MAIN, NS, REL, saveXlsx, xml, zip } from '../../hr-admin/xlsxFile';
import { CATEGORY_COLOR, REQUIREMENT_COLOR } from '../planPalette';
import { SHEET_NAMES, categoryName, categoryRequirements, requirementName, type PlanSheets, type SheetCategory } from './sheetModel';

// ملف Excel بثلاث أوراق مترابطة بمعادلات: تعديل ساعات مقرر في «قائمة المقررات» يصل وحده إلى الخطة الاسترشادية ونسب المتطلبات.
interface Style { fill?: string; ink?: string; bold?: boolean; size?: number; align?: 'center' | 'start'; percent?: boolean; border?: boolean }
type Formula = { f: string; v: string | number };
type Value = string | number | Formula | null;

const NAVY = '#073763'; const LINE = '#B8C4CF';
const letter = (column: number): string => (column > 26 ? letter(Math.floor((column - 1) / 26)) : '') + String.fromCharCode(65 + ((column - 1) % 26));
const at = (row: number, column: number) => `${letter(column)}${row}`;
const fixed = (row: number, column: number) => `$${letter(column)}$${row}`;
const from = (sheet: string, ref: string) => `'${sheet.replace(/'/g, "''")}'!${ref}`;

class Styles {
  private keys: string[] = []; private fonts = ['<font><sz val="11"/><name val="Calibri"/></font>']; private fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private formats = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  private add(list: string[], item: string) { const found = list.indexOf(item); return found >= 0 ? found : list.push(item) - 1; }
  id(style: Style) {
    const key = JSON.stringify(style); const known = this.keys.indexOf(key); if (known >= 0) return known + 1;
    const rgb = (color: string) => `FF${color.slice(1)}`;
    const font = this.add(this.fonts, `<font>${style.bold ? '<b/>' : ''}<sz val="${style.size ?? 11}"/><color rgb="${rgb(style.ink ?? '#172B3A')}"/><name val="Calibri"/></font>`);
    const fill = style.fill ? this.add(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${rgb(style.fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const align = style.align === 'start' ? (isRtl ? 'right' : 'left') : 'center';
    this.formats.push(`<xf numFmtId="${style.percent ? 9 : 0}" fontId="${font}" fillId="${fill}" borderId="${style.border === false ? 0 : 1}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1" readingOrder="${isRtl ? 2 : 1}"/></xf>`);
    return this.keys.push(key);
  }
  xml() {
    const side = (name: string) => `<${name} style="thin"><color rgb="FF${LINE.slice(1)}"/></${name}>`;
    return `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts><fills count="${this.fills.length}">${this.fills.join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${this.formats.length}">${this.formats.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }
}

class Sheet {
  private rows = new Map<number, Map<number, string>>(); private heights = new Map<number, number>(); private merges: string[] = [];
  private breaks: number[] = [];
  private styles: Styles; private widths: number[]; private landscape: boolean;
  constructor(styles: Styles, widths: number[], landscape: boolean) { this.styles = styles; this.widths = widths; this.landscape = landscape; }
  set(row: number, column: number, value: Value, style: Style = {}) {
    const open = `<c r="${at(row, column)}" s="${this.styles.id(style)}"`;
    const cells = this.rows.get(row) ?? new Map<number, string>();
    // النص يُكتب كنص صريح فلا ينفّذ Excel ما يبدأ بعلامة معادلة؛ المعادلات من هذا الملف فقط ومعها قيمتها المحسوبة.
    if (value === null) cells.set(column, `${open}/>`);
    else if (typeof value === 'number') cells.set(column, `${open}><v>${value}</v></c>`);
    else if (typeof value === 'string') cells.set(column, `${open} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`);
    else cells.set(column, `${open}${typeof value.v === 'string' ? ' t="str"' : ''}><f>${xml(value.f)}</f><v>${typeof value.v === 'string' ? xml(value.v) : value.v}</v></c>`);
    this.rows.set(row, cells);
  }
  merge(row: number, column: number, lastRow: number, lastColumn: number, value: Value, style: Style = {}) {
    for (let r = row; r <= lastRow; r += 1) for (let c = column; c <= lastColumn; c += 1) this.set(r, c, r === row && c === column ? value : null, style);
    if (lastRow > row || lastColumn > column) this.merges.push(`${at(row, column)}:${at(lastRow, lastColumn)}`);
  }
  // صفحة طباعة جديدة تبدأ من هذا السطر.
  pageAt(row: number) { this.breaks.push(row - 1); }
  height(row: number, points: number) { this.heights.set(row, points); }
  title(sheets: PlanSheets, name: string) {
    const last = this.widths.length;
    this.merge(1, 1, 1, last, sheets.title, { bold: true, size: 18, ink: NAVY, border: false }); this.height(1, 40);
    this.merge(2, 1, 2, last, [name, sheets.subtitle].filter(Boolean).join(' — '), { bold: true, size: 13, border: false }); this.height(2, 24);
    this.merge(3, 1, 3, last, `${sheets.draft ? `${tr('sheetDraft')} · ` : ''}${sheets.info}`, { size: 10, ink: '#687987', border: false }); this.height(3, 20);
  }
  xml() {
    const rows = [...this.rows.entries()].sort((a, b) => a[0] - b[0]).map(([row, cells]) => {
      const height = this.heights.get(row);
      return `<row r="${row}"${height ? ` ht="${height}" customHeight="1"` : ''}>${[...cells.entries()].sort((a, b) => a[0] - b[0]).map(([, cell]) => cell).join('')}</row>`;
    }).join('');
    return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" rightToLeft="${isRtl ? 1 : 0}" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${this.widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>` : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="${this.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>${this.breaks.length ? `<rowBreaks count="${this.breaks.length}" manualBreakCount="${this.breaks.length}">${this.breaks.map((row) => `<brk id="${row}" max="16383" man="1"/>`).join('')}</rowBreaks>` : ''}<drawing r:id="rId1"/></worksheet>`;
  }
}

const HEADER: Style = { fill: NAVY, ink: '#FFFFFF', bold: true };
const TOTAL: Style = { fill: '#EDF4FA', ink: NAVY, bold: true };
const tint = (category: SheetCategory): Style => ({ fill: CATEGORY_COLOR[category].fill, ink: CATEGORY_COLOR[category].ink, bold: true });
const kind = (requirement: string): Style => ({ fill: REQUIREMENT_COLOR[requirement]?.fill, ink: REQUIREMENT_COLOR[requirement]?.ink });

export function planWorkbook(sheets: PlanSheets, logo: Uint8Array): Blob {
  const [requirementsName, coursesName, guideName] = SHEET_NAMES;
  const styles = new Styles();
  const { quotas, groups, levels } = sheets;
  const quotaRow = 6; const totalRow = quotaRow + quotas.length;

  // ===== قائمة المقررات: مصدر أسماء المقررات وساعاتها للورقتين الأخريين =====
  const list = new Sheet(styles, [18, 24, 34, 13, 34, 28], false); list.title(sheets, coursesName);
  const quotaHeads = [tr('sheetNature'), tr('sheetKind'), tr('sheetApprovedHours'), tr('sheetSubPercent'), tr('sheetTotalHours'), tr('sheetTotalPercent')];
  const quotaTable = (sheet: Sheet, source: boolean) => {
    quotaHeads.forEach((head, index) => sheet.set(quotaRow - 1, index + 1, head, HEADER)); sheet.height(quotaRow - 1, 32);
    quotas.forEach((item, index) => {
      const row = quotaRow + index; const link = (column: number, value: string | number): Value => (source ? null : { f: from(requirementsName, at(row, column)), v: value });
      sheet.set(row, 2, requirementName(item.requirement), kind(item.requirement));
      sheet.set(row, 3, item.required === null ? '—' : link(3, item.required) ?? item.required);
      sheet.set(row, 4, item.percent === null ? '—' : { f: `${at(row, 3)}/${fixed(totalRow, 3)}`, v: item.percent }, { percent: true });
      if (item.requirement !== 'MANDATORY') return;
      const other = quotas[index + 1]; const own = (item.required ?? 0) + (other.required ?? 0); const colors = tint(item.category);
      sheet.merge(row, 1, row + 1, 1, categoryName(item.category), colors);
      sheet.merge(row, 5, row + 1, 5, other.required === null ? '—' : { f: `SUM(${at(row, 3)}:${at(row + 1, 3)})`, v: own }, { bold: true });
      sheet.merge(row, 6, row + 1, 6, item.percent === null || other.percent === null ? '—' : { f: `SUM(${at(row, 4)}:${at(row + 1, 4)})`, v: item.percent + other.percent }, { bold: true, percent: true });
    });
    const sumOf = (column: number, value: number): Value => ({ f: `SUM(${at(quotaRow, column)}:${at(totalRow - 1, column)})`, v: value });
    sheet.merge(totalRow, 1, totalRow, 2, tr('totalGraduationHours'), TOTAL);
    sheet.set(totalRow, 3, sheets.hasQuotas ? sumOf(3, sheets.total ?? 0) : sheets.total ?? '—', TOTAL);
    sheet.set(totalRow, 4, sheets.hasQuotas ? sumOf(4, 1) : '—', { ...TOTAL, percent: true });
    sheet.set(totalRow, 5, sheets.hasQuotas ? sumOf(5, sheets.total ?? 0) : sheets.total ?? '—', TOTAL);
    sheet.set(totalRow, 6, sheets.hasQuotas ? sumOf(6, 1) : '—', { ...TOTAL, percent: true });
  };
  quotaTable(list, false);

  let row = totalRow + 2;
  [tr('sheetNature'), tr('sheetCourseKind'), tr('sheetCourseName'), tr('sheetCourseHours'), tr('sheetPrerequisite'), tr('levelSemester')].forEach((head, index) => list.set(row, index + 1, head, HEADER)); list.height(row, 28);
  const listHead = row;
  row += 1;
  const courseRow = new Map<string, number>(); const range = new Map<string, string>();
  groups.forEach((group, index) => {
    const end = row + group.courses.length - 1;
    range.set(`${group.category}-${group.requirement}`, `${at(row, 4)}:${at(end, 4)}`);
    list.merge(row, 2, end, 2, group.title, { ...tint(group.category), bold: false });
    // خانة «متطلبات الجامعة» تجمع الإجباري والاختياري معاً كما في ورقة الجامعة.
    if (groups[index - 1]?.category !== group.category) {
      // قائمة طويلة: متطلبات التخصص تبدأ بصفحة جديدة فلا تنقسم خاناتها المدموجة.
      if (group.category === 'PROGRAM' && sheets.courses.length > 35) list.pageAt(row);
      const next = groups[index + 1]?.category === group.category ? groups[index + 1].courses.length : 0;
      list.merge(row, 1, end + next, 1, categoryRequirements(group.category), { ...tint(group.category), size: 13 });
    }
    // مجموعة من مقرر واحد: عنوانها يحتاج سطرين.
    if (group.courses.length === 1) list.height(row, 48);
    for (const course of group.courses) {
      courseRow.set(course.courseId, row);
      list.set(row, 3, course.name, { align: 'start' }); list.set(row, 4, course.credits);
      list.set(row, 5, joinList(course.prerequisites.map((item) => item.name)) || null, { align: 'start' }); list.set(row, 6, course.place, { size: 10, ink: '#4A5A67' });
      row += 1;
    }
  });

  // ===== الخطة الاسترشادية =====
  const blocks = Math.max(1, ...levels.map((level) => level.semesters.length));
  const guide = new Sheet(styles, Array.from({ length: blocks }, () => [5, 26, 9, 10, 10, 24]).flat(), true); guide.title(sheets, guideName);
  const ranges = new Map<string, { hours: string; kinds: string; categories: string }>();
  let line = 5;
  for (const [index, level] of levels.entries()) {
    // سنتان في كل صفحة.
    if (index > 0 && index % 2 === 0) guide.pageAt(line);
    const width = Math.max(1, level.semesters.length) * 6;
    guide.merge(line, 1, line, width, level.name, { ...HEADER, size: 13 }); guide.height(line, 24);
    const size = Math.max(1, ...level.semesters.map((semester) => semester.courses.length));
    const first = line + 3; const last = first + size - 1;
    level.semesters.forEach((semester, block) => {
      const c = block * 6;
      const body = (column: number) => `${at(first, c + column)}:${at(last, c + column)}`;
      ranges.set(semester.id, { hours: body(3), kinds: body(4), categories: body(5) });
      guide.merge(line + 1, c + 1, line + 1, c + 6, semester.name, { fill: '#FBF3E2', ink: '#694A10', bold: true });
      [tr('sheetNumber'), tr('sheetCourseName'), tr('hours'), tr('sheetKind'), tr('sheetNature'), tr('sheetPrerequisite')].forEach((head, index) => guide.set(line + 2, c + index + 1, head, { ...TOTAL, size: 10 }));
      for (let index = 0; index < size; index += 1) {
        const course = semester.courses[index]; const r = first + index;
        guide.set(r, c + 1, index + 1, { ink: '#687987' });
        if (!course) { for (let column = 2; column <= 6; column += 1) guide.set(r, c + column, null); continue; }
        const source = courseRow.get(course.courseId)!;
        guide.set(r, c + 2, { f: from(coursesName, at(source, 3)), v: course.name }, { align: 'start' });
        guide.set(r, c + 3, { f: from(coursesName, at(source, 4)), v: course.credits });
        guide.set(r, c + 4, requirementName(course.requirement), kind(course.requirement));
        guide.set(r, c + 5, categoryName(course.category), tint(course.category));
        guide.set(r, c + 6, joinList(course.prerequisites.map((item) => item.name)) || null, { align: 'start', size: 10 });
      }
      guide.merge(last + 1, c + 1, last + 1, c + 2, tr('sheetMandatoryTotal'), TOTAL);
      guide.set(last + 1, c + 3, { f: `SUMIF(${body(4)},"${requirementName('MANDATORY')}",${body(3)})`, v: semester.mandatory }, TOTAL);
      guide.merge(last + 1, c + 4, last + 1, c + 5, tr('sheetSemesterTotal'), TOTAL);
      guide.set(last + 1, c + 6, { f: `SUM(${body(3)})`, v: semester.total }, TOTAL);
    });
    line = last + 2;
    if (level.emptySummer.length) { guide.merge(line, 1, line, width, tr('sheetNoCoursesIn', { semesters: joinList(level.emptySummer) }), { size: 10, ink: '#687987', align: 'start', border: false }); line += 1; }
    line += 1;
  }

  // ===== نسب المتطلبات =====
  const main = new Sheet(styles, [20, 22, 14, 14, 14, 14, 16, 14], false); main.title(sheets, requirementsName);
  quotaTable(main, true);
  main.set(quotaRow - 1, 7, tr('sheetOffered'), HEADER); main.set(quotaRow - 1, 8, tr('sheetDifference'), HEADER);
  quotas.forEach((item, index) => {
    const r = quotaRow + index; const source = range.get(`${item.category}-${item.requirement}`);
    main.set(r, 7, source ? { f: `SUM(${from(coursesName, source)})`, v: item.offered } : 0);
    main.set(r, 8, item.required === null ? '—' : { f: `${at(r, 7)}-${at(r, 3)}`, v: item.offered - item.required }, item.missing ? { ink: '#B3303B', bold: true } : {});
  });
  main.set(totalRow, 7, { f: `SUM(${at(quotaRow, 7)}:${at(totalRow - 1, 7)})`, v: quotas.reduce((sum, item) => sum + item.offered, 0) }, TOTAL); main.set(totalRow, 8, null, TOTAL);
  let r = totalRow + 2;
  main.merge(r, 1, r, 8, tr('sheetHoursBySemester'), { ...HEADER, size: 13 }); main.height(r, 24); r += 1;
  main.set(r, 1, tr('sheetLevel'), TOTAL); main.set(r, 2, tr('semester'), TOTAL);
  (['UNIVERSITY', 'COLLEGE', 'PROGRAM'] as const).forEach((category, index) => main.set(r, 3 + index, categoryName(category), tint(category)));
  main.set(r, 6, tr('mandatory'), TOTAL); main.merge(r, 7, r, 8, tr('sheetTotal'), TOTAL); r += 1;
  const start = r;
  for (const level of levels) {
    if (level.semesters.length === 0) continue;
    main.merge(r, 1, r + level.semesters.length - 1, 1, level.name, { bold: true });
    for (const semester of level.semesters) {
      const own = ranges.get(semester.id)!; const hours = from(guideName, own.hours);
      main.set(r, 2, semester.name);
      (['UNIVERSITY', 'COLLEGE', 'PROGRAM'] as const).forEach((category, index) => main.set(r, 3 + index, { f: `SUMIF(${from(guideName, own.categories)},"${categoryName(category)}",${hours})`, v: semester.byCategory[category] }));
      main.set(r, 6, { f: `SUMIF(${from(guideName, own.kinds)},"${requirementName('MANDATORY')}",${hours})`, v: semester.mandatory });
      main.merge(r, 7, r, 8, { f: `SUM(${hours})`, v: semester.total }, { bold: true });
      r += 1;
    }
  }
  if (r > start) {
    const semesters = levels.flatMap((level) => level.semesters);
    const total = (column: number, value: number): Value => ({ f: `SUM(${at(start, column)}:${at(r - 1, column)})`, v: value });
    main.merge(r, 1, r, 2, tr('sheetTotal'), TOTAL);
    (['UNIVERSITY', 'COLLEGE', 'PROGRAM'] as const).forEach((category, index) => main.set(r, 3 + index, total(3 + index, semesters.reduce((sum, item) => sum + item.byCategory[category], 0)), TOTAL));
    main.set(r, 6, total(6, semesters.reduce((sum, item) => sum + item.mandatory, 0)), TOTAL);
    main.merge(r, 7, r, 8, total(7, semesters.reduce((sum, item) => sum + item.total, 0)), TOTAL);
  }

  const parts = [main, list, guide]; const DRAW = `${NS}/drawingml/2006`;
  const drawing = `${HEAD}<xdr:wsDr xmlns:xdr="${DRAW}/spreadsheetDrawing" xmlns:a="${DRAW}/main"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>60000</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>40000</xdr:rowOff></xdr:from><xdr:ext cx="860000" cy="958000"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${REL}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="860000" cy="958000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
  const relations = (items: Array<[string, string, string]>) => `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
  const type = (part: string, name: string) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.${name}+xml"/>`;
  // أوراق Excel تُبنى أولاً لأن بناءها يسجّل الأنماط.
  const bodies = parts.map((part) => part.xml());
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${type('/xl/workbook.xml', 'spreadsheetml.sheet.main')}${type('/xl/styles.xml', 'spreadsheetml.styles')}${parts.map((_, index) => type(`/xl/worksheets/sheet${index + 1}.xml`, 'spreadsheetml.worksheet') + type(`/xl/drawings/drawing${index + 1}.xml`, 'drawing')).join('')}</Types>`],
    ['_rels/.rels', relations([['rId1', 'officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${SHEET_NAMES.map((name, index) => `<sheet name="${xml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="1">${xml(from(coursesName, `$${listHead}:$${listHead}`))}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', relations([...parts.map((_, index) => [`rId${index + 1}`, 'worksheet', `worksheets/sheet${index + 1}.xml`] as [string, string, string]), ['rId9', 'styles', 'styles.xml']])],
    ['xl/styles.xml', styles.xml()],
    ['xl/media/logo.png', logo],
    ...bodies.flatMap((body, index): Array<[string, string]> => [
      [`xl/worksheets/sheet${index + 1}.xml`, body],
      [`xl/worksheets/_rels/sheet${index + 1}.xml.rels`, relations([['rId1', 'drawing', `../drawings/drawing${index + 1}.xml`]])],
      [`xl/drawings/drawing${index + 1}.xml`, drawing],
      [`xl/drawings/_rels/drawing${index + 1}.xml.rels`, relations([['rId1', 'image', '../media/logo.png']])],
    ]),
  ]);
}

export async function downloadPlanWorkbook(sheets: PlanSheets) {
  const response = await fetch('/logo-icon.png');
  if (!response.ok) throw new Error('logo');
  saveXlsx(sheets.file, planWorkbook(sheets, new Uint8Array(await response.arrayBuffer())));
}
