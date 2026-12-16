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
  const title = [semesters.find((s) => s.id === f.semesterId) ? semLabel(semesters.find((s) => s.id === f.semesterId)!) : 'كل الفصول', f.installmentNo ? `الدفعة ${f.installmentNo}` : '', f.from || f.to ? `${f.from || '…'} → ${f.to || '…'}` : ''].filter(Boolean).join(' — ');
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" select label="الفصل" value={f.semesterId} onChange={(e) => setF({ ...f, semesterId: e.target.value })} sx={{ minWidth: 260 }}><MenuItem value="">الكل</MenuItem>{semesters.map((s) => <MenuItem key={s.id} value={s.id}>{semLabel(s)}</MenuItem>)}</TextField>
        <TextField size="small" label="رقم الدفعة" type="number" value={f.installmentNo} onChange={(e) => setF({ ...f, installmentNo: e.target.value })} sx={{ width: 110 }} />
        <TextField size="small" type="date" label="من" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="إلى" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" select label="الصندوق" value={f.cashboxId} onChange={(e) => setF({ ...f, cashboxId: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">الكل</MenuItem>{boxes.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => void show()}>عرض القائمة</Button>
        {data && <Button onClick={() => printSupply(data, title)}>طباعة قائمة التوريد</Button>}
      </Card>
      {data && (
        <Card sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>الطلاب المسددون: {data.count} دفعة — الإجمالي {data.total}</Typography>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
            <thead><tr><th>#</th><th>الرقم الجامعي</th><th>الاسم</th><th>الدفعة</th><th>المبلغ</th><th>التاريخ</th><th>الوصل</th><th>الصندوق</th></tr></thead>
            <tbody>{data.rows.map((r) => <tr key={r.n}><td>{r.n}</td><td>{r.universityId}</td><td>{r.name}</td><td>{r.installmentNo || 'على الحساب'}</td><td>{r.amount}</td><td>{r.paidAt}</td><td>{r.receiptNo}</td><td>{r.cashbox}</td></tr>)}{!data.rows.length && <tr><td colSpan={8}>لا مدفوعات مطابقة.</td></tr>}</tbody>
          </Box>
        </Card>
      )}
    </Box>
  );
}
