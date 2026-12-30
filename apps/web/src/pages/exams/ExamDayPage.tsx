import { tr } from './i18n';
import { end, tc, tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { INCIDENT_LABELS, examsApi, type IncidentType, type MyInvigilation, type RoomDay } from '../../api/exams';
import { fmtDate } from '../access/accessFormat';

type Mark = 'PRESENT' | 'ABSENT';

// على الهاتف يظهر الرقم تحت الاسم ليبقى زرّا الحضور والغياب ضمن الشاشة.
const WIDE = { display: { xs: 'none', sm: 'table-cell' } };

export function ExamDayMinePage() {
  const [rows, setRows] = useState<MyInvigilation[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    examsApi.myInvigilation().then((r) => { if (alive) setRows(r); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, []);
  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="navy">
        <Box><Typography variant="h5">{tr('myInvigilation')}</Typography><Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('examsYouWereAssignedToInvigilate')}</Typography></Box>
      </PageHeader>
      {err && <Alert severity="error">{err}</Alert>}
      {!rows && !err ? <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress /></Box> : rows && (
        <Panel title={tr('upcomingDates')}>
          <Table size="small">
            <TableHead><TableRow><TableCell>{tr('course')}</TableCell><TableCell>{tr('exam')}</TableCell><TableCell>{tr('date')}</TableCell><TableCell>{tr('time')}</TableCell><TableCell>{tr('room')}</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={`${r.sessionId}-${r.classroomId}`}>
                  <TableCell>{r.course}</TableCell><TableCell>{tTerm(r.title)}</TableCell><TableCell>{fmtDate(r.date)}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{r.startTime} - {r.endTime}</TableCell>
                  <TableCell>{r.room}{r.role === 'HEAD' && <Chip size="small" label={tr('head')} sx={{ marginInlineStart: 1 }} />}</TableCell>
                  <TableCell align={end}><Button size="small" component={RouterLink} to={`/exams/exam-day/${r.sessionId}/${r.classroomId}`}>{tr('open')}</Button></TableCell>
                </TableRow>
              ))}
              {!rows.length && <TableRow><TableCell colSpan={6} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>{tr('thereAreNoUpcomingInvigilationDates')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Panel>
      )}
    </Box>
  );
}

export default function ExamDayRoomPage() {
  const { sessionId = '', classroomId = '' } = useParams();
  const [data, setData] = useState<RoomDay | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [dirty, setDirty] = useState(false);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [inc, setInc] = useState(false);
  const [incType, setIncType] = useState<IncidentType>('CHEATING');
  const [incText, setIncText] = useState('');
  const [incStudent, setIncStudent] = useState('');

  useEffect(() => {
    let alive = true;
    examsApi.examDayRoom(sessionId, classroomId).then((d) => {
      if (!alive) return;
      setData(d); setDirty(false); setErr('');
      setMarks(Object.fromEntries(d.students.filter((s) => s.status).map((s) => [s.enrollmentItemId, s.status as Mark])));
    }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [sessionId, classroomId, tick]);

  const save = () => {
    const entries = Object.entries(marks).map(([enrollmentItemId, status]) => ({ enrollmentItemId, status }));
    setErr('');
    examsApi.recordAttendance(sessionId, classroomId, entries).then(() => { setMsg(tr('theAttendanceWasSaved')); setTick((n) => n + 1); }).catch((e) => setErr(accessError(e)));
  };
  const markAll = () => { if (!data) return; setMarks(Object.fromEntries(data.students.map((s) => [s.enrollmentItemId, marks[s.enrollmentItemId] ?? 'PRESENT']))); setDirty(true); };
  const sendIncident = () => {
    setInc(false);
    examsApi.reportIncident(sessionId, { classroomId, type: incType, description: incText.trim(), enrollmentItemId: incStudent || undefined }).then(() => { setMsg(tr('theIncidentWasRecorded')); setIncText(''); setIncStudent(''); setTick((n) => n + 1); }).catch((e) => setErr(accessError(e)));
  };

  if (!data) return err ? <Alert severity="error">{err}</Alert> : <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>;
  const nameOf = (id: string | null) => data.students.find((s) => s.enrollmentItemId === id)?.name;
  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="navy">
        <Box><Typography variant="h5">{data.room} — {tTerm(data.session.title)}</Typography><Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{fmtDate(data.session.date)} · {data.session.startTime} - {data.session.endTime}</Typography></Box>
        <Button component={RouterLink} to="/exams/exam-day">{tr('myInvigilation')}</Button>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      {!data.canRecord && <Alert severity="info" sx={{ mb: 2 }}>{tr('recordingOpensOnTheExamDay')}</Alert>}
      <Panel title={tr('studentAttendance', { students: data.students.length })}>
        <Box sx={{ p: 2 }}>
          {data.canRecord && <Stack direction="row" spacing={1} sx={{ mb: 2 }}><Button variant="outlined" onClick={markAll}>{tr('markTheRestAsPresent')}</Button><Button variant="contained" disabled={!dirty} onClick={save}>{tr('saveTheAttendance')}</Button><Button color="warning" onClick={() => setInc(true)}>{tr('recordAnIncident')}</Button></Stack>}
          <Table size="small">
            <TableHead><TableRow><TableCell>{tr('seat')}</TableCell><TableCell sx={WIDE}>{tr('number')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('attendance')}</TableCell></TableRow></TableHead>
            <TableBody>
              {data.students.map((s) => (
                <TableRow key={s.enrollmentItemId}>
                  <TableCell>{s.seat}</TableCell><TableCell sx={WIDE}>{s.universityId}</TableCell><TableCell>{s.name}<Box component="span" sx={{ display: { xs: 'block', sm: 'none' }, fontSize: 12, color: universityColors.textSecondary }}>{s.universityId}</Box></TableCell>
                  <TableCell>
                    <ToggleButtonGroup size="small" exclusive disabled={!data.canRecord} value={marks[s.enrollmentItemId] ?? null} onChange={(_, v: Mark | null) => { if (v) { setMarks({ ...marks, [s.enrollmentItemId]: v }); setDirty(true); } }}>
                      <ToggleButton value="PRESENT" color="success">{tr('present')}</ToggleButton><ToggleButton value="ABSENT" color="error">{tr('absent')}</ToggleButton>
                    </ToggleButtonGroup>
                  </TableCell>
                </TableRow>
              ))}
              {!data.students.length && <TableRow><TableCell colSpan={4} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>{tr('noStudentsHaveBeenAssignedTo')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
      </Panel>
      {data.incidents.length > 0 && (
        <Box sx={{ mt: 2 }}><Panel title={tr('incidents')}><Stack spacing={0.75} sx={{ p: 2 }}>{data.incidents.map((i) => <Typography key={i.id} sx={{ fontSize: 13 }}><b>{INCIDENT_LABELS[i.type]}</b>{i.enrollmentItemId ? ` — ${nameOf(i.enrollmentItemId) ?? ''}` : ''}: {i.description}</Typography>)}</Stack></Panel></Box>
      )}
      <Dialog open={inc} onClose={() => setInc(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('recordAnIncident')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select size="small" label={tr('type')} value={incType} onChange={(e) => setIncType(e.target.value as IncidentType)}>{(Object.keys(INCIDENT_LABELS) as IncidentType[]).map((t) => <MenuItem key={t} value={t}>{INCIDENT_LABELS[t]}</MenuItem>)}</TextField>
            <TextField select size="small" label={tr('studentOptional')} value={incStudent} onChange={(e) => setIncStudent(e.target.value)}><MenuItem value="">—</MenuItem>{data.students.map((s) => <MenuItem key={s.enrollmentItemId} value={s.enrollmentItemId}>{s.name}</MenuItem>)}</TextField>
            <TextField multiline minRows={3} label={tr('incidentDescription')} value={incText} onChange={(e) => setIncText(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setInc(false)}>{tc('cancel')}</Button><Button variant="contained" disabled={incText.trim().length < 5} onClick={sendIncident}>{tr('record')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
