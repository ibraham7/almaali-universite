import { tr } from './i18n';
import { start, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { procApi, type ContractAlerts, type ContractDetail, type ContractRow, type SupplierRow } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';
import { safeLabel } from '../../api/safeLabel';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const STATE: Record<string, [string, 'default' | 'success' | 'warning' | 'error' | 'info']> = { DRAFT: [tr('draft'), 'info'], ACTIVE: [tr('inEffect'), 'success'], EXPIRING: [tr('endingSoon'), 'warning'], EXPIRED: [tr('ended2'), 'error'], TERMINATED: [tr('terminated'), 'default'] };
const EVENT: Record<string, string> = { CREATED: tr('create'), APPROVED: tr('approve'), RENEWAL: tr('renewal'), AMENDMENT: tr('edit'), TERMINATION: tr('termination') };
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
type Act = { kind: 'RENEW' | 'AMEND' | 'TERMINATE' | 'OBLIGATION'; v: Record<string, string> };

function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const [d, setD] = useState<ContractDetail | null>(null); const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [act, setAct] = useState<Act | null>(null);
  const load = useCallback(() => { procApi.contract(id).then(setD).catch((e) => setErr(accessError(e))); }, [id]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, msg: string) => { setErr(''); try { await fn(); setOk(msg); setAct(null); load(); } catch (e) { setErr(accessError(e)); } };
  if (!d) return <Typography color="text.secondary">{err || tr('loading')}</Typography>;
  const st = STATE[d.state]; const live = d.status === 'ACTIVE';
  const setV = (k: string, v: string) => act && setAct({ ...act, v: { ...act.v, [k]: v } });
  const submit = () => {
    if (!act) return; const v = act.v;
    if (act.kind === 'RENEW') return run(() => procApi.contractAction(id, 'renew', { newEndDate: v.newEndDate, newValue: v.newValue ? Number(v.newValue) : undefined, note: v.note }), tr('renewed'));
    if (act.kind === 'AMEND') return run(() => procApi.contractAction(id, 'amend', { note: v.note, newEndDate: v.newEndDate || undefined, newValue: v.newValue ? Number(v.newValue) : undefined, paymentTerms: v.paymentTerms || undefined }), tr('theChangeWasRecorded'));
    if (act.kind === 'TERMINATE') return run(() => procApi.contractAction(id, 'terminate', { reason: v.reason }), tr('theContractWasTerminated'));
    return run(() => procApi.contractAction(id, 'obligations', { title: v.title, amount: Number(v.amount), dueDate: v.dueDate }), tr('thePaymentWasAdded'));
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button onClick={onBack}>{tc('back')}</Button><Typography sx={{ fontWeight: 800 }}>{d.number} — {d.title}</Typography><Chip size="small" label={st[0]} color={st[1]} />
          <Box sx={{ flex: 1 }} />
          {d.status === 'DRAFT' && <Button variant="contained" onClick={() => void run(() => procApi.contractAction(id, 'approve'), tr('theContractWasApproved'))}>{tr('approveTheContract')}</Button>}
          {live && <><Button onClick={() => setAct({ kind: 'RENEW', v: { newEndDate: '' } })}>{tr('renewal')}</Button><Button onClick={() => setAct({ kind: 'AMEND', v: {} })}>{tr('changeValuePeriodAnnex')}</Button></>}
          {d.status !== 'TERMINATED' && d.status !== 'DRAFT' && <Button color="error" onClick={() => setAct({ kind: 'TERMINATE', v: {} })}>{tr('termination')}</Button>}
          <Button onClick={() => printTable(tr('contract', { number: d.number, title: d.title }), [tr('party'), tr('type'), tr('start'), tr('end2'), tr('value'), tr('paymentMethod'), tr('status')], [[d.counterparty, d.typeLabel, d.startDate, d.endDate, d.value, d.paymentTerms ?? '', st[0]]], undefined, [tr('contractingParty'), tr('forTheUniversity')])}>{tr('print')}</Button>
        </Box>
        <Typography>{tr('partyTypeFromTo', { counterparty: d.counterparty, v1: d.supplier ? `(${d.supplier.code})` : '', typeLabel: d.typeLabel, startDate: d.startDate, endDate: d.endDate, v5: d.daysLeft >= 0 ? tr('daysLeft', { daysLeft: d.daysLeft }) : tr('endedDaysAgo', { v0: -d.daysLeft }) })}</Typography>
        <Typography>{tr('valuePaymentMethodAlertDaysBefore', { value: fmt(d.value), v1: d.paymentTerms ?? '—', alertDays: d.alertDays })}</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('createdByApprovedBy', { v0: d.createdByName ?? '—', v1: d.approvedByName ?? '—', v2: d.terminateReason ? ` ${tr('terminationReason', { terminateReason: d.terminateReason })}` : '' })}</Typography>
        {d.note && <Typography color="text.secondary">{d.note}</Typography>}
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 800 }}>{tr('financialCommitmentsTotalPaidRemaining', { committed: fmt(d.committed), paid: fmt(d.paid), remaining: fmt(d.remaining) })}</Typography>
          {d.status !== 'TERMINATED' && <Button size="small" variant="outlined" onClick={() => setAct({ kind: 'OBLIGATION', v: {} })}>{tr('addAPayment')}</Button>}
        </Box>
        <Box component="table" sx={TH}><thead><tr><th>{tr('payment4')}</th><th>{tr('amount')}</th><th>{tr('due2')}</th><th>{tr('status')}</th><th /></tr></thead>
          <tbody>{d.obligations.map((o) => <tr key={o.id}><td>{o.title}</td><td>{fmt(o.amount)}</td><td>{o.dueDate}</td><td>{o.paidAt ? <Chip size="small" color="success" label={tr('paidOn', { paidAt: o.paidAt, v1: o.voucherNumber ? ` (${o.voucherNumber})` : '' })} /> : o.overdue ? <Chip size="small" color="error" label={tr('overdue')} /> : <Chip size="small" label={tr('due3')} />}</td>
            <td>{!o.paidAt && live && <Button size="small" onClick={() => { if (window.confirm(d.supplier ? tr('aPaymentVoucherWillBeIssued') : tr('thePaymentWillBeMarkedAs'))) void run(() => procApi.payObligation(o.id), tr('thePaymentWasPaid')); }}>{tr('pay')}</Button>}
              {!o.paidAt && <Button size="small" color="error" onClick={() => void run(() => procApi.deleteObligation(o.id), tr('thePaymentWasDeleted'))}>{tc('delete')}</Button>}</td></tr>)}
            {!d.obligations.length && <tr><td colSpan={5}>{tr('thereAreNoRecordedPayments')}</td></tr>}</tbody></Box>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('logOfRenewalsAndChanges')}</Typography>
        {d.events.map((e) => <Typography key={e.id} sx={{ fontSize: 13 }}>{e.at} — <b>{EVENT[e.kind] ?? safeLabel(e.kind)}</b>{e.newEndDate ? ` ${tr('newEnd', { newEndDate: e.newEndDate })}` : ''}{e.newValue !== null ? ` ${tr('newValue', { newValue: fmt(e.newValue) })}` : ''}{e.note ? ` — ${e.note}` : ''} ({e.byName ?? ''})</Typography>)}
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}><Typography sx={{ fontWeight: 800 }}>{tr('contractAnnexesAndDocuments')}</Typography><FilesPanel kind="contracts" id={id} canEdit={d.status !== 'TERMINATED'} /></Card>

      <Dialog open={!!act} onClose={() => setAct(null)} fullWidth maxWidth="xs">
        <DialogTitle>{act?.kind === 'RENEW' ? tr('renewTheContract') : act?.kind === 'AMEND' ? tr('changeAnnex') : act?.kind === 'TERMINATE' ? tr('terminateTheContract') : tr('newPayment')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          {act?.kind === 'OBLIGATION' && <><TextField size="small" label={tr('paymentDescription')} value={act.v.title ?? ''} onChange={(e) => setV('title', e.target.value)} /><TextField size="small" type="number" label={tr('amount')} value={act.v.amount ?? ''} onChange={(e) => setV('amount', e.target.value)} /><TextField size="small" type="date" label={tr('dueDate')} value={act.v.dueDate ?? ''} onChange={(e) => setV('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></>}
          {(act?.kind === 'RENEW' || act?.kind === 'AMEND') && <><TextField size="small" type="date" label={tr('newEndDate')} value={act.v.newEndDate ?? ''} onChange={(e) => setV('newEndDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField size="small" type="number" label={tr('newValueOptional')} value={act.v.newValue ?? ''} onChange={(e) => setV('newValue', e.target.value)} /></>}
          {act?.kind === 'AMEND' && <TextField size="small" label={tr('newPaymentMethodOptional')} value={act.v.paymentTerms ?? ''} onChange={(e) => setV('paymentTerms', e.target.value)} />}
          {(act?.kind === 'RENEW' || act?.kind === 'AMEND') && <TextField size="small" label={act.kind === 'AMEND' ? tr('changeDescriptionRequired') : tr('note')} value={act.v.note ?? ''} onChange={(e) => setV('note', e.target.value)} />}
          {act?.kind === 'TERMINATE' && <TextField size="small" label={tr('terminationReason2')} value={act.v.reason ?? ''} onChange={(e) => setV('reason', e.target.value)} />}
        </DialogContent>
        <DialogActions><Button onClick={() => setAct(null)}>{tc('cancel')}</Button><Button variant="contained" color={act?.kind === 'TERMINATE' ? 'error' : 'primary'} onClick={() => void submit()}>{tc('confirm')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

const EMPTY = { title: '', type: 'SUPPLY', supplierId: '', counterparty: '', startDate: new Date().toISOString().slice(0, 10), endDate: '', value: '', paymentTerms: '', alertDays: '30', note: '' };

export default function ContractsTab() {
  const [rows, setRows] = useState<ContractRow[]>([]); const [alerts, setAlerts] = useState<ContractAlerts | null>(null); const [types, setTypes] = useState<Array<{ value: string; label: string }>>([]); const [sups, setSups] = useState<SupplierRow[]>([]);
  const [f, setF] = useState({ state: '', type: '', search: '' }); const [open, setOpen] = useState<string | null>(null); const [err, setErr] = useState(''); const [dlg, setDlg] = useState<typeof EMPTY | null>(null);
  useEffect(() => { procApi.contractTypes().then(setTypes).catch(() => undefined); procApi.suppliers({ active: '1' }).then(setSups).catch(() => undefined); }, []);
  const load = useCallback(() => { procApi.contracts({ state: f.state || undefined, type: f.type || undefined, search: f.search || undefined }).then(setRows).catch((e) => setErr(accessError(e))); procApi.alerts().then(setAlerts).catch(() => undefined); }, [f]);
  useEffect(() => { load(); }, [load]);
  const save = async () => { if (!dlg) return; setErr(''); try { await procApi.saveContract(null, { ...dlg, supplierId: dlg.supplierId || null, value: Number(dlg.value || 0), alertDays: Number(dlg.alertDays) }); setDlg(null); load(); } catch (e) { setErr(accessError(e)); } };
  const set = (k: keyof typeof EMPTY, v: string) => dlg && setDlg({ ...dlg, [k]: v });
  if (open) return <Detail id={open} onBack={() => { setOpen(null); load(); }} />;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {alerts && (alerts.contracts.length > 0 || alerts.obligations.length > 0) && (
        <Alert severity="warning">
          {alerts.contracts.map((c) => <div key={c.id}>{tr('contract2', { number: c.number, counterparty: c.counterparty, v2: c.state === 'EXPIRED' ? tr('endedDaysAgo2', { v0: -c.daysLeft }) : tr('endsWithinDays', { daysLeft: c.daysLeft }) })}</div>)}
          {alerts.obligations.map((o) => <div key={o.id}>{tr('paymentOfContract', { title: o.title, number: o.number, amount: fmt(o.amount), v3: o.overdue ? tr('overdueSince') : tr('dueOn'), dueDate: o.dueDate })}</div>)}
        </Alert>
      )}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label={tr('search')} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 200 }} />
        <TextField size="small" select label={tr('status')} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(STATE).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
        <TextField size="small" select label={tr('type')} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">{tc('all')}</MenuItem>{types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ ...EMPTY })}>{tr('newContract')}</Button>
        <Button onClick={() => printTable(tr('listOfContractsAndAgreements'), [tr('number'), tr('title'), tr('party'), tr('type'), tr('end2'), tr('value'), tr('leftToPay'), tr('status')], rows.map((r) => [r.number, r.title, r.counterparty, r.typeLabel, r.endDate, r.value, r.remaining, STATE[r.state][0]]), undefined, [tr('financeManager')])}>{tr('print')}</Button>
      </Card>
      <Card sx={{ p: 2, overflowX: 'auto' }}>
        <Box component="table" sx={TH}><thead><tr><th>{tr('number')}</th><th>{tr('title')}</th><th>{tr('party')}</th><th>{tr('type')}</th><th>{tr('end2')}</th><th>{tr('value')}</th><th>{tr('leftToPay')}</th><th>{tr('status')}</th><th /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td>{r.number}</td><td>{r.title}</td><td>{r.counterparty}</td><td>{r.typeLabel}</td><td>{r.endDate}</td><td>{fmt(r.value)}</td><td>{fmt(r.remaining)}</td><td><Chip size="small" label={STATE[r.state][0]} color={STATE[r.state][1]} /></td><td><Button size="small" onClick={() => setOpen(r.id)}>{tr('open2')}</Button></td></tr>)}
            {!rows.length && <tr><td colSpan={9}>{tr('thereAreNoContracts')}</td></tr>}</tbody></Box>
      </Card>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('newContractSavedAsADraft')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label={tr('contractTitle')} value={dlg?.title ?? ''} onChange={(e) => set('title', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" select label={tr('type')} value={dlg?.type ?? ''} onChange={(e) => set('type', e.target.value)}>{types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
          <TextField size="small" select label={tr('supplierOptional')} value={dlg?.supplierId ?? ''} onChange={(e) => set('supplierId', e.target.value)}><MenuItem value="">{tr('otherParty')}</MenuItem>{sups.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('contractingPartyIfNotASupplier')} value={dlg?.counterparty ?? ''} onChange={(e) => set('counterparty', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" type="date" label={tr('start')} value={dlg?.startDate ?? ''} onChange={(e) => set('startDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label={tr('end2')} value={dlg?.endDate ?? ''} onChange={(e) => set('endDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="number" label={tr('value')} value={dlg?.value ?? ''} onChange={(e) => set('value', e.target.value)} />
          <TextField size="small" type="number" label={tr('alertBeforeDays')} value={dlg?.alertDays ?? ''} onChange={(e) => set('alertDays', e.target.value)} />
          <TextField size="small" label={tr('paymentMethod')} value={dlg?.paymentTerms ?? ''} onChange={(e) => set('paymentTerms', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" label={tr('note')} value={dlg?.note ?? ''} onChange={(e) => set('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()}>{tr('saveAsADraft')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
