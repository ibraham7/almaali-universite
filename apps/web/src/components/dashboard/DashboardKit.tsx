import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Collapse, Paper, Skeleton, Typography, type SxProps, type Theme } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';

import { siteMediaUrl, useSiteContent } from '../../api/site';
import { TONES, universityColors, type Tone } from '../../theme/theme';

// مكونات الواجهة المشتركة لصفحات اللوحات (الهوية البصرية الموحدة):
// بانر ترحيبي، بطاقة مؤشر، بطاقة وحدة بروابط، ولوحة بعنوان (نشاطات، إعلانات...).

const cardShadow = '0 4px 16px rgba(5, 39, 70, 0.05)';

/* ---------------- بانر الترحيب ---------------- */

// صورة البانر: صورة خلفية الموقع العام (heroImageId من لوحة الموقع) إن وُجدت، وإلا بلا صورة.
export function WelcomeBanner({ title, description, icon, children }: { title: string; description: string; icon?: ReactNode; children?: ReactNode }) {
  const { content } = useSiteContent();
  const image = siteMediaUrl(content?.settings?.heroImageId);
  return (
    <Paper
      elevation={0}
      sx={{
        position: 'relative', overflow: 'hidden', borderRadius: '16px', mb: { xs: 2, md: 2.5 },
        border: `1px solid ${universityColors.border}`, boxShadow: cardShadow,
        background: 'linear-gradient(270deg, #FFFFFF 0%, #F3F6FA 55%, #EAF0F6 100%)',
        minHeight: { xs: 0, md: 132 }, display: 'flex', alignItems: 'stretch',
      }}
    >
      <Box sx={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.5 }, p: { xs: 2, md: 3 }, minWidth: 0 }}>
        <Box sx={{ flexShrink: 0, width: { xs: 52, md: 68 }, height: { xs: 52, md: 68 }, display: 'grid', placeItems: 'center', color: universityColors.navy, '& svg': { fontSize: { xs: 40, md: 54 } } }}>
          {icon ?? <SchoolRoundedIcon />}
        </Box>
        <Box sx={{ alignSelf: 'stretch', width: 3, borderRadius: '2px', bgcolor: universityColors.gold, my: { xs: 0.5, md: 1 }, flexShrink: 0 }} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography component="h1" sx={{ fontSize: { xs: 18, md: 24 }, fontWeight: 800, color: universityColors.navyDark, lineHeight: 1.45 }}>{title}</Typography>
          <Typography sx={{ mt: 0.5, fontSize: { xs: 12, md: 13.5 }, color: universityColors.textSecondary, maxWidth: 720 }}>{description}</Typography>
          {children && <Box sx={{ mt: 1.25, maxWidth: 560 }}>{children}</Box>}
        </Box>
      </Box>
      {!image && (
        // بلا صورة مرفوعة: شعار الجامعة كعلامة مائية خفيفة (يُستبدل بصورة المبنى من لوحة الموقع ← صورة خلفية الرئيسية).
        <Box aria-hidden component="img" src="/logo-ui.webp" alt="" sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', insetInlineEnd: 32, top: '50%', transform: 'translateY(-50%)', height: '78%', maxHeight: 110, opacity: 0.07, pointerEvents: 'none' }} />
      )}
      {image && (
        <Box
          aria-hidden
          sx={{
            display: { xs: 'none', md: 'block' }, width: { md: '34%', lg: '38%' }, flexShrink: 0,
            backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center',
            // تلاشي الصورة نحو النص
            maskImage: 'linear-gradient(to left, transparent 0%, #000 45%)',
            WebkitMaskImage: 'linear-gradient(to left, transparent 0%, #000 45%)',
          }}
        />
      )}
    </Paper>
  );
}

/* ---------------- رأس الصفحة ---------------- */

// رأس موحّد لصفحات النظام: أيقونة الصفحة + خط ذهبي + (العنوان والوصف كما تكتبهما الصفحة) + أزرار الإجراءات.
// الأبناء: العنصر الأول كتلة العنوان، وما بعده أزرار الإجراءات (تنزل لسطر مستقل على الجوال).
export function PageHeader({ icon, tone = 'navy', children, sx }: { icon: ReactNode; tone?: Tone; children: ReactNode; sx?: SxProps<Theme> }) {
  const t = TONES[tone];
  return (
    <Paper
      elevation={0}
      sx={[{
        display: 'grid', alignItems: 'center', columnGap: { xs: 1.5, md: 2 }, rowGap: 1.5,
        gridTemplateColumns: { xs: 'auto minmax(0, 1fr)', md: 'auto minmax(0, 1fr) auto' },
        p: { xs: 2, md: 2.5 }, mb: { xs: 2, md: 3 }, borderRadius: '16px',
        border: `1px solid ${universityColors.border}`, boxShadow: cardShadow,
        background: 'linear-gradient(270deg, #FFFFFF 0%, #F6F8FB 60%, #EEF2F7 100%)',
        '& > :nth-of-type(n+3)': { gridColumn: { xs: '1 / -1', md: 'auto' }, justifySelf: { xs: 'stretch', md: 'end' } },
        '& .MuiTypography-h4, & .MuiTypography-h5': { fontSize: { xs: 19, md: 23 }, fontWeight: 800, lineHeight: 1.45, color: universityColors.navyDark, mb: 0.4 },
      }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.25, md: 1.75 }, alignSelf: 'stretch' }}>
        <Box sx={{ width: { xs: 42, md: 50 }, height: { xs: 42, md: 50 }, borderRadius: '12px', display: 'grid', placeItems: 'center', bgcolor: t.soft, color: t.main, '& svg': { fontSize: { xs: 24, md: 28 } } }}>{icon}</Box>
        <Box sx={{ width: 3, alignSelf: 'stretch', minHeight: 36, borderRadius: '2px', bgcolor: universityColors.gold }} />
      </Box>
      {children}
    </Paper>
  );
}

/* ---------------- بطاقة المؤشر ---------------- */

export function StatTile({ label, value, icon, tone = 'blue', hint, loading, to, onClick }: {
  label: string; value: ReactNode; icon: ReactNode; tone?: Tone; hint?: string; loading?: boolean; to?: string; onClick?: () => void;
}) {
  const navigate = useNavigate();
  const t = TONES[tone];
  const body = (
    <>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
        <Typography component="div" sx={{ fontSize: { xs: 22, md: 26 }, fontWeight: 800, lineHeight: 1.2, color: universityColors.navyDark, fontVariantNumeric: 'tabular-nums' }}>
          {loading ? <Skeleton width={40} /> : (value ?? '—')}
        </Typography>
        <Typography sx={{ mt: 0.5, fontSize: { xs: 12, md: 13 }, fontWeight: 600, color: universityColors.text, lineHeight: 1.5 }}>{label}</Typography>
        {hint && <Typography sx={{ mt: 0.25, fontSize: 11, color: universityColors.textSecondary }}>{hint}</Typography>}
      </Box>
      <Box sx={{ flexShrink: 0, width: { xs: 40, md: 56 }, height: { xs: 40, md: 56 }, borderRadius: '12px', display: 'grid', placeItems: 'center', color: t.main, bgcolor: t.soft, '& svg': { fontSize: { xs: 24, md: 32 } } }}>
        {icon}
      </Box>
    </>
  );
  const sx = {
    width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: { xs: 1, md: 2 }, p: { xs: 1.5, md: 2.5 }, borderRadius: '16px',
    bgcolor: '#FFFFFF', border: `1px solid ${universityColors.border}`, boxShadow: cardShadow, fontFamily: 'inherit',
    // تدرّج خفيف بلون الوحدة عند طرف الأيقونة
    backgroundImage: `linear-gradient(to left, #FFFFFF 55%, ${t.soft} 100%)`,
    transition: 'box-shadow .2s, transform .2s',
  } as const;
  if (!to && !onClick) return <Box sx={sx}>{body}</Box>;
  return (
    <ButtonBase onClick={onClick ?? (() => { if (to) navigate(to); })} sx={{ ...sx, '&:hover': { boxShadow: '0 8px 24px rgba(5, 39, 70, 0.1)', transform: 'translateY(-2px)' } }}>
      {body}
    </ButtonBase>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, mb: { xs: 2, md: 2.5 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' } }}>
      {children}
    </Box>
  );
}

/* ---------------- بطاقة الوحدة ---------------- */

export interface ModuleLink { label: string; to: string; icon: ReactNode }

export function ModuleCard({ title, icon, tone, links, allTo, allLabel = 'عرض جميع الخدمات' }: {
  title: string; icon: ReactNode; tone: Tone; links: ModuleLink[]; allTo?: string; allLabel?: string;
}) {
  const navigate = useNavigate();
  const t = TONES[tone];
  return (
    <Paper elevation={0} sx={{ borderRadius: '16px', overflow: 'hidden', border: `1px solid ${t.line}`, boxShadow: cardShadow, display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2.5, py: 1.75, bgcolor: t.soft, borderBottom: `1px solid ${t.line}` }}>
        <Box sx={{ color: t.main, display: 'grid', placeItems: 'center', '& svg': { fontSize: 28 } }}>{icon}</Box>
        <Typography component="h2" sx={{ fontSize: 16, fontWeight: 800, color: universityColors.navyDark }}>{title}</Typography>
      </Box>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 1, flex: 1 }}>
        {links.map((link, index) => (
          <Box component="li" key={link.to + link.label} sx={{ borderTop: index ? `1px solid ${universityColors.border}` : 'none' }}>
            <ButtonBase
              onClick={() => navigate(link.to)}
              sx={{ width: '100%', minHeight: 46, px: 1.5, gap: 1.5, borderRadius: '8px', justifyContent: 'flex-start', fontFamily: 'inherit', '&:hover': { bgcolor: '#F6F8FB' } }}
            >
              <Box sx={{ color: universityColors.navy, display: 'grid', placeItems: 'center', '& svg': { fontSize: 21 } }}>{link.icon}</Box>
              <Typography sx={{ flex: 1, textAlign: 'right', fontSize: 13.5, fontWeight: 600, color: universityColors.text }}>{link.label}</Typography>
              <ChevronLeftRoundedIcon sx={{ fontSize: 20, color: '#8A9AAA' }} />
            </ButtonBase>
          </Box>
        ))}
      </Box>
      {allTo && (
        <Box sx={{ p: 1.5, pt: 0 }}>
          <ButtonBase
            onClick={() => navigate(allTo)}
            sx={{ width: '100%', minHeight: 40, borderRadius: '10px', gap: 1, bgcolor: t.soft, color: universityColors.navyDark, fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, '&:hover': { filter: 'brightness(0.97)' } }}
          >
            {allLabel}
            <ArrowBackRoundedIcon sx={{ fontSize: 16 }} />
          </ButtonBase>
        </Box>
      )}
    </Paper>
  );
}

export function ModuleGrid({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, mb: { xs: 2, md: 2.5 }, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, alignItems: 'stretch' }}>
      {children}
    </Box>
  );
}

/* ---------------- لوحة بعنوان ---------------- */

export function Panel({ title, icon, action, variant = 'light', children }: {
  title: string; icon?: ReactNode; action?: { label?: string; to: string; external?: boolean }; variant?: 'light' | 'navy'; children: ReactNode;
}) {
  const navigate = useNavigate();
  const navy = variant === 'navy';
  return (
    <Paper elevation={0} sx={{ borderRadius: '16px', overflow: 'hidden', border: `1px solid ${universityColors.border}`, boxShadow: cardShadow, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2.5, py: 1.6, bgcolor: navy ? universityColors.navyDark : '#FFFFFF', borderBottom: navy ? 'none' : `1px solid ${universityColors.border}` }}>
        {icon && <Box sx={{ color: navy ? universityColors.gold : universityColors.navy, display: 'grid', placeItems: 'center', '& svg': { fontSize: 26 } }}>{icon}</Box>}
        <Typography component="h2" sx={{ flex: 1, fontSize: 16, fontWeight: 800, color: navy ? '#FFFFFF' : universityColors.navyDark }}>{title}</Typography>
        {action && (
          <ButtonBase
            onClick={() => (action.external ? window.open(action.to, '_blank', 'noopener') : navigate(action.to))}
            sx={{ gap: 0.5, px: 1, py: 0.5, borderRadius: '6px', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, color: navy ? 'rgba(255,255,255,0.85)' : universityColors.blue, '&:hover': { bgcolor: navy ? 'rgba(255,255,255,0.08)' : universityColors.blueSoft } }}
          >
            {action.label ?? 'عرض الكل'}
            <ArrowBackRoundedIcon sx={{ fontSize: 16 }} />
          </ButtonBase>
        )}
      </Box>
      <Box sx={{ flex: 1, p: { xs: 1.5, md: 2 } }}>{children}</Box>
    </Paper>
  );
}

export function PanelGrid({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'stretch' }}>
      {children}
    </Box>
  );
}

/* ---------------- صفوف القوائم داخل اللوحات ---------------- */

// صف نشاط: أيقونة حالة ملونة، نص، ووقت.
export function ActivityRow({ icon, tone = 'blue', title, time, onClick }: { icon: ReactNode; tone?: Tone; title: string; time: string; onClick?: () => void }) {
  const t = TONES[tone];
  return (
    <ButtonBase
      disabled={!onClick}
      onClick={onClick}
      sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 1.5, px: 1, py: 1.1, borderRadius: '8px', fontFamily: 'inherit', textAlign: 'right', '&:not(:first-of-type)': { borderTop: `1px solid ${universityColors.border}` }, '&:hover': { bgcolor: onClick ? '#F6F8FB' : undefined } }}
    >
      <Box sx={{ flexShrink: 0, width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: t.soft, color: t.main, '& svg': { fontSize: 18 } }}>{icon}</Box>
      <Typography sx={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: universityColors.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</Typography>
      <Typography sx={{ flexShrink: 0, fontSize: 11.5, color: universityColors.textSecondary }}>{time}</Typography>
    </ButtonBase>
  );
}

// صف إعلان: نقطة ملونة، عنوان، وتاريخ داخل شارة رمادية.
export function AnnouncementRow({ title, date, tone = 'blue', onClick }: { title: string; date: string; tone?: Tone; onClick?: () => void }) {
  return (
    <ButtonBase
      disabled={!onClick}
      onClick={onClick}
      sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 1.5, px: 1, py: 1.1, borderRadius: '8px', fontFamily: 'inherit', textAlign: 'right', '&:not(:first-of-type)': { borderTop: `1px solid ${universityColors.border}` }, '&:hover': { bgcolor: onClick ? '#F6F8FB' : undefined } }}
    >
      <Box sx={{ flexShrink: 0, width: 8, height: 8, borderRadius: '50%', bgcolor: TONES[tone].main }} />
      <Typography sx={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: universityColors.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</Typography>
      <Typography sx={{ flexShrink: 0, fontSize: 11.5, color: universityColors.textSecondary, bgcolor: '#F1F4F7', borderRadius: '6px', px: 1.25, py: 0.25, fontVariantNumeric: 'tabular-nums' }}>{date}</Typography>
    </ButtonBase>
  );
}

export function PanelEmpty({ text }: { text: string }) {
  return <Typography sx={{ py: 3, textAlign: 'center', fontSize: 12.5, color: universityColors.textSecondary }}>{text}</Typography>;
}


/* ---------------- صف إعداد قابل للتوسيع ---------------- */

// صف بأسلوب صفحة الإعدادات: أيقونة + عنوان ووصف، ملخّص القيم الحالية في الوسط، وزر «عرض التفاصيل» يفتح محتوى التعديل.
export function SettingRow({ icon, title, description, summary, children, defaultOpen = false }: {
  icon: ReactNode; title: string; description: string; summary: ReactNode; children?: ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Paper elevation={0} sx={{ borderRadius: '16px', border: `1px solid ${universityColors.border}`, boxShadow: cardShadow, mb: { xs: 1.5, md: 2 }, overflow: 'hidden', bgcolor: '#FFFFFF' }}>
      <Box sx={{ display: 'grid', alignItems: 'center', gap: { xs: 1.5, md: 2.5 }, p: { xs: 1.75, md: 2.25 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(220px, 300px) minmax(0, 1fr) auto' } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
          <Box sx={{ flexShrink: 0, width: 54, height: 54, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: universityColors.softBlue, color: universityColors.navy, '& svg': { fontSize: 28 } }}>{icon}</Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" sx={{ fontSize: 16, fontWeight: 800, color: universityColors.navyDark }}>{title}</Typography>
            <Typography sx={{ mt: 0.25, fontSize: 12, color: universityColors.textSecondary }}>{description}</Typography>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, minWidth: 0 }}>{summary}</Box>
        {children && (
          <Button variant="outlined" size="small" onClick={() => setOpen((v) => !v)} aria-expanded={open} sx={{ justifySelf: { xs: 'stretch', md: 'end' }, borderRadius: '10px', px: 2, whiteSpace: 'nowrap', bgcolor: universityColors.softBlue, borderColor: 'transparent', color: universityColors.navy, '&:hover': { bgcolor: universityColors.blueSoft, borderColor: 'transparent' } }}>
            {open ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}
          </Button>
        )}
      </Box>
      {children && <Collapse in={open} unmountOnExit={false}><Box sx={{ px: { xs: 1.75, md: 2.25 }, pb: 2.25, pt: 0.5, borderTop: `1px dashed ${universityColors.border}` }}><Box sx={{ pt: 2 }}>{children}</Box></Box></Collapse>}
    </Paper>
  );
}

// قيمة ملخّصة داخل SettingRow: عنوان صغير فوق القيمة.
export function SettingValue({ label, value, ltr }: { label: string; value: ReactNode; ltr?: boolean }) {
  return (
    <Box sx={{ minWidth: 120, flex: '1 1 140px', maxWidth: 280, px: 2, py: 1, textAlign: 'center', borderRadius: '12px', bgcolor: '#F7F9FC', border: `1px solid ${universityColors.border}` }}>
      <Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{label}</Typography>
      <Typography dir={ltr ? 'ltr' : undefined} sx={{ mt: 0.25, fontSize: 14, fontWeight: 700, color: universityColors.navyDark, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{value === '' || value == null ? '—' : value}</Typography>
    </Box>
  );
}
