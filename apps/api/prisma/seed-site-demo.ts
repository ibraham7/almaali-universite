// محتوى تجريبي للموقع التعريفي (نفس بيانات التصميم المرجعي) لمعاينة الشكل الكامل.
//   تشغيل:  pnpm exec tsx prisma/seed-site-demo.ts
//   إزالة:  pnpm exec tsx prisma/seed-site-demo.ts --remove   (أرشفة وإخفاء، لأن النظام يمنع الحذف النهائي)
// آمن: لا يكتب فوق أي قيمة حقيقية موجودة، ويعلّم كل ما يضيفه بـ updatedById/uploadedById = 'demo-seed' ليُزال بدقة.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not configured');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const MARK = 'demo-seed';
const IMG = join(process.cwd(), 'prisma', 'demo-site'); // يُشغَّل من apps/api

async function remove() {
  // النظام يمنع الحذف النهائي لجداول الموقع (trigger no_hard_delete)، فالإزالة = أرشفة/إخفاء، والموقع لا يعرض المؤرشف.
  const news = await prisma.siteNews.updateMany({ where: { updatedById: MARK }, data: { status: 'ARCHIVED' } });
  const entries = await prisma.siteEntry.updateMany({ where: { updatedById: MARK }, data: { status: 'ARCHIVED' } });
  const profiles = await prisma.siteAcademicProfile.updateMany({ where: { updatedById: MARK }, data: { isVisible: false, summary: '', details: '', mediaId: null } });
  const items = await prisma.siteContentItem.updateMany({ where: { updatedById: MARK }, data: { status: 'ARCHIVED' } });
  const tests = await prisma.siteTestimonial.updateMany({ where: { updatedById: MARK }, data: { status: 'ARCHIVED' } });
  const settings = await prisma.siteSetting.updateMany({ where: { updatedById: MARK }, data: { value: '', updatedById: null } });
  const media = await prisma.siteMedia.updateMany({ where: { uploadedById: MARK }, data: { isArchived: true } });
  console.log(`تمت الإزالة (أرشفة/إخفاء): عناصر ${items.count}، أخبار ${news.count}، فعاليات ${entries.count}، شهادات ${tests.count}، إعدادات ${settings.count}، كليات ${profiles.count}، صور ${media.count}`);
}

async function image(name: string): Promise<string> {
  const row = await prisma.siteMedia.create({ data: { fileName: `${name}.jpg`, mimeType: 'image/jpeg', sizeBytes: 0, data: new Uint8Array(readFileSync(join(IMG, `${name}.jpg`))), altText: 'صورة تجريبية', uploadedById: MARK }, select: { id: true } });
  return row.id;
}

async function main() {
  if (process.argv.includes('--remove')) return remove();
  if ((await prisma.siteMedia.count({ where: { uploadedById: MARK } })) > 0) { console.log('المحتوى التجريبي أُضيف سابقًا (ظاهرًا أو مؤرشفًا). لا يُعاد إضافته؛ للإزالة استخدم --remove.'); return undefined; }

  const img: Record<string, string> = {};
  for (const name of ['hero', 'about', 'president', 'sample-1', 'sample-2', 'sample-3', 'sample-4', 'sample-5', 'sample-6']) img[name] = await image(name);
  await prisma.$executeRawUnsafe(`UPDATE "SiteMedia" SET "sizeBytes" = octet_length("data") WHERE "uploadedById" = '${MARK}'`);

  // ---- الإعدادات: لا تُكتب إلا إن كانت غير موجودة ----
  const wanted: Record<string, string> = {
    tagline: 'علمٌ يبني الإنسان، وجامعةٌ تصنع المستقبل',
    heroImageId: img.hero,
    aboutIntro: 'جامعة المعالي الخاصة مؤسسة تعليمية تسعى لتقديم تعليم أكاديمي متميز وبيئة جامعية محفزة على البحث والإبداع. (نص تجريبي) تضم الجامعة عدداً من الكليات والأقسام الأكاديمية، وتعتمد مناهج حديثة وبيئة تعلّم تفاعلية، وتحرص على ربط الطالب بسوق العمل عبر التدريب والشراكات مع المؤسسات. كما تدعم الأنشطة الطلابية والبحث العلمي وتوفر مرافق وخدمات متكاملة للطلبة والهيئة التدريسية. (نص تجريبي مطوّل لعرض خاصية قراءة المزيد)',
    aboutImageId: img.about,
    vision: 'أن نكون جامعة رائدة محلياً ومعروفة إقليمياً بجودة التعليم والبحث العلمي.',
    mission: 'تقديم تعليم نوعي وبحث علمي تطبيقي وخدمة مجتمعية تسهم في التنمية المستدامة.',
    presidentName: 'أ.د. (اسم تجريبي)',
    presidentWord: 'أبناءنا الطلبة، أهلاً بكم في جامعتنا. نؤمن أن التعليم رسالة قبل أن يكون مهنة، ونعدكم ببيئة تدعم طموحكم. (كلمة تجريبية) ونؤكد التزام الجامعة بتوفير بيئة أكاديمية رصينة تجمع بين العلم والقيم، وبفتح أبوابها للإبداع والبحث والشراكة المجتمعية، ونتطلع إلى أن تكونوا شركاء في بناء مستقبل مشرق لجامعتنا ووطننا. (كلمة تجريبية مطولة)',
    presidentPhotoId: img.president,
    historyIntro: 'مقدمة تاريخية تجريبية',
    admissionIntro: 'مقدمة قبول تجريبية',
    admissionConditions: 'شهادة الثانوية العامة أو ما يعادلها\nالحصول على الحد الأدنى للمفاضلة حسب الاختصاص\nاجتياز المقابلة الشخصية للاختصاصات المطلوبة',
    admissionDocuments: 'صورة عن الهوية الشخصية\nأصل شهادة الثانوية\nصور شخصية حديثة\nبيان ثبوت عدم محكومية',
    admissionDates: 'بدء التسجيل: 1 أيلول\nنهاية التسجيل: 30 أيلول\nبدء الدوام: 15 تشرين الأول',
    admissionFees: 'كلية الهندسة: (قيمة تجريبية)\nكلية الطب: (قيمة تجريبية)',
    admissionHow: 'ينشئ الطالب المقبول مسبقاً حساباً، يطابق بياناته مع سجلات المقبولين، ثم يستكمل بياناته ويرفع وثائقه ويتابع حالة طلبه. (وصف تجريبي)',
    contactAddress: 'سوريا، (عنوان تجريبي)',
    contactPhone: '+963 11 000 0000',
    contactEmail: 'info@almaali.example',
    contactHours: '٨ - ٣ (تجريبي)',
    contactMapUrl: 'https://www.openstreetmap.org/export/embed.html?bbox=36.2%2C33.45%2C36.35%2C33.57&layer=mapnik',
    socialFacebook: 'https://facebook.com/', socialInstagram: 'https://instagram.com/', socialYoutube: 'https://youtube.com/',
    researchIntro: 'تعنى الجامعة بالبحث العلمي التطبيقي ودعم مبادرات الباحثين. (نص تجريبي)',
    campusIntro: 'أنشطة وفعاليات ومرافق من حياة الجامعة. (نص تجريبي)',
    graduatesIntro: 'خريجو الجامعة وإنجازاتهم. (نص تجريبي)',
  };
  const existing = new Set((await prisma.siteSetting.findMany({ select: { key: true } })).map((row) => row.key));
  const settings = Object.entries(wanted).filter(([key]) => !existing.has(key)).map(([key, value]) => ({ key, value, updatedById: MARK }));
  await prisma.siteSetting.createMany({ data: settings });

  // ---- عناصر متكررة: لكل نوع لا نضيف إلا إن لم يكن فيه عناصر حقيقية ----
  const has = async (kind: 'STAT' | 'VALUE' | 'GOAL' | 'MILESTONE' | 'ADMISSION_STEP' | 'FAQ' | 'NEWS_CATEGORY' | 'ORG_NODE' | 'QUICK_LINK') => (await prisma.siteContentItem.count({ where: { kind } })) > 0;
  const add = async (kind: Parameters<typeof has>[0], rows: Array<{ title: string; text?: string; extra?: string; id?: string }>) => {
    if (await has(kind)) return;
    await prisma.siteContentItem.createMany({ data: rows.map((row, index) => ({ id: row.id, kind, title: row.title, text: row.text ?? '', extra: row.extra ?? null, sortOrder: index, status: 'PUBLISHED' as const, updatedById: MARK })) });
  };
  await add('STAT', [['طالب وطالبة', '8,500'], ['عضو هيئة تدريس', '420'], ['كلية', '6'], ['خريج', '12,000']].map(([title, extra]) => ({ title, extra })));
  await add('VALUE', ['الجودة', 'النزاهة', 'الابتكار', 'المسؤولية المجتمعية', 'التعاون'].map((title) => ({ title })));
  await add('GOAL', [
    ['🎓', 'التميز الأكاديمي', 'تقديم برامج تعليمية حديثة تواكب معايير الجودة.'], ['🔬', 'البحث العلمي', 'دعم الأبحاث التطبيقية والنشر العلمي والمبادرات.'],
    ['🤝', 'الشراكات', 'بناء علاقات تعاون مع المؤسسات المحلية والدولية.'], ['💼', 'التأهيل لسوق العمل', 'ربط الطلبة بالتدريب والفرص المهنية.'],
    ['🌱', 'خدمة المجتمع', 'المساهمة في التنمية المستدامة والمسؤولية المجتمعية.'], ['💻', 'التحول الرقمي', 'تطوير المنظومة الإلكترونية والخدمات الرقمية للطلبة.'],
  ].map(([extra, title, text]) => ({ extra, title, text })));
  await add('MILESTONE', [['2010', 'صدور قرار تأسيس الجامعة'], ['2013', 'افتتاح أول كليتين وبدء الدراسة'], ['2018', 'إطلاق برامج الدراسات العليا'], ['2025', 'التحول الرقمي وإطلاق المنظومة الأكاديمية الإلكترونية']].map(([extra, title]) => ({ extra, title })));
  await add('ADMISSION_STEP', [['إنشاء حساب', 'يطابق الطالب المقبول مسبقاً بياناته مع سجلات المقبولين.'], ['استكمال البيانات', 'تعبئة البيانات الشخصية المطلوبة.'], ['رفع الوثائق', 'رفع الوثائق والثبوتيات المطلوبة.'], ['المراجعة', 'مراجعة الجهة المختصة وطلب النواقص عند الحاجة.']].map(([title, text]) => ({ title, text })));
  await add('FAQ', [['هل أستطيع التسجيل بدون رقم المفاضلة؟', 'نعم، تتوفر آلية تحقق بديلة. (جواب تجريبي)'], ['هل التسجيل الإلكتروني بديل عن المفاضلة؟', 'لا، يقتصر على استكمال إجراءات تسجيل المقبولين مسبقاً.']].map(([title, text]) => ({ title, text })));
  await add('NEWS_CATEGORY', ['نشاطات الجامعة', 'الإنجازات', 'المؤتمرات والزيارات', 'مواعيد التسجيل', 'بدء الفصل الدراسي', 'النتائج', 'التنويهات الرسمية'].map((title) => ({ title })));
  await add('QUICK_LINK', [['التسجيل الإلكتروني', '/admission'], ['الفعاليات', '/events'], ['الأخبار', '/news'], ['اتصل بنا', '/contact']].map(([title, extra]) => ({ title, extra })));
  const root = randomUUID(); const v1 = randomUUID(); const v2 = randomUUID(); const v3 = randomUUID();
  await add('ORG_NODE', [
    { id: root, title: 'رئيس الجامعة', text: '(هيكل تجريبي)' },
    { id: v1, title: 'نائب الرئيس للشؤون الأكاديمية', extra: root }, { id: v2, title: 'نائب الرئيس للشؤون الإدارية والمالية', extra: root }, { id: v3, title: 'نائب الرئيس لشؤون الطلاب', extra: root },
    ...['عمداء الكليات', 'الدراسات العليا والبحث العلمي', 'القبول والتسجيل'].map((title) => ({ id: randomUUID(), title, extra: v1 })),
    ...['الشؤون المالية', 'شؤون العاملين', 'المرافق والخدمات'].map((title) => ({ id: randomUUID(), title, extra: v2 })),
    ...['الأنشطة الطلابية', 'الإرشاد', 'الخريجون'].map((title) => ({ id: randomUUID(), title, extra: v3 })),
  ]);

  // ---- شهادات ----
  if ((await prisma.siteTestimonial.count()) === 0) {
    await prisma.siteTestimonial.createMany({ data: [
      { name: 'سارة م.', role: 'طالبة هندسة', text: 'بيئة داعمة وأساتذة متعاونون. (شهادة تجريبية)' },
      { name: 'د. (اسم تجريبي)', role: 'عضو هيئة تدريسية', text: 'الجامعة تشجع البحث والمبادرات. (شهادة تجريبية)' },
      { name: 'أحمد ك.', role: 'خريج 2022', text: 'حصلت على فرصة عمل قبل التخرج بفضل الجامعة. (شهادة تجريبية)' },
    ].map((row, index) => ({ ...row, sortOrder: index, status: 'PUBLISHED' as const, updatedById: MARK })) });
  }

  // ---- أخبار وإعلانات ----
  if ((await prisma.siteNews.count()) === 0) {
    const n: Array<[string, 'NEWS' | 'ANNOUNCEMENT', string, string, string, string?]> = [
      ['فتح باب التسجيل للفصل الأول', 'ANNOUNCEMENT', 'مواعيد التسجيل', '2026-11-18', 'يبدأ التسجيل من 1 كانون الأول ولغاية 15 كانون الأول. (إعلان تجريبي)'],
      ['بدء الفصل الدراسي الثاني', 'ANNOUNCEMENT', 'بدء الفصل الدراسي', '2026-11-12', 'يبدأ الدوام في الفصل الثاني في 15 شباط. (إعلان تجريبي)'],
      ['افتتاح العام الدراسي الجديد', 'NEWS', 'نشاطات الجامعة', '2026-11-10', 'أعلنت الجامعة بدء العام الدراسي الجديد بحضور الهيئة التدريسية والطلبة. (خبر تجريبي)', 'sample-1'],
      ['موعد امتحانات الفصل الأول', 'ANNOUNCEMENT', 'النتائج', '2026-11-05', 'تبدأ الامتحانات في بداية كانون الثاني، والجدول التفصيلي على لوحة الإعلانات. (إعلان تجريبي)'],
      ['تنويه رسمي حول الدوام في العطلة', 'ANNOUNCEMENT', 'التنويهات الرسمية', '2026-11-01', 'تُعطّل الجامعة يوم الخميس القادم بمناسبة رسمية. (تنويه تجريبي)'],
      ['ورشة عمل في كلية الهندسة', 'NEWS', 'نشاطات الجامعة', '2026-10-28', 'نظمت كلية الهندسة ورشة حول الذكاء الصنعي. (خبر تجريبي)', 'sample-4'],
      ['فوز فريق الجامعة بمسابقة البرمجة', 'NEWS', 'الإنجازات', '2026-10-20', 'حقق فريق من طلبة الجامعة المركز الأول في مسابقة وطنية. (خبر تجريبي)', 'sample-2'],
      ['وفد أكاديمي دولي يزور الجامعة', 'NEWS', 'المؤتمرات والزيارات', '2026-10-12', 'استقبلت الجامعة وفداً لبحث فرص التعاون العلمي. (خبر تجريبي)', 'sample-6'],
    ];
    await prisma.siteNews.createMany({ data: n.map(([title, type, category, date, body, cover]) => ({ title, type, category, summary: body.slice(0, 90), body, coverMediaId: cover ? img[cover] : null, publishedAt: new Date(`${date}T09:00:00Z`), status: 'PUBLISHED' as const, updatedById: MARK })) });
  }

  // ---- فعاليات ----
  if ((await prisma.siteEntry.count({ where: { kind: 'EVENT' } })) === 0) {
    const e: Array<[string, string, string, string, string, string[]]> = [
      ['المؤتمر العلمي السنوي', 'مؤتمر يجمع باحثين وطلبة لعرض أحدث الأبحاث والمشاريع. (وصف تجريبي)', '2027-01-15', 'قاعة المؤتمرات الكبرى', 'مؤتمرات وندوات', ['sample-2', 'sample-1', 'sample-6']],
      ['يوم الرياضة الجامعي', 'منافسات رياضية وأنشطة ترفيهية بمشاركة جميع الكليات. (وصف تجريبي)', '2026-12-05', 'ملاعب الجامعة', 'أنشطة رياضية', ['sample-5', 'sample-4']],
      ['حفل تخريج دفعة 2026', 'احتفال بتخريج الدفعة الجديدة بحضور الأهالي. (وصف تجريبي)', '2026-09-20', 'المسرح الرئيسي', 'أنشطة اجتماعية', ['sample-6', 'sample-1', 'sample-2', 'sample-3', 'sample-4', 'sample-5']],
      ['معرض الكتاب الجامعي', 'معرض ثقافي بمشاركة دور نشر محلية. (وصف تجريبي)', '2026-05-10', 'المكتبة المركزية', 'أنشطة ثقافية', ['sample-3', 'sample-2']],
    ];
    await prisma.siteEntry.createMany({ data: e.map(([title, body, date, location, category, imgs], index) => ({
      kind: 'EVENT' as const, title, summary: body.slice(0, 90), body, location, category, startsAt: new Date(`${date}T10:00:00Z`), coverMediaId: img[imgs[0]], galleryIds: imgs.map((name) => img[name]),
      sortOrder: index, status: 'PUBLISHED' as const, publishedAt: new Date(), updatedById: MARK,
    })) });
  }

  // ---- الكليات: نبذة وصورة وظهور للكليات الموجودة فعلًا بالهيكل الأكاديمي (لا نكتب فوق ما أُعدّ مسبقًا) ----
  const colleges = await prisma.college.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
  const covers = ['sample-4', 'sample-3', 'sample-5', 'sample-1', 'sample-2', 'sample-6'];
  const profiles = new Set((await prisma.siteAcademicProfile.findMany({ where: { kind: 'COLLEGE' }, select: { refId: true } })).map((row) => row.refId));
  let shown = 0;
  for (const [index, college] of colleges.entries()) {
    if (profiles.has(college.id)) continue;
    await prisma.siteAcademicProfile.create({ data: { kind: 'COLLEGE', refId: college.id, summary: 'نبذة تجريبية عن الكلية وبرامجها الأكاديمية. (وصف تجريبي)', details: 'تقدّم الكلية برامج أكاديمية حديثة وتدريباً عملياً ومختبرات متخصصة، وتشرف عليها هيئة تدريسية ذات خبرة. (تفاصيل تجريبية)', mediaId: img[covers[index % covers.length]], sortOrder: index, isVisible: true, updatedById: MARK } });
    shown += 1;
  }
  console.log(`تمت إضافة المحتوى التجريبي. كليات ظهرت: ${shown} من ${colleges.length}. للحذف لاحقًا: --remove`);
  return undefined;
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
