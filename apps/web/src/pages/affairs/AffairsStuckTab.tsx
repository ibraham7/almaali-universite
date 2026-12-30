import { tc } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getStuckRequests, setDelayReason, type StuckItem } from '../../api/affairs';
import AffairsRequestDialog from './AffairsRequestDialog';
import { StatusChip } from './AffairsBits';
import { errorText, formatDate } from './affairsUi';

// المعاملات المتعثرة (للمدير ومدير الوحدة): متأخرة، أو عالقة عند جهة أو بانتظار استكمال، أو بلا مالك. مع سبب التأخير ومكان تسجيله.
export default function AffairsStuckTab({ role }: { role: string }) {
  const [data, setData] = useState<{ total: number; withoutReason: number; items: StuckItem[] } | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<StuckItem | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getStuckRequests().then((result) => { setData(result); setError(''); }).catch((cause) => setError(errorText(cause, tr('theStalledTransactionsCouldNotBe')))), []);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!editing) return;
    setBusy(true);
    try { await setDelayReason(editing.id, reason.trim()); setEditing(null); await load(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2}>
      <Alert severity="info">{tr('openTransactionsThatArePastTheir')}</Alert>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {data && (
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap' }}>
          <Chip color={data.total ? 'warning' : 'success'} label={tr('stalled', { total: data.total })} />
          <Chip color={data.withoutReason ? 'error' : 'default'} variant={data.withoutReason ? 'filled' : 'outlined'} label={tr('noReasonRecorded', { withoutReason: data.withoutReason })} />
        </Stack>
      )}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('stalledTransactions')}>
          <TableHead><TableRow><TableCell>{tr('request')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('owner')}</TableCell><TableCell>{tr('whyItIsStalled')}</TableCell><TableCell>{tr('recordedDelayReason')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {(data?.items ?? []).map((item) => (
              <TableRow key={item.id} hover>
                <TableCell sx={{ fontWeight: 700 }}>{item.number}<br /><small>{item.serviceName}</small></TableCell>
                <TableCell>{item.studentName}<br /><small>{item.studentUniversityId}</small></TableCell>
                <TableCell><StatusChip status={item.status} /></TableCell>
                <TableCell>{item.owner ?? <Typography component="span" color="error" variant="body2">{tr('noOwner')}</Typography>}</TableCell>
                <TableCell>{item.reasons.map((r) => <Box key={r.kind} component="div" sx={{ fontSize: 13 }}>{r.label}</Box>)}</TableCell>
                <TableCell sx={{ maxWidth: 260 }}>{item.delayReason ? <><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{item.delayReason}</Typography><Typography variant="caption" color="text.secondary">{formatDate(item.delayReasonAt, true)}</Typography></> : <Typography variant="body2" color="warning.main">{tr('notRecorded')}</Typography>}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Button size="small" onClick={() => { setEditing(item); setReason(item.delayReason ?? ''); }}>{item.delayReason ? tr('editTheReason') : tr('recordTheReason')}</Button>
                  <Button size="small" onClick={() => setOpenId(item.id)}>{tr('open5')}</Button>
                </TableCell>
              </TableRow>
            ))}
            {data && data.items.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoStalledTransactionsAt')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog open={Boolean(editing)} onClose={busy ? undefined : () => setEditing(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('delayReason2', { number: editing?.number })}</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth multiline minRows={3} sx={{ mt: 1 }} label={tr('delayReasonInternalNotShownTo')} value={reason} onChange={(event) => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} /></DialogContent>
        <DialogActions><Button onClick={() => setEditing(null)} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !reason.trim()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      {openId && <AffairsRequestDialog requestId={openId} role={role} onClose={() => { setOpenId(null); void load(); }} onChanged={() => void load()} />}
    </Stack>
  );
}
