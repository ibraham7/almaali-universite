import { useCallback, useEffect, useState } from 'react';
import { safeLabel } from '../../api/safeLabel';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Rating, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { procApi, VOUCHER_KIND, type SupplierLedger, type SupplierRow } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const ORDER_ST: Record<string, [string, 'warning' | 'success' | 'default']> = { OPEN: ['مفتوح', 'warning'], RECEIVED: ['مُستلَم', 'success'], CANCELLED: ['ملغى', 'default'] };
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
type Sub = 'INFO' | 'ORDERS' | 'INVOICES' | 'STATEMENT' | 'RATING' | 'FILES';
const SUBS: Array<[Sub, string]> = [['INFO', 'البيانات والعقود'], ['ORDERS', 'أوامر الشراء'], ['INVOICES', 'الفواتير'], ['STATEMENT', 'كشف الحساب'], ['RATING', 'التقييم'], ['FILES', 'المرفقات']];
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
      setForm(null); setOk('تم التسجيل.'); load();
    } catch (e) { setErr(accessError(e)); }
  };
  const rate = async () => { try { await procApi.rate(id, { scores, note }); setScores({}); setNote(''); setOk('حُفظ التقييم.'); load(); } catch (e) { setErr(accessError(e)); } };
  const setV = (k: string, v: string) => form && setForm({ ...form, v: { ...form.v, [k]: v } });
  if (!d) return <Typography color="text.secondary">{err || 'جارٍ التحميل…'}</Typography>;
  const s = d.supplier;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button onClick={onBack}>رجوع</Button><Typography sx={{ fontWeight: 800 }}>{s.name} ({s.code})</Typography><Chip size="small" label={s.category} />
        <Chip size="small" color={d.owed > 0 ? 'warning' : 'success'} label={`المستحق له: ${fmt(d.owed)}`} />
        <ToggleButtonGroup size="small" exclusive value={sub} onChange={(_, v: Sub | null) => v && setSub(v)} sx={{ flexWrap: 'wrap' }}>{SUBS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup>
      </Card>
      {sub === 'INFO' && (
        <Card sx={{ p: 2, display: 'grid', gap: 0.7 }}>
          <Typography>جهة التواصل: {s.contactName ?? '—'} — الهاتف: {s.phone ?? '—'} — البريد: {s.email ?? '—'}</Typography>
          <Typography>العنوان: {s.address ?? '—'} — الرقم الضريبي: {s.taxNo ?? '—'}</Typography>
          {s.note && <Typography color="text.secondary">{s.note}</Typography>}
          <Typography sx={{ fontWeight: 800, mt: 1 }}>العقود المرتبطة</Typography>
          {d.contracts.map((c) => <Typography key={c.id} sx={{ fontSize: 13 }}>{c.number} — {c.title} — حتى {c.endDate} — {fmt(c.value)} ({c.status})</Typography>)}
          {!d.contracts.length && <Typography color="text.secondary" sx={{ fontSize: 13 }}>لا توجد عقود.</Typography>}
        </Card>
      )}
      {sub === 'ORDERS' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box><Button variant="contained" size="small" onClick={() => setForm({ kind: 'ORDER', v: { date: today() } })}>أمر شراء جديد</Button></Box>
          <Box component="table" sx={TH}><thead><tr><th>الرقم</th><th>الوصف</th><th>القيمة</th><th>التاريخ</th><th>التسليم المتوقع</th><th>الحالة</th><th /></tr></thead>
            <tbody>{d.orders.map((o) => <tr key={o.id}><td>{o.number}</td><td>{o.description}</td><td>{fmt(o.amount)}</td><td>{o.date}</td><td>{o.expectedDate ?? '—'}</td><td><Chip size="small" label={ORDER_ST[o.status][0]} color={ORDER_ST[o.status][1]} /></td>
              <td>{o.status === 'OPEN' && <><Button size="small" onClick={() => void procApi.orderStatus(o.id, 'RECEIVED').then(load).catch((e) => setErr(accessError(e)))}>تم الاستلام</Button><Button size="small" color="error" onClick={() => void procApi.orderStatus(o.id, 'CANCELLED').then(load).catch((e) => setErr(accessError(e)))}>إلغاء</Button></>}</td></tr>)}
              {!d.orders.length && <tr><td colSpan={7}>لا توجد أوامر.</td></tr>}</tbody></Box>
        </Card>
      )}
      {sub === 'INVOICES' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box><Button variant="contained" size="small" onClick={() => setForm({ kind: 'INVOICE', v: { date: today(), category: 'مشتريات' } })}>تسجيل فاتورة</Button></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>تسجيل الفاتورة يُنشئ مستحقاً على الجامعة للمورّد. الدفع يكون بسند دفع من تبويب «السندات» على هذا المورّد، فيُخصم من المستحق.</Typography>
          <Box component="table" sx={TH}><thead><tr><th>رقم الفاتورة</th><th>الوصف</th><th>المبلغ</th><th>التاريخ</th><th>الاستحقاق</th><th>مستحق (سند)</th></tr></thead>
            <tbody>{d.invoices.map((i) => <tr key={i.id}><td>{i.invoiceNo}</td><td>{i.description}</td><td>{fmt(i.amount)}</td><td>{i.date}</td><td>{i.dueDate ?? '—'}</td><td>{i.dueVoucher ?? '—'}</td></tr>)}{!d.invoices.length && <tr><td colSpan={6}>لا توجد فواتير.</td></tr>}</tbody></Box>
        </Card>
      )}
      {sub === 'STATEMENT' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box><Button onClick={() => printTable(`كشف حساب مورّد — ${s.name} (${s.code})`, ['التاريخ', 'السند', 'النوع', 'التصنيف', 'البيان', 'المبلغ', 'الرصيد'], d.statement.lines.map((l) => [l.date, l.number, VOUCHER_KIND[l.kind as keyof typeof VOUCHER_KIND] ?? safeLabel(l.kind), l.category, l.description, l.amount, l.balance]), ['', '', '', '', 'المستحق للمورّد', '', fmt(d.owed)], ['المحاسب', 'المورّد'])}>طباعة الكشف</Button></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>الرصيد السالب = مستحق للمورّد على الجامعة.</Typography>
          <Box component="table" sx={TH}><thead><tr><th>التاريخ</th><th>السند</th><th>النوع</th><th>البيان</th><th>المبلغ</th><th>الرصيد</th></tr></thead>
            <tbody>{d.statement.lines.map((l) => <tr key={l.number}><td>{l.date}</td><td>{l.number}</td><td>{VOUCHER_KIND[l.kind as keyof typeof VOUCHER_KIND] ?? safeLabel(l.kind)}</td><td>{l.description}</td><td>{fmt(l.amount)}</td><td>{fmt(l.balance)}</td></tr>)}{!d.statement.lines.length && <tr><td colSpan={6}>لا توجد حركات.</td></tr>}</tbody></Box>
        </Card>
      )}
      {sub === 'RATING' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.2 }}>
          <Typography sx={{ fontWeight: 800 }}>تقييم جديد (من 1 إلى 5)</Typography>
          {criteria.filter((c) => c.isActive).map((c) => <Box key={c.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><Typography sx={{ minWidth: 170 }}>{c.name}</Typography><Rating value={scores[c.name] ?? 0} onChange={(_, v) => setScores({ ...scores, [c.name]: v ?? 0 })} /></Box>)}
          <TextField size="small" label="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} />
          <Box><Button variant="contained" size="small" onClick={() => void rate()}>حفظ التقييم</Button></Box>
          <Typography sx={{ fontWeight: 800, mt: 1 }}>التقييمات السابقة</Typography>
          {d.ratings.map((r) => <Typography key={r.id} sx={{ fontSize: 13 }}>{r.createdAt} — {r.average}/5 — {r.byName ?? ''} {r.note ? `— ${r.note}` : ''}</Typography>)}
          {!d.ratings.length && <Typography color="text.secondary" sx={{ fontSize: 13 }}>لا توجد تقييمات.</Typography>}
        </Card>
      )}
      {sub === 'FILES' && <Card sx={{ p: 2 }}><FilesPanel kind="suppliers" id={id} canEdit /></Card>}

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{form?.kind === 'ORDER' ? 'أمر شراء' : 'فاتورة مورّد'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          {form?.kind === 'INVOICE' && <TextField size="small" label="رقم فاتورة المورّد" value={form.v.invoiceNo ?? ''} onChange={(e) => setV('invoiceNo', e.target.value)} />}
          <TextField size="small" label="الوصف" value={form?.v.description ?? ''} onChange={(e) => setV('description', e.target.value)} />
          <TextField size="small" type="number" label="القيمة" value={form?.v.amount ?? ''} onChange={(e) => setV('amount', e.target.value)} />
          <TextField size="small" type="date" label="التاريخ" value={form?.v.date ?? ''} onChange={(e) => setV('date', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          {form?.kind === 'ORDER' && <><TextField size="small" type="date" label="موعد التسليم المتوقع" value={form.v.expectedDate ?? ''} onChange={(e) => setV('expectedDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField size="small" label="رقم طلب الشراء الداخلي (اختياري)" value={form.v.requestNumber ?? ''} onChange={(e) => setV('requestNumber', e.target.value)} /></>}
          {form?.kind === 'INVOICE' && <>
            <TextField size="small" type="date" label="تاريخ الاستحقاق" value={form.v.dueDate ?? ''} onChange={(e) => setV('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" label="تصنيف المصروف" value={form.v.category ?? ''} onChange={(e) => setV('category', e.target.value)} />
            <TextField size="small" select label="مرتبطة بأمر شراء (اختياري)" value={form.v.orderId ?? ''} onChange={(e) => setV('orderId', e.target.value)}><MenuItem value="">—</MenuItem>{d.orders.map((o) => <MenuItem key={o.id} value={o.id}>{o.number} — {o.description}</MenuItem>)}</TextField></>}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)}>إلغاء</Button><Button variant="contained" onClick={() => void submit()}>حفظ</Button></DialogActions>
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
        <TextField size="small" label="بحث (اسم/رمز/جهة تواصل)" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 220 }} />
        <TextField size="small" select label="التصنيف" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} sx={{ minWidth: 170 }}><MenuItem value="">الكل</MenuItem>{cats.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ id: null, v: {} })}>إضافة مورّد</Button>
        <Button onClick={() => { setCrit(true); void loadCrit(); }}>معايير التقييم</Button>
      </Card>
      <Card sx={{ p: 2, overflowX: 'auto' }}>
        <Box component="table" sx={TH}><thead><tr><th>الرمز</th><th>المورّد</th><th>التصنيف</th><th>الهاتف</th><th>المستحق له</th><th>التقييم</th><th /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td>{r.code}</td><td>{r.name}{!r.isActive && <Chip size="small" label="معطّل" sx={{ ml: 1 }} />}</td><td>{r.category}</td><td>{r.phone ?? '—'}</td><td>{fmt(r.owed)}</td><td>{r.rating === null ? '—' : `${r.rating}/5 (${r.ratingCount})`}</td>
            <td><Button size="small" onClick={() => setOpen(r.id)}>فتح</Button><Button size="small" onClick={() => setDlg({ id: r.id, v: { name: r.name, category: r.category, contactName: r.contactName ?? '', phone: r.phone ?? '', email: r.email ?? '', address: r.address ?? '', taxNo: r.taxNo ?? '', note: r.note ?? '' } })}>تعديل</Button></td></tr>)}
            {!rows.length && <tr><td colSpan={7}>لا يوجد موردون.</td></tr>}</tbody></Box>
      </Card>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg?.id ? 'تعديل مورّد' : 'إضافة مورّد'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label="اسم المورّد" value={dlg?.v.name ?? ''} onChange={(e) => setV('name', e.target.value)} />
          <TextField size="small" select label="التصنيف" value={dlg?.v.category ?? ''} onChange={(e) => setV('category', e.target.value)}>{cats.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
          <TextField size="small" label="جهة التواصل" value={dlg?.v.contactName ?? ''} onChange={(e) => setV('contactName', e.target.value)} />
          <TextField size="small" label="الهاتف" value={dlg?.v.phone ?? ''} onChange={(e) => setV('phone', e.target.value)} />
          <TextField size="small" label="البريد" value={dlg?.v.email ?? ''} onChange={(e) => setV('email', e.target.value)} />
          <TextField size="small" label="الرقم الضريبي" value={dlg?.v.taxNo ?? ''} onChange={(e) => setV('taxNo', e.target.value)} />
          <TextField size="small" label="العنوان" value={dlg?.v.address ?? ''} onChange={(e) => setV('address', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" label="ملاحظة" value={dlg?.v.note ?? ''} onChange={(e) => setV('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
      </Dialog>
      <Dialog open={crit} onClose={() => { setCrit(false); }} fullWidth maxWidth="xs">
        <DialogTitle>معايير تقييم الموردين</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1, pt: '12px !important' }}>
          {criteria.map((c) => <Box key={c.id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><Typography>{c.name}</Typography><Button size="small" color={c.isActive ? 'error' : 'primary'} onClick={() => void procApi.saveCriterion({ id: c.id, name: c.name, isActive: !c.isActive }).then(loadCrit).catch((e) => setErr(accessError(e)))}>{c.isActive ? 'تعطيل' : 'تفعيل'}</Button></Box>)}
          <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth label="معيار جديد" value={newCrit} onChange={(e) => setNewCrit(e.target.value)} /><Button variant="outlined" onClick={() => void procApi.saveCriterion({ name: newCrit }).then(() => { setNewCrit(''); return loadCrit(); }).catch((e) => setErr(accessError(e)))}>إضافة</Button></Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setCrit(false)}>إغلاق</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
