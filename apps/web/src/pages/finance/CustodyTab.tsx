import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { custodyApi, type CustodyOptions, type CustodyRow } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
const STATUS = { OPEN: 'مفتوحة', SETTLED: 'مسوّاة', CANCELLED: 'ملغاة' } as const;
const EMPTY = { kind: 'CASH', partyId: '', purpose: '', amount: '', dueDate: '', cashboxId: '', method: 'CASH' };

function DueChip({ c }: { c: CustodyRow }) {
  if (c.due.state === 'OVERDUE') return <Chip size="small" color="error" label={`متأخرة ${-c.due.daysLeft} يوم`} />;
  if (c.due.state === 'SOON') return <Chip size="small" color="warning" label={c.due.daysLeft === 0 ? 'اليوم' : `خلال ${c.due.daysLeft} يوم`} />;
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
  const issue = async () => { if (!form) return; setErr(''); try { const c = await custodyApi.issue({ ...form, amount: Number(form.amount) }); setForm(null); setOk(`صُرفت العهدة ${c.number} (سند ${c.issueVoucherNumber}).`); load(); } catch (e) { setErr(accessError(e)); } };
  const settle = async () => { if (!det) return; setErr(''); try { const r = await custodyApi.settle(det.id, { spent: Number(st.spent || 0), returned: Number(st.returned || 0), note: st.note }); setOk(`سُوّيت العهدة: ${r.notes.join('، ') || 'بلا فروق'}.`); setDet(null); load(); } catch (e) { setErr(accessError(e)); } };
  const cancel = async () => { if (!det) return; const n = window.prompt('سبب الإلغاء؟')?.trim(); if (!n) return; try { await custodyApi.cancel(det.id, n); setOk('أُلغيت العهدة وأُلغي سند صرفها.'); setDet(null); load(); } catch (e) { setErr(accessError(e)); } };
  const openDet = (c: CustodyRow) => { setSt({ spent: '', returned: '', note: '' }); setDet(c); };
  const print = () => data && printTable('كشف العهد المالية', ['الرقم', 'النوع', 'المستلم', 'الغرض', 'المبلغ', 'موعد التسوية', 'الحالة', 'المصروف', 'المُرجَع', 'العجز'], data.rows.map((r) => [r.number, r.kindLabel, r.partyName, r.purpose, r.amount, r.dueDate.slice(0, 10), STATUS[r.status], r.spent, r.returned, r.shortage]), ['المجموع المفتوح', '', '', '', data.totals.openAmount, '', '', '', '', ''], ['المحاسب', 'المدير المالي']);
  const leftover = det ? Math.round((det.amount - Number(st.spent || 0) - Number(st.returned || 0)) * 100) / 100 : 0;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      {data && data.totals.overdueCount > 0 && <Alert severity="error">{data.totals.overdueCount} عهدة تجاوزت موعد تسويتها بقيمة {fmt(data.totals.overdueAmount)}.</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" select label="الحالة" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} sx={{ minWidth: 130 }}><MenuItem value="">الكل</MenuItem>{(Object.keys(STATUS) as Array<keyof typeof STATUS>).map((k) => <MenuItem key={k} value={k}>{STATUS[k]}</MenuItem>)}</TextField>
        <TextField size="small" label="بحث" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} />
        <FormControlLabel control={<Switch checked={f.overdue} onChange={(e) => setF({ ...f, overdue: e.target.checked })} />} label="المتأخرة فقط" />
        <Button variant="contained" onClick={() => setForm({ ...EMPTY, cashboxId: opts?.cashboxes[0]?.id ?? '' })}>صرف عهدة</Button><Button onClick={print}>طباعة</Button>
        {data && <Typography sx={{ fontSize: 13 }}>المفتوحة: {data.totals.openCount} بقيمة {fmt(data.totals.openAmount)}</Typography>}
      </Card>
      <Card sx={{ p: 2, overflowX: 'auto' }}>
        <Box component="table" sx={TH}><thead><tr><th>الرقم</th><th>النوع</th><th>المستلم</th><th>الغرض</th><th>المبلغ</th><th>موعد التسوية</th><th>الحالة</th><th /></tr></thead>
          <tbody>{data?.rows.map((c) => <tr key={c.id}><td>{c.number}</td><td>{c.kindLabel}</td><td>{c.partyName}</td><td>{c.purpose}</td><td>{fmt(c.amount)}</td><td>{c.dueDate.slice(0, 10)} <DueChip c={c} /></td><td>{STATUS[c.status]}</td><td><Button size="small" onClick={() => openDet(c)}>فتح</Button></td></tr>)}{data && !data.rows.length && <tr><td colSpan={8}>لا توجد عهد.</td></tr>}</tbody></Box>
      </Card>

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="xs">
        <DialogTitle>صرف عهدة</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField select size="small" label="النوع" value={form?.kind ?? ''} onChange={(e) => set('kind', e.target.value)}>{opts?.kinds.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}</TextField>
          <TextField select size="small" label="المستلم (موظف/مدرس)" value={form?.partyId ?? ''} onChange={(e) => set('partyId', e.target.value)}>{opts?.parties.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
          <TextField size="small" label="الغرض" value={form?.purpose ?? ''} onChange={(e) => set('purpose', e.target.value)} />
          <TextField size="small" type="number" label="المبلغ" value={form?.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
          <TextField size="small" type="date" label="موعد التسوية" value={form?.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select size="small" label="الصندوق" value={form?.cashboxId ?? ''} onChange={(e) => set('cashboxId', e.target.value)}>{opts?.cashboxes.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)}>إلغاء</Button><Button variant="contained" onClick={() => void issue()}>صرف</Button></DialogActions>
      </Dialog>

      <Dialog open={!!det} onClose={() => setDet(null)} fullWidth maxWidth="sm">
        {det && (
          <>
            <DialogTitle>{det.number} — {det.kindLabel} <Chip size="small" label={STATUS[det.status]} /> <DueChip c={det} /></DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
              <Typography>المستلم: <b>{det.partyName}</b> — المبلغ {fmt(det.amount)} — سند الصرف {det.issueVoucherNumber ?? '—'}</Typography>
              <Typography>{det.purpose}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>موعد التسوية: {det.dueDate.slice(0, 10)}</Typography>
              {det.status === 'SETTLED' && <Typography>التسوية: مصروف {fmt(det.spent)} — مُرجَع {fmt(det.returned)} — عجز {fmt(det.shortage)} — مستحق للموظف {fmt(det.overspend)} ({det.settledByName})</Typography>}
              {det.status === 'CANCELLED' && <Typography color="text.secondary">ملغاة: {det.settleNote}</Typography>}
              <Typography sx={{ fontWeight: 800 }}>فواتير ومستندات الصرف</Typography>
              <FilesPanel kind="custody" id={det.id} canEdit={det.status === 'OPEN'} />
              {det.status === 'OPEN' && (
                <Card variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }}>
                  <Typography sx={{ fontWeight: 800 }}>تسوية العهدة</Typography>
                  <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth type="number" label="المصروف بالفواتير" value={st.spent} onChange={(e) => setSt({ ...st, spent: e.target.value })} /><TextField size="small" fullWidth type="number" label="المُرجَع للصندوق" value={st.returned} onChange={(e) => setSt({ ...st, returned: e.target.value })} /></Box>
                  <Typography color={leftover > 0 ? 'error' : 'text.secondary'} sx={{ fontSize: 13 }}>{leftover > 0 ? `عجز ${fmt(leftover)} يُسجَّل على الموظف` : leftover < 0 && Number(st.returned || 0) === 0 ? `مستحق للموظف ${fmt(-leftover)}` : 'لا فرق'}</Typography>
                  <TextField size="small" label="ملاحظة" value={st.note} onChange={(e) => setSt({ ...st, note: e.target.value })} />
                  <Button variant="contained" onClick={() => void settle()}>تسوية</Button>
                </Card>
              )}
            </DialogContent>
            <DialogActions>{det.status === 'OPEN' && <Button color="warning" onClick={() => void cancel()}>إلغاء العهدة</Button>}<Button onClick={() => setDet(null)}>إغلاق</Button></DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}
