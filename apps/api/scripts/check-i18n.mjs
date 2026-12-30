// فحص ترجمة الخادم: نفس المفاتيح والمتغيّرات باللغتين، ولا رسالة خطأ أو إشعار مكتوبة مباشرة في الكود،
// ولا أي نص عربي جديد خارج القاموس. يعمل تلقائياً مع كل build، فلا يُنشر نص بلا ترجمة.
// التشغيل: pnpm --filter api i18n:check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const locales = path.join(src, 'i18n', 'locales');
const ARABIC = /[\u0621-\u064A]/;
const problems = [];

// كلمات عربية يكتبها المستخدم كما هي (كلمة التأكيد، «لا يوجد»، خانات قوالب Word)، فتظهر داخل النص الإنجليزي.
const ARABIC_IN_ENGLISH = new Set(['common:typeTheWordToConfirm', 'students:noFieldsWereFoundInTheFile', 'terms:requiredAttachmentsWriteIfThereAreNone', 'terms:feesWriteIfThereAreNone']);
// دوال فحص الحقول: اسم الحقل الذي تأخذه يُترجم من ملف terms.
const FIELD_CHECKS = /^(need|numOrNull|dateNeed|dateOrNull|int|parseDate|lookup)$/;
// جمل تُحفظ في القاعدة أو السجل فتبقى عربية، أو لم تُترجم بعد (تقارير وقوالب ملفات). تُحذف من هنا عند ترجمتها.
const LATER = /(seed)[\w.-]*\.ts$/;
const STORED = /^(note|decisionNote|details|reason|description|voidReason|appliedNote)$/;
const STORED_SENTENCES = /سحبه (مقدّمه|مدير النظام)|سُوّيت العهدة|اعتُمد الطلب، والتنفيذ|صدر أمر صرف|سُجّلت .* عليك|نُزّلت/;
const NOTIFIERS = /(^|\.)(notify\w*|tell)$/;

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const variables = (text) => [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))].sort().join();
const files = new Set(['ar', 'en'].flatMap((language) => fs.readdirSync(path.join(locales, language))));
const keys = new Set();
for (const file of files) {
  const [arFile, enFile] = ['ar', 'en'].map((language) => path.join(locales, language, file));
  if (!fs.existsSync(arFile) || !fs.existsSync(enFile)) { problems.push(`${file}: موجود بلغة واحدة فقط`); continue; }
  const [ar, en, namespace] = [read(arFile), read(enFile), path.basename(file, '.json')];
  for (const key of new Set([...Object.keys(ar), ...Object.keys(en)])) {
    keys.add(`${namespace}:${key}`);
    if (ar[key] === undefined || en[key] === undefined) problems.push(`${file}: «${key}» موجود بلغة واحدة فقط`);
    else if (variables(ar[key]) !== variables(en[key])) problems.push(`${file}: متغيّرات «${key}» مختلفة بين اللغتين`);
    else if (!en[key].trim() || (ARABIC.test(en[key]) && !ARABIC_IN_ENGLISH.has(`${namespace}:${key}`))) problems.push(`en/${file}: «${key}» فارغ أو فيه عربي`);
  }
}

const terms = new Set(Object.values(read(path.join(locales, 'ar', 'terms.json'))));
// نص ثابت له ترجمة في القاموس: يُبدَّل عند العرض أو التصدير (display.ts).
const known = new Set(['labels', 'terms'].flatMap((name) => Object.values(read(path.join(locales, 'ar', `${name}.json`)))));
// نصوص عربية كانت في الكود عند اكتمال الترجمة: تُحفظ في القاعدة أو تُقرأ من ملفات الجامعة أو تدخل في وثيقة عربية.
// لا يُضاف إليها. النص الجديد يُكتب في ملفات اللغتين، أو يوضع فوق سطره «i18n-data» إن كان يُحفظ أو يُقارَن كما هو.
const STORED_TEXTS = read(path.join(root, 'scripts', 'i18n-stored.json'));
const used = new Set();
const list = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'generated' ? [] : list(path.join(dir, e.name))) : /(?<!\.spec|\.d)\.ts$/.test(e.name) ? [path.join(dir, e.name)] : []));
for (const file of list(src)) {
  const code = fs.readFileSync(file, 'utf8');
  for (const [, key] of code.matchAll(/'(\w+:\w+)'/g)) used.add(key);
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const report = (node, why) => problems.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${why} «${node.getText().slice(0, 60)}»`);
  // نص عربي داخل رسالة. ما يُقارَن به وأسماء الحقول ليس نصاً معروضاً.
  const direct = (node, why) => {
    if (ts.isBinaryExpression(node) && /^[!=]==?$/.test(node.operatorToken.getText())) return;
    if (ts.isCallExpression(node) && (/^(trTerm|trTermLater)$/.test(node.expression.getText()) || FIELD_CHECKS.test(node.expression.getText()))) return;
    if ((ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) && ARABIC.test(node.getText())) { report(node, why); return; }
    ts.forEachChild(node, (child) => direct(child, why));
  };
  const sentences = /\.(service|controller|rules|calc)\.ts$/.test(file) && !LATER.test(file);
  const lines = code.split('\n');
  const stored = new Set(STORED_TEXTS[path.relative(src, file).split(path.sep).join('/')] ?? []);
  const newText = (node) => {
    if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && ARABIC.test(node.text) && !known.has(node.text) && !stored.has(node.text.trim())) {
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line;
      if (!/i18n-data/.test(`${lines[line - 1] ?? ''}${lines[line]}`)) report(node, 'نص جديد بلا ترجمة');
    }
    ts.forEachChild(node, newText);
  };
  if (!LATER.test(file)) newText(source);
  const visit = (node) => {
    if (sentences && ts.isPropertyAssignment(node) && STORED.test(node.name.getText())) return;
    if (sentences && ts.isCallExpression(node) && /(audit|\.log|\.error|\.warn)$/i.test(node.expression.getText())) return;
    if (sentences && (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) && /[\u0621-\u064A][^\n]*\s[^\n]*[.؟!]['`]$/.test(node.getText()) && !STORED_SENTENCES.test(node.getText()) && !known.has(node.text)) { report(node, 'رسالة مكتوبة مباشرة'); return; }
    if (ts.isNewExpression(node) && /Exception$/.test(node.expression.getText())) node.arguments?.forEach((argument) => direct(argument, 'رسالة خطأ مكتوبة مباشرة'));
    if (ts.isDecorator(node)) direct(node, 'رسالة فحص حقل مكتوبة مباشرة');
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText();
      if (NOTIFIERS.test(name)) node.arguments.forEach((argument) => direct(argument, 'إشعار مكتوب مباشرة'));
      if (FIELD_CHECKS.test(name)) for (const argument of node.arguments) if (ts.isStringLiteralLike(argument) && ARABIC.test(argument.text) && !terms.has(argument.text)) report(argument, 'اسم حقل ناقص في terms.json');
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}
for (const key of keys) if (!/^(terms|labels|guides):/.test(key) && !used.has(key)) problems.push(`مفتاح غير مستعمل: ${key}`);

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`ترجمة الخادم سليمة (${keys.size} نصاً).`);
