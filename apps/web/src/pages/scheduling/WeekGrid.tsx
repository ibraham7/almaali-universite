import { tr } from './i18n';
import { joinList, locale } from '../../i18n';
import { useMemo, useState } from 'react';
import { Box, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import type { Placement, Problem } from '../../api/scheduling';

type View = 'group' | 'teacher' | 'room';
interface Props { problem: Problem; placements: Placement[]; badIds: Set<string>; reasons: Map<string, string[]>; teacherName: (key: string) => string }

const groupName = (token: string) => token.split('|').filter(Boolean).slice(0, 2).join(` ${tr('year2')} `);

// عرض أسبوعي مقروء: الأيام أعمدة والأوقات صفوف، لشعبة أو محاضر أو قاعة واحدة في كل مرة.
export default function WeekGrid({ problem, placements, badIds, reasons, teacherName }: Props) {
  const [view, setView] = useState<View>('group');
  const [pick, setPick] = useState('');
  const options = useMemo(() => {
    const m = new Map<string, string>();
    if (view === 'group') for (const e of problem.events) for (const a of e.audience) m.set(a, groupName(a));
    if (view === 'teacher') for (const e of problem.events) for (const t of e.teachers ?? []) m.set(t, teacherName(t));
    if (view === 'room') for (const r of problem.rooms) m.set(r.id, r.name ?? r.id);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], locale('ar')));
  }, [view, problem, teacherName]);
  const current = options.some(([k]) => k === pick) ? pick : options[0]?.[0] ?? '';

  const slotOf = useMemo(() => new Map(problem.slots.map((s) => [s.id, s])), [problem.slots]);
  const evOf = useMemo(() => new Map(problem.events.map((e) => [e.id, e])), [problem.events]);
  const days = useMemo(() => [...new Set(problem.slots.filter((s) => !s.offHours || placements.some((p) => p.slotId === s.id)).map((s) => s.dayKey))], [problem.slots, placements]);
  const times = useMemo(() => {
    const m = new Map<string, { start: string; end: string; label: string }>();
    for (const s of problem.slots) { const k = s.start && s.end ? `${s.start}-${s.end}` : s.label ?? String(s.order); if (!m.has(k)) m.set(k, { start: s.start ?? '', end: s.end ?? '', label: s.start && s.end ? `${s.start}–${s.end}` : s.label ?? '' }); }
    return [...m.entries()].sort((a, b) => a[1].start.localeCompare(b[1].start) || a[1].end.localeCompare(b[1].end));
  }, [problem.slots]);

  const cells = useMemo(() => {
    const m = new Map<string, Array<{ id: string; title: string; sub: string; bad: boolean }>>();
    for (const p of placements) {
      const e = evOf.get(p.eventId); const s = slotOf.get(p.slotId); if (!e || !s) continue;
      const hit = view === 'group' ? e.audience.includes(current) : view === 'teacher' ? (e.teachers ?? []).includes(current) : p.roomIds.includes(current);
      if (!hit) continue;
      const k = `${s.dayKey}#${s.start && s.end ? `${s.start}-${s.end}` : s.label ?? String(s.order)}`;
      const rooms = joinList(p.roomIds.map((r) => problem.rooms.find((x) => x.id === r)?.name ?? r));
      const sub = view === 'room' ? joinList(e.audience.map((a) => a.split('|')[0])) : rooms || tr('noRoom');
      m.set(k, [...(m.get(k) ?? []), { id: e.id, title: e.title, sub, bad: badIds.has(e.id) }]);
    }
    return m;
  }, [placements, evOf, slotOf, view, current, problem.rooms, badIds]);

  if (!placements.length) return <Typography color="text.secondary" sx={{ py: 2 }}>{tr('nothingIsPlacedYetGenerateA')}</Typography>;
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 1.5 }}>
        <TextField select size="small" label={tr('viewBy')} value={view} onChange={(e) => { setView(e.target.value as View); setPick(''); }} sx={{ minWidth: 150 }}>
          <MenuItem value="group">{tr('sectionYear')}</MenuItem><MenuItem value="teacher">{tr('instructor')}</MenuItem><MenuItem value="room">{tr('room')}</MenuItem>
        </TextField>
        <TextField select size="small" label={view === 'group' ? tr('section') : view === 'teacher' ? tr('instructor') : tr('room')} value={current} onChange={(e) => setPick(e.target.value)} sx={{ minWidth: 260 }}>
          {options.map(([k, label]) => <MenuItem key={k} value={k}>{label}</MenuItem>)}
        </TextField>
      </Box>
      <Box sx={{ overflowX: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: '12px' }}>
        <Box component="table" sx={{ width: '100%', minWidth: 110 + days.length * 125, borderCollapse: 'collapse', tableLayout: 'fixed', '& th, & td': { border: '1px solid', borderColor: 'divider', p: 0.75, verticalAlign: 'top' }, '& th': { bgcolor: 'action.hover', fontWeight: 800, fontSize: 13 } }}>
          <thead><tr><Box component="th" sx={{ width: 110 }}>{tr('time')}</Box>{days.map((d) => <th key={d}>{d}</th>)}</tr></thead>
          <tbody>
            {times.map(([tk, t]) => {
              const any = days.some((d) => cells.has(`${d}#${tk}`));
              return (
                <tr key={tk}>
                  <Box component="th" sx={{ whiteSpace: 'nowrap', opacity: any ? 1 : 0.55 }}><bdi dir="ltr">{t.label}</bdi></Box>
                  {days.map((d) => (
                    <td key={d}>
                      {(cells.get(`${d}#${tk}`) ?? []).map((c) => (
                        <Tooltip key={c.id} title={c.bad ? joinList([...new Set(reasons.get(c.id) ?? [])]) : ''} disableHoverListener={!c.bad}>
                          <Box sx={{ p: 0.8, mb: 0.5, borderRadius: '8px', fontSize: 12.5, lineHeight: 1.5, bgcolor: c.bad ? 'rgba(211,47,47,.08)' : 'rgba(7,55,99,.05)', borderInlineStart: '3px solid', borderColor: c.bad ? 'error.main' : 'primary.main' }}>
                            <Box sx={{ fontWeight: 700 }}>{c.title}</Box>
                            <Box sx={{ color: 'text.secondary', fontSize: 11.5 }}>{c.sub}</Box>
                          </Box>
                        </Tooltip>
                      ))}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.8 }}>{tr('aRedCellHasAConflict')}</Typography>
    </Box>
  );
}
