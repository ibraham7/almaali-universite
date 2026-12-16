import { useCallback, useEffect, useState } from 'react';
import { Autocomplete, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { financeFileApi, orderApi, voucherApi, ORDER_STATUS, type Cashbox, type Party, type PayOrder } from '../../api/finance';
import { printOrder } from './voucherPrint';

export default function OrdersTab() {
  const [rows, setRows] = useState<PayOrder[]>([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(0);
  const [status, setStatus] = useState(''); const [kind, setKind] = useState('');
  const [kinds, setKinds] = useState<Array<{ value: string; label: string }>>([]); const [parties, setParties] = useState<Party[]>([]); const [boxes, setBoxes] = useState<Cashbox[]>([]);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [f, setF] = useState<{ kind: string; ids: Party[]; amount: string; reason: string } | null>(null);
  const [pay, setPay] = useState<PayOrder | null>(null); const [payF, setPayF] = useState({ cashboxId: '', method: 'CASH' });
  const [note, setNote] = useState<{ o: PayOrder; act: 'reject' | 'void' } | null>(null); const [noteText, setNoteText] = useState('');
  const load = useCallback(() => { orderApi.list({ status: status || undefined, kind: kind || undefined, page }).then((d) => { setRows(d.rows); setTotal(d.total); }).catch((e) => setErr(accessError(e))); }, [status, kind, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    orderApi.kinds().then(setKinds).catch(() => undefined);
    voucherApi.parties({}).then((p) => setParties(p.filter((x) => ['EMPLOYEE', 'TEACHER'].includes(x.kind) && x.isActive))).catch(() => undefined);
    financeFileApi.cashboxes().then(setBoxes).catch(() => undefined);
  }, []);
  const run = async (fn: () => Promise<unknown>, msg: string) => { setErr(''); try { await fn(); setOk(msg); load(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="contained" onClick={() => setF({ kind: kinds[0]?.value ?? '', ids: [], amount: '', reason: '' })}>أمر صرف جديد (منحة / مكافأة)</Button>
          <TextField size="small" select label="الحالة" value={status} onChange={(e) => { setPage(0); setStatus(e.target.value); }} sx={{ minWidth: 190 }}><MenuItem value="">الكل</MenuItem>{Object.entries(ORDER_STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
          <TextField size="small" select label="النوع" value={kind} onChange={(e) => { setPage(0); setKind(e.target.value); }} sx={{ minWidth: 150 }}><MenuItem value="">الكل</MenuItem>{kinds.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}</TextField>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.7 }}>الأمر لا يُصرف قبل «تفعيل الإدارة»، ولا يفعّله من أنشأه. عند الصرف يصدر سند دفع تلقائياً.</Typography>
      </Card>
      <Stack spacing={1}>
        {rows.map((o) => (
          <Card key={o.id} sx={{ p: 1.8 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 800 }}>{o.kindLabel} — {o.partyName} — {o.amount} <Typography component="span" variant="caption" color="text.secondary">({o.number})</Typography></Typography>
              <Chip size="small" color={ORDER_STATUS[o.status][1]} label={ORDER_STATUS[o.status][0]} />
            </Box>
            <Typography variant="body2" color="text.secondary">{o.reason}{o.decisionNote ? ` — ${o.decisionNote}` : ''}{o.voucherNumber ? ` — سند الدفع ${o.voucherNumber}` : ''}</Typography>
            <Box sx={{ display: 'flex', gap: 1, mt: 0.7, flexWrap: 'wrap' }}>
              {o.status === 'PENDING' && <><Button size="small" variant="contained" color="success" onClick={() => void run(() => orderApi.activate(o.id), 'فُعّل الأمر.')}>تفعيل (موافقة الإدارة)</Button><Button size="small" color="error" onClick={() => { setNote({ o, act: 'reject' }); setNoteText(''); }}>رفض</Button></>}
              {o.status === 'ACTIVATED' && <Button size="small" variant="contained" onClick={() => { setPay(o); setPayF({ cashboxId: '', method: 'CASH' }); }}>صرف</Button>}
              {(o.status === 'PENDING' || o.status === 'ACTIVATED') && <Button size="small" onClick={() => { setNote({ o, act: 'void' }); setNoteText(''); }}>إلغاء الأمر</Button>}
              <Button size="small" onClick={() => printOrder(o)}>طباعة</Button>
            </Box>
          </Card>
        ))}
        {!rows.length && <Typography color="text.secondary">لا توجد أوامر صرف.</Typography>}
      </Stack>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Button size="small" disabled={page === 0} onClick={() => setPage(page - 1)}>السابق</Button><Typography variant="caption">{total} أمر — صفحة {page + 1}</Typography><Button size="small" disabled={(page + 1) * 25 >= total} onClick={() => setPage(page + 1)}>التالي</Button></Box>
      <Dialog open={!!f} onClose={() => setF(null)} fullWidth maxWidth="sm">
        <DialogTitle>أمر صرف جديد</DialogTitle>
        {f && <DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}>
          <TextField select label="النوع" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{kinds.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}</TextField>
          <Autocomplete multiple options={parties} value={f.ids} onChange={(_, v) => setF({ ...f, ids: v })} getOptionLabel={(p) => p.name} renderInput={(params) => <TextField {...params} label="المستفيدون (موظفون/مدرسون)" />} />
          <Box><Button size="small" onClick={() => setF({ ...f, ids: parties })}>تحديد الجميع ({parties.length})</Button><Button size="small" onClick={() => setF({ ...f, ids: [] })}>مسح</Button></Box>
          <TextField label="المبلغ لكل مستفيد" type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <TextField label="السبب/البيان" multiline minRows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        </Stack></DialogContent>}
        <DialogActions><Button onClick={() => setF(null)}>إلغاء</Button><Button variant="contained" disabled={!f?.ids.length || !f?.amount || !f?.reason.trim()} onClick={() => f && void run(async () => { await orderApi.create({ kind: f.kind, partyIds: f.ids.map((p) => p.id), amount: Number(f.amount), reason: f.reason }); setF(null); }, 'أُنشئت أوامر الصرف وتنتظر تفعيل الإدارة.')}>إنشاء</Button></DialogActions>
      </Dialog>
      <Dialog open={!!pay} onClose={() => setPay(null)} fullWidth maxWidth="xs">
        <DialogTitle>صرف {pay?.number}</DialogTitle>
        <DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}>
          <TextField select label="الصندوق" value={payF.cashboxId} onChange={(e) => setPayF({ ...payF, cashboxId: e.target.value })}><MenuItem value="">—</MenuItem>{boxes.filter((b) => b.isActive).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>
          <TextField select label="طريقة الدفع" value={payF.method} onChange={(e) => setPayF({ ...payF, method: e.target.value })}><MenuItem value="CASH">نقداً</MenuItem><MenuItem value="TRANSFER">حوالة</MenuItem><MenuItem value="CHEQUE">شيك</MenuItem></TextField>
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setPay(null)}>إلغاء</Button><Button variant="contained" onClick={() => pay && void run(async () => { await orderApi.pay(pay.id, { cashboxId: payF.cashboxId || undefined, method: payF.method }); setPay(null); }, 'تم الصرف وصدر سند الدفع.')}>تأكيد الصرف</Button></DialogActions>
      </Dialog>
      <Dialog open={!!note} onClose={() => setNote(null)} fullWidth maxWidth="xs">
        <DialogTitle>{note?.act === 'reject' ? 'سبب الرفض' : 'سبب الإلغاء'}</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth multiline minRows={2} sx={{ mt: 1 }} value={noteText} onChange={(e) => setNoteText(e.target.value)} /></DialogContent>
        <DialogActions><Button onClick={() => setNote(null)}>رجوع</Button><Button color="error" variant="contained" disabled={!noteText.trim()} onClick={() => note && void run(async () => { await (note.act === 'reject' ? orderApi.reject(note.o.id, noteText) : orderApi.void(note.o.id, noteText)); setNote(null); }, 'تم.')}>تأكيد</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
