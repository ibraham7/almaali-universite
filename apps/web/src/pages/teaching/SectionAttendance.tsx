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

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const dayName = (d: string) => DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()] ?? '';
const slotOf = (s: SectionView, date: string) => s.schedules.find((x) => x.day.trim() === dayName(date));

function LectureForm({ s, lecture, onDone, onCancel }: { s: SectionView; lecture: LectureView | null; onDone: (msg: string) => void; onCancel: () => void }) {
  const fb = useFeedback(); const [busy, setBusy] = useState(false); const slot = slotOf(s, lecture?.date ?? s.today);
  const [v, setV] = useState({ date: lecture?.date ?? s.today, startTime: lecture?.startTime ?? slot?.startTime ?? '', endTime: lecture?.endTime ?? slot?.endTime ?? '', topic: lecture?.topic ?? '' });
  const [marks, setMarks] = useState<Record<string, string>>(lecture?.marks ?? {}); const [q, setQ] = useState('');
  const setDate = (date: string) => { const t = slotOf(s, date); setV((o) => ({ ...o, date, ...(t && !lecture ? { startTime: t.startTime, endTime: t.endTime } : {}) })); };
  const left = s.roster.filter((r) => !marks[r.itemId]).length; const rows = s.roster.filter((r) => !q || r.name.includes(q) || r.universityId.includes(q));
  const save = async () => {
    setBusy(true); const body = { ...v, marks: s.roster.map((r) => ({ itemId: r.itemId, status: marks[r.itemId] })) };
    const ok = await fb.run(() => call(lecture ? 'put' : 'post', `/teaching/sections/${s.id}/lectures${lecture ? `/${lecture.id}` : ''}`, body)); setBusy(false); if (ok) onDone('حُفظ الحضور.');
  };
  return (
    <Block title={lecture ? 'تعديل حضور محاضرة' : 'تسجيل حضور محاضرة'}>
      {fb.node}
      <Bar>
        <DateInput label={`التاريخ${v.date ? ` (${dayName(v.date)})` : ''}`} value={v.date} onChange={setDate} />
        <DateInput type="time" width={125} label="من" value={v.startTime} onChange={(x) => setV((o) => ({ ...o, startTime: x }))} /><DateInput type="time" width={125} label="إلى" value={v.endTime} onChange={(x) => setV((o) => ({ ...o, endTime: x }))} />
        <TextField size="small" label="موضوع المحاضرة (اختياري)" value={v.topic} onChange={(e) => setV((o) => ({ ...o, topic: e.target.value }))} sx={{ flex: 1, minWidth: 200 }} />
      </Bar>
      <Bar>{s.roster.length > 12 && <Search onChange={setQ} />}<Button size="small" variant="outlined" disabled={!left} onClick={() => setMarks((o) => ({ ...Object.fromEntries(s.roster.map((r) => [r.itemId, 'PRESENT'])), ...o }))}>تحديد الباقين حاضرين</Button><Note>{left ? `بقي ${left} طالب بلا حالة` : 'اكتملت الحالات'}</Note></Bar>
      <Box sx={{ display: 'grid' }}>
        {rows.map((r) => (
          <Box key={r.itemId} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ flex: 1, minWidth: 150 }}><Typography sx={{ fontWeight: 600, fontSize: 14 }}>{r.name}</Typography><Note>{r.universityId}</Note></Box>
            <ToggleButtonGroup exclusive size="small" value={marks[r.itemId] ?? null} onChange={(_, x: string | null) => { if (x) setMarks((o) => ({ ...o, [r.itemId]: x })); }} aria-label={`حضور ${r.name}`}>
              {Object.entries(MARKS).map(([k, [l, tint]]) => <ToggleButton key={k} value={k} color={tint === 'default' ? 'standard' : tint} sx={{ px: 1.25, py: 0.5, fontSize: 12.5 }}>{l}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
        ))}
      </Box>
      <Bar><Button variant="contained" disabled={busy || left > 0 || !v.date || !v.startTime || !v.endTime} onClick={() => void save()}>حفظ الحضور</Button><Button disabled={busy} onClick={onCancel}>إلغاء</Button></Bar>
    </Block>
  );
}

export default function SectionAttendance({ id, onBack }: { id: string; onBack: () => void }) {
  const { data: s, err, reload } = useApi<SectionView>(`/teaching/sections/${id}`); const fb = useFeedback(); const [form, setForm] = useState<LectureView | 'new' | null>(null);
  const edit = async (lid: string) => { await fb.run(async () => setForm((await apiClient.get<LectureView>(`/teaching/lectures/${lid}`)).data)); };
  const del = async (lid: string, label: string) => { if (window.confirm(`حذف حضور محاضرة ${label}؟ تُحذف حالات كل الطلاب فيها.`) && (await fb.run(() => call('delete', `/teaching/lectures/${lid}`), 'حُذفت المحاضرة.'))) reload(); };
  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />}><Box><Typography variant="h5">{s ? `${s.course} — شعبة ${s.sectionNumber}` : 'الشعبة'}</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{s ? `${s.program} · ${s.semester}${s.teacher ? ` · ${s.teacher}` : ''}` : ''}</Typography></Box><Button onClick={onBack}>كل الشعب</Button></PageHeader>
      <Box sx={{ display: 'grid', gap: 2 }}>
        {err && <Alert inline severity="error">{err}</Alert>}{!s && !err && <Busy />}{fb.node}
        {s?.locked && <Alert inline severity="info">نُشرت نتائج هذه الشعبة، فسجل الحضور للعرض فقط.</Alert>}
        {s && form && <LectureForm key={form === 'new' ? 'new' : form.id} s={s} lecture={form === 'new' ? null : form} onCancel={() => setForm(null)} onDone={(m) => { setForm(null); fb.setOk(m); reload(); }} />}
        {s && !form && (
          <>
            <Block title={`الطلاب (${s.roster.length})`} action={<><Export title={`حضور ${s.course} شعبة ${s.sectionNumber}`} heads={['الرقم الجامعي', 'الطالب', 'محاضرات', 'حاضر', 'متأخر', 'غائب', 'بعذر', 'نسبة الغياب %']} rows={() => s.roster.map((r) => [r.universityId, r.name, r.held, r.present, r.late, r.absent, r.excused, r.percent ?? ''])} />{s.canWrite && s.roster.length > 0 && <Button variant="contained" size="small" onClick={() => setForm('new')}>تسجيل حضور محاضرة</Button>}</>}>
              <Grid heads={['الرقم الجامعي', 'الطالب', 'حاضر', 'متأخر', 'غائب', 'بعذر', 'نسبة الغياب']} count={s.roster.length} empty="لا يوجد طلاب مسجّلون في الشعبة.">
                {s.roster.map((r) => <tr key={r.itemId}><td>{r.universityId}</td><td><b>{r.name}</b></td><td>{r.present}</td><td>{r.late}</td><td>{r.absent}</td><td>{r.excused}</td><td>{pct(r)}</td></tr>)}
              </Grid>
              <Note>النسبة = الغياب بلا عذر من المحاضرات المسجَّلة. التأخر يُعدّ حضوراً. لا يُحرم أحد تلقائياً: يعتمد موظف الامتحانات النسب من صفحة «أهلية الامتحانات».</Note>
            </Block>
            <Block title={`المحاضرات المسجَّلة (${s.history.length})`}>
              <Grid heads={['التاريخ', 'الوقت', 'الموضوع', 'حاضر', 'غائب', 'سجّلها', '']} count={s.history.length} empty="لم يُسجَّل حضور أي محاضرة بعد.">
                {s.history.map((l) => <tr key={l.id}><td>{dayName(l.date)} {l.date}</td><td>{l.startTime} – {l.endTime}</td><td>{l.topic ?? '—'}</td><td>{l.present + l.late}</td><td>{l.absent + l.excused}</td><td>{l.by ?? '—'}</td><td>{s.canWrite && <><Button size="small" onClick={() => void edit(l.id)}>تعديل</Button><Button size="small" color="error" onClick={() => void del(l.id, l.date)}>حذف</Button></>}</td></tr>)}
              </Grid>
            </Block>
          </>
        )}
      </Box>
    </Box>
  );
}
