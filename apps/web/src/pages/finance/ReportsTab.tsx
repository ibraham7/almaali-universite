import { tr } from './i18n';
import { start, tc, tTerm } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { financeFileApi, PAY_METHODS, semLabel, type CashboxReport, type Cashbox, type CollectionReport, type DistRow, type FinSemester, type Summary } from '../../api/finance';

const Stat = ({ label, value, tone }: { label: string; value: number | string; tone?: 'error' | 'success' | 'warning' }) => (
  <Card sx={{ p: 2, minWidth: 170, flex: 1 }}><Typography variant="body2" color="text.secondary">{label}</Typography><Typography sx={{ fontSize: 24, fontWeight: 800 }} color={tone ? `${tone}.main` : undefined}>{value}</Typography></Card>
);
const Dist = ({ title, rows }: { title: string; rows: DistRow[] }) => (
  <Card sx={{ p: 1.5 }}>
    <Typography sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
    <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
      <thead><tr><th>{tr('name')}</th><th>{tr('due4')}</th><th>{tr('collected')}</th><th>{tr('exemptions')}</th><th>{tr('remaining')}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><td>{tTerm(r.name)}</td><td>{r.due}</td><td>{r.collected}</td><td>{r.adjusted}</td><td>{r.balance}</td></tr>)}{!rows.length && <tr><td colSpan={5}>{tr('noData')}</td></tr>}</tbody>
    </Box>
  </Card>
);
const csv = (name: string, head: string[], lines: Array<Array<string | number>>) => {
  const body = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
};

export default function ReportsTab({ semesters }: { semesters: FinSemester[] }) {
  const [semesterId, setSemesterId] = useState('');
  const [sum, setSum] = useState<Summary | null>(null);
  const [col, setCol] = useState<CollectionReport | null>(null);
  const [box, setBox] = useState<CashboxReport | null>(null);
  const [boxes, setBoxes] = useState<Cashbox[]>([]);
  const [f, setF] = useState({ from: '', to: '', cashboxId: '', method: '' });
  const [newBox, setNewBox] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    financeFileApi.summary({ semesterId: semesterId || undefined }).then(setSum).catch((e) => setErr(accessError(e)));
    financeFileApi.collection({ semesterId: semesterId || undefined, from: f.from || undefined, to: f.to || undefined, cashboxId: f.cashboxId || undefined, method: f.method || undefined }).then(setCol).catch(() => undefined);
    financeFileApi.cashboxReport({ from: f.from || undefined, to: f.to || undefined }).then(setBox).catch(() => undefined);
  }, [semesterId, f]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { financeFileApi.cashboxes().then(setBoxes).catch(() => undefined); }, []);
  const addBox = async () => { try { await financeFileApi.createCashbox(newBox); setNewBox(''); setBoxes(await financeFileApi.cashboxes()); } catch (e) { setErr(accessError(e)); } };
  const toggle = async (id: string) => { try { await financeFileApi.toggleCashbox(id); setBoxes(await financeFileApi.cashboxes()); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField select size="small" label={tr('semester')} value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: 260 }}>
          <MenuItem value="">{tr('allSemesters')}</MenuItem>{semesters.map((s) => <MenuItem key={s.id} value={s.id}>{semLabel(s)}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label={tr('from2')} slotProps={{ inputLabel: { shrink: true } }} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <TextField size="small" type="date" label={tr('to2')} slotProps={{ inputLabel: { shrink: true } }} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <TextField select size="small" label={tr('cashbox')} value={f.cashboxId} onChange={(e) => setF({ ...f, cashboxId: e.target.value })} sx={{ minWidth: 150 }}><MenuItem value="">{tc('all')}</MenuItem>{boxes.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>
        <TextField select size="small" label={tr('paymentMethod2')} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} sx={{ minWidth: 150 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(PAY_METHODS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
      </Card>
      {sum && (
        <>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <Stat label={tr('totalFeesDue')} value={sum.totals.due} /><Stat label={tr('totalCollected')} value={sum.totals.collected} tone="success" />
            <Stat label={tr('totalRemainingBalances')} value={sum.totals.outstanding} tone="error" /><Stat label={tr('overdueStudents', { overdueStudents: sum.totals.overdueStudents })} value={sum.totals.overdue} tone="warning" />
            <Stat label={tr('approvedExemptionsAndReductions')} value={sum.totals.adjusted} />
          </Box>
          <Dist title={tr('bySemester')} rows={sum.bySemester} /><Dist title={tr('byCollege')} rows={sum.byCollege} /><Dist title={tr('byDepartment')} rows={sum.byDepartment} /><Dist title={tr('byProgram')} rows={sum.byProgram} />
        </>
      )}
      <Card sx={{ p: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
          <Typography sx={{ fontWeight: 800 }}>{tr('collectionReport')}</Typography>
          {col && <><Chip size="small" color="success" label={tr('payments2', { count: col.count, total: col.total })} />{col.byMethod.map((m) => <Chip key={m.method} size="small" variant="outlined" label={`${tTerm(m.method)}: ${m.total}`} />)}{col.voided > 0 && <Chip size="small" label={tr('cancelled7', { voided: col.voided })} />}</>}
          {col && <Button size="small" onClick={() => csv('collection.csv', [tr('receipt2'), tr('date'), tr('universityId'), tc('student'), tr('semester'), tr('payment4'), tr('amount'), tr('method'), tr('cashbox'), tr('status')], col.rows.map((r) => [r.receiptNo ?? '', r.paidAt.slice(0, 10), r.universityId, r.studentName, r.semester, r.installmentNo || tr('onAccount'), r.amount, r.method, r.cashbox, r.status === 'ACTIVE' ? tr('active2') : tr('cancelled3')]))}>{tr('exportCsv')}</Button>}
        </Box>
        <Box sx={{ maxHeight: 320, overflow: 'auto' }}>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
            <thead><tr><th>{tr('receipt2')}</th><th>{tr('date')}</th><th>{tc('student')}</th><th>{tr('payment4')}</th><th>{tr('amount')}</th><th>{tr('method')}</th><th>{tr('cashbox')}</th></tr></thead>
            <tbody>{col?.rows.map((r) => <tr key={r.id} style={{ opacity: r.status === 'ACTIVE' ? 1 : 0.5 }}><td>{r.receiptNo}</td><td>{r.paidAt.slice(0, 10)}</td><td>{r.studentName} ({r.universityId})</td><td>{r.installmentNo || tr('onAccount')}</td><td>{r.amount}</td><td>{tTerm(r.method)}</td><td>{r.cashbox}</td></tr>)}</tbody>
          </Box>
        </Box>
      </Card>
      <Card sx={{ p: 1.5 }}>
        <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('cashboxesAndTheirMovements')}</Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
          {boxes.map((b) => <Chip key={b.id} label={b.name} color={b.isActive ? 'primary' : 'default'} onClick={() => void toggle(b.id)} title={tr('activateDeactivate')} />)}
          <TextField size="small" label={tr('newCashbox')} value={newBox} onChange={(e) => setNewBox(e.target.value)} /><Button size="small" disabled={!newBox.trim()} onClick={addBox}>{tr('add')}</Button>
        </Box>
        {box && <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
          <thead><tr><th>{tr('cashbox')}</th><th>{tr('today')}</th><th>{tr('received3')}</th><th>{tr('paid6')}</th><th>{tr('numberOfTransactions')}</th><th>{tr('cancelled8')}</th></tr></thead>
          <tbody>{box.rows.map((r) => <tr key={`${r.cashbox}${r.day}`}><td>{r.cashbox}</td><td>{r.day}</td><td>{r.received}</td><td>{r.paid}</td><td>{r.count}</td><td>{r.voided}</td></tr>)}{box.totals.map((t) => <tr key={t.cashbox}><td colSpan={2}><b>{tr('totalOf', { cashbox: t.cashbox })}</b></td><td colSpan={4}><b>{tr('receivedPaidBalance', { received: t.received, paid: t.paid, balance: t.balance })}</b></td></tr>)}</tbody>
        </Box>}
      </Card>
    </Box>
  );
}
