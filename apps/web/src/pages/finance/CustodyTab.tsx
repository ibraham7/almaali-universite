import { tr } from './i18n';
import { joinList, start, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { custodyApi, type CustodyOptions, type CustodyRow } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
const STATUS = { OPEN: tr('open3'), SETTLED: tr('settled'), CANCELLED: tr('cancelled3') } as const;
const EMPTY = { kind: 'CASH', partyId: '', purpose: '', amount: '', dueDate: '', cashboxId: '', method: 'CASH' };

function DueChip({ c }: { c: CustodyRow }) {
  if (c.due.state === 'OVERDUE') return <Chip size="small" color="error" label={tr('daysOverdue', { v0: -c.due.daysLeft })} />;
  if (c.due.state === 'SOON') return <Chip size="small" color="warning" label={c.due.daysLeft === 0 ? tr('today') : tr('withinDays', { daysLeft: c.due.daysLeft })} />;
  return null;
}

export default function CustodyTab() {
  const [opts, setOpts] = useState<CustodyOptions | null>(null);
  const [f, setF] = useState({ status: 'OPEN', search: '', overdue: false });
  const [data, setData] = useState<Awaited<ReturnType<typeof custodyApi.list>> | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [det, setDet] = useState<CustodyRow | null>(null); const [st, setSt] = useState({ spent: '', returned: '', note: '' });
  const load = useCallback(() => { custodyApi.list({ status: f.status || undefined, search: f.search || undefined, overdue: f.overdue ? '1' : undefined }).then(setData).catch((e) => setErr(accessError(e))); }, [f.status, f.search, f.overdue]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { custodyApi.options().then(setOpts).catch((e) => setErr(accessError(e))); }, []);
  const set = (k: keyof typeof EMPTY, v: string) => setForm((p) => (p ? { ...p, [k]: v } : p));
  const issue = async () => { if (!form) return; setErr(''); try { const c = await custodyApi.issue({ ...form, amount: Number(form.amount) }); setForm(null); setOk(tr('custodyWasPaidOutVoucher', { number: c.number, issueVoucherNumber: c.issueVoucherNumber })); load(); } catch (e) { setErr(accessError(e)); } };
  const settle = async () => { if (!det) return; setErr(''); try { const r = await custodyApi.settle(det.id, { spent: Number(st.spent || 0), returned: Number(st.returned || 0), note: st.note }); setOk(tr('theCustodyWasSettled', { v0: joinList(r.notes) || tr('noDifferences') })); setDet(null); load(); } catch (e) { setErr(accessError(e)); } };
  const cancel = async () => { if (!det) return; const n = window.prompt(tr('cancellationReason'))?.trim(); if (!n) return; try { await custodyApi.cancel(det.id, n); setOk(tr('theCustodyAndItsPaymentVoucher')); setDet(null); load(); } catch (e) { setErr(accessError(e)); } };
  const openDet = (c: CustodyRow) => { setSt({ spent: '', returned: '', note: '' }); setDet(c); };
  const print = () => data && printTable(tr('cashCustodyList'), [tr('number'), tr('type'), tr('recipient'), tr('purpose'), tr('amount'), tr('settlementDate'), tr('status'), tr('spent'), tr('returned'), tr('shortage')], data.rows.map((r) => [r.number, r.kindLabel, r.partyName, r.purpose, r.amount, r.dueDate.slice(0, 10), STATUS[r.status], r.spent, r.returned, r.shortage]), [tr('totalOpen'), '', '', '', data.totals.openAmount, '', '', '', '', ''], [tr('accountant'), tr('financeManager')]);
  const leftover = det ? Math.round((det.amount - Number(st.spent || 0) - Number(st.returned || 0)) * 100) / 100 : 0;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      {data && data.totals.overdueCount > 0 && <Alert severity="error">{tr('i0CustodyIsPastIts', { count: data.totals.overdueCount, overdueAmount: fmt(data.totals.overdueAmount) })}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" select label={tr('status')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} sx={{ minWidth: 130 }}><MenuItem value="">{tc('all')}</MenuItem>{(Object.keys(STATUS) as Array<keyof typeof STATUS>).map((k) => <MenuItem key={k} value={k}>{STATUS[k]}</MenuItem>)}</TextField>
        <TextField size="small" label={tr('search')} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} />
        <FormControlLabel control={<Switch checked={f.overdue} onChange={(e) => setF({ ...f, overdue: e.target.checked })} />} label={tr('overdueOnly')} />
        <Button variant="contained" onClick={() => setForm({ ...EMPTY, cashboxId: opts?.cashboxes[0]?.id ?? '' })}>{tr('payOutACustody')}</Button><Button onClick={print}>{tr('print')}</Button>
        {data && <Typography sx={{ fontSize: 13 }}>{tr('openWorth', { openCount: data.totals.openCount, openAmount: fmt(data.totals.openAmount) })}</Typography>}
      </Card>
      <Card sx={{ p: 2, overflowX: 'auto' }}>
        <Box component="table" sx={TH}><thead><tr><th>{tr('number')}</th><th>{tr('type')}</th><th>{tr('recipient')}</th><th>{tr('purpose')}</th><th>{tr('amount')}</th><th>{tr('settlementDate')}</th><th>{tr('status')}</th><th /></tr></thead>
          <tbody>{data?.rows.map((c) => <tr key={c.id}><td>{c.number}</td><td>{c.kindLabel}</td><td>{c.partyName}</td><td>{c.purpose}</td><td>{fmt(c.amount)}</td><td>{c.dueDate.slice(0, 10)} <DueChip c={c} /></td><td>{STATUS[c.status]}</td><td><Button size="small" onClick={() => openDet(c)}>{tr('open2')}</Button></td></tr>)}{data && !data.rows.length && <tr><td colSpan={8}>{tr('thereAreNoCustodies')}</td></tr>}</tbody></Box>
      </Card>

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('payOutACustody')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField select size="small" label={tr('type')} value={form?.kind ?? ''} onChange={(e) => set('kind', e.target.value)}>{opts?.kinds.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}</TextField>
          <TextField select size="small" label={tr('recipientEmployeeInstructor')} value={form?.partyId ?? ''} onChange={(e) => set('partyId', e.target.value)}>{opts?.parties.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('purpose')} value={form?.purpose ?? ''} onChange={(e) => set('purpose', e.target.value)} />
          <TextField size="small" type="number" label={tr('amount')} value={form?.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
          <TextField size="small" type="date" label={tr('settlementDate')} value={form?.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select size="small" label={tr('cashbox')} value={form?.cashboxId ?? ''} onChange={(e) => set('cashboxId', e.target.value)}>{opts?.cashboxes.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void issue()}>{tr('payOut')}</Button></DialogActions>
      </Dialog>

      <Dialog open={!!det} onClose={() => setDet(null)} fullWidth maxWidth="sm">
        {det && (
          <>
            <DialogTitle>{det.number} — {det.kindLabel} <Chip size="small" label={STATUS[det.status]} /> <DueChip c={det} /></DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
              <Typography>{tr('recipient2')} <b>{det.partyName}</b> {tr('amountPaymentVoucher', { amount: fmt(det.amount), v1: det.issueVoucherNumber ?? '—' })}</Typography>
              <Typography>{det.purpose}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('settlementDate2', { v0: det.dueDate.slice(0, 10) })}</Typography>
              {det.status === 'SETTLED' && <Typography>{tr('settlementSpentReturnedShortageDueTo', { spent: fmt(det.spent), returned: fmt(det.returned), shortage: fmt(det.shortage), overspend: fmt(det.overspend), settledByName: det.settledByName })}</Typography>}
              {det.status === 'CANCELLED' && <Typography color="text.secondary">{tr('cancelled4', { settleNote: det.settleNote })}</Typography>}
              <Typography sx={{ fontWeight: 800 }}>{tr('spendingInvoicesAndDocuments')}</Typography>
              <FilesPanel kind="custody" id={det.id} canEdit={det.status === 'OPEN'} />
              {det.status === 'OPEN' && (
                <Card variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }}>
                  <Typography sx={{ fontWeight: 800 }}>{tr('settleTheCustody')}</Typography>
                  <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth type="number" label={tr('spentWithInvoices')} value={st.spent} onChange={(e) => setSt({ ...st, spent: e.target.value })} /><TextField size="small" fullWidth type="number" label={tr('returnedToTheCashbox')} value={st.returned} onChange={(e) => setSt({ ...st, returned: e.target.value })} /></Box>
                  <Typography color={leftover > 0 ? 'error' : 'text.secondary'} sx={{ fontSize: 13 }}>{leftover > 0 ? tr('shortageRecordedOnTheEmployee', { leftover: fmt(leftover) }) : leftover < 0 && Number(st.returned || 0) === 0 ? tr('dueToTheEmployee', { v0: fmt(-leftover) }) : tr('noDifference')}</Typography>
                  <TextField size="small" label={tr('note')} value={st.note} onChange={(e) => setSt({ ...st, note: e.target.value })} />
                  <Button variant="contained" onClick={() => void settle()}>{tr('settlement')}</Button>
                </Card>
              )}
            </DialogContent>
            <DialogActions>{det.status === 'OPEN' && <Button color="warning" onClick={() => void cancel()}>{tr('cancelTheCustody')}</Button>}<Button onClick={() => setDet(null)}>{tc('close')}</Button></DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}
