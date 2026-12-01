import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSiteContent } from '../../api/site';
import { useAuth } from '../../auth/AuthContext';
import { useSiteEffects } from './siteEffects';
import { FULL_NAME, SITE_LOGO_SM, siteNav } from './siteStyles';
import './refsite.css';

const SOCIAL: Array<[string, string]> = [['socialFacebook', 'فيسبوك'], ['socialInstagram', 'إنستغرام'], ['socialYoutube', 'يوتيوب'], ['socialTelegram', 'تلغرام'], ['socialX', 'إكس'], ['socialLinkedin', 'لينكدإن']];

// حسابات التواصل الاجتماعي: تظهر فقط ما أُدخل منها (روابط https).
export function SocialTags({ settings }: { settings: Record<string, string> }) {
  const links = SOCIAL.filter(([key]) => /^https:\/\//i.test(settings[key] ?? ''));
  if (links.length === 0) return null;
  return <p>{links.map(([key, label]) => <a key={key} className="tag" href={settings[key]} target="_blank" rel="noopener noreferrer">{label}</a>)}</p>;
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

export function SiteFooter() {
  const { content } = useSiteContent();
  const { isAuthenticated } = useAuth();
  const s = content?.settings ?? {};
  const secondary = siteNav(content).filter((item) => item.secondary);
  const info = [s.contactAddress, s.contactPhone && <span key="p" dir="ltr">{s.contactPhone}</span>, s.contactEmail && <a key="e" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>].filter(Boolean);
  return (
    <footer>
      <div className="wrap">
        <img className="flogo" src={SITE_LOGO_SM} alt="" /><br />
        <b>{FULL_NAME}</b><br />
        {info.map((part, index) => <span key={index}>{index > 0 && ' · '}{part}</span>)}
        {s.contactHours && <><br />ساعات الدوام: {s.contactHours}</>}
        <div className="flinks">
          {secondary.map((item) => <Link key={item.to} to={item.to}>{item.label}</Link>)}
          <Link to={isAuthenticated ? '/dashboard' : '/login'}>{isAuthenticated ? 'لوحة التحكم' : 'دخول الطلاب'}</Link>
          {!isAuthenticated && <Link to="/signup">إنشاء حساب</Link>}
          <Link to="/verify">التحقق من وثيقة</Link>
          <Link to="/sitemap">خريطة الموقع</Link>
        </div>
      </div>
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
