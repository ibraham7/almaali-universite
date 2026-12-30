import { end, isRtl, start } from '../../i18n';
import { tr } from '../site/i18n';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { Link } from 'react-router-dom';
import ContactMailIcon from '@mui/icons-material/ContactMail';
import EventIcon from '@mui/icons-material/Event';
import EventNoteIcon from '@mui/icons-material/EventNote';
import GroupsIcon from '@mui/icons-material/Groups';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LinkIcon from '@mui/icons-material/Link';
import NewspaperIcon from '@mui/icons-material/Newspaper';
import SchoolIcon from '@mui/icons-material/School';
import ScienceIcon from '@mui/icons-material/Science';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import { siteMediaUrl, useSiteContent } from '../../api/site';
import { SiteShell } from '../site/siteTheme';
import { AboutBlocks, AnnRow, CollegeCard, EventCard, NewsCard } from '../site/siteParts';
import { CountNum, TestimonialSlider } from '../site/siteFx';
import { FULL_NAME, NEXT_KEY, PREV_KEY, SITE_LOGO, UNIVERSITY, siteNav } from '../site/siteStyles';

// سلايدر الرئيسية: الشريحة الأولى هي الهيرو (children)، والبقية من إعدادات الموقع. تبديل تلقائي يتوقف عند المرور/التركيز، وتمرير باللمس وأسهم.
interface SlideData { image?: string; title: string; text: string; btn: string; link: string }
// انتقال تلقائي كل 5.5 ثانية يتوقف عند مرور المؤشر أو لمس الشاشة، ولا يعمل لمن فعّل «تقليل الحركة». التنقل يدويًا بالأسهم والنقاط والسحب ولوحة المفاتيح.
const SLIDE_MS = 5500;
const safeLink = (link: string) => (/^\/(?!\/)[^\s]*$/.test(link) || /^https:\/\/[^\s]+$/i.test(link) ? link : '');

// أسهم SVG بدل الأحرف: الأحرف ‹ › تنعكس تلقائيًا في الاتجاه RTL فكانت الأسهم معكوسة.
function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d={dir === 'right' ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HeroSlider({ slides, children, art, firstStyle, firstShade }: { slides: SlideData[]; children: ReactElement; art: ReactElement; firstStyle: CSSProperties; firstShade: boolean }) {
  const total = slides.length + 1;
  const [index, setIndex] = useState(0);
  // hover: مؤشر الفأرة فوق الشريحة. touching: الإصبع على الشاشة.
  const [hover, setHover] = useState(false);
  const [touching, setTouching] = useState(false);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const paused = hover || touching;
  const touchX = useRef<number | null>(null);
  const go = useCallback((next: number) => setIndex(((next % total) + total) % total), [total]);

  useEffect(() => {
    if (total < 2 || paused || reduce) return undefined;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % total), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, total, reduce]);

  const first = index === 0;
  return (
    <section
      className={`hero hero-slider${total > 1 ? ' multi' : ''}${paused || reduce ? ' is-paused' : ''}`}
      aria-roledescription="carousel"
      aria-label={tr('mainSlides')}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHover(true); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHover(false); }}
      onTouchStart={(event) => { touchX.current = event.touches[0].clientX; setTouching(true); }}
      onTouchEnd={(event) => {
        if (touchX.current !== null) { const dx = event.changedTouches[0].clientX - touchX.current; if (Math.abs(dx) > 50) go(index + ((dx > 0) === isRtl ? 1 : -1)); }
        touchX.current = null; setTouching(false);
      }}
      onKeyDown={(event) => { if (event.key === NEXT_KEY) go(index + 1); if (event.key === PREV_KEY) go(index - 1); }}
    >
      {/* الشعار ثابت فوق كل الشرائح (سطح المكتب)، وعلى الجوال يبقى داخل الشريحة الأولى */}
      <div className="hs-art" aria-hidden><div className="wrap"><span />{art}</div></div>
      <div className={`hs hs-first${first ? ' on' : ''}`} aria-hidden={!first} {...(!first ? { inert: true } : {})} style={firstStyle}>{firstShade && <i className="hero-shade" aria-hidden />}{children}</div>
      {slides.map((slide, i) => {
        const on = index === i + 1;
        const href = safeLink(slide.link);
        const external = href.startsWith('https://');
        return (
          <div key={i} className={`hs plain${on ? ' on' : ''}`} aria-hidden={!on} {...(!on ? { inert: true } : {})}
            style={slide.image ? { backgroundImage: `url("${slide.image}")` } : { backgroundImage: 'linear-gradient(135deg,#0b2f68,#12489a 55%,#2f6fd0)' }}>
            <i className="hero-shade" aria-hidden />
            <div className="wrap">
              <div className="hero-txt">
                {slide.title && <h2 className="hs-title">{slide.title}</h2>}
                {slide.text && <p>{slide.text}</p>}
                {slide.btn && href && (external
                  ? <a className="btn" href={href} target="_blank" rel="noopener noreferrer">{slide.btn}</a>
                  : <Link className="btn" to={href}>{slide.btn}</Link>)}
              </div>
            </div>
          </div>
        );
      })}
      {total > 1 && (
        <>
          <button type="button" className="hs-nav prev" aria-label={tr('previousSlide')} onClick={() => go(index - 1)}><Chevron dir={start} /></button>
          <button type="button" className="hs-nav next" aria-label={tr('nextSlide')} onClick={() => go(index + 1)}><Chevron dir={end} /></button>
          <div className="hs-dots" role="tablist" aria-label={tr('chooseASlide')}>
            {Array.from({ length: total }, (_, i) => <button key={i} type="button" role="tab" aria-selected={i === index} aria-label={tr('slide', { v0: i + 1 })} className={i === index ? 'on' : ''} onClick={() => go(i)} />)}
          </div>
        </>
      )}
    </section>
  );
}

// أيقونة الرابط السريع: تُستنتج من المسار أو من العنوان، وإلا أيقونة رابط عامة.
// i18n-data-start
function quickIcon(title: string, path: string): ReactElement {
  const key = `${path} ${title}`;
  if (/college|كلي|اختصاص/i.test(key)) return <SchoolIcon />;
  if (/news|خبر|إعلان/i.test(key)) return <NewspaperIcon />;
  if (/admission|signup|تسجيل|قبول/i.test(key)) return <EventNoteIcon />;
  if (/life|campus|حياة|طلاب/i.test(key)) return <GroupsIcon />;
  if (/event|فعال/i.test(key)) return <EventIcon />;
  if (/research|بحث/i.test(key)) return <ScienceIcon />;
  if (/alumni|graduate|خريج/i.test(key)) return <WorkspacePremiumIcon />;
  if (/contact|اتصل|تواصل/i.test(key)) return <ContactMailIcon />;
  if (/about|نحن|نبذة/i.test(key)) return <InfoOutlinedIcon />;
  return <LinkIcon />;
}
// i18n-data-end

// الصفحة الرئيسية بنفس بنية التصميم المرجعي: هيرو، أرقام عائمة، نبذة وكلمة الرئيس، كليات، فعاليات قادمة، أخبار، إعلانات،
// شهادات (سلايدر)، دعوة للتسجيل، روابط سريعة. كل ما يأتي من لوحة الموقع، والقسم بلا بيانات يُخفى.
export default function LandingPage() {
  const { content } = useSiteContent();

  const s = content?.settings ?? {};
  const stats = content?.stats ?? [];
  const testimonials = content?.testimonials ?? [];
  const announcements = content?.latestAnnouncements ?? [];
  const events = content?.upcomingEvents ?? [];
  const news = content?.latestNews ?? [];
  const colleges = content?.colleges ?? [];
  const quick = content?.quickLinks ?? [];
  const nav = siteNav(content);
  const hasAdmission = nav.some((item) => item.to === '/admission');
  const hasAbout = nav.some((item) => item.to === '/about');
  const heroImage = s.heroImageId ? siteMediaUrl(s.heroImageId) : undefined;
  const hasAboutBlocks = Boolean(s.aboutIntro || (s.presidentWord ?? '').trim());
  const lead = [s.tagline, s.heroText].filter(Boolean);
  // شرائح إضافية من لوحة الموقع (الشريحة الأولى هي الهيرو). الشريحة تُعرض إن كان لها صورة أو عنوان.
  const slides: SlideData[] = [2, 3, 4].map((n) => ({
    image: s[`heroSlide${n}ImageId`] ? siteMediaUrl(s[`heroSlide${n}ImageId`]) : undefined,
    title: s[`heroSlide${n}Title`] ?? '',
    text: s[`heroSlide${n}Text`] ?? '',
    btn: s[`heroSlide${n}Btn`] ?? '',
    link: s[`heroSlide${n}Link`] ?? '',
  })).filter((slide) => slide.image || slide.title);
  const firstBackground = heroImage ? { backgroundImage: `url("${heroImage}")` } : { backgroundImage: 'linear-gradient(135deg,#0b2f68,#12489a 55%,#2f6fd0)' };

  // الشعار التفاعلي: يُعرض ثابتًا فوق الشرائح (سطح المكتب) وداخل الشريحة الأولى (الجوال)؛ CSS يختار أيهما يظهر.
  const artEl = (
  <div
    className="hero-art"
    onClick={(event) => { const art = event.currentTarget; art.classList.remove('burst'); void art.offsetWidth; art.classList.add('burst'); }}
  >
    <div className="halo" aria-hidden>
      <div className="halo-in">
        <i className="glow" /><i className="pl" /><i className="pl b" /><i className="bu" />
        <i className="ring r1" /><i className="ring r2" />
        <i className="orbit o1"><b /></i><i className="orbit o2"><b /></i><i className="orbit o3"><b /></i>
      </div>
    </div>
    <div className="hero-card"><img src={SITE_LOGO} alt={tr('universityLogo')} /></div>
  </div>
  );

  return (
    <SiteShell title={FULL_NAME}>
      <HeroSlider slides={slides} art={artEl} firstStyle={firstBackground} firstShade={Boolean(heroImage)}>
        <div className="wrap">
          <div className="hero-txt">
            <span className="chip">{tr('welcomeTo')}</span>
            <h1>{UNIVERSITY.name} <span>{UNIVERSITY.suffix}</span></h1>
            <p>{lead.map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</p>
            {hasAdmission ? <Link className="btn" to="/admission">{tr('admissionAndRegistration')}</Link> : <Link className="btn" to="/login">{tr('studentPortal')}</Link>}
            {hasAbout && <Link className="btn alt" to="/about">{tr('getToKnowUs')}</Link>}
          </div>
          {artEl}
        </div>
      </HeroSlider>

      {stats.length > 0 && (
        <section className="floatstats"><div className="wrap"><div className="grid">
          {stats.map((stat) => <div className="st" key={stat.title}>{stat.extra ? <CountNum value={stat.extra} /> : <b />}<span>{stat.title}</span></div>)}
        </div></div></section>
      )}

      {hasAboutBlocks && (
        <section className="block"><div className="wrap">
          <AboutBlocks s={s} />
          {hasAbout && <p className="more"><Link className="btn ghost" to="/about">{tr('moreAboutTheUniversity')}</Link></p>}
        </div></section>
      )}

      {colleges.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>{tr('collegesAndSpecializations')}</h2>
          <div className="grid">{colleges.slice(0, 6).map((college) => <CollegeCard key={college.id} college={college} />)}</div>
          <p className="more"><Link className="btn" to="/colleges">{tr('viewAllColleges')}</Link></p>
        </div></section>
      )}

      {events.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>{tr('upcomingEvents')}</h2>
          <div className="grid">{events.slice(0, 3).map((item) => <EventCard key={item.id} item={item} />)}</div>
          <p className="more"><Link className="btn" to="/events">{tr('allEventsAndTheArchive')}</Link></p>
        </div></section>
      )}

      {news.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>{tr('news')}</h2>
          <div className="grid">{news.slice(0, 3).map((item) => <NewsCard key={item.id} item={item} />)}</div>
          <p className="more"><Link className="btn" to="/news">{tr('allNews2')}</Link></p>
        </div></section>
      )}

      {announcements.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>{tr('announcements')}</h2>
          <div className="annlist">{announcements.slice(0, 5).map((item) => <AnnRow key={item.id} item={item} />)}</div>
          <p className="more"><Link className="btn" to="/news?type=ANNOUNCEMENT">{tr('allAnnouncements2')}</Link></p>
        </div></section>
      )}

      {testimonials.length > 0 && (
        <section className="block dark"><div className="wrap">
          <h2>{tr('testimonials')}</h2>
          {testimonials.length > 1
            ? <TestimonialSlider items={testimonials} />
            : <div className="grid">{testimonials.map((t) => <div className="quote" key={t.name}><p>«{t.text}»</p><b>{t.name}</b><div className="meta">{t.role}</div></div>)}</div>}
        </div></section>
      )}

      <section className="block"><div className="wrap">
        <div className="cta">
          <i className="o o1" /><i className="o o2" /><i className="o o3" />
          <div className="cta-t"><span className="cta-ic">🎓</span><h3>{tr('readyToStartYourUniversityJourney')}</h3><p>{tr('completeYourRegistrationOnlineOrContact')}</p></div>
          <Link className="btn pulse" to={hasAdmission ? '/admission' : '/signup'}>{tr('startNow')}</Link>
        </div>
      </div></section>

      {quick.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>{tr('quickLinks')}</h2>
          <div className="quick">
            {quick.map((link) => link.extra?.startsWith('/')
              ? <Link key={link.title} className="qk" to={link.extra}>{quickIcon(link.title, link.extra)}<span>{link.title}</span></Link>
              : <a key={link.title} className="qk" href={link.extra ?? '#'} target="_blank" rel="noopener noreferrer">{quickIcon(link.title, link.extra ?? '')}<span>{link.title}</span></a>)}
          </div>
        </div></section>
      )}
    </SiteShell>
  );
}
