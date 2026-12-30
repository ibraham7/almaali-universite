import { end, start } from '../../../i18n';
import type { ReactNode } from 'react';
import { Box, ButtonBase, Chip, Paper, Typography } from '@mui/material';
import { siteMediaUrl, useSiteContent } from '../../../api/site';
import { TONES, universityColors, type Tone } from '../../../theme/theme';
import { PhaseState, Ring, StepIcon } from './trackParts';
import { dmy, phasesOf, stepText, yearName, type Step, type Track } from './followupApi';

// شكل لوحة المتابعة: بانر كحلي، مؤشرات بأرقام ملوّنة، جدول بخطوط واضحة، وبطاقات سفلية.
const HEAD = '#EAF1FC'; const LINE = '#DDE6F2';

export function BoardBanner({ title, description, icon }: { title: string; description: string; icon: ReactNode }) {
  const { content } = useSiteContent(); const image = siteMediaUrl(content?.settings?.heroImageId) || '/exams-banner.webp';
  return (
    <Paper elevation={0} sx={{ position: 'relative', overflow: 'hidden', borderRadius: '14px', mb: 2, minHeight: { xs: 96, md: 132 }, display: 'flex', alignItems: 'center', bgcolor: universityColors.navyDark, color: '#fff' }}>
      <Box aria-hidden sx={{ position: 'absolute', insetBlock: 0, insetInlineEnd: 0, width: { xs: '100%', md: '58%' }, opacity: { xs: 0.18, md: 1 }, backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      <Box aria-hidden sx={{ position: 'absolute', inset: 0, background: `linear-gradient(to ${end}, ${universityColors.navyDark} 42%, rgba(7, 55, 99, 0.88) 58%, rgba(7, 55, 99, 0.12) 100%)` }} />
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.5 }, p: { xs: 2, md: 3 }, '& svg': { fontSize: { xs: 40, md: 60 } } }}>
        {icon}<Box><Typography component="h1" sx={{ fontSize: { xs: 18, md: 25 }, fontWeight: 800, lineHeight: 1.45 }}>{title}</Typography><Typography sx={{ mt: 0.5, fontSize: { xs: 12.5, md: 15 }, color: 'rgba(255, 255, 255, 0.88)' }}>{description}</Typography></Box>
      </Box>
    </Paper>
  );
}

export function BoardTile({ label, value, icon, tone, hint, active, onClick }: { label: string; value: ReactNode; icon: ReactNode; tone: Tone; hint?: string; active?: boolean; onClick?: () => void }) {
  const c = TONES[tone]; const sx = { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, p: { xs: 1.5, md: 2 }, borderRadius: '14px', bgcolor: '#fff', border: `1px solid ${active ? c.main : LINE}`, textAlign: start, fontFamily: 'inherit' } as const;
  const body = <><Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: { xs: 22, md: 28 }, fontWeight: 800, lineHeight: 1.3, color: c.main, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography><Typography sx={{ fontSize: { xs: 12.5, md: 14 }, fontWeight: 600 }}>{label}</Typography>{hint && <Typography color="text.secondary" sx={{ fontSize: 11 }}>{hint}</Typography>}</Box><Box sx={{ flexShrink: 0, width: { xs: 42, md: 62 }, height: { xs: 42, md: 62 }, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: c.soft, color: c.main, '& svg': { fontSize: { xs: 24, md: 36 } } }}>{icon}</Box></>;
  return onClick ? <ButtonBase onClick={onClick} aria-pressed={active} sx={{ ...sx, '&:hover': { borderColor: c.main } }}>{body}</ButtonBase> : <Box sx={sx}>{body}</Box>;
}

// غلاف يعطي جدول «Grid» خطوطاً ورأساً أزرق فاتحاً وخلايا في الوسط.
export const BoardTable = ({ children }: { children: ReactNode }) => (
  <Box sx={{ minWidth: 0, border: `1px solid ${LINE}`, borderRadius: '12px', overflow: 'hidden', '& table th': { bgcolor: HEAD, color: universityColors.navyDark, py: 1.25 }, '& table td, & table th': { textAlign: 'center', borderColor: LINE, px: 0.9 }, '& table td + td, & table th + th': { borderInlineStart: `1px solid ${LINE}` }, '& table tbody tr:last-of-type td': { borderBottom: 0 } }}>{children}</Box>
);

export const BoardCard = ({ title, icon, tone = 'blue', children, foot }: { title: string; icon: ReactNode; tone?: Tone; children: ReactNode; foot?: ReactNode }) => (
  <Paper elevation={0} sx={{ borderRadius: '14px', border: `1px solid ${tone === 'gold' ? TONES.gold.line : LINE}`, bgcolor: tone === 'gold' ? '#FFFCF5' : '#fff', overflow: 'hidden', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.25, bgcolor: tone === 'gold' ? undefined : HEAD, '& svg': { color: TONES[tone].main } }}>{icon}<Typography component="h2" sx={{ fontWeight: 800, fontSize: 15.5, overflowWrap: 'anywhere' }}>{title}</Typography></Box>
    <Box sx={{ p: 2, flex: 1, minWidth: 0 }}>{children}</Box>{foot && <Box sx={{ px: 2, pb: 2 }}>{foot}</Box>}
  </Paper>
);

const YEAR: Tone[] = ['navy', 'blue', 'green', 'gold', 'red', 'navy', 'blue'];
export const YearChip = ({ year }: { year: number | null }) => { const c = TONES[YEAR[year ?? 0] ?? 'navy']; return <Chip size="small" label={yearName(year)} sx={{ fontWeight: 700, bgcolor: c.soft, color: c.main, px: 0.5 }} />; };

// خانة المرحلة: العلامة فوق والتاريخ تحتها، أو سطر واحد إن جمعت الخانة عمليتين. تاريخ التنفيذ إن تمّت، وإلا الموعد المحدد.
export const StageCell = ({ step, label }: { step: Step; label?: string }) => {
  const date = step.skipped ? null : step.doneDate ?? step.dueDate; const late = step.state === 'LATE';
  return (
    <Box title={stepText(step)} aria-label={stepText(step)} role="group" sx={label ? { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, whiteSpace: 'nowrap' } : { display: 'inline-grid', justifyItems: 'center', minWidth: 44 }}>
      {label && <Typography component="span" color="text.secondary" sx={{ fontSize: 10.5 }}>{label}</Typography>}
      {date || step.skipped ? <StepIcon s={step} size={label ? 15 : 19} /> : null}<Typography component="span" sx={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: late ? TONES.red.main : undefined, fontWeight: late ? 700 : 500 }}>{date ? dmy(date).slice(0, 5) : '—'}</Typography>
    </Box>
  );
};

// رحلة المادة في خمس محطات، وتفاصيل العمليات التسع في صفحة المادة.
export function PhaseLine({ track }: { track: Track }) {
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', overflowX: 'auto', isolation: 'isolate' }}>
      {phasesOf(track).map((p, i) => (
        <Box component="li" key={p.label} sx={{ flex: '1 0 92px', textAlign: 'center', position: 'relative', px: 0.5 }}>
          {i > 0 && <Box aria-hidden sx={{ position: 'absolute', top: 12, insetInlineStart: '-50%', width: '100%', height: 2, zIndex: 0, bgcolor: p.done ? TONES.green.main : LINE }} />}
          <Box sx={{ position: 'relative', zIndex: 1, display: 'inline-grid', bgcolor: '#fff', px: 0.5 }}><StepIcon s={p} size={26} /></Box>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.5, mt: 0.5 }}>{p.label}</Typography><Typography sx={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>{dmy(p.date)}</Typography>
          <PhaseState p={p} />
        </Box>
      ))}
    </Box>
  );
}

export const RingBox = ({ tone, ...p }: { value: number; text: ReactNode; label: string; tone: Tone }) => <Box sx={{ bgcolor: TONES[tone].soft, borderRadius: '12px', py: 1.25, px: 0.5, minWidth: 0 }}><Ring {...p} color={TONES[tone].main} /></Box>;
