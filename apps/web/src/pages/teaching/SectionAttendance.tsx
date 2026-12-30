import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { WEEK_DAYS } from '../../constants/week-days';
import { useState } from 'react';
import { Box, Button, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { apiClient } from '../../api/client';
import { call, useApi } from '../../api/useApi';
import { Bar, Block, Busy, DateInput, Export, Grid, Note, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { MARKS, pct, type LectureView, type SectionView } from './teachingApi';

const dayOf = (d: string): string => WEEK_DAYS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 1) % 7] ?? '';
const dayName = (d: string) => tTerm(dayOf(d));
const slotOf = (s: SectionView, date: string) => s.schedules.find((x) => x.day.trim() === dayOf(date));

function LectureForm({ s, lecture, onDone, onCancel }: { s: SectionView; lecture: LectureView | null; onDone: (msg: string) => void; onCancel: () => void }) {
  const fb = useFeedback(); const [busy, setBusy] = useState(false); const slot = slotOf(s, lecture?.date ?? s.today);
  const [v, setV] = useState({ date: lecture?.date ?? s.today, startTime: lecture?.startTime ?? slot?.startTime ?? '', endTime: lecture?.endTime ?? slot?.endTime ?? '', topic: lecture?.topic ?? '' });
  const [marks, setMarks] = useState<Record<string, string>>(lecture?.marks ?? {}); const [q, setQ] = useState('');
  const setDate = (date: string) => { const t = slotOf(s, date); setV((o) => ({ ...o, date, ...(t && !lecture ? { startTime: t.startTime, endTime: t.endTime } : {}) })); };
  const left = s.roster.filter((r) => !marks[r.itemId]).length; const rows = s.roster.filter((r) => !q || r.name.includes(q) || r.universityId.includes(q));
  const save = async () => {
    setBusy(true); const body = { ...v, marks: s.roster.map((r) => ({ itemId: r.itemId, status: marks[r.itemId] })) };
    const ok = await fb.run(() => call(lecture ? 'put' : 'post', `/teaching/sections/${s.id}/lectures${lecture ? `/${lecture.id}` : ''}`, body)); setBusy(false); if (ok) onDone(tr('theAttendanceWasSaved'));
  };
  return (
    <Block title={lecture ? tr('editLectureAttendance') : tr('recordLectureAttendance')}>
      {fb.node}
      <Bar>
        <DateInput label={tr('date', { v0: v.date ? ` (${dayName(v.date)})` : '' })} value={v.date} onChange={setDate} />
        <DateInput type="time" width={125} label={tr('from')} value={v.startTime} onChange={(x) => setV((o) => ({ ...o, startTime: x }))} /><DateInput type="time" width={125} label={tr('to')} value={v.endTime} onChange={(x) => setV((o) => ({ ...o, endTime: x }))} />
        <TextField size="small" label={tr('lectureTopicOptional')} value={v.topic} onChange={(e) => setV((o) => ({ ...o, topic: e.target.value }))} sx={{ flex: 1, minWidth: 200 }} />
      </Bar>
      <Bar>{s.roster.length > 12 && <Search onChange={setQ} />}<Button size="small" variant="outlined" disabled={!left} onClick={() => setMarks((o) => ({ ...Object.fromEntries(s.roster.map((r) => [r.itemId, 'PRESENT'])), ...o }))}>{tr('markTheRestAsPresent')}</Button><Note>{left ? tr('studentHasNoStatusYet', { count: left }) : tr('allStatusesAreSet')}</Note></Bar>
      <Box sx={{ display: 'grid' }}>
        {rows.map((r) => (
          <Box key={r.itemId} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ flex: 1, minWidth: 150 }}><Typography sx={{ fontWeight: 600, fontSize: 14 }}>{r.name}</Typography><Note>{r.universityId}</Note></Box>
            <ToggleButtonGroup exclusive size="small" value={marks[r.itemId] ?? null} onChange={(_, x: string | null) => { if (x) setMarks((o) => ({ ...o, [r.itemId]: x })); }} aria-label={tr('attendanceOf', { name: r.name })}>
              {Object.entries(MARKS).map(([k, [l, tint]]) => <ToggleButton key={k} value={k} color={tint === 'default' ? 'standard' : tint} sx={{ px: 1.25, py: 0.5, fontSize: 12.5 }}>{l}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
        ))}
      </Box>
      <Bar><Button variant="contained" disabled={busy || left > 0 || !v.date || !v.startTime || !v.endTime} onClick={() => void save()}>{tr('saveTheAttendance')}</Button><Button disabled={busy} onClick={onCancel}>{tc('cancel')}</Button></Bar>
    </Block>
  );
}

export default function SectionAttendance({ id, onBack }: { id: string; onBack: () => void }) {
  const { data: s, err, reload } = useApi<SectionView>(`/teaching/sections/${id}`); const fb = useFeedback(); const [form, setForm] = useState<LectureView | 'new' | null>(null);
  const edit = async (lid: string) => { await fb.run(async () => setForm((await apiClient.get<LectureView>(`/teaching/lectures/${lid}`)).data)); };
  const del = async (lid: string, label: string) => { if (window.confirm(tr('deleteTheAttendanceOfLectureThe', { label })) && (await fb.run(() => call('delete', `/teaching/lectures/${lid}`), tr('theLectureWasDeleted')))) reload(); };
  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />}><Box><Typography variant="h5">{s ? tr('section', { course: s.course, sectionNumber: s.sectionNumber }) : tr('section2')}</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{s ? `${tTerm(s.program)} · ${tTerm(s.semester)}${s.teacher ? ` · ${s.teacher}` : ''}` : ''}</Typography></Box><Button onClick={onBack}>{tr('allSections')}</Button></PageHeader>
      <Box sx={{ display: 'grid', gap: 2 }}>
        {err && <Alert inline severity="error">{err}</Alert>}{!s && !err && <Busy />}{fb.node}
        {s?.locked && <Alert inline severity="info">{tr('theResultsOfThisSectionHave')}</Alert>}
        {s && form && <LectureForm key={form === 'new' ? 'new' : form.id} s={s} lecture={form === 'new' ? null : form} onCancel={() => setForm(null)} onDone={(m) => { setForm(null); fb.setOk(m); reload(); }} />}
        {s && !form && (
          <>
            <Block title={tr('students', { roster: s.roster.length })} action={<><Export title={tr('attendanceOfSection', { course: s.course, sectionNumber: s.sectionNumber })} heads={[tr('universityId'), tc('student'), tr('lectures'), tr('present'), tr('late'), tr('absent'), tr('excused'), tr('absenceRate')]} rows={() => s.roster.map((r) => [r.universityId, r.name, r.held, r.present, r.late, r.absent, r.excused, r.percent ?? ''])} />{s.canWrite && s.roster.length > 0 && <Button variant="contained" size="small" onClick={() => setForm('new')}>{tr('recordLectureAttendance')}</Button>}</>}>
              <Grid heads={[tr('universityId'), tc('student'), tr('present'), tr('late'), tr('absent'), tr('excused'), tr('absenceRate2')]} count={s.roster.length} empty={tr('thereAreNoStudentsRegisteredIn')}>
                {s.roster.map((r) => <tr key={r.itemId}><td>{r.universityId}</td><td><b>{r.name}</b></td><td>{r.present}</td><td>{r.late}</td><td>{r.absent}</td><td>{r.excused}</td><td>{pct(r)}</td></tr>)}
              </Grid>
              <Note>{tr('theRateIsTheUnexcusedAbsence')}</Note>
            </Block>
            <Block title={tr('recordedLectures', { history: s.history.length })}>
              <Grid heads={[tr('date2'), tr('time'), tr('subject'), tr('present'), tr('absent'), tr('recordedBy'), '']} count={s.history.length} empty={tr('noLectureAttendanceHasBeenRecorded')}>
                {s.history.map((l) => <tr key={l.id}><td>{dayName(l.date)} {l.date}</td><td>{l.startTime} – {l.endTime}</td><td>{l.topic ?? '—'}</td><td>{l.present + l.late}</td><td>{l.absent + l.excused}</td><td>{l.by ?? '—'}</td><td>{s.canWrite && <><Button size="small" onClick={() => void edit(l.id)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => void del(l.id, l.date)}>{tc('delete')}</Button></>}</td></tr>)}
              </Grid>
            </Block>
          </>
        )}
      </Box>
    </Box>
  );
}
