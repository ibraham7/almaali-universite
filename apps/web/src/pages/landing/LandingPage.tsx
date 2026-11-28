import { useEffect } from 'react';
import { Link as RouterLink, Navigate } from 'react-router-dom';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { siteMediaUrl, useSiteContent, type SiteNewsCard } from '../../api/site';
import { Block, GoldButton, SectionTitle, SiteFooter, SiteHeader, Wrap } from '../site/siteTheme';
import { BlueButton, CollegeCard, EventCard, GhostLink, MoreRow, Split, SplitImage } from '../site/siteParts';
import { CountUp, Expandable, PageTransition, SiteChrome, SiteFx, TestimonialSlider } from '../site/siteFx';
import { T, UNIVERSITY, calm, rise, siteNav } from '../site/siteStyles';
import { NewsCard } from '../site/NewsPages';

const more = (to: string, label: string) => <MoreRow><BlueButton to={to}>{label} ←</BlueButton></MoreRow>;
const parts = (value: string | null) => {
  if (!value) return { day: '', month: '' };
  const date = new Date(value);
  return { day: date.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric' }), month: date.toLocaleDateString('ar-EG-u-nu-latn', { month: 'short' }) };
};

function AnnouncementRow({ item }: { item: SiteNewsCard }) {
  const { day, month } = parts(item.publishedAt);
  return (
    <Box
      component={RouterLink} to={`/news/${item.id}`} data-rv=""
      sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.75, borderRadius: '14px', bgcolor: '#fff', textDecoration: 'none', color: T.ink, border: `1px solid ${T.line}`, transition: 'transform .25s ease-out, border-color .25s, box-shadow .25s', '&:hover': { borderColor: T.gold, boxShadow: '0 10px 26px rgba(4,62,105,.1)' }, '&:hover .arrow': { transform: 'translateX(-4px)' }, ...calm }}
    >
      <Box sx={{ flex: 'none', width: 60, textAlign: 'center', py: 0.75, borderRadius: '12px', bgcolor: T.navy, color: '#fff' }}>
        <Typography sx={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>{day}</Typography>
        <Typography sx={{ fontSize: 12.5, color: '#c3d4e8' }}>{month}</Typography>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box component="span" sx={{ display: 'inline-block', px: 1.25, borderRadius: 20, fontSize: 12, bgcolor: '#f7efd6', color: '#7a5a10', mb: 0.25 }}>إعلان</Box>
        <Typography component="h3" sx={{ fontSize: 17, fontWeight: 700, color: T.navy }}>{item.title}</Typography>
      </Box>
      <Box className="arrow" aria-hidden sx={{ fontSize: 22, color: T.goldDark, transition: 'transform .25s' }}>←</Box>
    </Box>
  );
}

// الصفحة الرئيسية: كل ما تعرضه يأتي من لوحة الموقع (قاعدة البيانات)، والقسم بلا بيانات يُخفى فلا يظهر شيء مختلق.
// تفتح بهيرو متحرك (دخول متتابع، حلقة ذهبية، ميلان بالمؤشر)، والحركات كلها تحترم prefers-reduced-motion.
export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const { content } = useSiteContent();
  useEffect(() => { document.title = `${UNIVERSITY.name} ${UNIVERSITY.suffix}`; }, []);

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const s = content?.settings ?? {};
  const stats = content?.stats ?? [];
  const testimonials = content?.testimonials ?? [];
  const announcements = content?.latestAnnouncements ?? [];
  const hasAdmission = siteNav(content).some((item) => item.to === '/admission');
  const hasAboutPage = siteNav(content).some((item) => item.to === '/about');
  const events = content?.upcomingEvents ?? [];
  const quick = content?.quickLinks ?? [];
  const word = (s.presidentWord ?? '').trim();
  const heroImage = s.heroImageId ? siteMediaUrl(s.heroImageId) : undefined;
  const stagger = (delay: number) => ({ animation: `${rise} .8s ${T.ease} both`, animationDelay: `${delay}s`, ...calm });

  return (
    <Box sx={{ bgcolor: T.cream, color: T.ink, direction: 'rtl' }}>
      <SiteFx />
      <SiteChrome />
      <SiteHeader />

      <Box component="main">
        <PageTransition>
          {/* ---------- الهيرو ---------- */}
          <Box id="top" component="section" sx={{ position: 'relative', overflow: 'hidden', bgcolor: T.cream, borderBottom: `1px solid ${T.line}` }}>
            <Box aria-hidden sx={{ position: 'absolute', width: 620, height: 620, borderRadius: '50%', bgcolor: '#f1ead4', top: -260, insetInlineStart: -200, pointerEvents: 'none' }} />
            <Wrap sx={{ position: 'relative', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' }, gap: { xs: 4, md: 7 }, alignItems: 'center', py: { xs: 5, md: 9 } }}>
              <Box sx={{ order: { xs: 2, md: 1 }, textAlign: { xs: 'center', md: 'start' } }}>
                <Box component="span" sx={{ display: 'inline-block', px: 1.75, py: 0.4, mb: 2, borderRadius: 30, fontSize: 14, fontWeight: 600, bgcolor: '#f7efd6', color: '#7a5a10', border: `1px solid ${T.gold2}`, ...stagger(0.05) }}>أهلاً بك في</Box>
                <Typography component="h1" sx={{ fontSize: { xs: 40, md: 60 }, fontWeight: 800, lineHeight: 1.2, mb: 2, color: T.navy, ...stagger(0.15) }}>
                  {UNIVERSITY.name}{' '}
                  <Box component="span" sx={{ color: T.gold }}>{UNIVERSITY.suffix}</Box>
                </Typography>
                {s.tagline && <Typography sx={{ fontSize: { xs: 18, md: 22 }, color: T.ink, mb: 1.5, fontWeight: 500, ...stagger(0.25) }}>{s.tagline}</Typography>}
                {s.heroText && <Typography sx={{ fontSize: 16.5, color: T.muted, maxWidth: 540, lineHeight: 2, mb: 4, mx: { xs: 'auto', md: 0 }, ...stagger(0.3) }}>{s.heroText}</Typography>}
                {!s.heroText && <Box sx={{ mb: 4 }} />}
                <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: { xs: 'center', md: 'flex-start' } }}>
                  {hasAdmission ? <Box sx={stagger(0.4)}><GoldButton to="/admission">القبول والتسجيل</GoldButton></Box> : <Box sx={stagger(0.4)}><GoldButton to="/login">بوابة الطالب</GoldButton></Box>}
                  {hasAboutPage && <Box sx={stagger(0.5)}><GoldButton to="/about" outline>تعرّف علينا</GoldButton></Box>}
                </Stack>
              </Box>
              <Box sx={{ order: { xs: 1, md: 2 }, justifySelf: 'center', width: '100%', maxWidth: 520, ...stagger(0.2) }}>
                {heroImage ? (
                  <Box sx={{ position: 'relative' }}>
                    <Box component="img" src={heroImage} alt="" sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block', borderRadius: '24px', boxShadow: '0 24px 60px rgba(4,62,105,.2)' }} />
                    <Box sx={{ position: 'absolute', bottom: -22, insetInlineStart: -14, bgcolor: '#fff', borderRadius: '16px', p: 1.25, boxShadow: '0 12px 30px rgba(4,62,105,.18)' }}>
                      <Box component="img" src="/logo-md.png" alt="شعار جامعة المعالي" sx={{ height: { xs: 64, md: 84 }, width: 'auto', display: 'block' }} />
                    </Box>
                  </Box>
                ) : (
                  <Box sx={{ bgcolor: '#fff', borderRadius: '28px', p: { xs: 3, md: 5 }, boxShadow: '0 24px 60px rgba(4,62,105,.12)', border: `1px solid ${T.line}` }}>
                    <Box component="img" src="/logo-md.png" alt="شعار جامعة المعالي" sx={{ width: '100%', maxWidth: 340, height: 'auto', display: 'block', mx: 'auto' }} />
                  </Box>
                )}
              </Box>
            </Wrap>
          </Box>

          {stats.length > 0 && (
            <Wrap sx={{ mt: { xs: 3, md: -4 }, position: 'relative', zIndex: 2 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', bgcolor: '#fff', borderRadius: '18px', border: `1px solid ${T.line}`, boxShadow: '0 14px 40px rgba(4,62,105,.1)', overflow: 'hidden' }}>
                {stats.map((stat, i) => (
                  <Box key={stat.title} data-rv="" sx={{ p: 2.5, textAlign: 'center', borderTop: `3px solid ${T.gold}`, borderInlineStart: i > 0 ? `1px solid ${T.line}` : 0 }}>
                    <Typography sx={{ fontSize: 34, fontWeight: 800, color: T.navy, lineHeight: 1.2 }}>{stat.extra ? <CountUp value={stat.extra} /> : null}</Typography>
                    <Typography sx={{ color: T.muted, fontSize: 14.5 }}>{stat.title}</Typography>
                  </Box>
                ))}
              </Box>
            </Wrap>
          )}

          {(s.aboutIntro || word) && (
            <Box component="section" id="about" sx={{ py: { xs: 6, md: 9 }, scrollMarginTop: '88px' }}>
              <Wrap>
                {s.aboutIntro && (
                  <Split image={s.aboutImageId ? <SplitImage mediaId={s.aboutImageId} /> : undefined}>
                    <Box data-rv="">
                      <SectionTitle>نبذة عن الجامعة</SectionTitle>
                      <Expandable><Typography sx={{ color: T.ink, fontSize: 17, whiteSpace: 'pre-line' }}>{s.aboutIntro}</Typography></Expandable>
                    </Box>
                  </Split>
                )}
                {word && (
                  <Split reverse image={s.presidentPhotoId ? <SplitImage portrait mediaId={s.presidentPhotoId} alt={s.presidentName ? `صورة ${s.presidentName}` : 'رئيس الجامعة'} /> : undefined}>
                    <Box data-rv="" sx={{ bgcolor: T.cream, borderRadius: '20px', p: { xs: 2.5, md: 4 }, border: `1px solid ${T.line}`, borderInlineStart: `4px solid ${T.gold}` }}>
                      <SectionTitle>كلمة رئيس الجامعة</SectionTitle>
                      <Expandable><Typography sx={{ fontSize: 17, whiteSpace: 'pre-line' }}>{word}</Typography></Expandable>
                      {s.presidentName && <Typography sx={{ mt: 1.5, fontWeight: 700, color: T.navy }}>— {s.presidentName}</Typography>}
                    </Box>
                  </Split>
                )}
                {hasAboutPage && <MoreRow><GhostLink to="/about">المزيد عن الجامعة ←</GhostLink></MoreRow>}
              </Wrap>
            </Box>
          )}

          {content && content.colleges.length > 0 && (
            <Block id="colleges" title="الكليات والاختصاصات" centered tinted>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(auto-fill, minmax(250px, 1fr))' }, gap: 2.75 }}>
                {content.colleges.slice(0, 6).map((college) => <CollegeCard key={college.id} college={college} />)}
              </Box>
              {more('/colleges', 'عرض كل الكليات')}
            </Block>
          )}

          {events.length > 0 && (
            <Block id="events" title="الفعاليات القادمة" centered>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(auto-fill, minmax(250px, 1fr))' }, gap: 2.75 }}>
                {events.map((item) => <EventCard key={item.id} item={item} />)}
              </Box>
              {more('/events', 'كل الفعاليات والأرشيف')}
            </Block>
          )}

          {content && content.latestNews.length > 0 && (
            <Block id="news" title="الأخبار" centered tinted>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(auto-fill, minmax(250px, 1fr))' }, gap: 2.75 }}>
                {content.latestNews.map((item) => <NewsCard key={item.id} item={item} />)}
              </Box>
              {more('/news', 'كل الأخبار')}
            </Block>
          )}

          {announcements.length > 0 && (
            <Block id="announcements" title="الإعلانات" centered>
              <Box sx={{ display: 'grid', gap: 1.5, maxWidth: 880, mx: 'auto' }}>
                {announcements.map((item) => <AnnouncementRow key={item.id} item={item} />)}
              </Box>
              {more('/news?type=ANNOUNCEMENT', 'كل الإعلانات')}
            </Block>
          )}

          {testimonials.length > 0 && (
            <Block id="testimonials" title="قالوا عن الجامعة" dark centered>
              <TestimonialSlider items={testimonials} />
            </Block>
          )}

          {/* ---------- دعوة (CTA) ---------- */}
          <Box component="section" sx={{ py: { xs: 5, md: 8 } }}>
            <Wrap>
              <Box data-rv="" sx={{ position: 'relative', overflow: 'hidden', borderRadius: '24px', p: { xs: '32px 24px', md: '52px 56px' }, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, flexWrap: 'wrap', bgcolor: T.navy }}>
                <Box component="img" aria-hidden src="/logo-white.png" alt="" sx={{ position: 'absolute', insetInlineStart: { xs: -50, md: 30 }, top: '50%', transform: 'translateY(-50%)', height: 260, opacity: 0.07, pointerEvents: 'none' }} />
                <Box sx={{ position: 'relative', flex: '1 1 320px' }}>
                  <Typography component="h2" sx={{ fontSize: { xs: 26, md: 36 }, fontWeight: 800, mb: 1, lineHeight: 1.3 }}>جاهز تبدأ رحلتك الجامعية؟</Typography>
                  <Typography sx={{ color: '#c3d4e8', fontSize: 17 }}>استكمل تسجيلك إلكترونياً أو تواصل معنا لأي استفسار.</Typography>
                </Box>
                <Box sx={{ position: 'relative' }}><GoldButton to={hasAdmission ? '/admission' : '/signup'} light>ابدأ الآن ←</GoldButton></Box>
              </Box>
            </Wrap>
          </Box>

          {quick.length > 0 && (
            <Block id="quick" title="روابط سريعة" centered tinted>
              <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                {quick.map((link) => (
                  <Box key={link.title} data-rv="zoom">
                    {link.extra?.startsWith('/') ? <GhostLink to={link.extra}>{link.title}</GhostLink>
                      : <Button component="a" href={link.extra ?? '#'} target="_blank" rel="noopener noreferrer" sx={{ px: 3, py: 1.1, borderRadius: '14px', fontWeight: 700, bgcolor: '#fff', color: T.navy, border: `1.5px solid ${T.navy}`, '&:hover': { bgcolor: T.cream2 } }}>{link.title}</Button>}
                  </Box>
                ))}
              </Stack>
            </Block>
          )}
        </PageTransition>
      </Box>

      <SiteFooter />
    </Box>
  );
}
