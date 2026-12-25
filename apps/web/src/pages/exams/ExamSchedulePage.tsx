import { useEffect, useState } from 'react';
import { Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { SESSION_LABELS, examsApi, type ExamSessionRow, type Room, type ScheduleList, type SemesterOption, type SessionForm } from '../../api/exams';
import { fmtDate } from '../access/accessFormat';

interface Editing { id: string | null; courseId: string; courseName: string; form: SessionForm }

function RoomsDialog({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [cap, setCap] = useState('');
  useEffect(() => { if (open) examsApi.rooms().then(setRooms).catch((e) => setErr(accessError(e))); }, [open, tick]);
  const run = (p: Promise<unknown>) => { setErr(''); p.then(() => { setTick((n) => n + 1); onChanged(); }).catch((e) => setErr(accessError(e))); };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>قاعات الامتحانات</DialogTitle>
      <DialogContent>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Table size="small">
          <TableHead><TableRow><TableCell>القاعة</TableCell><TableCell>السعة (مقعد)</TableCell></TableRow></TableHead>
          <TableBody>
            {rooms.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.name}</TableCell>
                <TableCell><TextField size="small" type="number" sx={{ width: 100 }} defaultValue={r.capacity ?? ''} onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== r.capacity) run(examsApi.updateRoom(r.id, r.name, v)); }} /></TableCell>
              </TableRow>
            ))}
            {!rooms.length && <TableRow><TableCell colSpan={2} sx={{ color: universityColors.textSecondary }}>لا توجد قاعات.</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <TextField size="small" label="اسم القاعة" value={name} onChange={(e) => setName(e.target.value)} sx={{ flex: 1 }} />
          <TextField size="small" type="number" label="السعة" value={cap} onChange={(e) => setCap(e.target.value)} sx={{ width: 100 }} />
          <Button variant="outlined" disabled={!name.trim()} onClick={() => { run(examsApi.createRoom(name.trim(), cap === '' ? null : Number(cap))); setName(''); setCap(''); }}>إضافة</Button>
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions>
    </Dialog>
  );
}

export default function ExamSchedulePage() {
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [semesterId, setSemesterId] = useState('');
  const [data, setData] = useState<ScheduleList | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState<Editing | null>(null);
  const [formErr, setFormErr] = useState('');
  const [conflict, setConflict] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [seating, setSeating] = useState<{ title: string; rows: Array<{ room: string; seat: number; universityId: string; name: string }> } | null>(null);

  useEffect(() => { examsApi.semesters('schedule').then((s) => { setSemesters(s); setSemesterId((c) => c || s[0]?.id || ''); }).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => {
    if (!semesterId) return;
    let alive = true;
    examsApi.schedule(semesterId).then((d) => { if (alive) { setData(d); setErr(''); } }).catch((e) => { if (alive) { setErr(accessError(e)); setData(null); } });
    examsApi.rooms().then((r) => { if (alive) setRooms(r); }).catch(() => undefined);
    return () => { alive = false; };
  }, [semesterId, tick]);

  const reload = () => setTick((n) => n + 1);
  const act = (p: Promise<unknown>, ok: string) => { setErr(''); setMsg(''); p.then(() => { setMsg(ok); reload(); }).catch((e) => setErr(accessError(e))); };
  const openNew = (courseId: string, courseName: string) => { setFormErr(''); setConflict(false); setEdit({ id: null, courseId, courseName, form: { title: 'نهائي', date: '', startTime: '09:00', endTime: '11:00', roomIds: [] } }); };
  const openEdit = (s: ExamSessionRow) => { setFormErr(''); setConflict(false); setEdit({ id: s.id, courseId: s.courseId, courseName: s.courseName, form: { title: s.title, date: s.date, startTime: s.startTime, endTime: s.endTime, roomIds: s.rooms.map((r) => r.id), note: s.note ?? '' } }); };
  const save = () => {
    if (!edit) return;
    const body: SessionForm = { ...edit.form, semesterId, courseId: edit.courseId, allowStudentConflicts: conflict };
    setFormErr('');
    (edit.id ? examsApi.updateSession(edit.id, body) : examsApi.createSession(body))
      .then(() => { setEdit(null); setMsg('حُفظ الموعد. وزّع الطلاب على المقاعد ثم انشر.'); reload(); })
      .catch((e) => { const m = accessError(e); setFormErr(m); if (m.includes('الوقت نفسه')) setConflict(false); });
  };
  const needsConfirm = formErr.includes('الوقت نفسه');
  const capacity = (edit?.form.roomIds ?? []).reduce((a, id) => a + (rooms.find((r) => r.id === id)?.capacity ?? 0), 0);
  const tone = (s: ExamSessionRow) => (s.status === 'PUBLISHED' ? TONES.green : TONES.gold);

  return (
    <Box>
      <PageHeader icon={<EventNoteRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">جدول الامتحانات</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>مواعيد الامتحانات والقاعات وتوزيع الطلاب على المقاعد. لا تتقاطع قاعة مع امتحان آخر.</Typography>
        </Box>
        {data?.caps.canUpdate && <Button variant="outlined" onClick={() => setRoomsOpen(true)}>القاعات</Button>}
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      <Panel title="الفصل">
        <Box sx={{ p: 2 }}>
          <TextField select size="small" label="الفصل الدراسي" value={semesterId} onChange={(e) => { setData(null); setSemesterId(e.target.value); }} sx={{ minWidth: { sm: 360 }, mb: 2 }}>
            {semesters.map((s) => <MenuItem key={s.id} value={s.id}>{s.label}</MenuItem>)}
          </TextField>
          {!data && !err ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : data && (
            <>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead><TableRow><TableCell>المقرر</TableCell><TableCell>المدرّس</TableCell><TableCell>الامتحان</TableCell><TableCell>التاريخ</TableCell><TableCell>الوقت</TableCell><TableCell>القاعات</TableCell><TableCell>الطلاب / المقاعد</TableCell><TableCell>الحالة</TableCell><TableCell /></TableRow></TableHead>
                  <TableBody>
                    {data.sessions.map((s) => (
                      <TableRow key={s.id} hover>
                        <TableCell>{s.courseName}</TableCell><TableCell>{s.teachers.join('، ') || '—'}</TableCell><TableCell>{s.title}</TableCell><TableCell>{fmtDate(s.date)}</TableCell><TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{s.startTime} - {s.endTime}</TableCell>
                        <TableCell>{s.rooms.map((r) => r.name).join('، ')}</TableCell>
                        <TableCell>{s.students} / {s.seated}</TableCell>
                        <TableCell><Chip size="small" label={SESSION_LABELS[s.status]} sx={{ fontWeight: 700, bgcolor: tone(s).soft, color: tone(s).main }} /></TableCell>
                        <TableCell align="left">
                          <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                            {data.caps.canUpdate && s.status === 'DRAFT' && <Button size="small" onClick={() => openEdit(s)}>تعديل</Button>}
                            {data.caps.canUpdate && s.status === 'DRAFT' && <Button size="small" onClick={() => act(examsApi.allocate(s.id).then((r) => setMsg(`وُزّع ${r.seated} طالباً${r.excluded ? ` (استُبعد ${r.excluded} غير مؤهل)` : ''}.`)), '')}>توزيع المقاعد</Button>}
                            {s.seated > 0 && <Button size="small" onClick={() => examsApi.seating(s.id).then(setSeating).catch((e) => setErr(accessError(e)))}>الجلوس</Button>}
                            {data.caps.canManage && s.status === 'DRAFT' && <Button size="small" variant="contained" onClick={() => act(examsApi.publishSession(s.id), 'نُشر الموعد للطلاب.')}>نشر</Button>}
                            {data.caps.canManage && s.status === 'PUBLISHED' && <Button size="small" onClick={() => act(examsApi.unpublishSession(s.id), 'سُحب النشر.')}>سحب النشر</Button>}
                            {data.caps.canManage && <Button size="small" color="error" onClick={() => { if (window.confirm('إلغاء هذا الموعد؟')) act(examsApi.cancelSession(s.id), 'أُلغي الموعد.'); }}>إلغاء</Button>}
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                    {!data.sessions.length && <TableRow><TableCell colSpan={9} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>لا توجد مواعيد بعد.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              {data.caps.canUpdate && data.unscheduled.length > 0 && (
                <Box sx={{ mt: 3 }}>
                  <Typography sx={{ fontWeight: 700, mb: 1 }}>مقررات بلا موعد ({data.unscheduled.length})</Typography>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    {data.unscheduled.map((c) => <Chip key={c.courseId} label={`${c.name}${c.teachers.length ? `، ${c.teachers.join('، ')}` : ''} (${c.students})`} onClick={() => openNew(c.courseId, c.name)} />)}
                  </Stack>
                </Box>
              )}
            </>
          )}
        </Box>
      </Panel>

      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)} fullWidth maxWidth="sm">
        <DialogTitle>{edit?.id ? 'تعديل موعد' : 'موعد جديد'} — {edit?.courseName}</DialogTitle>
        <DialogContent>
          {edit && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              {formErr && <Alert severity="error">{formErr}</Alert>}
              <TextField size="small" label="عنوان الامتحان" value={edit.form.title} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, title: e.target.value } })} />
              <TextField size="small" type="date" label="التاريخ" value={edit.form.date} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, date: e.target.value } })} slotProps={{ inputLabel: { shrink: true } }} />
              <Stack direction="row" spacing={1}>
                <TextField size="small" type="time" label="من" value={edit.form.startTime} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, startTime: e.target.value } })} slotProps={{ inputLabel: { shrink: true } }} sx={{ flex: 1 }} />
                <TextField size="small" type="time" label="إلى" value={edit.form.endTime} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, endTime: e.target.value } })} slotProps={{ inputLabel: { shrink: true } }} sx={{ flex: 1 }} />
              </Stack>
              <TextField select size="small" label="القاعات" value={edit.form.roomIds} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, roomIds: e.target.value as unknown as string[] } })} slotProps={{ select: { multiple: true } }} helperText={`السعة الإجمالية: ${capacity} مقعد`}>
                {rooms.map((r) => <MenuItem key={r.id} value={r.id}>{r.name} ({r.capacity ?? 'بلا سعة'})</MenuItem>)}
              </TextField>
              <TextField size="small" label="ملاحظة (اختياري)" value={edit.form.note ?? ''} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, note: e.target.value } })} />
              {needsConfirm && <FormControlLabel control={<Checkbox checked={conflict} onChange={(e) => setConflict(e.target.checked)} />} label="أؤكد السماح بتعارض الامتحان لهؤلاء الطلاب" />}
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setEdit(null)}>إلغاء</Button><Button variant="contained" disabled={!edit?.form.date || !edit?.form.roomIds.length || (needsConfirm && !conflict)} onClick={save}>حفظ</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(seating)} onClose={() => setSeating(null)} fullWidth maxWidth="sm">
        <DialogTitle>توزيع الجلوس — {seating?.title}</DialogTitle>
        <DialogContent>
          <Table size="small">
            <TableHead><TableRow><TableCell>القاعة</TableCell><TableCell>المقعد</TableCell><TableCell>الرقم</TableCell><TableCell>الطالب</TableCell></TableRow></TableHead>
            <TableBody>{seating?.rows.map((r) => <TableRow key={`${r.room}-${r.seat}`}><TableCell>{r.room}</TableCell><TableCell>{r.seat}</TableCell><TableCell>{r.universityId}</TableCell><TableCell>{r.name}</TableCell></TableRow>)}</TableBody>
          </Table>
        </DialogContent>
        <DialogActions><Button onClick={() => window.print()}>طباعة</Button><Button onClick={() => setSeating(null)}>إغلاق</Button></DialogActions>
      </Dialog>
      <RoomsDialog open={roomsOpen} onClose={() => setRoomsOpen(false)} onChanged={reload} />
    </Box>
  );
}
