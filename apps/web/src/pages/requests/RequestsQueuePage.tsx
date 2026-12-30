import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { requestsApi, STATUS_TEXT, type ReqRow } from '../../api/requests';
import { printRequestForm } from './printForm';
import { StepChips } from './StudentRequestsPage';
import { courseLabel } from '../../api/courseCode';

const TYPE_OPTS = [['', tr('allTypes')], ['SUPPLEMENTARY_EXAM', tr('supplementarySession')], ['PRACTICAL_RETAKE', tr('repeatPracticalPart')], ['GRADUATION_CEREMONY', tr('graduationCeremony')], ['COURSE_DROP', tr('dropCourses')], ['CLEARANCE', tr('clearance')]];

export default function RequestsQueuePage() {
  const [rows, setRows] = useState<ReqRow[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  const [status, setStatus] = useState('SUBMITTED'); const [type, setType] = useState(''); const [search, setSearch] = useState('');
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [reject, setReject] = useState<{ r: ReqRow; dept: string } | null>(null); const [reason, setReason] = useState('');
  const load = useCallback(() => { requestsApi.list({ status: status || undefined, type: type || undefined, search: search || undefined }).then((d) => { setRows(d.rows); setMine(d.myDepts); }).catch((e) => setErr(accessError(e))); }, [status, type, search]);
  useEffect(() => { load(); }, [load]);
  const decide = async (r: ReqRow, dept: string, approve: boolean, note?: string) => { setErr(''); try { const res = await requestsApi.decide(r.id, { dept, approve, note }); setOk(res.applied ?? (approve ? tr('theApprovalWasRecorded') : tr('theRejectionWasRecorded'))); setReject(null); setReason(''); load(); } catch (e) { setErr(accessError(e)); } };
  const print = async (id: string) => { try { printRequestForm(await requestsApi.form(id)); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box>
      <PageHeader icon={<AssignmentTurnedInRoundedIcon />} tone="gold">
        <Box><Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{tr('studentRequests')}</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>{tr('eachPartySignsOnlyItsOwn')}</Typography></Box>
      </PageHeader>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', my: 2 }}>
        <TextField size="small" select label={tr('status')} value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 150 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(STATUS_TEXT).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
        <TextField size="small" select label={tr('type')} value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 170 }}>{TYPE_OPTS.map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
        <TextField size="small" label={tr('searchNameUniversityIdRequestNumber')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </Box>
      <Stack spacing={1.2}>
        {rows.map((r) => (
          <Card key={r.id} sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
              <Typography sx={{ fontWeight: 800 }}>{r.typeLabel} — {r.studentName} <Typography component="span" variant="caption" color="text.secondary">({r.universityId} — {r.number})</Typography></Typography>
              <Chip size="small" label={STATUS_TEXT[r.status]} color={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'error' : 'warning'} />
            </Box>
            {r.data.courses?.length ? <Typography variant="body2" sx={{ my: 0.5 }}>{r.data.kindLabel ? `${r.data.kindLabel} — ` : ''}{joinList(r.data.courses.map((c) => courseLabel(c.code, c.name, ' ')))}</Typography> : null}
            {r.note && <Typography variant="body2" color="text.secondary">{tr('studentsNote', { note: r.note })}</Typography>}
            <Box sx={{ my: 0.7 }}><StepChips r={r} /></Box>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {r.status === 'SUBMITTED' && r.steps.filter((s) => s.status === 'PENDING' && mine.includes(s.dept)).map((s) => (
                <Box key={s.dept} sx={{ display: 'flex', gap: 0.5 }}>
                  <Button size="small" variant="contained" onClick={() => void decide(r, s.dept, true)}>{tr('approve', { label: s.label })}</Button>
                  <Button size="small" color="error" onClick={() => setReject({ r, dept: s.dept })}>{tr('reject')}</Button>
                </Box>
              ))}
              <Button size="small" onClick={() => void print(r.id)}>{tr('printTheForm')}</Button>
            </Box>
          </Card>
        ))}
        {!rows.length && <Typography color="text.secondary">{tr('noMatchingRequests')}</Typography>}
      </Stack>
      <Dialog open={!!reject} onClose={() => setReject(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('rejectionReason')}</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth multiline minRows={2} sx={{ mt: 1 }} value={reason} onChange={(e) => setReason(e.target.value)} /></DialogContent>
        <DialogActions><Button onClick={() => setReject(null)}>{tc('cancel')}</Button><Button color="error" variant="contained" disabled={!reason.trim()} onClick={() => reject && void decide(reject.r, reject.dept, false, reason)}>{tr('rejectTheRequest')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
