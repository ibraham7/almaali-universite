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
  const [data, setData] = useState<{ windowDays: number; results: MyResult[]; appeals: MyAppeal[] } | null>(null);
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
      .then(() => { setMsg('تم تقديم التظلّم، ستصلك نتيجته هنا.'); setTarget(null); setReason(''); setTick((n) => n + 1); })
      .catch((e) => setErr(accessError(e)))
      .finally(() => setBusy(false));
  };
  const withdraw = (id: string) => { setErr(''); examsApi.withdrawAppeal(id).then(() => { setMsg('سُحب التظلّم.'); setTick((n) => n + 1); }).catch((e) => setErr(accessError(e))); };

  return (
    <Box>
      <PageHeader icon={<GavelRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">تظلّمات النتائج</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>يمكنك التظلّم على نتيجة منشورة خلال {data?.windowDays ?? 7} أيام من نشرها، ولمرة واحدة لكل مقرر.</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      {!data && !err ? <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box> : data && (
        <Stack spacing={2}>
          <Panel title="نتائجي المنشورة">
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>المقرر</TableCell><TableCell>الفصل</TableCell><TableCell>العلامة</TableCell><TableCell>التقدير</TableCell><TableCell>آخر موعد للتظلّم</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>
                  {data.results.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.courseName}</TableCell><TableCell>{r.semester}</TableCell><TableCell sx={{ fontWeight: 700 }}>{r.score}</TableCell><TableCell>{r.gradeLabel}</TableCell>
                      <TableCell>{fmtDate(r.deadline)}</TableCell>
                      <TableCell align="left">{r.canAppeal ? <Button size="small" variant="outlined" onClick={() => setTarget(r)}>تظلّم</Button> : <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{r.openAppealId ? 'قيد المراجعة' : '—'}</Typography>}</TableCell>
                    </TableRow>
                  ))}
                  {!data.results.length && <TableRow><TableCell colSpan={6} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>لا توجد نتائج منشورة بعد.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Box>
          </Panel>
          <Panel title="تظلّماتي">
            <Stack spacing={1.25} sx={{ p: 2 }}>
              {data.appeals.map((a) => (
                <Box key={a.id} sx={{ border: `1px solid ${universityColors.border}`, borderRadius: '12px', p: 1.5 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                    <Typography sx={{ fontWeight: 700 }}>{a.courseName}</Typography>
                    <Chip size="small" label={APPEAL_LABELS[a.status]} sx={{ fontWeight: 700, bgcolor: tone(a.status).soft, color: tone(a.status).main }} />
                    {a.status === 'SUBMITTED' && <Button size="small" color="error" onClick={() => withdraw(a.id)}>سحب</Button>}
                  </Stack>
                  <Typography sx={{ fontSize: 13 }}>سببك: {a.reason}</Typography>
                  {a.status === 'ACCEPTED' && <Typography sx={{ fontSize: 13, color: TONES.green.main }}>العلامة عُدّلت من {a.oldScore} إلى {a.newScore}.</Typography>}
                  {a.response && <Typography sx={{ fontSize: 13 }}>ردّ اللجنة: {a.response}</Typography>}
                  <Typography sx={{ fontSize: 11, color: universityColors.textSecondary }}>قُدّم في {fmtDate(a.createdAt)}</Typography>
                </Box>
              ))}
              {!data.appeals.length && <Typography sx={{ color: universityColors.textSecondary }}>لم تقدّم أي تظلّم.</Typography>}
            </Stack>
          </Panel>
        </Stack>
      )}
      <Dialog open={Boolean(target)} onClose={() => setTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>تظلّم على «{target?.courseName}»</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ my: 1 }}>علامتك الحالية {target?.score} ({target?.gradeLabel}). لا يمكن تقديم أكثر من تظلّم واحد على المقرر، وقد تُعدَّل العلامة بالزيادة أو النقصان بعد إعادة المراجعة.</Alert>
          <TextField fullWidth multiline minRows={4} label="سبب التظلّم" value={reason} onChange={(e) => setReason(e.target.value)} helperText={`${reason.trim().length}/1000 (10 أحرف على الأقل)`} />
        </DialogContent>
        <DialogActions><Button onClick={() => setTarget(null)}>إلغاء</Button><Button variant="contained" disabled={busy || reason.trim().length < 10} onClick={submit}>تقديم التظلّم</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
