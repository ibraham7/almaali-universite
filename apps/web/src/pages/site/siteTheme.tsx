import { useEffect, useState, type ReactNode } from 'react';
import { Link as RouterLink, NavLink, useLocation } from 'react-router-dom';
import { Box, Button, Link, Menu, MenuItem, Stack, Typography } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useSiteContent } from '../../api/site';
import { PageTransition, SiteChrome, SiteFx } from './siteFx';
import { T, UNIVERSITY, calm, goldCard, siteNav } from './siteStyles';

export function Wrap({ children, sx }: { children: ReactNode; sx?: object }) {
  return <Box sx={{ width: 'min(1160px, 100% - 40px)', mx: 'auto', ...sx }}>{children}</Box>;
}

// عنوان قسم: نص كحلي بسيط وشريط أزرق قصير تحته (بالمنتصف حين يكون centered).
export function SectionTitle({ children, dark, centered }: { children: ReactNode; dark?: boolean; centered?: boolean }) {
  return (
    <Typography component="h2" data-rv="" sx={{ fontSize: { xs: 26, md: 34 }, fontWeight: 800, lineHeight: 1.3, color: dark ? '#fff' : T.navy, mb: { xs: 3, md: 4.5 }, textAlign: centered ? 'center' : 'start', '&::after': { content: '""', display: 'block', width: 48, height: 4, borderRadius: 4, mt: 1.25, mx: centered ? 'auto' : 0, bgcolor: dark ? T.sky : T.blue } }}>{children}</Typography>
  );
}

export function Block({ id, title, children, dark, centered, tinted }: { id?: string; title: string; children: ReactNode; dark?: boolean; centered?: boolean; tinted?: boolean }) {
  return (
    <Box
      component="section" id={id}
      sx={{
        py: { xs: 6, md: 9 }, scrollMarginTop: '88px', position: 'relative', overflow: 'hidden',
        ...(dark ? { bgcolor: T.navy, color: '#fff' } : tinted ? { bgcolor: T.cream } : {}),
      }}
    >
      <Wrap sx={{ position: 'relative' }}>
        <SectionTitle dark={dark} centered={centered}>{title}</SectionTitle>
        {children}
      </Wrap>
    </Box>
  );
}

// الزر الأساسي: كحلي مصمت (أو أبيض على الخلفيات الداكنة عند outline = زر ثانوي بحدّ).
export function GoldButton({ to, href, children, outline, onClick, type, disabled, light }: { to?: string; href?: string; children: ReactNode; outline?: boolean; pulsing?: boolean; onClick?: () => void; type?: 'submit' | 'button'; disabled?: boolean; light?: boolean }) {
  const common = { px: 3.5, py: 1.35, borderRadius: '12px', fontWeight: 700, fontSize: 16, boxShadow: 'none', transition: 'background-color .2s, border-color .2s, transform .2s' };
  const sx = outline
    ? { ...common, color: light ? '#fff' : T.navy, border: `1.5px solid ${light ? 'rgba(255,255,255,.55)' : T.navy}`, '&:hover': { bgcolor: light ? 'rgba(255,255,255,.12)' : 'rgba(4,62,105,.06)' } }
    : light
      ? { ...common, bgcolor: '#fff', color: T.navy, '&:hover': { bgcolor: '#eaf1fa', transform: 'translateY(-1px)' } }
      : { ...common, bgcolor: T.navy, color: '#fff', '&:hover': { bgcolor: T.navyDark, transform: 'translateY(-1px)' } };
  if (to) return <Button component={RouterLink} to={to} sx={{ ...sx, ...calm }}>{children}</Button>;
  if (href) return <Button component="a" href={href} sx={{ ...sx, ...calm }}>{children}</Button>;
  return <Button type={type ?? 'button'} onClick={onClick} disabled={disabled} sx={{ ...sx, ...calm }}>{children}</Button>;
}

// النصوص الطويلة من لوحة الموقع: فقرات بسيطة (سطر فارغ = فقرة جديدة) بدون أي HTML، فلا مجال لحقن شيفرة.
export function Prose({ text, light }: { text: string; light?: boolean }) {
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return (
    <Stack spacing={1.75}>
      {blocks.map((block, index) => <Typography key={index} sx={{ lineHeight: 2, fontSize: 17, color: light ? '#e6eefb' : T.ink, whiteSpace: 'pre-line' }}>{block}</Typography>)}
    </Stack>
  );
}

export function SiteHeader() {
  const { content } = useSiteContent();
  const nav = siteNav(content);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  const { pathname } = useLocation();
  // الصفحات الأساسية في الشريط، والإضافية (بحث، خريجون، مرافق، آراء) تحت «المزيد» حتى لا ينكسر الهيدر.
  const primary = nav.filter((item) => !item.secondary);
  const more = nav.filter((item) => item.secondary);
  const moreActive = more.some((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const linkSx = (active: boolean) => ({ position: 'relative', display: 'inline-block', px: 1.6, py: 1, fontSize: 15, fontWeight: active ? 700 : 500, whiteSpace: 'nowrap', color: active ? T.navy : T.muted, transition: 'color .2s', '&::after': { content: '""', position: 'absolute', insetInline: 12, bottom: 2, height: 2.5, borderRadius: 2, bgcolor: T.blue, transform: active ? 'scaleX(1)' : 'scaleX(0)', transition: `transform .25s ${T.ease}` }, '&:hover': { color: T.navy }, '&:hover::after': { transform: 'scaleX(1)' } });
  return (
    <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 20, bgcolor: 'rgba(255,255,255,.94)', backdropFilter: 'blur(14px)', borderBottom: `1px solid ${scrolled ? T.line : 'transparent'}`, boxShadow: scrolled ? '0 4px 24px rgba(4,62,105,.07)' : 'none', transition: 'box-shadow .3s, border-color .3s' }}>
      <Wrap>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minHeight: { xs: 64, md: 76 } }}>
          <Stack component={RouterLink} to="/" direction="row" spacing={1.5} sx={{ alignItems: 'center', textDecoration: 'none', color: T.navy, flex: 'none' }} aria-label={`${UNIVERSITY.name} ${UNIVERSITY.suffix}`}>
            <Box component="img" src="/logo-md.png" alt="" sx={{ height: { xs: 44, md: 54 }, width: 'auto' }} />
            <Box sx={{ lineHeight: 1.2, display: { xs: 'none', sm: 'block' } }}>
              <Typography sx={{ fontWeight: 800, fontSize: 18, color: T.navy, whiteSpace: 'nowrap' }}>{UNIVERSITY.name}</Typography>
              <Typography sx={{ fontSize: 12, letterSpacing: '.12em', color: T.blue, fontWeight: 700, direction: 'ltr', textAlign: 'start' }}>ALMAALI UNIVERSITY</Typography>
            </Box>
          </Stack>
          <Stack component="nav" aria-label="التنقل الرئيسي" direction="row" spacing={0.25} sx={{ flex: 1, justifyContent: 'center', display: { xs: 'none', lg: 'flex' } }}>
            {primary.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} style={{ textDecoration: 'none' }}>
                {({ isActive }) => <Box component="span" aria-current={isActive ? 'page' : undefined} sx={linkSx(isActive)}>{item.label}</Box>}
              </NavLink>
            ))}
            {more.length > 0 && (
              <>
                <Button aria-haspopup="menu" aria-expanded={Boolean(moreAnchor)} onClick={(event) => setMoreAnchor(event.currentTarget)} endIcon={<KeyboardArrowDownRoundedIcon sx={{ marginInlineStart: -0.5 }} />} sx={{ ...linkSx(moreActive), display: 'inline-flex', minWidth: 0, borderRadius: 0, '&:hover': { bgcolor: 'transparent', color: T.navy } }}>المزيد</Button>
                <Menu anchorEl={moreAnchor} open={Boolean(moreAnchor)} onClose={() => setMoreAnchor(null)} slotProps={{ paper: { sx: { borderRadius: '12px', border: `1px solid ${T.line}`, boxShadow: '0 14px 34px rgba(4,62,105,.14)', mt: 1, minWidth: 190 } } }}>
                  {more.map((item) => <MenuItem key={item.to} component={RouterLink} to={item.to} onClick={() => setMoreAnchor(null)} sx={{ fontWeight: 600, color: T.navy }}>{item.label}</MenuItem>)}
                </Menu>
              </>
            )}
          </Stack>
          <Box aria-hidden sx={{ flex: 1, display: { xs: 'block', lg: 'none' } }} />
          <Button component={RouterLink} to="/login" sx={{ flex: 'none', borderRadius: '10px', fontWeight: 700, whiteSpace: 'nowrap', bgcolor: T.navy, color: '#fff', px: 2.5, py: 0.9, '&:hover': { bgcolor: T.navyDark } }}>دخول الطلاب</Button>
          <Button aria-label="القائمة" aria-expanded={open} onClick={() => setOpen(!open)} sx={{ display: { xs: 'inline-flex', lg: 'none' }, minWidth: 44, color: T.navy }}>{open ? <CloseRoundedIcon /> : <MenuRoundedIcon />}</Button>
        </Stack>
      </Wrap>
      {open && (
        <Box sx={{ display: { xs: 'block', lg: 'none' }, borderTop: `1px solid ${T.line}`, bgcolor: '#fff', boxShadow: '0 18px 30px rgba(4,62,105,.1)' }}>
          <Wrap>
            <Stack component="nav" aria-label="التنقل (جوال)" sx={{ py: 1 }}>
              {nav.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} style={{ textDecoration: 'none' }}>
                  {({ isActive }) => <Box component="span" sx={{ display: 'block', px: 1, py: 1.4, fontWeight: isActive ? 800 : 500, color: isActive ? T.navy : T.muted, borderBottom: `1px solid ${T.cream2}`, borderInlineStart: `3px solid ${isActive ? T.blue : 'transparent'}`, paddingInlineStart: 1.5 }}>{item.label}</Box>}
                </NavLink>
              ))}
            </Stack>
          </Wrap>
        </Box>
      )}
    </Box>
  );
}

const SOCIAL: Array<[string, string]> = [['socialFacebook', 'فيسبوك'], ['socialInstagram', 'إنستغرام'], ['socialYoutube', 'يوتيوب'], ['socialTelegram', 'تلغرام'], ['socialX', 'إكس'], ['socialLinkedin', 'لينكدإن']];

// حسابات التواصل الاجتماعي: تظهر فقط ما أُدخل منها (روابط https).
export function SocialLinks({ settings, dark }: { settings: Record<string, string>; dark?: boolean }) {
  const links = SOCIAL.filter(([key]) => /^https:\/\//i.test(settings[key] ?? ''));
  if (links.length === 0) return null;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} aria-label="حسابات التواصل الاجتماعي">
      {links.map(([key, label]) => (
        <Link key={key} href={settings[key]} target="_blank" rel="noopener noreferrer" underline="none" sx={{ px: 1.75, py: 0.6, borderRadius: '999px', fontSize: 14, fontWeight: 600, border: `1px solid ${dark ? 'rgba(255,255,255,.3)' : T.line}`, color: dark ? '#fff' : T.navy, transition: 'background-color .2s', '&:hover': { bgcolor: dark ? 'rgba(255,255,255,.12)' : T.cream2 } }}>{label}</Link>
      ))}
    </Stack>
  );
}

export function SiteFooter() {
  const { content } = useSiteContent();
  const s = content?.settings ?? {};
  const nav = siteNav(content);
  const lines = [s.contactAddress && `العنوان: ${s.contactAddress}`, s.contactPhone && `الهاتف: ${s.contactPhone}`, s.contactEmail && `البريد: ${s.contactEmail}`, s.contactHours && `ساعات الدوام: ${s.contactHours}`].filter(Boolean) as string[];
  const heading = { color: '#fff', fontWeight: 700, fontSize: 16, mb: 1.5 };
  const linkSx = { color: '#c3d4e8', fontSize: 15, '&:hover': { color: '#fff' } };
  return (
    <Box component="footer" id="contact" sx={{ bgcolor: T.navyDark, color: '#c3d4e8', pt: { xs: 6, md: 8 }, pb: 3, scrollMarginTop: '88px', mt: 'auto' }}>
      <Wrap>
        <Box sx={{ display: 'grid', gap: { xs: 4, md: 6 }, gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr 1.2fr' } }}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Box component="img" src="/logo-white.png" alt="" sx={{ height: 64, width: 'auto' }} />
              <Typography sx={{ color: '#fff', fontWeight: 800, fontSize: 20 }}>{UNIVERSITY.name} {UNIVERSITY.suffix}</Typography>
            </Stack>
            {s.tagline && <Typography sx={{ fontSize: 15, maxWidth: 340, lineHeight: 1.9 }}>{s.tagline}</Typography>}
            <SocialLinks settings={s} dark />
          </Stack>
          <Stack spacing={1}>
            <Typography sx={heading}>روابط سريعة</Typography>
            {nav.slice(0, 6).map((item) => <Link key={item.to} component={RouterLink} to={item.to} underline="none" sx={linkSx}>{item.label}</Link>)}
            <Link component={RouterLink} to="/login" underline="none" sx={linkSx}>دخول الطلاب</Link>
            <Link component={RouterLink} to="/verify" underline="none" sx={linkSx}>التحقق من وثيقة</Link>
          </Stack>
          <Stack spacing={1}>
            <Typography sx={heading}>تواصل معنا</Typography>
            {lines.map((line) => <Typography key={line} sx={{ fontSize: 15 }}>{line}</Typography>)}
            <Link component={RouterLink} to="/contact" underline="none" sx={{ ...linkSx, color: '#fff', fontWeight: 700 }}>صفحة التواصل ←</Link>
          </Stack>
        </Box>
        <Typography sx={{ fontSize: 13, color: '#8fa7c2', borderTop: '1px solid rgba(255,255,255,.12)', pt: 2.5, mt: 5 }}>© {new Date().getFullYear()} {UNIVERSITY.name} {UNIVERSITY.suffix}. جميع الحقوق محفوظة.</Typography>
      </Wrap>
    </Box>
  );
}

// إطار الصفحات الداخلية: هيدر + ترويسة صفحة هادئة (خلفية فاتحة وعنوان كحلي) + المحتوى + فوتر.
export function SitePage({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} | ${UNIVERSITY.name}`; }, [title]);
  return (
    <Box sx={{ bgcolor: '#fff', color: T.ink, direction: 'rtl', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <SiteFx />
      <SiteChrome />
      <SiteHeader />
      <Box component="main" sx={{ flex: 1 }}>
        <PageTransition>
          <Box sx={{ bgcolor: T.cream, borderBottom: `1px solid ${T.line}`, position: 'relative', overflow: 'hidden' }}>
            <Box aria-hidden component="img" src="/logo-md.png" alt="" sx={{ position: 'absolute', insetInlineEnd: { xs: -60, md: 40 }, top: '50%', transform: 'translateY(-50%)', height: { xs: 200, md: 260 }, opacity: 0.06, pointerEvents: 'none' }} />
            <Wrap sx={{ position: 'relative', py: { xs: 5, md: 7 } }}>
              <Typography component="h1" sx={{ fontSize: { xs: 32, md: 44 }, fontWeight: 800, color: T.navy, lineHeight: 1.3, '&::after': { content: '""', display: 'block', width: 56, height: 4, borderRadius: 4, mt: 1.5, bgcolor: T.blue } }}>{title}</Typography>
              {subtitle && <Typography sx={{ mt: 2, fontSize: { xs: 16, md: 18 }, color: T.muted, maxWidth: 720, lineHeight: 1.9 }}>{subtitle}</Typography>}
            </Wrap>
          </Box>
          {children}
        </PageTransition>
      </Box>
      <SiteFooter />
    </Box>
  );
}

// حالة عدم وجود محتوى لصفحة مفتوحة مباشرة (قسم بلا بيانات): رسالة هادئة بدل صفحة فارغة.
export function EmptyNote({ children }: { children: ReactNode }) {
  return <Wrap sx={{ py: 8 }}><Box sx={{ ...goldCard, p: 4, textAlign: 'center', color: T.muted, '&:hover': { transform: 'none' } }}>{children}</Box></Wrap>;
}
