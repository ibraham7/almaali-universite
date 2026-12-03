import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSiteContent } from '../../api/site';
import { useAuth } from '../../auth/AuthContext';
import { useSiteEffects } from './siteEffects';
import { FULL_NAME, SITE_LOGO_SM, siteNav } from './siteStyles';
import FacebookIcon from '@mui/icons-material/Facebook';
import InstagramIcon from '@mui/icons-material/Instagram';
import YouTubeIcon from '@mui/icons-material/YouTube';
import TelegramIcon from '@mui/icons-material/Telegram';
import XIcon from '@mui/icons-material/X';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import './refsite.css';

const SOCIAL: Array<[string, string, ReactElement]> = [
  ['socialFacebook', 'فيسبوك', <FacebookIcon fontSize="inherit" />],
  ['socialInstagram', 'إنستغرام', <InstagramIcon fontSize="inherit" />],
  ['socialYoutube', 'يوتيوب', <YouTubeIcon fontSize="inherit" />],
  ['socialTelegram', 'تلغرام', <TelegramIcon fontSize="inherit" />],
  ['socialX', 'إكس', <XIcon fontSize="inherit" />],
  ['socialLinkedin', 'لينكدإن', <LinkedInIcon fontSize="inherit" />],
];

// حسابات التواصل الاجتماعي كأيقونات دائرية: تظهر فقط ما أُدخل منها (روابط https).
export function SocialTags({ settings }: { settings: Record<string, string> }) {
  const links = SOCIAL.filter(([key]) => /^https:\/\//i.test(settings[key] ?? ''));
  if (links.length === 0) return null;
  return (
    <div className="soc">
      {links.map(([key, label, icon]) => (
        <a key={key} href={settings[key]} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>{icon}</a>
      ))}
    </div>
  );
}

// الهيدر: شعار + اسم الجامعة على طرف، وقائمة الصفحات على الطرف الآخر (flex)، وزجاجي عائم فوق الهيرو.
export function SiteHeader() {
  const { content } = useSiteContent();
  // من سجّل دخوله يبقى بإمكانه تصفح الموقع التعريفي (لم نعد نحوّله تلقائيًا للنظام)، ويجد زر «لوحة التحكم» مكان «دخول الطلاب».
  const { isAuthenticated } = useAuth();
  const entry = isAuthenticated ? { to: '/dashboard', label: 'لوحة التحكم' } : { to: '/login', label: 'دخول الطلاب' };
  const [open, setOpen] = useState(false);
  const nav = siteNav(content).filter((item) => !item.secondary);
  return (
    <header className="top">
      <div className="wrap">
        <Link className="brand" to="/"><img src={SITE_LOGO_SM} alt="شعار جامعة المعالي" /><span>{FULL_NAME}</span></Link>
        <button className="burger" type="button" aria-label="القائمة" aria-expanded={open} onClick={() => setOpen(!open)}>☰</button>
        <nav className={`menu${open ? ' open' : ''}`} aria-label="التنقل الرئيسي">
          {nav.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'on' : '')} onClick={() => setOpen(false)}>{item.label}</NavLink>)}
          <NavLink to={entry.to} className="login in-menu" onClick={() => setOpen(false)}>{entry.label}</NavLink>
        </nav>
        <Link className="login hlogin" to={entry.to}>{entry.label}</Link>
      </div>
    </header>
  );
}

// التذييل: أعمدة منظمة (الهوية والتواصل الاجتماعي | روابط الموقع | الخدمات | التواصل). الخدمات تتبدل حسب حالة الدخول.
export function SiteFooter() {
  const { content } = useSiteContent();
  const { isAuthenticated } = useAuth();
  const s = content?.settings ?? {};
  const nav = siteNav(content);
  const main = nav.filter((item) => !item.secondary);
  const secondary = nav.filter((item) => item.secondary);
  const contact = [
    s.contactAddress && <li key="a"><span className="fi" aria-hidden>📍</span><span>{s.contactAddress}</span></li>,
    s.contactPhone && <li key="p"><span className="fi" aria-hidden>📞</span><span dir="ltr">{s.contactPhone}</span></li>,
    s.contactEmail && <li key="e"><span className="fi" aria-hidden>✉️</span><a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></li>,
    s.contactHours && <li key="h"><span className="fi" aria-hidden>🕒</span><span>{s.contactHours}</span></li>,
  ].filter(Boolean);
  return (
    <footer>
      <div className="wrap fgrid">
        <div className="fcol fbrand">
          <img className="flogo" src={SITE_LOGO_SM} alt="" />
          <b>{FULL_NAME}</b>
          {s.tagline && <p>{s.tagline}</p>}
          <SocialTags settings={s} />
        </div>
        <nav className="fcol" aria-label="روابط الموقع">
          <h4>روابط الموقع</h4>
          <ul>{main.map((item) => <li key={item.to}><Link to={item.to}>{item.label}</Link></li>)}</ul>
        </nav>
        <nav className="fcol" aria-label="الخدمات والصفحات الإضافية">
          <h4>الخدمات</h4>
          <ul>
            {secondary.map((item) => <li key={item.to}><Link to={item.to}>{item.label}</Link></li>)}
            {isAuthenticated
              ? <li><Link to="/dashboard">لوحة التحكم</Link></li>
              : <><li><Link to="/login">دخول الطلاب</Link></li><li><Link to="/signup">إنشاء حساب</Link></li></>}
            <li><Link to="/verify">التحقق من وثيقة</Link></li>
            <li><Link to="/sitemap">خريطة الموقع</Link></li>
          </ul>
        </nav>
        {contact.length > 0 && (
          <div className="fcol">
            <h4>تواصل معنا</h4>
            <ul className="fcontact">{contact}</ul>
          </div>
        )}
      </div>
      <div className="wrap fbottom">© {new Date().getFullYear()} {FULL_NAME}. جميع الحقوق محفوظة.</div>
    </footer>
  );
}

// إطار كل صفحات الموقع التعريفي: جذر .rs (كل تنسيق التصميم محصور داخله) + هيدر + محتوى + فوتر + شريط التقدم وزر الأعلى.
export function SiteShell({ title, children }: { title: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useSiteEffects(root);
  useEffect(() => { document.title = title; }, [title]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="rs" ref={root}>
      <SiteHeader />
      <main id="app">{children}</main>
      <SiteFooter />
      <div id="progress" />
      <button id="totop" type="button" aria-label="للأعلى">↑</button>
    </div>
  );
}

// صفحة داخلية: شريط عنوان متدرج ثم المحتوى.
export function SitePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SiteShell title={`${title} | ${FULL_NAME}`}>
      <div className="page-title"><div className="wrap"><h1>{title}</h1></div></div>
      {children}
    </SiteShell>
  );
}

export function Block({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return <section className={`block${dark ? ' dark' : ''}`}><div className="wrap">{children}</div></section>;
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <Block><p className="empty">{children}</p></Block>;
}

export function Loading() {
  return <p className="empty">جارٍ التحميل...</p>;
}
