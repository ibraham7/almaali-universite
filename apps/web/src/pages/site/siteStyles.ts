import { keyframes } from '@mui/material/styles';
import type { SiteContent } from '../../api/site';

// الهوية البصرية للموقع التعريفي (الشكل النهائي): أزرق ملكي من بوستر مركز المعالي مع ذهبي دافئ (نحاسي) حاضر بكل قسم،
// على خلفية كريمية. تحترم prefers-reduced-motion.
export const T = {
  // ألوان الشعار: كحلي عميق وأزرق هادئ، مع ذهبي دافئ كلمسة تمييز (خطوط، شارات، أزرار الدعوة).
  navy: '#043e69', navyDark: '#032c4b', blue: '#5d83c1', sky: '#8fb0dc',
  gold: '#c9a24a', gold2: '#ecdcae', goldDark: '#8a6612', goldText: '#f3dfa5',
  cream: '#f8f7f3', cream2: '#efede5', ink: '#13263a', muted: '#586a7e',
  line: '#e6e8ec',
  goldGrad: 'linear-gradient(135deg,#f0dca0,#c9a24a)',
  navyGrad: '#043e69',
  shadow: '0 1px 2px rgba(4,62,105,.05), 0 6px 20px rgba(4,62,105,.06)',
  ease: 'cubic-bezier(.2,.7,.2,1)',
};

export const float = keyframes`50% { transform: rotate(-2deg) translateY(-10px); }`;
// الطفو والدخول بخاصية translate (لا transform) ليبقى transform لميلان المؤشر
export const floatT = keyframes`50% { translate: 0 -10px; }`;
export const cardIn = keyframes`from { opacity: 0; translate: 0 30px; } to { opacity: 1; translate: 0 0; }`;
export const spin = keyframes`to { transform: rotate(360deg); }`;
export const drift = keyframes`50% { transform: translate(18px,-22px) scale(1.12); }`;
export const rise = keyframes`from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: none; }`;
export const shift = keyframes`50% { background-position: 100% 0; }`;
export const pulse = keyframes`0% { box-shadow: 0 0 0 0 rgba(246,213,148,.75); } 70% { box-shadow: 0 0 0 18px rgba(246,213,148,0); } 100% { box-shadow: 0 0 0 0 rgba(246,213,148,0); }`;
export const ringPulse = keyframes`0% { box-shadow: 0 0 0 0 rgba(4,62,105,.14); } 70% { box-shadow: 0 0 0 14px rgba(211,154,61,0); } 100% { box-shadow: 0 0 0 0 rgba(211,154,61,0); }`;
export const wordIn = keyframes`from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; }`;
export const pageIn = keyframes`from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; }`;
export const wiggle = keyframes`0%,100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-7px) rotate(6deg); }`;
export const bob = keyframes`50% { transform: translateY(-6px); }`;
export const slideDown = keyframes`from { transform: translateY(-100%); opacity: 0; } to { transform: none; opacity: 1; }`;
export const navIn = keyframes`from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; }`;
export const sheen = keyframes`0% { background-position: 160% 0; } 55%, 100% { background-position: -60% 0; }`;
export const calm = { '@media (prefers-reduced-motion: reduce)': { animation: 'none !important', opacity: '1 !important', transform: 'none !important', translate: 'none !important' } };

export const UNIVERSITY = { name: 'جامعة المعالي', suffix: 'الخاصة' };


// الانتقال (transition) تتحكم به قواعد الظهور العامة في SiteFx، لذا لا يوضع هنا.
export const goldCard = { bgcolor: '#fff', borderRadius: '16px', boxShadow: T.shadow, border: `1px solid ${T.line}`, transition: 'transform .25s ease-out, box-shadow .25s ease-out, border-color .25s', '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 14px 34px rgba(4,62,105,.12)', borderColor: '#d9bd78' }, '@media (prefers-reduced-motion: reduce)': { transform: 'none !important' } };


// صفحات الموقع الداخلية: صفحة تظهر في القائمة فقط إن كان لها محتوى، وإلا تُخفى.
export function siteNav(content: SiteContent | null) {
  const s = content?.settings ?? {};
  const hasAbout = Boolean(s.aboutIntro || s.vision || s.mission || s.presidentWord || s.historyIntro || content?.values.length || content?.goals.length || content?.milestones.length);
  const hasAdmission = Boolean(content?.admissionSteps.length || content?.faq.length || s.admissionIntro || s.admissionConditions || s.admissionDocuments || s.admissionDates || s.admissionFees || s.admissionHow);
  // الصفحات السبع الأساسية بترتيب التصميم المعتمد تظهر دائمًا في الشريط، والإضافية (secondary) تحت «المزيد».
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

