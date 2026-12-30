import { tr } from './i18n';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import RemoveCircleRoundedIcon from '@mui/icons-material/RemoveCircleRounded';
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded';
import WatchLaterRoundedIcon from '@mui/icons-material/WatchLaterRounded';
import type { State } from './serviceRows';

const LOOK: Record<State, { text: string; color: string; bg: string; icon: ReactNode }> = {
  WAIT: { text: tr('underReview'), color: '#8A5A00', bg: '#FDF0D5', icon: <WatchLaterRoundedIcon /> },
  BACK: { text: tr('returnedForCompletion'), color: '#8A5A00', bg: '#FDF0D5', icon: <ReplyRoundedIcon /> },
  OK: { text: tr('approved'), color: '#116B45', bg: '#DDF4E8', icon: <CheckCircleRoundedIcon /> },
  NO: { text: tr('rejected'), color: '#B3202C', bg: '#FBE0E2', icon: <CancelRoundedIcon /> },
  OFF: { text: tr('cancelled'), color: '#5B6675', bg: '#ECEFF3', icon: <RemoveCircleRoundedIcon /> },
};
// حالة الطلب كما يراها مقدّمه: نفس الاسم واللون في «آخر الطلبات» و«طلباتي».
export default function StateChip({ state }: { state: State }) {
  const s = LOOK[state];
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.4, borderRadius: '10px', bgcolor: s.bg, color: s.color, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', '& svg': { fontSize: 18 } }}>{s.icon}{s.text}</Box>;
}
