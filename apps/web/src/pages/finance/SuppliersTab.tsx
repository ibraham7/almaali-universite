import { tr } from './i18n';
import { start, tTerm, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { safeLabel } from '../../api/safeLabel';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Rating, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { procApi, VOUCHER_KIND, type SupplierLedger, type SupplierRow } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';

// i18n-data: تصنيف محفوظ.
const PURCHASES = 'مشتريات';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const ORDER_ST: Record<string, [string, 'warning' | 'success' | 'default']> = { OPEN: [tr('open'), 'warning'], RECEIVED: [tr('received4'), 'success'], CANCELLED: [tr('cancelled5'), 'default'] };
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
type Sub = 'INFO' | 'ORDERS' | 'INVOICES' | 'STATEMENT' | 'RATING' | 'FILES';
const SUBS: Array<[Sub, string]> = [['INFO', tr('detailsAndContracts')], ['ORDERS', tr('purchaseOrders')], ['INVOICES', tr('invoices')], ['STATEMENT', tr('accountStatement')], ['RATING', tr('evaluation')], ['FILES', tr('attachments')]];
const today = () => new Date().toISOString().slice(0, 10);

function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const [d, setD] = useState<SupplierLedger | null>(null); const [sub, setSub] = useState<Sub>('INFO'); const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [form, setForm] = useState<{ kind: 'ORDER' | 'INVOICE'; v: Record<string, string> } | null>(null);
  const [criteria, setCriteria] = useState<Array<{ id: string; name: string; isActive: boolean }>>([]); const [scores, setScores] = useState<Record<string, number>>({}); const [note, setNote] = useState('');
  const load = useCallback(() => { procApi.supplier(id).then(setD).catch((e) => setErr(accessError(e))); }, [id]);
  useEffect(() => { load(); procApi.criteria().then(setCriteria).catch(() => undefined); }, [load]);
  const submit = async () => {
    if (!form) return; setErr('');
    try {
      if (form.kind === 'ORDER') await procApi.createOrder(id, { description: form.v.description, amount: Number(form.v.amount), date: form.v.date, expectedDate: form.v.expectedDate || undefined, requestNumber: form.v.requestNumber });
      else await procApi.createInvoice(id, { invoiceNo: form.v.invoiceNo, amount: Number(form.v.amount), date: form.v.date, dueDate: form.v.dueDate || undefined, description: form.v.description, category: form.v.category, orderId: form.v.orderId || undefined });
      setForm(null); setOk(tr('recorded')); load();
    } catch (e) { setErr(accessError(e)); }
  };
  const rate = async () => { try { await procApi.rate(id, { scores, note }); setScores({}); setNote(''); setOk(tr('theEvaluationWasSaved')); load(); } catch (e) { setErr(accessError(e)); } };
  const setV = (k: string, v: string) => form && setForm({ ...form, v: { ...form.v, [k]: v } });
  if (!d) return <Typography color="text.secondary">{err || tr('loading')}</Typography>;
  const s = d.supplier;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button onClick={onBack}>{tc('back')}</Button><Typography sx={{ fontWeight: 800 }}>{s.name} ({s.code})</Typography><Chip size="small" label={tTerm(s.category)} />
        <Chip size="small" color={d.owed > 0 ? 'warning' : 'success'} label={tr('owedToThem', { owed: fmt(d.owed) })} />
        <ToggleButtonGroup size="small" exclusive value={sub} onChange={(_, v: Sub | null) => v && setSub(v)} sx={{ flexWrap: 'wrap' }}>{SUBS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup>
      </Card>
      {sub === 'INFO' && (
        <Card sx={{ p: 2, display: 'grid', gap: 0.7 }}>
          <Typography>{tr('contactPhoneEmail', { v0: s.contactName ?? '—', v1: s.phone ?? '—', v2: s.email ?? '—' })}</Typography>
          <Typography>{tr('addressTaxNumber', { v0: s.address ?? '—', v1: s.taxNo ?? '—' })}</Typography>
          {s.note && <Typography color="text.secondary">{s.note}</Typography>}
          <Typography sx={{ fontWeight: 800, mt: 1 }}>{tr('linkedContracts')}</Typography>
          {d.contracts.map((c) => <Typography key={c.id} sx={{ fontSize: 13 }}>{tr('until2', { number: c.number, title: c.title, endDate: c.endDate, value: fmt(c.value), status: tTerm(c.status) })}</Typography>)}
          {!d.contracts.length && <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('thereAreNoContracts')}</Typography>}
        </Card>
      )}
      {sub === 'ORDERS' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box><Button variant="contained" size="small" onClick={() => setForm({ kind: 'ORDER', v: { date: today() } })}>{tr('newPurchaseOrder')}</Button></Box>
          <Box component="table" sx={TH}><thead><tr><th>{tr('number')}</th><th>{tr('description')}</th><th>{tr('value')}</th><th>{tr('date')}</th><th>{tr('expectedDelivery')}</th><th>{tr('status')}</th><th /></tr></thead>
            <tbody>{d.orders.map((o) => <tr key={o.id}><td>{o.number}</td><td>{o.description}</td><td>{fmt(o.amount)}</td><td>{o.date}</td><td>{o.expectedDate ?? '—'}</td><td><Chip size="small" label={ORDER_ST[o.status][0]} color={ORDER_ST[o.status][1]} /></td>
              <td>{o.status === 'OPEN' && <><Button size="small" onClick={() => void procApi.orderStatus(o.id, 'RECEIVED').then(load).catch((e) => setErr(accessError(e)))}>{tr('received5')}</Button><Button size="small" color="error" onClick={() => void procApi.orderStatus(o.id, 'CANCELLED').then(load).catch((e) => setErr(accessError(e)))}>{tc('cancel')}</Button></>}</td></tr>)}
              {!d.orders.length && <tr><td colSpan={7}>{tr('thereAreNoOrders')}</td></tr>}</tbody></Box>
        </Card>
      )}
      {sub === 'INVOICES' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box><Button variant="contained" size="small" onClick={() => setForm({ kind: 'INVOICE', v: { date: today(), category: PURCHASES } })}>{tr('recordAnInvoice')}</Button></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>{tr('recordingTheInvoiceCreatesAnAmount')}</Typography>
          <Box component="table" sx={TH}><thead><tr><th>{tr('invoiceNumber')}</th><th>{tr('description')}</th><th>{tr('amount')}</th><th>{tr('date')}</th><th>{tr('due2')}</th><th>{tr('dueVoucher')}</th></tr></thead>
            <tbody>{d.invoices.map((i) => <tr key={i.id}><td>{i.invoiceNo}</td><td>{i.description}</td><td>{fmt(i.amount)}</td><td>{i.date}</td><td>{i.dueDate ?? '—'}</td><td>{i.dueVoucher ?? '—'}</td></tr>)}{!d.invoices.length && <tr><td colSpan={6}>{tr('thereAreNoInvoices')}</td></tr>}</tbody></Box>
        </Card>
      )}
      {sub === 'STATEMENT' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box><Button onClick={() => printTable(tr('supplierAccountStatement', { name: s.name, code: s.code }), [tr('date'), tr('voucher'), tr('type'), tr('classification'), tr('description2'), tr('amount'), tr('balance2')], d.statement.lines.map((l) => [l.date, l.number, VOUCHER_KIND[l.kind as keyof typeof VOUCHER_KIND] ?? safeLabel(l.kind), l.category, l.description, l.amount, l.balance]), ['', '', '', '', tr('owedToTheSupplier'), '', fmt(d.owed)], [tr('accountant'), tr('supplier2')])}>{tr('printTheList')}</Button></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>{tr('aNegativeBalanceOwedToThe')}</Typography>
          <Box component="table" sx={TH}><thead><tr><th>{tr('date')}</th><th>{tr('voucher')}</th><th>{tr('type')}</th><th>{tr('description2')}</th><th>{tr('amount')}</th><th>{tr('balance2')}</th></tr></thead>
            <tbody>{d.statement.lines.map((l) => <tr key={l.number}><td>{l.date}</td><td>{l.number}</td><td>{VOUCHER_KIND[l.kind as keyof typeof VOUCHER_KIND] ?? safeLabel(l.kind)}</td><td>{l.description}</td><td>{fmt(l.amount)}</td><td>{fmt(l.balance)}</td></tr>)}{!d.statement.lines.length && <tr><td colSpan={6}>{tr('thereAreNoTransactions')}</td></tr>}</tbody></Box>
        </Card>
      )}
      {sub === 'RATING' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.2 }}>
          <Typography sx={{ fontWeight: 800 }}>{tr('newEvaluationFrom1To5')}</Typography>
          {criteria.filter((c) => c.isActive).map((c) => <Box key={c.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><Typography sx={{ minWidth: 170 }}>{c.name}</Typography><Rating value={scores[c.name] ?? 0} onChange={(_, v) => setScores({ ...scores, [c.name]: v ?? 0 })} /></Box>)}
          <TextField size="small" label={tr('note')} value={note} onChange={(e) => setNote(e.target.value)} />
          <Box><Button variant="contained" size="small" onClick={() => void rate()}>{tr('saveTheEvaluation')}</Button></Box>
          <Typography sx={{ fontWeight: 800, mt: 1 }}>{tr('earlierEvaluations')}</Typography>
          {d.ratings.map((r) => <Typography key={r.id} sx={{ fontSize: 13 }}>{r.createdAt} — {r.average}/5 — {r.byName ?? ''} {r.note ? `— ${r.note}` : ''}</Typography>)}
          {!d.ratings.length && <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('thereAreNoEvaluations')}</Typography>}
        </Card>
      )}
      {sub === 'FILES' && <Card sx={{ p: 2 }}><FilesPanel kind="suppliers" id={id} canEdit /></Card>}

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{form?.kind === 'ORDER' ? tr('purchaseOrder') : tr('supplierInvoice')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          {form?.kind === 'INVOICE' && <TextField size="small" label={tr('suppliersInvoiceNumber')} value={form.v.invoiceNo ?? ''} onChange={(e) => setV('invoiceNo', e.target.value)} />}
          <TextField size="small" label={tr('description')} value={form?.v.description ?? ''} onChange={(e) => setV('description', e.target.value)} />
          <TextField size="small" type="number" label={tr('value')} value={form?.v.amount ?? ''} onChange={(e) => setV('amount', e.target.value)} />
          <TextField size="small" type="date" label={tr('date')} value={form?.v.date ?? ''} onChange={(e) => setV('date', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          {form?.kind === 'ORDER' && <><TextField size="small" type="date" label={tr('expectedDeliveryDate')} value={form.v.expectedDate ?? ''} onChange={(e) => setV('expectedDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField size="small" label={tr('internalPurchaseRequestNumberOptional')} value={form.v.requestNumber ?? ''} onChange={(e) => setV('requestNumber', e.target.value)} /></>}
          {form?.kind === 'INVOICE' && <>
            <TextField size="small" type="date" label={tr('dueDate')} value={form.v.dueDate ?? ''} onChange={(e) => setV('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" label={tr('expenseClassification')} value={form.v.category ?? ''} onChange={(e) => setV('category', e.target.value)} />
            <TextField size="small" select label={tr('linkedToAPurchaseOrderOptional')} value={form.v.orderId ?? ''} onChange={(e) => setV('orderId', e.target.value)}><MenuItem value="">—</MenuItem>{d.orders.map((o) => <MenuItem key={o.id} value={o.id}>{o.number} — {o.description}</MenuItem>)}</TextField></>}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void submit()}>{tc('save')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

export default function SuppliersTab() {
  const [rows, setRows] = useState<SupplierRow[]>([]); const [cats, setCats] = useState<string[]>([]); const [f, setF] = useState({ search: '', category: '' });
  const [open, setOpen] = useState<string | null>(null); const [err, setErr] = useState('');
  const [dlg, setDlg] = useState<{ id: string | null; v: Record<string, string> } | null>(null);
  const [crit, setCrit] = useState(false); const [criteria, setCriteria] = useState<Array<{ id: string; name: string; isActive: boolean }>>([]); const [newCrit, setNewCrit] = useState('');
  useEffect(() => { procApi.supplierCats().then(setCats).catch(() => undefined); }, []);
  const load = useCallback(() => { procApi.suppliers({ search: f.search || undefined, category: f.category || undefined }).then(setRows).catch((e) => setErr(accessError(e))); }, [f]);
  useEffect(() => { load(); }, [load]);
  const save = async () => { if (!dlg) return; setErr(''); try { await procApi.saveSupplier(dlg.id, dlg.v); setDlg(null); load(); } catch (e) { setErr(accessError(e)); } };
  const setV = (k: string, v: string) => dlg && setDlg({ ...dlg, v: { ...dlg.v, [k]: v } });
  const loadCrit = () => procApi.criteria().then(setCriteria).catch((e) => setErr(accessError(e)));
  if (open) return <Detail id={open} onBack={() => { setOpen(null); load(); }} />;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label={tr('searchNameCodeContact')} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 220 }} />
        <TextField size="small" select label={tr('classification')} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} sx={{ minWidth: 170 }}><MenuItem value="">{tc('all')}</MenuItem>{cats.map((c) => <MenuItem key={c} value={c}>{tTerm(c)}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ id: null, v: {} })}>{tr('addASupplier')}</Button>
        <Button onClick={() => { setCrit(true); void loadCrit(); }}>{tr('evaluationCriteria')}</Button>
      </Card>
      <Card sx={{ p: 2, overflowX: 'auto' }}>
        <Box component="table" sx={TH}><thead><tr><th>{tr('code')}</th><th>{tr('supplier2')}</th><th>{tr('classification')}</th><th>{tr('phone')}</th><th>{tr('owedToThem2')}</th><th>{tr('evaluation')}</th><th /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td>{r.code}</td><td>{r.name}{!r.isActive && <Chip size="small" label={tr('inactive')} sx={{ marginInlineEnd: 1 }} />}</td><td>{tTerm(r.category)}</td><td>{r.phone ?? '—'}</td><td>{fmt(r.owed)}</td><td>{r.rating === null ? '—' : `${r.rating}/5 (${r.ratingCount})`}</td>
            <td><Button size="small" onClick={() => setOpen(r.id)}>{tr('open2')}</Button><Button size="small" onClick={() => setDlg({ id: r.id, v: { name: r.name, category: r.category, contactName: r.contactName ?? '', phone: r.phone ?? '', email: r.email ?? '', address: r.address ?? '', taxNo: r.taxNo ?? '', note: r.note ?? '' } })}>{tr('edit')}</Button></td></tr>)}
            {!rows.length && <tr><td colSpan={7}>{tr('thereAreNoSuppliers')}</td></tr>}</tbody></Box>
      </Card>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg?.id ? tr('editASupplier') : tr('addASupplier')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label={tr('supplierName')} value={dlg?.v.name ?? ''} onChange={(e) => setV('name', e.target.value)} />
          <TextField size="small" select label={tr('classification')} value={dlg?.v.category ?? ''} onChange={(e) => setV('category', e.target.value)}>{cats.map((c) => <MenuItem key={c} value={c}>{tTerm(c)}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('contact')} value={dlg?.v.contactName ?? ''} onChange={(e) => setV('contactName', e.target.value)} />
          <TextField size="small" label={tr('phone')} value={dlg?.v.phone ?? ''} onChange={(e) => setV('phone', e.target.value)} />
          <TextField size="small" label={tr('email')} value={dlg?.v.email ?? ''} onChange={(e) => setV('email', e.target.value)} />
          <TextField size="small" label={tr('taxNumber')} value={dlg?.v.taxNo ?? ''} onChange={(e) => setV('taxNo', e.target.value)} />
          <TextField size="small" label={tr('title')} value={dlg?.v.address ?? ''} onChange={(e) => setV('address', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" label={tr('note')} value={dlg?.v.note ?? ''} onChange={(e) => setV('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      <Dialog open={crit} onClose={() => { setCrit(false); }} fullWidth maxWidth="xs">
        <DialogTitle>{tr('supplierEvaluationCriteria')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1, pt: '12px !important' }}>
          {criteria.map((c) => <Box key={c.id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><Typography>{c.name}</Typography><Button size="small" color={c.isActive ? 'error' : 'primary'} onClick={() => void procApi.saveCriterion({ id: c.id, name: c.name, isActive: !c.isActive }).then(loadCrit).catch((e) => setErr(accessError(e)))}>{c.isActive ? tr('deactivate') : tr('activate')}</Button></Box>)}
          <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth label={tr('newCriterion')} value={newCrit} onChange={(e) => setNewCrit(e.target.value)} /><Button variant="outlined" onClick={() => void procApi.saveCriterion({ name: newCrit }).then(() => { setNewCrit(''); return loadCrit(); }).catch((e) => setErr(accessError(e)))}>{tr('add')}</Button></Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setCrit(false)}>{tc('close')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
