import { tr } from './i18n';
import { end, tc, tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { APPEAL_LABELS, examsApi, type AppealStatus, type MyAppeal, type MyResult } from '../../api/exams';
import { fmtDate } from '../access/accessFormat';

const tone = (s: AppealStatus) => (s === 'ACCEPTED' ? TONES.green : s === 'REJECTED' ? TONES.red : s === 'WITHDRAWN' ? TONES.navy : TONES.gold);

export default function StudentAppealsPage() {
  const [data, setData] = useState<{ windowDays: number; marksHidden?: string | null; results: MyResult[]; appeals: MyAppeal[] } | null>(null);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [target, setTarget] = useState<MyResult | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    examsApi.myAppeals().then((d) => { if (alive) setData(d); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [tick]);

  const submit = () => {
    if (!target) return;
    setBusy(true); setErr('');
    examsApi.submitAppeal(target.id, reason.trim())
      .then(() => { setMsg(tr('theAppealWasSubmittedAndYou')); setTarget(null); setReason(''); setTick((n) => n + 1); })
      .catch((e) => setErr(accessError(e)))
      .finally(() => setBusy(false));
  };
  const withdraw = (id: string) => { setErr(''); examsApi.withdrawAppeal(id).then(() => { setMsg(tr('theAppealWasWithdrawn')); setTick((n) => n + 1); }).catch((e) => setErr(accessError(e))); };

  return (
    <Box>
      <PageHeader icon={<GavelRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">{tr('gradeAppeals')}</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('youCanAppealAPublishedResult', { v0: data?.windowDays ?? 7 })}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {data?.marksHidden && <Alert inline severity="warning" sx={{ mb: 2 }}>{data.marksHidden}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      {!data && !err ? <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box> : data && (
        <Stack spacing={2}>
          <Panel title={tr('myPublishedResults')}>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>{tr('course')}</TableCell><TableCell>{tr('semester2')}</TableCell><TableCell>{tr('grade')}</TableCell><TableCell>{tr('rating')}</TableCell><TableCell>{tr('appealDeadline')}</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>
                  {data.results.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.courseName}</TableCell><TableCell>{tTerm(r.semester)}</TableCell><TableCell sx={{ fontWeight: 700 }}>{r.score}</TableCell><TableCell>{tTerm(r.gradeLabel)}</TableCell>
                      <TableCell>{fmtDate(r.deadline)}</TableCell>
                      <TableCell align={end}>{r.canAppeal ? <Button size="small" variant="outlined" onClick={() => setTarget(r)}>{tr('appeal')}</Button> : <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{r.openAppealId ? tr('underReview') : '—'}</Typography>}</TableCell>
                    </TableRow>
                  ))}
                  {!data.results.length && <TableRow><TableCell colSpan={6} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>{tr('thereAreNoPublishedResultsYet')}</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Box>
          </Panel>
          <Panel title={tr('myAppeals')}>
            <Stack spacing={1.25} sx={{ p: 2 }}>
              {data.appeals.map((a) => (
                <Box key={a.id} sx={{ border: `1px solid ${universityColors.border}`, borderRadius: '12px', p: 1.5 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                    <Typography sx={{ fontWeight: 700 }}>{a.courseName}</Typography>
                    <Chip size="small" label={APPEAL_LABELS[a.status]} sx={{ fontWeight: 700, bgcolor: tone(a.status).soft, color: tone(a.status).main }} />
                    {a.status === 'SUBMITTED' && <Button size="small" color="error" onClick={() => withdraw(a.id)}>{tr('withdraw')}</Button>}
                  </Stack>
                  <Typography sx={{ fontSize: 13 }}>{tr('yourReason', { reason: a.reason })}</Typography>
                  {a.status === 'ACCEPTED' && <Typography sx={{ fontSize: 13, color: TONES.green.main }}>{tr('theGradeWasChangedFromTo', { oldScore: a.oldScore, newScore: a.newScore })}</Typography>}
                  {a.response && <Typography sx={{ fontSize: 13 }}>{tr('committeeReply', { response: a.response })}</Typography>}
                  <Typography sx={{ fontSize: 11, color: universityColors.textSecondary }}>{tr('submittedOn', { createdAt: fmtDate(a.createdAt) })}</Typography>
                </Box>
              ))}
              {!data.appeals.length && <Typography sx={{ color: universityColors.textSecondary }}>{tr('youHaveNotSubmittedAnyAppeal')}</Typography>}
            </Stack>
          </Panel>
        </Stack>
      )}
      <Dialog open={Boolean(target)} onClose={() => setTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('appealOn', { courseName: target?.courseName })}</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ my: 1 }}>{tr('yourCurrentGradeIsYouCannot', { score: target?.score, gradeLabel: tTerm(target?.gradeLabel) })}</Alert>
          <TextField fullWidth multiline minRows={4} label={tr('appealReason')} value={reason} onChange={(e) => setReason(e.target.value)} helperText={tr('n1000AtLeast10Characters', { count: reason.trim().length })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setTarget(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={busy || reason.trim().length < 10} onClick={submit}>{tr('submitTheAppeal')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
