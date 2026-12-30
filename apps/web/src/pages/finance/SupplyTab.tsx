import { tr } from './i18n';
import { start, tc } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Card, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { financeFileApi, voucherApi, semLabel, type Cashbox, type FinSemester, type SupplyList } from '../../api/finance';
import { printSupply } from './voucherPrint';

export default function SupplyTab({ semesters }: { semesters: FinSemester[] }) {
  const [f, setF] = useState({ semesterId: '', installmentNo: '', from: '', to: '', cashboxId: '' });
  const [boxes, setBoxes] = useState<Cashbox[]>([]); const [data, setData] = useState<SupplyList | null>(null); const [err, setErr] = useState('');
  useEffect(() => { financeFileApi.cashboxes().then(setBoxes).catch(() => undefined); }, []);
  const show = async () => { setErr(''); try { setData(await voucherApi.supply({ semesterId: f.semesterId || undefined, installmentNo: f.installmentNo || undefined, from: f.from || undefined, to: f.to || undefined, cashboxId: f.cashboxId || undefined })); } catch (e) { setErr(accessError(e)); } };
  const title = [semesters.find((s) => s.id === f.semesterId) ? semLabel(semesters.find((s) => s.id === f.semesterId)!) : tr('allSemesters'), f.installmentNo ? tr('payment3', { installmentNo: f.installmentNo }) : '', f.from || f.to ? `${f.from || '…'} → ${f.to || '…'}` : ''].filter(Boolean).join(' — ');
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" select label={tr('semester')} value={f.semesterId} onChange={(e) => setF({ ...f, semesterId: e.target.value })} sx={{ minWidth: 260 }}><MenuItem value="">{tc('all')}</MenuItem>{semesters.map((s) => <MenuItem key={s.id} value={s.id}>{semLabel(s)}</MenuItem>)}</TextField>
        <TextField size="small" label={tr('paymentNumber')} type="number" value={f.installmentNo} onChange={(e) => setF({ ...f, installmentNo: e.target.value })} sx={{ width: 110 }} />
        <TextField size="small" type="date" label={tr('from2')} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label={tr('to2')} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" select label={tr('cashbox')} value={f.cashboxId} onChange={(e) => setF({ ...f, cashboxId: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">{tc('all')}</MenuItem>{boxes.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => void show()}>{tr('showTheList')}</Button>
        {data && <Button onClick={() => printSupply(data, title)}>{tr('printTheSupplyList')}</Button>}
      </Card>
      {data && (
        <Card sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('studentsWhoPaidPaymentsTotal', { count: data.count, total: data.total })}</Typography>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
            <thead><tr><th>#</th><th>{tr('universityId')}</th><th>{tr('name')}</th><th>{tr('payment4')}</th><th>{tr('amount')}</th><th>{tr('date')}</th><th>{tr('receipt2')}</th><th>{tr('cashbox')}</th></tr></thead>
            <tbody>{data.rows.map((r) => <tr key={r.n}><td>{r.n}</td><td>{r.universityId}</td><td>{r.name}</td><td>{r.installmentNo || tr('onAccount')}</td><td>{r.amount}</td><td>{r.paidAt}</td><td>{r.receiptNo}</td><td>{r.cashbox}</td></tr>)}{!data.rows.length && <tr><td colSpan={8}>{tr('thereAreNoMatchingPayments')}</td></tr>}</tbody>
          </Box>
        </Card>
      )}
    </Box>
  );
}
