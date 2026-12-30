import { tr } from './i18n';
import { ARROW, end, tc, tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { APPEAL_LABELS, examsApi, type AppealRow, type AppealStatus } from '../../api/exams';
import { fmtDate } from '../access/accessFormat';

const tone = (s: AppealStatus) => (s === 'ACCEPTED' ? TONES.green : s === 'REJECTED' ? TONES.red : s === 'WITHDRAWN' ? TONES.navy : TONES.gold);

export default function ExamAppealsPage() {
  const [rows, setRows] = useState<AppealRow[] | null>(null);
  const [status, setStatus] = useState('');
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [target, setTarget] = useState<AppealRow | null>(null);
  const [accept, setAccept] = useState(true);
  const [score, setScore] = useState('');
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    examsApi.appeals(status || undefined).then((d) => { if (alive) { setRows(d); setErr(''); } }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [status, tick]);

  const reload = () => setTick((n) => n + 1);
  const review = (id: string) => { setErr(''); examsApi.reviewAppeal(id).then(() => { setMsg(tr('theReviewHasStarted')); reload(); }).catch((e) => setErr(accessError(e))); };
  const open = (a: AppealRow) => { setTarget(a); setAccept(true); setScore(''); setResponse(''); };
  const decide = () => {
    if (!target) return;
    setBusy(true); setErr('');
    examsApi.decideAppeal(target.id, { accept, newScore: accept ? Number(score) : undefined, response: response.trim() })
      .then(() => { setMsg(accept ? tr('theAppealWasAcceptedAndThe') : tr('theAppealWasRejected')); setTarget(null); reload(); })
      .catch((e) => setErr(accessError(e)))
      .finally(() => setBusy(false));
  };

  return (
    <Box>
      <PageHeader icon={<GavelRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">{tr('studentAppeals')}</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('reviewTheAppealsOnPublishedResults')}</Typography>
        </Box>
        <TextField select size="small" label={tr('status')} value={status} onChange={(e) => { setRows(null); setStatus(e.target.value); }} sx={{ minWidth: 150 }}>
          <MenuItem value="">{tc('all')}</MenuItem>
          {(Object.keys(APPEAL_LABELS) as AppealStatus[]).map((s) => <MenuItem key={s} value={s}>{APPEAL_LABELS[s]}</MenuItem>)}
        </TextField>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      <Panel title={tr('appeals')}>
        {!rows && !err ? <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress size={28} /></Box> : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>{tc('student')}</TableCell><TableCell>{tr('course')}</TableCell><TableCell>{tr('grade')}</TableCell><TableCell>{tr('reason')}</TableCell><TableCell>{tr('date')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
              <TableBody>
                {rows?.map((a) => (
                  <TableRow key={a.id} hover>
                    <TableCell>{a.studentName}<Typography sx={{ fontSize: 11, color: universityColors.textSecondary }}>{a.studentId}</Typography></TableCell>
                    <TableCell>{a.courseName}<Typography sx={{ fontSize: 11, color: universityColors.textSecondary }}>{tTerm(a.semester)}</Typography></TableCell>
                    <TableCell>{a.oldScore}{a.newScore != null ? ` ${ARROW} ${a.newScore}` : ''}</TableCell>
                    <TableCell sx={{ maxWidth: 280 }}>{a.reason}{a.response && <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tr('reply', { response: a.response })}</Typography>}</TableCell>
                    <TableCell>{fmtDate(a.createdAt)}</TableCell>
                    <TableCell><Chip size="small" label={APPEAL_LABELS[a.status]} sx={{ fontWeight: 700, bgcolor: tone(a.status).soft, color: tone(a.status).main }} /></TableCell>
                    <TableCell align={end}>
                      <Stack direction="row" spacing={0.5}>
                        {a.canReview && <Button size="small" onClick={() => review(a.id)}>{tr('startTheReview')}</Button>}
                        {a.canDecide && <Button size="small" variant="contained" onClick={() => open(a)}>{tr('decide')}</Button>}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
                {rows && !rows.length && <TableRow><TableCell colSpan={7} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>{tr('thereAreNoAppeals')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        )}
      </Panel>
      <Dialog open={Boolean(target)} onClose={() => setTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('decideOnTheAppealOf', { studentName: target?.studentName })}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Alert severity="info">{tr('courseCurrentGradeTheStudentsReason', { courseName: target?.courseName, oldScore: target?.oldScore, reason: target?.reason })}</Alert>
            <TextField select size="small" label={tr('decision')} value={accept ? 'yes' : 'no'} onChange={(e) => setAccept(e.target.value === 'yes')}>
              <MenuItem value="yes">{tr('acceptAndChangeTheGrade')}</MenuItem><MenuItem value="no">{tr('rejectTheGradeStaysAsIt')}</MenuItem>
            </TextField>
            {accept && <TextField size="small" type="number" label={tr('newGrade0100')} value={score} onChange={(e) => setScore(e.target.value)} slotProps={{ htmlInput: { min: 0, max: 100, step: 0.25 } }} />}
            <TextField multiline minRows={3} label={tr('committeeReplyTheStudentSeesIt')} value={response} onChange={(e) => setResponse(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setTarget(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={busy || response.trim().length < 3 || (accept && score === '')} onClick={decide}>{tr('confirmTheDecision')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
