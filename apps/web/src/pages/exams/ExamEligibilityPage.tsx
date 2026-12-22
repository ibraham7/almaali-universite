import { useEffect, useState } from 'react';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { examsApi, type EligibilityRow, type EligibilitySection, type SemesterOption } from '../../api/exams';

type Dlg = { kind: 'override' | 'hold'; row: EligibilityRow } | null;

export default function ExamEligibilityPage() {
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [semesterId, setSemesterId] = useState('');
  const [sections, setSections] = useState<Array<{ sectionId: string; courseName: string; sectionNumber: string }>>([]);
  const [sectionId, setSectionId] = useState('');
  const [data, setData] = useState<EligibilitySection | null>(null);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [dlg, setDlg] = useState<Dlg>(null);
  const [mode, setMode] = useState<'ALLOW' | 'DENY' | ''>('ALLOW');
  const [reason, setReason] = useState('');

  useEffect(() => {
    examsApi.semesters('eligibility').then((s) => { setSemesters(s); setSemesterId((c) => c || s[0]?.id || ''); }).catch((e) => setErr(accessError(e)));
  }, []);
  useEffect(() => {
    if (!semesterId) return;
    let alive = true;
    examsApi.eligibilitySections(semesterId).then((rows) => { if (alive) { setSections(rows); setSectionId(''); setData(null); } }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [semesterId]);
  useEffect(() => {
    if (!sectionId) return;
    let alive = true;
    examsApi.eligibility(sectionId).then((d) => { if (alive) { setData(d); setErr(''); } }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [sectionId, tick]);

  const run = (p: Promise<unknown>, ok: string) => { setErr(''); p.then(() => { setMsg(ok); setTick((n) => n + 1); }).catch((e) => setErr(accessError(e))); };
  const openDlg = (kind: 'override' | 'hold', row: EligibilityRow) => { setDlg({ kind, row }); setReason(''); setMode(row.override ?? 'ALLOW'); };
  const confirm = () => {
    if (!dlg) return;
    const { kind, row } = dlg; setDlg(null);
    if (kind === 'hold') run(examsApi.setHold(row.itemId, true, reason.trim()), 'وُضع المنع المالي.');
    else run(examsApi.setOverride(row.itemId, mode || null, reason.trim()), 'سُجّل القرار.');
  };

  return (
    <Box>
      <PageHeader icon={<HowToRegRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">أهلية الطلاب للامتحان</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>نسب الغياب، المنع المالي، والاستثناءات. الطالب غير المؤهل لا يُرفع كشفه بعلامات عادية.</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      <Panel title="الشعبة">
        <Box sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
            <TextField select size="small" label="الفصل الدراسي" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: { sm: 340 } }}>
              {semesters.map((s) => <MenuItem key={s.id} value={s.id}>{s.label}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="الشعبة" value={sectionId} onChange={(e) => { setData(null); setSectionId(e.target.value); }} sx={{ minWidth: { sm: 300 } }}>
              {sections.map((r) => <MenuItem key={r.sectionId} value={r.sectionId}>{r.courseName} — شعبة {r.sectionNumber}</MenuItem>)}
            </TextField>
          </Stack>
          {data?.threshold == null && data && <Alert severity="warning" sx={{ mb: 2 }}>لم تُحدَّد «نسبة الغياب التي توجب الحرمان» في الإعدادات الأكاديمية، فلن يُحسب الحرمان بالغياب تلقائياً (المنع المالي والاستثناءات تعمل).</Alert>}
          {data?.threshold != null && <Alert severity="info" sx={{ mb: 2 }}>حدّ الحرمان بالغياب: {data.threshold}% (من الإعدادات الأكاديمية). يُحرم من يتجاوزه فقط.</Alert>}
          {data && data.caps.canUpdate && data.rows.some((r) => r.recorded) && <Box sx={{ mb: 2, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}><Button size="small" variant="outlined" onClick={() => { if (window.confirm('اعتماد نسب الغياب من سجل حضور المحاضرات لكل طلاب الشعبة؟ تحلّ محل النسب المدخلة يدوياً لمن له حضور مسجَّل.')) run(examsApi.adoptAbsence(sectionId), 'اعتُمدت نسب الغياب من سجل الحضور.'); }}>اعتماد نسب الغياب من سجل الحضور</Button><Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>راجعها بعد انتهاء المحاضرات. يمكنك تعديل نسبة أي طالب بعدها.</Typography></Box>}
          {sectionId && !data && !err ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : data && (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>الرقم</TableCell><TableCell>الطالب</TableCell><TableCell>الغياب %</TableCell><TableCell>المنع المالي</TableCell><TableCell>الأهلية</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>
                  {data.rows.map((r) => (
                    <TableRow key={r.itemId} hover>
                      <TableCell>{r.universityId}</TableCell><TableCell>{r.name}</TableCell>
                      <TableCell>
                        {data.caps.canUpdate
                          ? <TextField size="small" type="number" sx={{ width: 90 }} defaultValue={r.absencePercent ?? ''} key={`${r.itemId}-${r.absencePercent}`} slotProps={{ htmlInput: { min: 0, max: 100, step: 0.5 } }}
                              onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== r.absencePercent) run(examsApi.setAbsence(r.itemId, v), 'حُفظت نسبة الغياب.'); }} />
                          : (r.absencePercent ?? '—')}
                        {r.recorded && <Typography sx={{ fontSize: 11, color: universityColors.textSecondary }}>السجل: {r.recorded.percent}% ({r.recorded.absent} من {r.recorded.held})</Typography>}
                      </TableCell>
                      <TableCell>
                        {r.financialHold ? <Chip size="small" label="ممنوع" sx={{ bgcolor: TONES.red.soft, color: TONES.red.main, fontWeight: 700 }} /> : '—'}
                        {data.caps.canHold && (r.financialHold
                          ? <Button size="small" onClick={() => run(examsApi.setHold(r.itemId, false), 'رُفع المنع المالي.')}>رفع</Button>
                          : <Button size="small" onClick={() => openDlg('hold', r)}>منع</Button>)}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={r.allowed ? 'مؤهل' : 'غير مؤهل'} sx={{ fontWeight: 700, bgcolor: r.allowed ? TONES.green.soft : TONES.red.soft, color: r.allowed ? TONES.green.main : TONES.red.main }} />
                        {r.reasons.map((x) => <Typography key={x} sx={{ fontSize: 11, color: universityColors.textSecondary }}>{x}</Typography>)}
                        {r.override && <Typography sx={{ fontSize: 11, color: universityColors.textSecondary }}>{r.override === 'ALLOW' ? 'مُستثنى' : 'ممنوع'}: {r.overrideReason}</Typography>}
                      </TableCell>
                      <TableCell align="left">{data.caps.canOverride && <Button size="small" onClick={() => openDlg('override', r)}>قرار إداري</Button>}</TableCell>
                    </TableRow>
                  ))}
                  {!data.rows.length && <TableRow><TableCell colSpan={6} sx={{ textAlign: 'center', py: 3, color: universityColors.textSecondary }}>لا يوجد طلاب مسجّلون.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Box>
          )}
        </Box>
      </Panel>
      <Dialog open={Boolean(dlg)} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg?.kind === 'hold' ? 'منع مالي' : 'قرار إداري'} — {dlg?.row.name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {dlg?.kind === 'override' && (
              <TextField select size="small" label="القرار" value={mode} onChange={(e) => setMode(e.target.value as 'ALLOW' | 'DENY' | '')}>
                <MenuItem value="ALLOW">السماح بدخول الامتحان رغم الحرمان بالغياب</MenuItem>
                <MenuItem value="DENY">منع من الامتحان</MenuItem>
                <MenuItem value="">إلغاء القرار السابق</MenuItem>
              </TextField>
            )}
            <TextField multiline minRows={2} label="السبب" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" disabled={dlg?.kind === 'override' && mode === '' ? false : reason.trim().length < 3} onClick={confirm}>تأكيد</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
