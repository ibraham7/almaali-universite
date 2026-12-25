import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { TONES, universityColors } from '../../../theme/theme';
import { Note } from '../../hr-admin/HrKit';
import { currentKinds, days, dmy, stamp, type StepDef, type Track, type TrackLetter } from './followupApi';

const DONE: Record<string, string> = { QUESTIONS_1: 'تم استلام نموذج الأسئلة الأول', QUESTIONS_2: 'تم استلام نموذج الأسئلة الثاني', KEY_1: 'تم استلام سلم التصحيح الأول', KEY_2: 'تم استلام سلم التصحيح الثاني', PAPERS_OUT: 'تم تسليم الأوراق للمدرّس', PAPERS_IN: 'تم استلام الأوراق من المدرّس', OBJECTIONS: 'انتهت معالجة اعتراضات الطلاب', COMMITTEE_IN: 'تم التسليم للجنة الرصد', COMMITTEE_OUT: 'تم الاستلام من لجنة الرصد' };
type Event = { key: string; at: string; title: string; sub: string; icon: ReactNode; color: string; soft?: string };

// ما جرى فعلاً بترتيب وقوعه، ثم المتأخر وما ننتظره الآن.
export function Journey({ track, defs, letter }: { track: Track; defs: StepDef[]; letter: TrackLetter | null }) {
  const label = (k: string) => defs.find((x) => x.key === k)?.label ?? ''; const now = currentKinds(track); const send = <SendRoundedIcon />;
  const past: Event[] = [
    ...(letter ? [{ key: 'issued', at: letter.issuedAt, title: `صدر خطاب التكليف رقم ${letter.number}`, sub: stamp(letter.issuedAt), icon: send, color: TONES.blue.main }] : []),
    ...(letter?.sentAt ? [{ key: 'sent', at: letter.sentAt, title: letter.onPaper ? 'أُرسل الخطاب للعمادة ورقياً' : 'أُرسل الخطاب للعمادة', sub: stamp(letter.sentAt), icon: send, color: TONES.blue.main }] : []),
    ...(letter?.receivedAt ? [{ key: 'received', at: letter.receivedAt, title: 'استلمت العمادة الخطاب', sub: stamp(letter.receivedAt), icon: <CheckCircleRoundedIcon />, color: TONES.blue.main }] : []),
    ...track.steps.filter((s) => s.doneDate).map((s) => ({ key: s.kind, at: s.doneDate!, title: DONE[s.kind], sub: `${dmy(s.doneDate)}${s.lateDays ? `، بتأخير ${days(s.lateDays)}` : ''}`, icon: <CheckCircleRoundedIcon />, color: s.lateDays ? TONES.gold.main : TONES.green.main })),
  ].sort((a, b) => a.at.slice(0, 10).localeCompare(b.at.slice(0, 10)));
  const next: Event[] = [
    ...track.steps.filter((s) => s.state === 'LATE').map((s) => ({ key: s.kind, at: '', title: `متأخرة: ${label(s.kind)}`, sub: `كان الموعد ${dmy(s.dueDate)}، والتأخير ${days(s.lateDays)}`, icon: <ErrorRoundedIcon />, color: TONES.red.main, soft: TONES.red.soft })),
    ...track.steps.filter((s) => now.has(s.kind)).map((s) => ({ key: s.kind, at: '', title: `بانتظار: ${label(s.kind)}`, sub: `حتى ${dmy(s.dueDate)}`, icon: <ScheduleRoundedIcon />, color: TONES.gold.main, soft: TONES.gold.soft })),
  ];
  const all = [...past, ...next]; if (!all.length) return <Note>لم تبدأ متابعة هذه المادة بعد.</Note>;
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {all.map((e, i) => (
        <Box component="li" key={e.key} sx={{ display: 'flex', gap: 1.25, alignItems: 'stretch' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', '& svg': { fontSize: 24, color: e.color, mt: 1 } }}>{e.icon}{i < all.length - 1 && <Box aria-hidden sx={{ flex: 1, width: 2, mt: 0.5, bgcolor: universityColors.border }} />}</Box>
          <Box sx={{ flex: 1, minWidth: 0, p: 1, mb: 0.5, borderRadius: '10px', bgcolor: e.soft }}><Typography sx={{ fontSize: 13.5, fontWeight: 700, color: e.soft ? e.color : undefined }}>{e.title}</Typography><Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{e.sub}</Typography></Box>
        </Box>
      ))}
    </Box>
  );
}

// سطور «البيان: القيمة» للبطاقات الضيقة.
export const Lines = ({ items }: { items: Array<[string, ReactNode]> }) => <Box component="dl" sx={{ m: 0, display: 'grid', gap: 0.75 }}>{items.map(([k, v]) => <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, fontSize: 13.5 }}><Typography component="dt" color="text.secondary" sx={{ fontSize: 13 }}>{k}</Typography><Box component="dd" sx={{ m: 0, fontWeight: 700, textAlign: 'left' }}>{v}</Box></Box>)}</Box>;

// أيام التأخير لكل عملية تأخرت.
export function LateBars({ track, defs }: { track: Track; defs: StepDef[] }) {
  const late = track.steps.filter((s) => s.lateDays > 0); const max = Math.max(1, ...late.map((s) => s.lateDays));
  if (!late.length) return <Note>لا يوجد تأخير في هذه المادة.</Note>;
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Typography sx={{ fontSize: 12.5, fontWeight: 700 }}>أيام التأخير حسب العملية</Typography>
      {late.map((s) => (
        <Box key={s.kind}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, fontSize: 12.5 }}><span>{defs.find((x) => x.key === s.kind)?.label}</span><b>{days(s.lateDays)}</b></Box>
          <Box aria-hidden sx={{ height: 8, borderRadius: '4px', bgcolor: '#EDF1F5', mt: 0.25 }}><Box sx={{ height: '100%', borderRadius: '4px', width: `${(s.lateDays / max) * 100}%`, bgcolor: s.state === 'LATE' ? TONES.red.main : TONES.gold.main }} /></Box>
        </Box>
      ))}
    </Box>
  );
}
