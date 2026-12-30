// فحص الترجمة: نفس المفاتيح والمتغيّرات في ملفات اللغتين، ولا نص عربي مكتوب مباشرة في الملفات المترجَمة.
// التشغيل: pnpm --filter web i18n:check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const locales = path.join(src, 'i18n', 'locales');
const ARABIC = /[\u0600-\u06FF]/;
const problems = [];

// ما اكتملت ترجمته (مجلد أو ملف). تُضاف إليه كل وحدة عند ترجمتها، وفي النهاية يصير 'src' كله.
const TRANSLATED = [
  'App.tsx', 'main.tsx', 'auth', 'components', 'layouts', 'routes', 'pages/auth', 'api', 'constants',
  'pages/AccountPage.tsx', 'pages/AccountDetails.tsx', 'pages/SecurityPage.tsx', 'pages/LanguageSetting.tsx',
  'pages/affairs/affairsSections.ts', 'pages/finance/financeSections.ts', 'pages/help/helpSections.ts', 'pages/hr-admin/hrSections.ts',
  'pages/library/librarySections.ts', 'pages/site-admin/siteAdminSections.ts',
  'pages/shared',
  'pages/student',
  'pages/advisor',
  'pages/teaching',
  'pages/timetable',
  'pages/requests/RequestsQueuePage.tsx',
  'pages/requests/StudentRequestsPage.tsx',
  'pages/documents',
  'pages/reminders',
  'pages/surveys',
  'pages/insights',
  'pages/affairs',
  'pages/calendar',
  'pages/scheduling',
  'pages/exams',
  'pages/supervisor',
  'pages/finance',
];
// ملفات الطباعة: تُترجَم في مرحلة التقارير والطباعة.
const PRINT_LATER = [
  'pages/finance/receipt.ts', 'pages/finance/statement.ts', 'pages/finance/tablePrint.ts', 'pages/finance/voucherPrint.ts', 'pages/hr-admin/hrPrint.ts', 'pages/hr/hrPrint.ts',
  'pages/hr',
  'pages/hr-admin',
  'pages/letters',
  'pages/stores',
  'pages/library',
  'pages/quality',
  'pages/central',
  'pages/access',
  'pages/help',
  'pages/site-admin',
];
// نصوص ليست للعرض: أنماط التحقق التي تقبل الأرقام العربية.
const ALLOWED = [/^\[0-9٠-٩۰-۹\]/];

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const variables = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join();
for (const file of new Set(['ar', 'en'].flatMap((lng) => fs.readdirSync(path.join(locales, lng))))) {
  const [arFile, enFile] = ['ar', 'en'].map((lng) => path.join(locales, lng, file));
  if (!fs.existsSync(arFile) || !fs.existsSync(enFile)) { problems.push(`${file}: موجود بلغة واحدة فقط`); continue; }
  const ar = read(arFile);
  const en = read(enFile);
  // صيغ الجمع الإنجليزية (_one و_other) تقابل مفتاحاً عربياً واحداً.
  const base = (key) => (ar[key] === undefined ? key.replace(/_(one|other)$/, '') : key);
  for (const key of Object.keys(ar)) if (en[key] === undefined && !(en[`${key}_one`] && en[`${key}_other`])) problems.push(`en/${file}: ناقص «${key}»`);
  for (const [key, text] of Object.entries(en)) {
    const source = ar[base(key)];
    if (source === undefined) problems.push(`ar/${file}: ناقص «${key}»`);
    else if (variables(source) !== variables(text)) problems.push(`${file}: متغيّرات «${key}» مختلفة بين اللغتين`);
    if (!text.trim() || ARABIC.test(text)) problems.push(`en/${file}: «${key}» فارغ أو فيه عربي`);
  }
}

// ما بين «i18n-data-start» و«i18n-data-end» (وثيقة رسمية عربية) وسطر عليه (أو فوقه) «i18n-data»: قيم تُحفظ في القاعدة أو تُقارَن كما هي، وعرضها يمر عبر tTerm.
const list = (target) => (fs.statSync(target).isDirectory() ? fs.readdirSync(target).flatMap((name) => list(path.join(target, name))) : /\.tsx?$/.test(target) ? [target] : []);
for (const file of TRANSLATED.flatMap((entry) => list(path.join(src, entry))).filter((file) => !PRINT_LATER.includes(path.relative(src, file).split(path.sep).join('/')))) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = source.text.split('\n');
  let region = false;
  const inRegion = lines.map((text) => { if (text.includes('i18n-data-start')) region = true; const inside = region; if (text.includes('i18n-data-end')) region = false; return inside; });
  const isData = (line) => inRegion[line] || /i18n-data/.test(`${lines[line - 1] ?? ''}${lines[line]}`);
  const visit = (node) => {
    if ((ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && ARABIC.test(node.text) && !ALLOWED.some((re) => re.test(node.text)) && !isData(source.getLineAndCharacterOfPosition(node.getStart()).line)) {
      problems.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: نص مكتوب مباشرة «${node.text.trim().slice(0, 50)}»`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('الترجمة سليمة.');
