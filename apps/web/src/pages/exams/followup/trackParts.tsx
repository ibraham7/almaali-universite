import type { ReactNode } from 'react';
import { Box, Chip, CircularProgress, Typography } from '@mui/material';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import RemoveCircleOutlineRoundedIcon from '@mui/icons-material/RemoveCircleOutlineRounded';
import { TONES } from '../../../theme/theme';
import { phaseText, stateText, stepText, type Phase, type Step, type StepState, type TrackState } from './followupApi';

type Colors = { main: string; soft: string };
const GREY: Colors = { main: '#66788A', soft: '#EEF1F5' };
const STEP: Record<StepState, Colors> = { DONE: TONES.green, DONE_LATE: TONES.gold, LATE: TONES.red, WAITING: TONES.blue, NO_DATE: GREY, SKIPPED: GREY };
const TRACK: Record<TrackState, Colors> = { DONE: TONES.green, DONE_LATE: TONES.gold, LATE: TONES.red, FOLLOW: TONES.blue, WAITING: GREY, NO_DATE: GREY };
export const StepIcon = ({ s, size = 18 }: { s: { state: StepState }; size?: number }) => { const sx = { fontSize: size, color: STEP[s.state].main }; return s.state === 'DONE' || s.state === 'DONE_LATE' ? <CheckCircleRoundedIcon sx={sx} /> : s.state === 'LATE' ? <ErrorRoundedIcon sx={sx} /> : s.state === 'SKIPPED' ? <RemoveCircleOutlineRoundedIcon sx={sx} /> : <RadioButtonUncheckedRoundedIcon sx={sx} />; };

const TrackIcon = ({ s, ...p }: { s: TrackState }) => (s === 'DONE' || s === 'DONE_LATE' ? <CheckCircleRoundedIcon {...p} /> : s === 'LATE' ? <AccessTimeRoundedIcon {...p} /> : s === 'FOLLOW' ? <HourglassBottomRoundedIcon {...p} /> : <EventRoundedIcon {...p} />);
export const StateChip = ({ track }: { track: { state: TrackState; lateDays: number } }) => <Chip size="small" icon={<TrackIcon s={track.state} />} label={stateText(track)} sx={{ px: 0.5, '& .MuiChip-icon': { color: 'inherit', fontSize: 17 }, fontWeight: 700, color: TRACK[track.state].main, bgcolor: TRACK[track.state].soft }} />;
const tint = (s: { state: StepState }, current?: boolean) => (current ? TONES.gold : s.state === 'WAITING' ? GREY : STEP[s.state]);
export const PhaseState = ({ p }: { p: Phase }) => <Typography sx={{ fontSize: 12, fontWeight: 600, color: tint(p, p.current && p.state === 'WAITING').main }}>{phaseText(p)}</Typography>;
export const StepChip = ({ step, current }: { step: Step; current?: boolean }) => { const c = tint(step, current); return <Chip size="small" label={stepText(step, current)} sx={{ fontWeight: 700, color: c.main, bgcolor: c.soft }} />; };

export const Ring = ({ value, text, label, color, size = 72 }: { value: number; text: ReactNode; label: string; color: string; size?: number }) => (
  <Box sx={{ textAlign: 'center' }}>
    <Box sx={{ position: 'relative', display: 'inline-grid', placeItems: 'center' }}>
      <CircularProgress aria-hidden variant="determinate" value={100} size={size} thickness={3.5} sx={{ color: '#EDF1F5' }} /><CircularProgress aria-label={label} variant="determinate" value={value} size={size} thickness={3.5} sx={{ color, position: 'absolute', inset: 0 }} />
      <Typography component="span" sx={{ position: 'absolute', fontWeight: 800, fontSize: size / 4.2 }}>{text}</Typography>
    </Box>
    {size === 72 && <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 0.5 }}>{label}</Typography>}
  </Box>
);
