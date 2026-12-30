import { tr } from './i18n';
import { start, tTerm, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { expenseApi, type ExpenseDetail, type ExpenseGroup, type ExpenseOptions, type ExpenseReport, type ExpenseRow, type ExpenseStatus } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';
import { isOverBudget } from './overBudget';

const STATUS: Record<ExpenseStatus, [string, 'default' | 'warning' | 'info' | 'success' | 'error']> = { PENDING: [tr('waitingForApproval'), 'warning'], APPROVED: [tr('approved2'), 'info'], PAID: [tr('expense'), 'success'], REJECTED: [tr('rejected'), 'error'], CANCELLED: [tr('cancelled5'), 'default'] };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
const EMPTY = { type: 'OPERATIONAL', category: '', unitId: '', partyId: '', beneficiaryName: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10), dueDate: '', invoiceNo: '', description: '' };

function Group({ title, rows }: { title: string; rows: ExpenseGroup[] }) {
  return (
    <Card sx={{ p: 2, overflowX: 'auto' }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
      <Box component="table" sx={TH}><thead><tr><th>{tr('item')}</th><th>{tr('count')}</th><th>{tr('total')}</th><th>{tr('spent')}</th><th>{tr('due4')}</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.count}</td><td>{fmt(r.amount)}</td><td>{fmt(r.paid)}</td><td>{fmt(r.due)}</td></tr>)}{!rows.length && <tr><td colSpan={5}>{tr('noData')}</td></tr>}</tbody></Box>
    </Card>
  );
}

export default function ExpensesTab() {
  const [view, setView] = useState<'LIST' | 'REPORT'>('LIST');
  const [opts, setOpts] = useState<ExpenseOptions | null>(null);
  const [f, setF] = useState({ status: '', type: '', unitId: '', search: '', overdue: false, from: '', to: '' });
  const [page, setPage] = useState(0); const [data, setData] = useState<{ total: number; rows: ExpenseRow[] }>({ total: 0, rows: [] });
  const [rep, setRep] = useState<ExpenseReport | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [det, setDet] = useState<ExpenseDetail | null>(null);
  const [pay, setPay] = useState({ amount: '', cashboxId: '', method: 'CASH', overBudget: false });

  const params = { status: f.status || undefined, type: f.type || undefined, unitId: f.unitId || undefined, search: f.search || undefined, overdue: f.overdue ? '1' : undefined, from: f.from || undefined, to: f.to || undefined };
  const load = useCallback(() => {
    if (view === 'LIST') expenseApi.list({ ...params, page }).then(setData).catch((e) => setErr(accessError(e)));
    else expenseApi.report({ type: params.type, unitId: params.unitId, from: params.from, to: params.to }).then(setRep).catch((e) => setErr(accessError(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, page, f.status, f.type, f.unitId, f.search, f.overdue, f.from, f.to]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { expenseApi.options().then(setOpts).catch((e) => setErr(accessError(e))); }, []);

  const open = async (id: string) => { try { const d = await expenseApi.get(id); setDet(d); setPay({ amount: '', cashboxId: opts?.cashboxes[0]?.id ?? '', method: 'CASH', overBudget: false }); } catch (e) { setErr(accessError(e)); } };
  const act = async (fn: () => Promise<unknown>, msg: string, keep = true) => { setErr(''); try { await fn(); setOk(msg); load(); if (keep && det) setDet(await expenseApi.get(det.id)); else setDet(null); } catch (e) { setErr(accessError(e)); } };
  const create = async () => {
    if (!form) return; setErr('');
    try { const e = await expenseApi.create({ ...form, amount: Number(form.amount), unitId: form.unitId || undefined, partyId: form.partyId || undefined, dueDate: form.dueDate || undefined }); setForm(null); setOk(tr('expenseWasRecordedYouCanAttach', { number: e.number })); load(); await open(e.id); } catch (e) { setErr(accessError(e)); }
  };
  const doPay = () => det && act(async () => { try { await expenseApi.pay(det.id, { amount: pay.amount === '' ? undefined : Number(pay.amount), cashboxId: pay.cashboxId, method: pay.method, overBudget: pay.overBudget || undefined }); } catch (e) { const m = accessError(e); if (isOverBudget(m) && window.confirm(tr('payAnywayDespiteTheExcessNeeds', { m }))) await expenseApi.pay(det.id, { amount: pay.amount === '' ? undefined : Number(pay.amount), cashboxId: pay.cashboxId, method: pay.method, overBudget: true }); else throw e; } }, tr('paidAndThePaymentVoucherWas'));
  const ask = (q: string) => window.prompt(q)?.trim() || '';

  const printList = () => printTable(tr('expenseLog'), [tr('number'), tr('type'), tr('classification'), tr('unit'), tr('beneficiary'), tr('total'), tr('spent'), tr('remaining'), tr('due2'), tr('status')], data.rows.map((r) => [r.number, r.typeLabel, tTerm(r.category), r.unitName ?? '', r.beneficiaryName, r.amount, r.paidAmount, r.remaining, r.dueDate?.slice(0, 10) ?? '', STATUS[r.status][0]]), undefined, [tr('submittedBy'), tr('approvedBy'), tr('carriedOutBy2')]);
  const printRep = () => { if (!rep) return; const g = (t: string, rs: ExpenseGroup[]) => rs.map((r) => [t, r.name, r.count, r.amount, r.paid, r.due]); printTable(tr('expenseReport'), [tr('section'), tr('item'), tr('count'), tr('total'), tr('spent'), tr('due4')], [...g(tr('type'), rep.byType), ...g(tr('unit'), rep.byUnit), ...g(tr('classification'), rep.byCategory), ...g(tr('beneficiary'), rep.byBeneficiary), ...g(tr('month'), rep.byMonth)], [tr('total'), '', rep.totals.count, rep.totals.amount, rep.totals.paid, rep.totals.due], [tr('accountant'), tr('financeManager'), tr('universityPresident')]); };
  const set = (k: keyof typeof EMPTY, v: string) => setForm((p) => (p ? { ...p, [k]: v } : p));

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: 'LIST' | 'REPORT' | null) => v && setView(v)}><ToggleButton value="LIST">{tr('expenseLog')}</ToggleButton><ToggleButton value="REPORT">{tr('reports')}</ToggleButton></ToggleButtonGroup>
        {view === 'LIST' && <><TextField size="small" select label={tr('status')} value={f.status} onChange={(e) => { setPage(0); setF({ ...f, status: e.target.value }); }} sx={{ minWidth: 130 }}><MenuItem value="">{tc('all')}</MenuItem>{(Object.keys(STATUS) as ExpenseStatus[]).map((s) => <MenuItem key={s} value={s}>{STATUS[s][0]}</MenuItem>)}</TextField></>}
        <TextField size="small" select label={tr('type')} value={f.type} onChange={(e) => { setPage(0); setF({ ...f, type: e.target.value }); }} sx={{ minWidth: 120 }}><MenuItem value="">{tc('all')}</MenuItem>{opts?.types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
        <TextField size="small" select label={tr('unit')} value={f.unitId} onChange={(e) => { setPage(0); setF({ ...f, unitId: e.target.value }); }} sx={{ minWidth: 140 }}><MenuItem value="">{tc('all')}</MenuItem><MenuItem value="GENERAL">{tr('universityGeneral')}</MenuItem>{opts?.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
        <TextField size="small" type="date" label={tr('from2')} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label={tr('to2')} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        {view === 'LIST' && <><TextField size="small" label={tr('search')} value={f.search} onChange={(e) => { setPage(0); setF({ ...f, search: e.target.value }); }} /><FormControlLabel control={<Switch checked={f.overdue} onChange={(e) => { setPage(0); setF({ ...f, overdue: e.target.checked }); }} />} label={tr('overdueOnly')} /><Button variant="contained" onClick={() => setForm({ ...EMPTY })}>{tr('recordAnExpense')}</Button><Button onClick={printList}>{tr('print')}</Button></>}
        {view === 'REPORT' && <Button onClick={printRep}>{tr('print')}</Button>}
      </Card>

      {view === 'LIST' && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Box component="table" sx={TH}><thead><tr><th>{tr('number')}</th><th>{tr('type')}</th><th>{tr('classification')}</th><th>{tr('unit')}</th><th>{tr('beneficiary')}</th><th>{tr('total')}</th><th>{tr('spent')}</th><th>{tr('remaining')}</th><th>{tr('due2')}</th><th>{tr('status')}</th><th /></tr></thead>
            <tbody>{data.rows.map((r) => (
              <tr key={r.id}><td>{r.number}</td><td>{r.typeLabel}</td><td>{tTerm(r.category)}</td><td>{tTerm(r.unitName)}</td><td>{r.beneficiaryName}</td><td>{fmt(r.amount)}</td><td>{fmt(r.paidAmount)}</td><td>{fmt(r.remaining)}</td><td>{r.dueDate?.slice(0, 10) ?? '—'} {r.overdue && <Chip size="small" color="error" label={tc('overdue')} />}</td><td><Chip size="small" color={STATUS[r.status][1]} label={r.status === 'APPROVED' && r.paidAmount > 0 ? tr('partlyPaid') : STATUS[r.status][0]} /></td><td><Button size="small" onClick={() => void open(r.id)}>{tr('open2')}</Button></td></tr>
            ))}{!data.rows.length && <tr><td colSpan={11}>{tr('thereAreNoExpenses')}</td></tr>}</tbody></Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1, alignItems: 'center' }}><Button size="small" disabled={page === 0} onClick={() => setPage(page - 1)}>{tr('previous')}</Button><Typography sx={{ fontSize: 13 }}>{tr('expensesPage', { total: data.total, v1: page + 1 })}</Typography><Button size="small" disabled={(page + 1) * 25 >= data.total} onClick={() => setPage(page + 1)}>{tr('next')}</Button></Box>
        </Card>
      )}

      {view === 'REPORT' && rep && (
        <>
          <Card sx={{ p: 2, display: 'grid', gap: 0.5 }}>
            <Typography sx={{ fontWeight: 800 }}>{tr('summaryApprovedAndPaidOnly')}</Typography>
            <Typography>{tr('numberOfExpensesTotalPaidDue', { count: rep.totals.count, amount: fmt(rep.totals.amount), paid: fmt(rep.totals.paid), due: fmt(rep.totals.due) })}</Typography>
            <Typography color={rep.totals.overdueCount ? 'error' : 'text.secondary'}>{tr('overdueWorthWaitingForApproval', { overdueCount: rep.totals.overdueCount, overdueAmount: fmt(rep.totals.overdueAmount), pendingApproval: rep.totals.pendingApproval })}</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('matchWithTheGeneralReportsSpent', { expensesPaid: fmt(rep.reconciliation.expensesPaid), allPaymentVouchers: fmt(rep.reconciliation.allPaymentVouchers), note: rep.reconciliation.note })}</Typography>
          </Card>
          <Group title={tr('byType')} rows={rep.byType} /><Group title={tr('byCollegeDepartment')} rows={rep.byUnit} /><Group title={tr('byClassification')} rows={rep.byCategory} /><Group title={tr('byBeneficiaryTop30')} rows={rep.byBeneficiary} /><Group title={tr('byMonth')} rows={rep.byMonth} />
        </>
      )}

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('recordAnExpense')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField select size="small" label={tr('type')} value={form?.type ?? ''} onChange={(e) => set('type', e.target.value)}>{opts?.types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('classificationSameAsTheBudgetItem')} value={form?.category ?? ''} onChange={(e) => set('category', e.target.value)} slotProps={{ htmlInput: { list: 'exp-cats' } }} /><datalist id="exp-cats">{opts?.categories.map((c) => <option key={c} value={c} />)}</datalist>
          <TextField select size="small" label={tr('unitCollegeDepartment')} value={form?.unitId ?? ''} onChange={(e) => set('unitId', e.target.value)}><MenuItem value="">{tr('universityGeneral')}</MenuItem>{opts?.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
          <TextField select size="small" label={tr('beneficiaryRecordedParty')} value={form?.partyId ?? ''} onChange={(e) => set('partyId', e.target.value)}><MenuItem value="">{tr('notRecordedIWillWriteThe')}</MenuItem>{opts?.parties.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
          {!form?.partyId && <TextField size="small" label={tr('beneficiaryName')} value={form?.beneficiaryName ?? ''} onChange={(e) => set('beneficiaryName', e.target.value)} />}
          <TextField size="small" type="number" label={tr('amount')} value={form?.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
          <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth type="date" label={tr('expenseDate')} value={form?.expenseDate ?? ''} onChange={(e) => set('expenseDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField size="small" fullWidth type="date" label={tr('dueDate')} value={form?.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></Box>
          <TextField size="small" label={tr('invoiceNumberIfAny')} value={form?.invoiceNo ?? ''} onChange={(e) => set('invoiceNo', e.target.value)} />
          <TextField size="small" multiline minRows={2} label={tr('description2')} value={form?.description ?? ''} onChange={(e) => set('description', e.target.value)} />
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void create()}>{tr('record')}</Button></DialogActions>
      </Dialog>

      <Dialog open={!!det} onClose={() => setDet(null)} fullWidth maxWidth="md">
        {det && (
          <>
            <DialogTitle>{det.number} — {det.typeLabel} <Chip size="small" color={STATUS[det.status][1]} label={STATUS[det.status][0]} /> {det.overdue && <Chip size="small" color="error" label={tc('overdue')} />}</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
              <Typography>{tr('beneficiary2')} <b>{det.beneficiaryName}</b> {tr('classificationUnit', { category: tTerm(det.category), unitName: tTerm(det.unitName) })}</Typography>
              <Typography>{tr('totalPaidRemaining', { amount: fmt(det.amount), paidAmount: fmt(det.paidAmount) })} <b>{fmt(det.remaining)}</b></Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('dateDueInvoice', { v0: det.expenseDate.slice(0, 10), v1: det.dueDate?.slice(0, 10) ?? '—', v2: det.invoiceNo ?? '—' })}</Typography>
              <Typography>{det.description}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('requestedByDecision', { v0: det.requestedByName ?? '—', v1: det.decidedByName ?? '—', v2: det.decisionNote ? ` (${det.decisionNote})` : '' })}</Typography>
              {det.payments.length > 0 && <Box component="table" sx={TH}><thead><tr><th>{tr('paymentVoucher')}</th><th>{tr('amount')}</th><th>{tr('carriedOutBy2')}</th><th>{tr('date')}</th></tr></thead><tbody>{det.payments.map((p) => <tr key={p.id}><td>{p.voucherNumber}</td><td>{fmt(p.amount)}</td><td>{p.paidByName}</td><td>{p.paidAt.slice(0, 10)}</td></tr>)}</tbody></Box>}
              <Typography sx={{ fontWeight: 800 }}>{tr('invoicesAndSupportingDocuments')}</Typography>
              <FilesPanel kind="expenses" id={det.id} canEdit={['PENDING', 'APPROVED'].includes(det.status)} />
              {det.status === 'APPROVED' && (
                <Card variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                  <TextField size="small" type="number" label={tr('paymentEmptyRemaining', { remaining: fmt(det.remaining) })} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} sx={{ width: 220 }} />
                  <TextField size="small" select label={tr('cashbox')} value={pay.cashboxId} onChange={(e) => setPay({ ...pay, cashboxId: e.target.value })} sx={{ minWidth: 150 }}>{opts?.cashboxes.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
                  <TextField size="small" select label={tr('method')} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} sx={{ minWidth: 110 }}><MenuItem value="CASH">{tr('cash')}</MenuItem><MenuItem value="BANK">{tr('transfer')}</MenuItem><MenuItem value="CHEQUE">{tr('cheque')}</MenuItem></TextField>
                  <Button variant="contained" onClick={() => void doPay()}>{tr('payOut')}</Button>
                </Card>
              )}
            </DialogContent>
            <DialogActions>
              {det.status === 'PENDING' && <><Button variant="contained" onClick={() => void act(() => expenseApi.approve(det.id), tr('theExpenseWasApproved'))}>{tr('approve')}</Button><Button color="error" onClick={() => { const n = ask(tr('rejectionReason')); if (n) void act(() => expenseApi.reject(det.id, n), tr('theExpenseWasRejected')); }}>{tr('reject')}</Button></>}
              {['PENDING', 'APPROVED'].includes(det.status) && det.paidAmount === 0 && <Button color="warning" onClick={() => { const n = ask(tr('cancellationReason')); if (n) void act(() => expenseApi.cancel(det.id, n), tr('theExpenseWasCancelled')); }}>{tr('cancelTheExpense')}</Button>}
              <Button onClick={() => setDet(null)}>{tc('close')}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}
