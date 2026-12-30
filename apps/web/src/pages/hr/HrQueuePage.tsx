import { tc } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { hrApi, type HrRow } from '../../api/hrRequests';
import { STATUS_TEXT } from '../../api/requests';
import { printHrForm } from './hrPrint';
import { HrSteps } from './MyHrRequestsPage';
import { summary } from './hrUtil';

const TYPE_OPTS = [['', tr('allTypes')], ['PAPER_MISSION', tr('workAssignment')], ['LEAVE', tr('leave')], ['OVERTIME', tr('overtime')], ['SECONDARY_WORK', tr('secondaryWork')], ['PURCHASE_ASSET', tr('purchaseRequest')], ['EXPENSE_REQUEST', tr('expensePaymentRequest')], ['MONTHLY_ADVANCE', tr('monthlyAdvance')], ['LOAN', tr('loan')], ['CUSTODY_SETTLEMENT', tr('custodyBreakdown')]];

export default function HrQueuePage() {
  const [rows, setRows] = useState<HrRow[]>([]); const [mine, setMine] = useState<string[]>([]);
  const [status, setStatus] = useState('SUBMITTED'); const [type, setType] = useState(''); const [search, setSearch] = useState('');
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [reject, setReject] = useState<{ r: HrRow; dept: string } | null>(null); const [reason, setReason] = useState('');
  const load = useCallback(() => { hrApi.list({ status: status || undefined, type: type || undefined, search: search || undefined }).then((d) => { setRows(d.rows); setMine(d.myDepts); }).catch((e) => setErr(accessError(e))); }, [status, type, search]);
  useEffect(() => { load(); }, [load]);
  const decide = async (r: HrRow, dept: string, approve: boolean, note?: string) => { setErr(''); try { const res = await hrApi.decide(r.id, { dept, approve, note }); setOk(res.applied ?? (approve ? tr('theApprovalWasRecorded') : tr('theRejectionWasRecorded'))); setReject(null); setReason(''); load(); } catch (e) { setErr(accessError(e)); } };
  const print = async (id: string) => { try { printHrForm(await hrApi.form(id)); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="gold">
        <Box><Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{tr('employeeRequests')}</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>{tr('approvalsGoInOrderAndThe')}</Typography></Box>
      </PageHeader>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', my: 2 }}>
        <TextField size="small" select label={tr('status')} value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 150 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(STATUS_TEXT).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
        <TextField size="small" select label={tr('type')} value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 150 }}>{TYPE_OPTS.map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
        <TextField size="small" label={tr('searchEmployeeRequestNumber')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </Box>
      <Stack spacing={1.2}>
        {rows.map((r) => {
          const next = r.steps.find((s) => s.status === 'PENDING');
          return (
            <Card key={r.id} sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Typography sx={{ fontWeight: 800 }}>{r.typeLabel} — {r.employee} <Typography component="span" variant="caption" color="text.secondary">({r.number})</Typography></Typography>
                <Chip size="small" label={STATUS_TEXT[r.status]} color={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'error' : 'warning'} />
              </Box>
              <Typography variant="body2" sx={{ my: 0.5 }}>{summary(r)}</Typography>
              {r.data.reason ? <Typography variant="body2" color="text.secondary">{tr('reason', { reason: String(r.data.reason) })}</Typography> : null}
              <Box sx={{ my: 0.7 }}><HrSteps r={r} /></Box>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {r.status === 'SUBMITTED' && next && mine.includes(next.dept) && (
                  <Box sx={{ display: 'flex', gap: 0.5 }}>
                    <Button size="small" variant="contained" onClick={() => void decide(r, next.dept, true)}>{tr('approve', { label: next.label })}</Button>
                    <Button size="small" color="error" onClick={() => setReject({ r, dept: next.dept })}>{tr('reject')}</Button>
                  </Box>
                )}
                <Button size="small" onClick={() => void print(r.id)}>{tr('printTheForm')}</Button>
              </Box>
            </Card>
          );
        })}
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
