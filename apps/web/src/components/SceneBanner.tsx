import { end, isRtl, start } from '../i18n';
import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { universityColors as C } from '../theme/theme';

// رأس صفحات الموظف: أيقونة وعنوان مع صورة تتلاشى يساراً (تختفي على الجوال).
export default function SceneBanner({ title, subtitle, icon, image }: { title: string; subtitle: string; icon: ReactNode; image: string }) {
  const fade = `linear-gradient(to ${start}, #000 82%, transparent 100%)`;
  return (
    <Box sx={{ border: '1px solid #DCE6F2', borderRadius: '16px', boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)', minWidth: 0, position: 'relative', overflow: 'hidden', minHeight: { xs: 92, md: 122 }, display: 'flex', alignItems: 'center', background: `linear-gradient(${isRtl ? 270 : 90}deg, #F4F8FE 0%, #E3EDFB 45%, #CFE0F7 100%)` }}>
      <Box aria-hidden sx={{ display: { xs: 'none', sm: 'block' }, position: 'absolute', insetBlock: 0, insetInlineEnd: 0, width: { sm: '38%', lg: 440 }, backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: `${end} center`, maskImage: fade, WebkitMaskImage: fade }} />
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.25 }, px: { xs: 2, md: 2.5 }, py: 2 }}>
        <Box aria-hidden sx={{ position: 'relative', color: C.navy, display: 'grid', '& > svg:first-of-type': { fontSize: { xs: 44, md: 60 } }, '& > svg:nth-of-type(2)': { fontSize: { xs: 20, md: 27 }, position: 'absolute' } }}>{icon}</Box>
        <Box sx={{ width: 3, alignSelf: 'stretch', borderRadius: '2px', bgcolor: C.gold }} />
        <Box><Typography component="h1" sx={{ fontSize: { xs: 20, md: 28 }, fontWeight: 800, color: C.navyDark, lineHeight: 1.45 }}>{title}</Typography><Typography sx={{ fontSize: { xs: 12.5, md: 15 }, color: C.text }}>{subtitle}</Typography></Box>
      </Box>
    </Box>
  );
}
