import type { ReactNode } from 'react';
import { Box, Chip, CircularProgress, Typography } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import RemoveCircleOutlineRoundedIcon from '@mui/icons-material/RemoveCircleOutlineRounded';
import { TONES, universityColors } from '../../../theme/theme';
import { currentKinds, dmy, stateText, stepText, type Step, type StepDef, type StepState, type Track, type TrackState } from './followupApi';

type Colors = { main: string; soft: string };
const GREY: Colors = { main: '#66788A', soft: '#EEF1F5' };
const STEP: Record<StepState, Colors> = { DONE: TONES.green, DONE_LATE: TONES.gold, LATE: TONES.red, WAITING: TONES.blue, NO_DATE: GREY, SKIPPED: GREY };
const TRACK: Record<TrackState, Colors> = { DONE: TONES.green, DONE_LATE: TONES.gold, LATE: TONES.red, FOLLOW: TONES.blue, WAITING: GREY, NO_DATE: GREY };
const StepIcon = ({ s, size = 18 }: { s: Step; size?: number }) => { const sx = { fontSize: size, color: STEP[s.state].main }; return s.state === 'DONE' || s.state === 'DONE_LATE' ? <CheckCircleRoundedIcon sx={sx} /> : s.state === 'LATE' ? <ErrorRoundedIcon sx={sx} /> : s.state === 'SKIPPED' ? <RemoveCircleOutlineRoundedIcon sx={sx} /> : <RadioButtonUncheckedRoundedIcon sx={sx} />; };

export const StateChip = ({ track }: { track: { state: TrackState; lateDays: number } }) => <Chip size="small" label={stateText(track)} sx={{ fontWeight: 700, color: TRACK[track.state].main, bgcolor: TRACK[track.state].soft }} />;
const tint = (s: Step, current?: boolean) => (current ? TONES.gold : s.state === 'WAITING' ? GREY : STEP[s.state]);
export const StepChip = ({ step, current }: { step: Step; current?: boolean }) => { const c = tint(step, current); return <Chip size="small" label={stepText(step, current)} sx={{ fontWeight: 700, color: c.main, bgcolor: c.soft }} />; };

// خانة المرحلة في الجدول: تاريخ التنفيذ إن تمّت، وإلا الموعد المحدد.
export const StepCell = ({ step, label }: { step: Step; label?: string }) => (
  <Box title={stepText(step)} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
    {label && <Typography component="span" color="text.secondary" sx={{ fontSize: 11 }}>{label}</Typography>}
    <StepIcon s={step} size={16} /><Typography component="span" aria-label={stepText(step)} sx={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: step.state === 'LATE' ? TONES.red.main : undefined, fontWeight: step.state === 'LATE' ? 700 : 400 }}>{step.skipped ? '—' : step.doneDate || step.dueDate ? dmy(step.doneDate ?? step.dueDate).slice(0, 5) : '—'}</Typography>
  </Box>
);

export function Timeline({ track, defs }: { track: Track; defs: StepDef[] }) {
  const now = currentKinds(track);
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', overflowX: 'auto', pb: 0.5, isolation: 'isolate' }}>
      {track.steps.map((s, i) => (
        <Box component="li" key={s.kind} sx={{ flex: '1 0 104px', textAlign: 'center', position: 'relative', px: 0.5 }}>
          {i > 0 && <Box aria-hidden sx={{ position: 'absolute', top: 12, right: '-50%', width: '100%', height: 2, zIndex: 0, bgcolor: s.doneDate ? TONES.green.line : universityColors.border }} />}
          <Box sx={{ position: 'relative', zIndex: 1, display: 'inline-grid', bgcolor: '#fff', px: 0.5 }}><StepIcon s={s} size={26} /></Box>
          <Typography sx={{ fontSize: 12, fontWeight: 700, lineHeight: 1.5, mt: 0.5 }}>{defs.find((d) => d.key === s.kind)?.label}</Typography>
          <Typography sx={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{dmy(s.doneDate ?? s.dueDate)}</Typography>
          <Typography sx={{ fontSize: 11.5, fontWeight: 600, color: tint(s, now.has(s.kind)).main }}>{stepText(s, now.has(s.kind))}</Typography>
        </Box>
      ))}
    </Box>
  );
}

export const Ring = ({ value, text, label, color, size = 72 }: { value: number; text: ReactNode; label: string; color: string; size?: number }) => (
  <Box sx={{ textAlign: 'center' }}>
    <Box sx={{ position: 'relative', display: 'inline-grid', placeItems: 'center' }}>
      <CircularProgress aria-hidden variant="determinate" value={100} size={size} thickness={3.5} sx={{ color: '#EDF1F5' }} /><CircularProgress aria-label={label} variant="determinate" value={value} size={size} thickness={3.5} sx={{ color, position: 'absolute', inset: 0 }} />
      <Typography component="span" sx={{ position: 'absolute', fontWeight: 800, fontSize: size / 4.2 }}>{text}</Typography>
    </Box>
    {size === 72 && <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 0.5 }}>{label}</Typography>}
  </Box>
);
