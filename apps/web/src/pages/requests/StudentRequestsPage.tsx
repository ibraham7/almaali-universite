import { tr } from './i18n';
import { ARROW, joinList, tc, tTerm } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { requestsApi, STATUS_TEXT, type CourseOptions, type ReqRow, type ReqType } from '../../api/requests';
import { printRequestForm } from './printForm';
import { courseLabel } from '../../api/courseCode';

const COLOR = { SUBMITTED: 'warning', APPROVED: 'success', REJECTED: 'error', CANCELLED: 'default' } as const;
const SRC: Record<string, keyof CourseOptions> = { SUPPLEMENTARY_EXAM: 'failed', PRACTICAL_RETAKE: 'taken', COURSE_DROP: 'active' };

export function StepChips({ r }: { r: ReqRow }) {
  return <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.steps.map((s) => <Chip key={s.dept} size="small" variant={s.status === 'PENDING' ? 'outlined' : 'filled'} color={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'error' : 'default'} label={`${s.label}: ${s.status === 'PENDING' ? tr('waiting') : s.status === 'APPROVED' ? tr('approved') : tr('reject')}`} />)}</Box>;
}

export default function StudentRequestsPage() {
  const [types, setTypes] = useState<ReqType[]>([]);
  const [opts, setOpts] = useState<CourseOptions | null>(null);
  const [rows, setRows] = useState<ReqRow[]>([]);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [sel, setSel] = useState<ReqType | null>(null);
  const [courseIds, setCourseIds] = useState<string[]>([]); const [kind, setKind] = useState(''); const [note, setNote] = useState('');
  const reload = useCallback(() => { requestsApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => {
    requestsApi.types().then(setTypes).catch((e) => setErr(accessError(e)));
    requestsApi.options().then(setOpts).catch(() => undefined);
    requestsApi.mine().then(setRows).catch((e) => setErr(accessError(e)));
  }, []);
  const open = (t: ReqType) => { setSel(t); setCourseIds([]); setKind(t.kinds?.[0]?.value ?? ''); setNote(''); };
  const submit = async () => { if (!sel) return; setErr(''); try { await requestsApi.create({ type: sel.type, courseIds, kind: kind || undefined, note }); setSel(null); setOk(tr('yourRequestWasSubmittedFollowIts')); reload(); } catch (e) { setErr(accessError(e)); } };
  const list = sel && SRC[sel.type] && opts ? opts[SRC[sel.type]] : [];
  const print = async (id: string) => { try { printRequestForm(await requestsApi.form(id)); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box>
      <PageHeader icon={<AssignmentRoundedIcon />} tone="gold">
        <Box><Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{tr('myRequests')}</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>{tr('submitYourRequestsFollowTheApprovals')}</Typography></Box>
      </PageHeader>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 1.5, my: 2 }}>
        {types.map((t) => (
          <Card key={t.type} sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 800, mb: 0.5 }}>{t.label}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{tr('approvals', { v0: t.steps.map((s) => s.label).join(` ${ARROW} `) })}</Typography>
            <Button size="small" variant="outlined" onClick={() => open(t)}>{tr('submitTheRequest')}</Button>
          </Card>
        ))}
      </Box>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('myEarlierRequests')}</Typography>
      <Stack spacing={1.2}>
        {rows.map((r) => (
          <Card key={r.id} sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 800 }}>{r.typeLabel} <Typography component="span" variant="caption" color="text.secondary">({r.number} — {new Date(r.createdAt).toLocaleDateString('en-GB')})</Typography></Typography>
              <Chip size="small" color={COLOR[r.status]} label={STATUS_TEXT[r.status]} />
            </Box>
            {r.data.courses?.length ? <Typography variant="body2" sx={{ my: 0.5 }}>{r.data.kindLabel ? `${r.data.kindLabel} — ` : ''}{joinList(r.data.courses.map((c) => c.name))}</Typography> : null}
            <StepChips r={r} />
            {r.steps.filter((s) => s.note).map((s) => <Typography key={s.dept} variant="caption" color="error" sx={{ display: 'block' }}>{s.label}: {s.note}</Typography>)}
            {r.appliedNote && <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>{r.appliedNote}</Typography>}
            <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
              <Button size="small" onClick={() => void print(r.id)}>{tr('printTheForm')}</Button>
              {r.status === 'SUBMITTED' && r.steps.every((s) => s.status === 'PENDING') && <Button size="small" color="error" onClick={() => void requestsApi.cancel(r.id).then(reload).catch((e) => setErr(accessError(e)))}>{tr('cancelTheRequest')}</Button>}
            </Box>
          </Card>
        ))}
        {!rows.length && <Typography color="text.secondary">{tr('thereAreNoRequestsYet')}</Typography>}
      </Stack>
      <Dialog open={!!sel} onClose={() => setSel(null)} fullWidth maxWidth="sm">
        <DialogTitle>{sel?.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">{sel?.help}</Typography>
            {sel?.kinds && <TextField select label={tr('sessionType')} value={kind} onChange={(e) => setKind(e.target.value)}>{sel.kinds.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}</TextField>}
            {sel?.needsCourses && (list.length ? <Box>{list.map((c) => <FormControlLabel key={c.id} sx={{ display: 'flex' }} control={<Checkbox checked={courseIds.includes(c.id)} onChange={(e) => setCourseIds(e.target.checked ? [...courseIds, c.id] : courseIds.filter((x) => x !== c.id))} />} label={`${courseLabel(c.code, c.name)} (${tTerm(c.semester)}${c.score != null ? ` — ${c.score}` : ''})`} />)}</Box> : <Alert severity="info">{tr('thereAreNoCoursesInYour')}</Alert>)}
            <TextField label={tr('notesOptional')} value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setSel(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!!sel?.needsCourses && !courseIds.length} onClick={() => void submit()}>{tr('submit')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
