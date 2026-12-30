import { tr } from './i18n';
import { end, tc, tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import SupervisorAccountRoundedIcon from '@mui/icons-material/SupervisorAccountRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { INCIDENT_LABELS, SESSION_LABELS, examsApi, type DaySummary, type ExamSessionRow, type InvigilationView, type SemesterOption } from '../../api/exams';
import { fmtDate } from '../access/accessFormat';

export default function ExamInvigilationPage() {
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [semesterId, setSemesterId] = useState('');
  const [sessions, setSessions] = useState<ExamSessionRow[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [view, setView] = useState<InvigilationView | null>(null);
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [add, setAdd] = useState<{ classroomId: string; roomName: string } | null>(null);
  const [teacherId, setTeacherId] = useState('');
  const [role, setRole] = useState('INVIGILATOR');

  useEffect(() => { examsApi.semesters('invigilation').then((s) => { setSemesters(s); setSemesterId((c) => c || s[0]?.id || ''); }).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => {
    if (!semesterId) return;
    let alive = true;
    examsApi.schedule(semesterId).then((d) => { if (alive) { setSessions(d.sessions.filter((s) => s.status !== 'CANCELLED')); setSessionId(''); setView(null); setSummary(null); } }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [semesterId]);
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    examsApi.invigilation(sessionId).then((d) => { if (alive) { setView(d); setErr(''); } }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [sessionId, tick]);

  const run = (p: Promise<unknown>, ok: string) => { setErr(''); p.then(() => { setMsg(ok); setTick((n) => n + 1); }).catch((e) => setErr(accessError(e))); };

  return (
    <Box>
      <PageHeader icon={<SupervisorAccountRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">{tr('invigilators')}</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('assignExamInvigilatorsToRoomsAn')}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      <Panel title={tr('date2')}>
        <Box sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
            <TextField select size="small" label={tr('semester')} value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: { sm: 340 } }}>
              {semesters.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.label)}</MenuItem>)}
            </TextField>
            <TextField select size="small" label={tr('exam')} value={sessionId} onChange={(e) => { setView(null); setSummary(null); setSessionId(e.target.value); }} sx={{ minWidth: { sm: 340 } }}>
              {sessions.map((s) => <MenuItem key={s.id} value={s.id}>{s.courseName} — {tTerm(s.title)} — {fmtDate(s.date)} {s.startTime}</MenuItem>)}
            </TextField>
          </Stack>
          {sessionId && !view && !err && <Box sx={{ py: 3, textAlign: 'center' }}><CircularProgress size={26} /></Box>}
          {view && (
            <>
              <Alert severity={view.session.status === 'PUBLISHED' ? 'success' : 'info'} sx={{ mb: 2 }}>
                {tr('theSuggestedNumberOfInvigilatorsIs', { course: view.session.course, title: tTerm(view.session.title), date: fmtDate(view.session.date), startTime: view.session.startTime, endTime: view.session.endTime, v5: SESSION_LABELS[view.session.status] })}
              </Alert>
              <Table size="small">
                <TableHead><TableRow><TableCell>{tr('room')}</TableCell><TableCell>{tr('students')}</TableCell><TableCell>{tr('invigilators')}</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>
                  {view.rooms.map((r) => (
                    <TableRow key={r.classroomId}>
                      <TableCell>{r.name}</TableCell>
                      <TableCell>{r.seated}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                          {r.invigilators.map((i) => <Chip key={i.id} size="small" color={i.role === 'HEAD' ? 'primary' : 'default'} label={`${i.name}${i.role === 'HEAD' ? ` ${tr('head2')}` : ''}`} onDelete={view.canManage ? () => run(examsApi.unassignInvigilator(sessionId, i.id), tr('theInvigilatorWasRemoved')) : undefined} />)}
                          <Typography sx={{ fontSize: 12, color: r.invigilators.length < r.suggested ? '#C84D57' : universityColors.textSecondary }}>{tr('ofSuggested', { invigilators: r.invigilators.length, suggested: r.suggested })}</Typography>
                        </Stack>
                      </TableCell>
                      <TableCell align={end}>{view.canManage && <Button size="small" onClick={() => { setAdd({ classroomId: r.classroomId, roomName: r.name }); setTeacherId(''); setRole('INVIGILATOR'); }}>{tr('assign')}</Button>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {view.canManage && (
                <Box sx={{ mt: 2 }}>
                  <Button variant="outlined" onClick={() => examsApi.daySummary(sessionId).then(setSummary).catch((e) => setErr(accessError(e)))}>{tr('examDaySummary')}</Button>
                  {summary && (
                    <Box sx={{ mt: 2 }}>
                      <Typography>{tr('seatsPresentAbsentNotRecorded', { seated: summary.seated, present: summary.present, absent: summary.absent, v3: summary.seated - summary.present - summary.absent })}</Typography>
                      {summary.incidents.map((i) => <Typography key={i.id} sx={{ fontSize: 13 }}>• {INCIDENT_LABELS[i.type]}: {i.description}</Typography>)}
                      {!summary.incidents.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{tr('thereAreNoIncidents')}</Typography>}
                    </Box>
                  )}
                </Box>
              )}
            </>
          )}
        </Box>
      </Panel>
      <Dialog open={Boolean(add)} onClose={() => setAdd(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('assignAnInvigilator', { roomName: add?.roomName })}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select size="small" label={tr('instructor')} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>{view?.teachers.map((t) => <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>)}</TextField>
            <TextField select size="small" label={tr('role')} value={role} onChange={(e) => setRole(e.target.value)}><MenuItem value="INVIGILATOR">{tr('invigilator')}</MenuItem><MenuItem value="HEAD">{tr('headInvigilatorOfTheRoom')}</MenuItem></TextField>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setAdd(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!teacherId} onClick={() => { const a = add; if (!a) return; setAdd(null); run(examsApi.assignInvigilator(sessionId, { classroomId: a.classroomId, teacherId, role }), tr('theInvigilatorWasAssigned')); }}>{tr('assign')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
