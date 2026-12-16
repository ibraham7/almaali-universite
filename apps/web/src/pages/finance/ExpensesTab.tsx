import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { expenseApi, type ExpenseDetail, type ExpenseGroup, type ExpenseOptions, type ExpenseReport, type ExpenseRow, type ExpenseStatus } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';

const STATUS: Record<ExpenseStatus, [string, 'default' | 'warning' | 'info' | 'success' | 'error']> = { PENDING: ['بانتظار الاعتماد', 'warning'], APPROVED: ['معتمد', 'info'], PAID: ['مصروف', 'success'], REJECTED: ['مرفوض', 'error'], CANCELLED: ['ملغى', 'default'] };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
const EMPTY = { type: 'OPERATIONAL', category: '', unitId: '', partyId: '', beneficiaryName: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10), dueDate: '', invoiceNo: '', description: '' };

function Group({ title, rows }: { title: string; rows: ExpenseGroup[] }) {
  return (
    <Card sx={{ p: 2, overflowX: 'auto' }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
      <Box component="table" sx={TH}><thead><tr><th>البند</th><th>العدد</th><th>الإجمالي</th><th>المصروف</th><th>المستحق</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.count}</td><td>{fmt(r.amount)}</td><td>{fmt(r.paid)}</td><td>{fmt(r.due)}</td></tr>)}{!rows.length && <tr><td colSpan={5}>لا بيانات.</td></tr>}</tbody></Box>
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
    try { const e = await expenseApi.create({ ...form, amount: Number(form.amount), unitId: form.unitId || undefined, partyId: form.partyId || undefined, dueDate: form.dueDate || undefined }); setForm(null); setOk(`سُجّل المصروف ${e.number}. يمكنك إرفاق الفاتورة من تفاصيله.`); load(); await open(e.id); } catch (e) { setErr(accessError(e)); }
  };
  const doPay = () => det && act(async () => { try { await expenseApi.pay(det.id, { amount: pay.amount === '' ? undefined : Number(pay.amount), cashboxId: pay.cashboxId, method: pay.method, overBudget: pay.overBudget || undefined }); } catch (e) { const m = accessError(e); if (m.includes('يتجاوز سقف') && window.confirm(`${m}\n\nصرف رغم التجاوز (يتطلب صلاحية اعتماد الموازنة)؟`)) await expenseApi.pay(det.id, { amount: pay.amount === '' ? undefined : Number(pay.amount), cashboxId: pay.cashboxId, method: pay.method, overBudget: true }); else throw e; } }, 'تم الصرف وصدر سند الدفع.');
  const ask = (q: string) => window.prompt(q)?.trim() || '';

  const printList = () => printTable('سجل المصروفات', ['الرقم', 'النوع', 'التصنيف', 'الوحدة', 'المستفيد', 'الإجمالي', 'المصروف', 'المتبقي', 'الاستحقاق', 'الحالة'], data.rows.map((r) => [r.number, r.typeLabel, r.category, r.unitName ?? '', r.beneficiaryName, r.amount, r.paidAmount, r.remaining, r.dueDate?.slice(0, 10) ?? '', STATUS[r.status][0]]), undefined, ['مقدّم الطلب', 'المعتمد', 'المنفّذ']);
  const printRep = () => { if (!rep) return; const g = (t: string, rs: ExpenseGroup[]) => rs.map((r) => [t, r.name, r.count, r.amount, r.paid, r.due]); printTable('تقرير المصروفات', ['المحور', 'البند', 'العدد', 'الإجمالي', 'المصروف', 'المستحق'], [...g('النوع', rep.byType), ...g('الوحدة', rep.byUnit), ...g('التصنيف', rep.byCategory), ...g('المستفيد', rep.byBeneficiary), ...g('الشهر', rep.byMonth)], ['الإجمالي', '', rep.totals.count, rep.totals.amount, rep.totals.paid, rep.totals.due], ['المحاسب', 'المدير المالي', 'رئيس الجامعة']); };
  const set = (k: keyof typeof EMPTY, v: string) => setForm((p) => (p ? { ...p, [k]: v } : p));

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: 'LIST' | 'REPORT' | null) => v && setView(v)}><ToggleButton value="LIST">سجل المصروفات</ToggleButton><ToggleButton value="REPORT">التقارير</ToggleButton></ToggleButtonGroup>
        {view === 'LIST' && <><TextField size="small" select label="الحالة" value={f.status} onChange={(e) => { setPage(0); setF({ ...f, status: e.target.value }); }} sx={{ minWidth: 130 }}><MenuItem value="">الكل</MenuItem>{(Object.keys(STATUS) as ExpenseStatus[]).map((s) => <MenuItem key={s} value={s}>{STATUS[s][0]}</MenuItem>)}</TextField></>}
        <TextField size="small" select label="النوع" value={f.type} onChange={(e) => { setPage(0); setF({ ...f, type: e.target.value }); }} sx={{ minWidth: 120 }}><MenuItem value="">الكل</MenuItem>{opts?.types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
        <TextField size="small" select label="الوحدة" value={f.unitId} onChange={(e) => { setPage(0); setF({ ...f, unitId: e.target.value }); }} sx={{ minWidth: 140 }}><MenuItem value="">الكل</MenuItem><MenuItem value="GENERAL">الجامعة (عام)</MenuItem>{opts?.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
        <TextField size="small" type="date" label="من" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="إلى" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        {view === 'LIST' && <><TextField size="small" label="بحث" value={f.search} onChange={(e) => { setPage(0); setF({ ...f, search: e.target.value }); }} /><FormControlLabel control={<Switch checked={f.overdue} onChange={(e) => { setPage(0); setF({ ...f, overdue: e.target.checked }); }} />} label="المتأخرة فقط" /><Button variant="contained" onClick={() => setForm({ ...EMPTY })}>تسجيل مصروف</Button><Button onClick={printList}>طباعة</Button></>}
        {view === 'REPORT' && <Button onClick={printRep}>طباعة</Button>}
      </Card>

      {view === 'LIST' && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Box component="table" sx={TH}><thead><tr><th>الرقم</th><th>النوع</th><th>التصنيف</th><th>الوحدة</th><th>المستفيد</th><th>الإجمالي</th><th>المصروف</th><th>المتبقي</th><th>الاستحقاق</th><th>الحالة</th><th /></tr></thead>
            <tbody>{data.rows.map((r) => (
              <tr key={r.id}><td>{r.number}</td><td>{r.typeLabel}</td><td>{r.category}</td><td>{r.unitName}</td><td>{r.beneficiaryName}</td><td>{fmt(r.amount)}</td><td>{fmt(r.paidAmount)}</td><td>{fmt(r.remaining)}</td><td>{r.dueDate?.slice(0, 10) ?? '—'} {r.overdue && <Chip size="small" color="error" label="متأخر" />}</td><td><Chip size="small" color={STATUS[r.status][1]} label={r.status === 'APPROVED' && r.paidAmount > 0 ? 'صُرف جزئياً' : STATUS[r.status][0]} /></td><td><Button size="small" onClick={() => void open(r.id)}>فتح</Button></td></tr>
            ))}{!data.rows.length && <tr><td colSpan={11}>لا توجد مصروفات.</td></tr>}</tbody></Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1, alignItems: 'center' }}><Button size="small" disabled={page === 0} onClick={() => setPage(page - 1)}>السابق</Button><Typography sx={{ fontSize: 13 }}>{data.total} مصروف — صفحة {page + 1}</Typography><Button size="small" disabled={(page + 1) * 25 >= data.total} onClick={() => setPage(page + 1)}>التالي</Button></Box>
        </Card>
      )}

      {view === 'REPORT' && rep && (
        <>
          <Card sx={{ p: 2, display: 'grid', gap: 0.5 }}>
            <Typography sx={{ fontWeight: 800 }}>الملخص (المعتمد والمصروف فقط)</Typography>
            <Typography>عدد المصروفات: {rep.totals.count} — الإجمالي: {fmt(rep.totals.amount)} — المصروف: {fmt(rep.totals.paid)} — المستحق: {fmt(rep.totals.due)}</Typography>
            <Typography color={rep.totals.overdueCount ? 'error' : 'text.secondary'}>المتأخر: {rep.totals.overdueCount} بقيمة {fmt(rep.totals.overdueAmount)} — بانتظار الاعتماد: {rep.totals.pendingApproval}</Typography>
            <Typography color="text.secondary" sx={{ fontSize: 13 }}>مطابقة مع التقارير العامة: مصروف عبر هذه الوحدة {fmt(rep.reconciliation.expensesPaid)} من إجمالي سندات الدفع {fmt(rep.reconciliation.allPaymentVouchers)} في الفترة. {rep.reconciliation.note}</Typography>
          </Card>
          <Group title="حسب النوع" rows={rep.byType} /><Group title="حسب الكلية/الإدارة" rows={rep.byUnit} /><Group title="حسب التصنيف" rows={rep.byCategory} /><Group title="حسب المستفيد (أعلى 30)" rows={rep.byBeneficiary} /><Group title="حسب الشهر" rows={rep.byMonth} />
        </>
      )}

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>تسجيل مصروف</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField select size="small" label="النوع" value={form?.type ?? ''} onChange={(e) => set('type', e.target.value)}>{opts?.types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
          <TextField size="small" label="التصنيف (يطابق بند الموازنة ليُحسب ضمنها)" value={form?.category ?? ''} onChange={(e) => set('category', e.target.value)} slotProps={{ htmlInput: { list: 'exp-cats' } }} /><datalist id="exp-cats">{opts?.categories.map((c) => <option key={c} value={c} />)}</datalist>
          <TextField select size="small" label="الوحدة (كلية/إدارة)" value={form?.unitId ?? ''} onChange={(e) => set('unitId', e.target.value)}><MenuItem value="">الجامعة (عام)</MenuItem>{opts?.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
          <TextField select size="small" label="المستفيد (طرف مسجَّل)" value={form?.partyId ?? ''} onChange={(e) => set('partyId', e.target.value)}><MenuItem value="">— غير مسجَّل، سأكتب الاسم —</MenuItem>{opts?.parties.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
          {!form?.partyId && <TextField size="small" label="اسم المستفيد" value={form?.beneficiaryName ?? ''} onChange={(e) => set('beneficiaryName', e.target.value)} />}
          <TextField size="small" type="number" label="المبلغ" value={form?.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
          <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth type="date" label="تاريخ المصروف" value={form?.expenseDate ?? ''} onChange={(e) => set('expenseDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField size="small" fullWidth type="date" label="تاريخ الاستحقاق" value={form?.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></Box>
          <TextField size="small" label="رقم الفاتورة (إن وجد)" value={form?.invoiceNo ?? ''} onChange={(e) => set('invoiceNo', e.target.value)} />
          <TextField size="small" multiline minRows={2} label="البيان" value={form?.description ?? ''} onChange={(e) => set('description', e.target.value)} />
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)}>إلغاء</Button><Button variant="contained" onClick={() => void create()}>تسجيل</Button></DialogActions>
      </Dialog>

      <Dialog open={!!det} onClose={() => setDet(null)} fullWidth maxWidth="md">
        {det && (
          <>
            <DialogTitle>{det.number} — {det.typeLabel} <Chip size="small" color={STATUS[det.status][1]} label={STATUS[det.status][0]} /> {det.overdue && <Chip size="small" color="error" label="متأخر" />}</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
              <Typography>المستفيد: <b>{det.beneficiaryName}</b> — التصنيف: {det.category} — الوحدة: {det.unitName}</Typography>
              <Typography>الإجمالي {fmt(det.amount)} — المصروف {fmt(det.paidAmount)} — المتبقي <b>{fmt(det.remaining)}</b></Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>التاريخ {det.expenseDate.slice(0, 10)} — الاستحقاق {det.dueDate?.slice(0, 10) ?? '—'} — فاتورة {det.invoiceNo ?? '—'}</Typography>
              <Typography>{det.description}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>طلبه: {det.requestedByName ?? '—'} — قرار: {det.decidedByName ?? '—'}{det.decisionNote ? ` (${det.decisionNote})` : ''}</Typography>
              {det.payments.length > 0 && <Box component="table" sx={TH}><thead><tr><th>سند الدفع</th><th>المبلغ</th><th>المنفّذ</th><th>التاريخ</th></tr></thead><tbody>{det.payments.map((p) => <tr key={p.id}><td>{p.voucherNumber}</td><td>{fmt(p.amount)}</td><td>{p.paidByName}</td><td>{p.paidAt.slice(0, 10)}</td></tr>)}</tbody></Box>}
              <Typography sx={{ fontWeight: 800 }}>الفواتير والمستندات المؤيدة</Typography>
              <FilesPanel kind="expenses" id={det.id} canEdit={['PENDING', 'APPROVED'].includes(det.status)} />
              {det.status === 'APPROVED' && (
                <Card variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                  <TextField size="small" type="number" label={`الدفعة (فارغ = المتبقي ${fmt(det.remaining)})`} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} sx={{ width: 220 }} />
                  <TextField size="small" select label="الصندوق" value={pay.cashboxId} onChange={(e) => setPay({ ...pay, cashboxId: e.target.value })} sx={{ minWidth: 150 }}>{opts?.cashboxes.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
                  <TextField size="small" select label="الطريقة" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} sx={{ minWidth: 110 }}><MenuItem value="CASH">نقداً</MenuItem><MenuItem value="BANK">تحويل</MenuItem><MenuItem value="CHEQUE">شيك</MenuItem></TextField>
                  <Button variant="contained" onClick={() => void doPay()}>صرف</Button>
                </Card>
              )}
            </DialogContent>
            <DialogActions>
              {det.status === 'PENDING' && <><Button variant="contained" onClick={() => void act(() => expenseApi.approve(det.id), 'اعتُمد المصروف.')}>اعتماد</Button><Button color="error" onClick={() => { const n = ask('سبب الرفض؟'); if (n) void act(() => expenseApi.reject(det.id, n), 'رُفض المصروف.'); }}>رفض</Button></>}
              {['PENDING', 'APPROVED'].includes(det.status) && det.paidAmount === 0 && <Button color="warning" onClick={() => { const n = ask('سبب الإلغاء؟'); if (n) void act(() => expenseApi.cancel(det.id, n), 'أُلغي المصروف.'); }}>إلغاء المصروف</Button>}
              <Button onClick={() => setDet(null)}>إغلاق</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}
