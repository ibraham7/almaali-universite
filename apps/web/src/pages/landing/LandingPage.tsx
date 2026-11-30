import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { siteMediaUrl, useSiteContent } from '../../api/site';
import { SiteShell } from '../site/siteTheme';
import { AboutBlocks, AnnRow, CollegeCard, EventCard, NewsCard } from '../site/siteParts';
import { CountNum, TestimonialSlider } from '../site/siteFx';
import { FULL_NAME, SITE_LOGO, UNIVERSITY, siteNav } from '../site/siteStyles';

// الصفحة الرئيسية بنفس بنية التصميم المرجعي: هيرو، أرقام عائمة، نبذة وكلمة الرئيس، كليات، فعاليات قادمة، أخبار، إعلانات،
// شهادات (سلايدر)، دعوة للتسجيل، روابط سريعة. كل ما يأتي من لوحة الموقع، والقسم بلا بيانات يُخفى.
export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const { content } = useSiteContent();
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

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

  return (
    <SiteShell title={FULL_NAME}>
      <section className="hero" style={heroImage ? { backgroundImage: `url("${heroImage}")` } : { backgroundImage: 'linear-gradient(135deg,#0b2f68,#12489a 55%,#2f6fd0)' }}>
        {heroImage && <i className="hero-shade" aria-hidden />}
        <div className="wrap">
          <div className="hero-txt">
            <span className="chip">أهلاً بك في</span>
            <h1>{UNIVERSITY.name} <span>{UNIVERSITY.suffix}</span></h1>
            <p>{lead.map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</p>
            {hasAdmission ? <Link className="btn" to="/admission">القبول والتسجيل</Link> : <Link className="btn" to="/login">بوابة الطالب</Link>}
            {hasAbout && <Link className="btn alt" to="/about">تعرّف علينا</Link>}
          </div>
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
            <div className="hero-card"><img src={SITE_LOGO} alt="شعار الجامعة" /></div>
          </div>
        </div>
      </section>

      {stats.length > 0 && (
        <section className="floatstats"><div className="wrap"><div className="grid">
          {stats.map((stat) => <div className="st" key={stat.title}>{stat.extra ? <CountNum value={stat.extra} /> : <b />}<span>{stat.title}</span></div>)}
        </div></div></section>
      )}

      {hasAboutBlocks && (
        <section className="block"><div className="wrap">
          <AboutBlocks s={s} />
          {hasAbout && <p className="more"><Link className="btn ghost" to="/about">المزيد عن الجامعة ←</Link></p>}
        </div></section>
      )}

      {colleges.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>الكليات والاختصاصات</h2>
          <div className="grid">{colleges.slice(0, 6).map((college) => <CollegeCard key={college.id} college={college} />)}</div>
          <p className="more"><Link className="btn" to="/colleges">عرض كل الكليات ←</Link></p>
        </div></section>
      )}

      {events.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>الفعاليات القادمة</h2>
          <div className="grid">{events.slice(0, 3).map((item) => <EventCard key={item.id} item={item} />)}</div>
          <p className="more"><Link className="btn" to="/events">كل الفعاليات والأرشيف ←</Link></p>
        </div></section>
      )}

      {news.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>الأخبار</h2>
          <div className="grid">{news.slice(0, 3).map((item) => <NewsCard key={item.id} item={item} />)}</div>
          <p className="more"><Link className="btn" to="/news">كل الأخبار ←</Link></p>
        </div></section>
      )}

      {announcements.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>الإعلانات</h2>
          <div className="annlist">{announcements.slice(0, 5).map((item) => <AnnRow key={item.id} item={item} />)}</div>
          <p className="more"><Link className="btn" to="/news?type=ANNOUNCEMENT">كل الإعلانات ←</Link></p>
        </div></section>
      )}

      {testimonials.length > 0 && (
        <section className="block dark"><div className="wrap">
          <h2>قالوا عن الجامعة</h2>
          {testimonials.length > 1
            ? <TestimonialSlider items={testimonials} />
            : <div className="grid">{testimonials.map((t) => <div className="quote" key={t.name}><p>«{t.text}»</p><b>{t.name}</b><div className="meta">{t.role}</div></div>)}</div>}
        </div></section>
      )}

      <section className="block"><div className="wrap">
        <div className="cta">
          <i className="o o1" /><i className="o o2" /><i className="o o3" />
          <div className="cta-t"><span className="cta-ic">🎓</span><h3>جاهز تبدأ رحلتك الجامعية؟</h3><p>استكمل تسجيلك إلكترونياً أو تواصل معنا لأي استفسار.</p></div>
          <Link className="btn pulse" to={hasAdmission ? '/admission' : '/signup'}>ابدأ الآن ←</Link>
        </div>
      </div></section>

      {quick.length > 0 && (
        <section className="block"><div className="wrap">
          <h2>روابط سريعة</h2>
          <div className="quick">
            {quick.map((link) => link.extra?.startsWith('/')
              ? <Link key={link.title} className="btn ghost" to={link.extra}>{link.title}</Link>
              : <a key={link.title} className="btn ghost" href={link.extra ?? '#'} target="_blank" rel="noopener noreferrer">{link.title}</a>)}
          </div>
        </div></section>
      )}
    </SiteShell>
  );
}
