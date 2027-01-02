import { tr } from './i18n';
import { start, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { ADJ_STATUS, ADJ_TYPES, financeFileApi, type Account, type AccountSemester } from '../../api/finance';
import { printStatement } from './statement';

type Hit = { id: string; universityId: string; name: string; semesterId: string | null };

export function AccountView({ account, staff, reload, setErr, setOk }: { account: Account; staff: boolean; reload?: () => void; setErr?: (m: string) => void; setOk?: (m: string) => void }) {
  const [charge, setCharge] = useState<AccountSemester | null>(null);
  const [cf, setCf] = useState({ description: '', amount: '' });
  const [adj, setAdj] = useState<AccountSemester | null>(null);
  const [af, setAf] = useState({ type: 'DISCOUNT', amount: '', percent: '', reason: '', body: '', ref: '', date: new Date().toISOString().slice(0, 10) });
  const run = async (fn: () => Promise<unknown>, done: string) => { try { await fn(); setOk?.(done); reload?.(); } catch (e) { setErr?.(accessError(e)); } };
  const t = account.totals;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Card sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 800 }}>{account.student.name} ({account.student.universityId})</Typography>
        <Chip label={tr('fees', { due: t.due })} /><Chip label={tr('exemptionsAndReductions', { adjusted: t.adjusted })} color="info" /><Chip label={tr('paid', { paid: t.paid })} color="success" />
        <Chip label={tr('remainingBalance', { balance: t.balance })} color={t.balance > 0 ? 'error' : 'default'} />
        <Button size="small" variant="outlined" onClick={() => printStatement(account)}>{tr('accountStatementPrint')}</Button>
      </Card>
      {account.semesters.map((s) => (
        <Card key={s.semesterId} sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 800 }}>{tTerm(s.semester)}</Typography>
            <Chip size="small" label={tr('fees2', { due: s.due })} /><Chip size="small" color="info" label={tr('exemptionReduction', { adjusted: s.adjusted })} /><Chip size="small" color="success" label={tr('paid2', { paid: s.paid })} />
            <Chip size="small" color={s.balance > 0 ? 'error' : 'default'} label={tr('balance', { balance: s.balance })} />
            {staff && <Button size="small" onClick={() => run(async () => { const r = await financeFileApi.tuition(account.student.id, s.semesterId); if (r.unchanged) throw new Error(tr('theFeesWereAlreadyCalculatedWith')); }, tr('theHourFeesWereCalculated'))}>{tr('calculateTheHourFees')}</Button>}
            {staff && <Button size="small" onClick={() => { setCf({ description: '', amount: '' }); setCharge(s); }}>{tr('addAFee')}</Button>}
            {staff && <Button size="small" onClick={() => setAdj(s)}>{tr('recordAnExemptionReduction')}</Button>}
          </Box>
          {s.installments.length > 0 && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{s.installments.map((i) => <Chip key={i.number} size="small" variant="outlined" color={i.paid || i.settled ? 'success' : i.state === 'OVERDUE' ? 'error' : 'default'} label={tr('payment', { number: i.number, v1: i.paid || i.settled ? tr('paid3') : i.state === 'OVERDUE' ? tr('overdue') : tr('until', { dueDate: i.dueDate }) })} />)}</Box>}
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
            <tbody>
              {s.charges.map((c) => <tr key={c.id} style={{ opacity: c.status === 'VOIDED' ? 0.5 : 1 }}><td>{tr('due')}</td><td>{c.description}{c.status === 'VOIDED' ? ` ${tr('cancelled', { v0: c.voidReason ?? '' })}` : ''}</td><td>{new Date(c.createdAt).toLocaleDateString('en-GB')}</td><td>{c.amount}</td>
                <td>{staff && c.status === 'ACTIVE' && <Button size="small" color="error" onClick={() => { const r = window.prompt(tr('reasonForCancellingTheDueAmount')); if (r) void run(() => financeFileApi.voidCharge(c.id, r), tr('theDueAmountWasCancelled')); }}>{tc('cancel')}</Button>}</td></tr>)}
              {s.adjustments.map((a) => <tr key={a.id} style={{ opacity: a.status === 'APPLIED' ? 1 : 0.6 }}><td>{ADJ_TYPES[a.type]}</td><td>{a.reason} — {a.approvedByBody}{a.approvalRef ? ` (${a.approvalRef})` : ''} — {ADJ_STATUS[a.status]}</td><td>{a.approvedAt}</td><td>-{a.amount}</td><td /></tr>)}
              {s.payments.map((p) => <tr key={p.id} style={{ opacity: p.status === 'VOIDED' ? 0.5 : 1 }}><td>{tr('payment2')}</td><td>{p.installmentNo ? tr('payment3', { installmentNo: p.installmentNo }) : tr('onAccount')} — {tTerm(p.method)}{p.receiptNo ? ` ${tr('receipt', { receiptNo: p.receiptNo })}` : ''}{p.late ? ` ${tr('late')}` : ''}{p.status === 'VOIDED' ? ` ${tr('cancelled2', { v0: p.voidReason ?? '' })}` : ''}</td><td>{new Date(p.paidAt).toLocaleDateString('en-GB')}</td><td>-{p.amount}</td><td /></tr>)}
            </tbody>
          </Box>
        </Card>
      ))}
      {!account.semesters.length && <Alert severity="info">{tr('thereAreNoFinancialTransactionsFor')}</Alert>}
      <Dialog open={Boolean(charge)} onClose={() => setCharge(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('addAFee2', { semester: tTerm(charge?.semester) })}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <TextField label={tr('feeDescriptionExampleRegistrationFees')} value={cf.description} onChange={(e) => setCf({ ...cf, description: e.target.value })} autoFocus />
          <TextField type="number" label={tr('amount')} value={cf.amount} onChange={(e) => setCf({ ...cf, amount: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setCharge(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!cf.description || !cf.amount} onClick={() => { const sem = charge!; setCharge(null); void run(() => financeFileApi.addCharge({ studentId: account.student.id, semesterId: sem.semesterId, kind: 'FEE', description: cf.description, amount: Number(cf.amount) }), tr('theFeeWasAdded')); }}>{tr('add')}</Button></DialogActions>
      </Dialog>
      <Dialog open={Boolean(adj)} onClose={() => setAdj(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('recordAnExemptionReduction2', { semester: tTerm(adj?.semester) })}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <Alert severity="info">{tr('recordItHereAfterTheOfficial')}</Alert>
          <TextField select label={tr('type')} value={af.type} onChange={(e) => setAf({ ...af, type: e.target.value })}>{Object.entries(ADJ_TYPES).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
          {af.type !== 'EXEMPTION_FULL' && <Box sx={{ display: 'flex', gap: 1 }}><TextField type="number" label={tr('amount')} value={af.amount} onChange={(e) => setAf({ ...af, amount: e.target.value, percent: '' })} /><TextField type="number" label={tr('orAOfTheSemesterFees')} value={af.percent} onChange={(e) => setAf({ ...af, percent: e.target.value, amount: '' })} /></Box>}
          <TextField label={tr('reason')} value={af.reason} onChange={(e) => setAf({ ...af, reason: e.target.value })} />
          <TextField label={tr('partyThatApproved')} value={af.body} onChange={(e) => setAf({ ...af, body: e.target.value })} />
          <TextField label={tr('decisionNumberReference')} value={af.ref} onChange={(e) => setAf({ ...af, ref: e.target.value })} />
          <TextField type="date" label={tr('officialApprovalDate')} slotProps={{ inputLabel: { shrink: true } }} value={af.date} onChange={(e) => setAf({ ...af, date: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setAdj(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!af.reason || !af.body || !af.date} onClick={() => { const sem = adj!; setAdj(null); void run(() => financeFileApi.requestAdjustment({ studentId: account.student.id, semesterId: sem.semesterId, type: af.type, amount: af.amount ? Number(af.amount) : undefined, percent: af.percent ? Number(af.percent) : undefined, reason: af.reason, approvedByBody: af.body, approvalRef: af.ref, approvedAt: af.date }), tr('theRequestWasRecordedAndIs')); }}>{tr('record')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

export default function AccountTab() {
  const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const search = async () => { try { setHits(await financeFileApi.searchStudents(q)); } catch (e) { setErr(accessError(e)); } };
  const open = async (id: string) => { try { setAccount(await financeFileApi.account(id)); setHits([]); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <TextField size="small" label={tr('studentsNameOrUniversityId')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search(); }} sx={{ minWidth: 280 }} />
        <Button variant="contained" disabled={q.trim().length < 2} onClick={search}>{tr('search')}</Button>
        {hits.map((h) => <Chip key={h.id} label={`${h.name} (${h.universityId})`} onClick={() => void open(h.id)} />)}
      </Card>
      {account && <AccountView account={account} staff reload={() => void open(account.student.id)} setErr={setErr} setOk={setOk} />}
    </Box>
  );
}
