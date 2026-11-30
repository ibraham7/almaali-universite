import type { SiteContent } from '../../api/site';

export const UNIVERSITY = { name: 'جامعة المعالي', suffix: 'الخاصة' };
export const FULL_NAME = `${UNIVERSITY.name} ${UNIVERSITY.suffix}`;

// شعار الموقع التعريفي (شفاف) للهيرو (يُعرض بارتفاع 230px). بصيغة webp شفافة وخفيفة. الأسماء الجديدة عمدًا لأن nginx يحفظ الصور 7 أيام.
export const SITE_LOGO = '/logo-site-md.webp';
// نسخة صغيرة للهيدر والفوتر (يعرضان الشعار بارتفاع 46-64px فقط)
export const SITE_LOGO_SM = '/logo-site-sm.webp';

const dateFmt: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' };
export const fmtDate = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString('ar-EG-u-nu-latn', dateFmt) : '');
export const dayParts = (value: string | null | undefined) => {
  if (!value) return { day: '', month: '' };
  const date = new Date(value);
  return { day: date.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric' }), month: date.toLocaleDateString('ar-EG-u-nu-latn', { month: 'short' }) };
};

// صفحات الموقع الداخلية: صفحة تظهر في القائمة فقط إن كان لها محتوى، وإلا تُخفى.
export function siteNav(content: SiteContent | null) {
  const s = content?.settings ?? {};
  const hasAbout = Boolean(s.aboutIntro || s.vision || s.mission || s.presidentWord || s.historyIntro || content?.values.length || content?.goals.length || content?.milestones.length);
  const hasAdmission = Boolean(content?.admissionSteps.length || content?.faq.length || s.admissionIntro || s.admissionConditions || s.admissionDocuments || s.admissionDates || s.admissionFees || s.admissionHow);
  // الصفحات السبع الأساسية بترتيب التصميم المعتمد بالقائمة العلوية، والإضافية (secondary) بتذييل الموقع وخريطته.
  return [
    { to: '/', label: 'الرئيسية', end: true, show: true, secondary: false },
    { to: '/about', label: 'من نحن', end: false, show: hasAbout, secondary: false },
    { to: '/colleges', label: 'الكليات', end: false, show: Boolean(content?.colleges.length), secondary: false },
    { to: '/admission', label: 'القبول والتسجيل', end: false, show: hasAdmission, secondary: false },
    { to: '/events', label: 'الحياة الجامعية', end: false, show: Boolean(content?.entryCounts.EVENT), secondary: false },
    { to: '/news', label: 'الأخبار', end: false, show: Boolean(content?.latestNews.length || content?.latestAnnouncements.length), secondary: false },
    { to: '/contact', label: 'اتصل بنا', end: false, show: true, secondary: false },
    { to: '/research', label: 'البحث العلمي', end: false, show: Boolean(content?.entryCounts.RESEARCH || s.researchIntro), secondary: true },
    { to: '/graduates', label: 'الخريجون', end: false, show: Boolean(content?.entryCounts.GRADUATE_STORY || content?.entryCounts.GRADUATE_NEWS || s.graduatesIntro), secondary: true },
    { to: '/campus', label: 'المرافق والأنشطة', end: false, show: Boolean(content?.entryCounts.CAMPUS || s.campusIntro), secondary: true },
    { to: '/testimonials', label: 'قالوا عن الجامعة', end: false, show: Boolean(content?.testimonials.length), secondary: true },
  ].filter((item) => item.show);
}
