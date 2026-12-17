import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { procApi, type ContractAlerts, type ContractDetail, type ContractRow, type SupplierRow } from '../../api/finance';
import FilesPanel from './FilesPanel';
import { printTable } from './tablePrint';
import { safeLabel } from '../../api/safeLabel';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const STATE: Record<string, [string, 'default' | 'success' | 'warning' | 'error' | 'info']> = { DRAFT: ['مسودة', 'info'], ACTIVE: ['ساري', 'success'], EXPIRING: ['ينتهي قريباً', 'warning'], EXPIRED: ['منتهٍ', 'error'], TERMINATED: ['مفسوخ', 'default'] };
const EVENT: Record<string, string> = { CREATED: 'إنشاء', APPROVED: 'اعتماد', RENEWAL: 'تجديد', AMENDMENT: 'تعديل', TERMINATION: 'فسخ' };
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
type Act = { kind: 'RENEW' | 'AMEND' | 'TERMINATE' | 'OBLIGATION'; v: Record<string, string> };

function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const [d, setD] = useState<ContractDetail | null>(null); const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [act, setAct] = useState<Act | null>(null);
  const load = useCallback(() => { procApi.contract(id).then(setD).catch((e) => setErr(accessError(e))); }, [id]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, msg: string) => { setErr(''); try { await fn(); setOk(msg); setAct(null); load(); } catch (e) { setErr(accessError(e)); } };
  if (!d) return <Typography color="text.secondary">{err || 'جارٍ التحميل…'}</Typography>;
  const st = STATE[d.state]; const live = d.status === 'ACTIVE';
  const setV = (k: string, v: string) => act && setAct({ ...act, v: { ...act.v, [k]: v } });
  const submit = () => {
    if (!act) return; const v = act.v;
    if (act.kind === 'RENEW') return run(() => procApi.contractAction(id, 'renew', { newEndDate: v.newEndDate, newValue: v.newValue ? Number(v.newValue) : undefined, note: v.note }), 'تم التجديد.');
    if (act.kind === 'AMEND') return run(() => procApi.contractAction(id, 'amend', { note: v.note, newEndDate: v.newEndDate || undefined, newValue: v.newValue ? Number(v.newValue) : undefined, paymentTerms: v.paymentTerms || undefined }), 'سُجّل التعديل.');
    if (act.kind === 'TERMINATE') return run(() => procApi.contractAction(id, 'terminate', { reason: v.reason }), 'فُسخ العقد.');
    return run(() => procApi.contractAction(id, 'obligations', { title: v.title, amount: Number(v.amount), dueDate: v.dueDate }), 'أُضيفت الدفعة.');
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button onClick={onBack}>رجوع</Button><Typography sx={{ fontWeight: 800 }}>{d.number} — {d.title}</Typography><Chip size="small" label={st[0]} color={st[1]} />
          <Box sx={{ flex: 1 }} />
          {d.status === 'DRAFT' && <Button variant="contained" onClick={() => void run(() => procApi.contractAction(id, 'approve'), 'اعتُمد العقد.')}>اعتماد العقد</Button>}
          {live && <><Button onClick={() => setAct({ kind: 'RENEW', v: { newEndDate: '' } })}>تجديد</Button><Button onClick={() => setAct({ kind: 'AMEND', v: {} })}>تعديل قيمة/مدة/ملحق</Button></>}
          {d.status !== 'TERMINATED' && d.status !== 'DRAFT' && <Button color="error" onClick={() => setAct({ kind: 'TERMINATE', v: {} })}>فسخ</Button>}
          <Button onClick={() => printTable(`عقد ${d.number} — ${d.title}`, ['الجهة', 'النوع', 'البداية', 'النهاية', 'القيمة', 'آلية الدفع', 'الحالة'], [[d.counterparty, d.typeLabel, d.startDate, d.endDate, d.value, d.paymentTerms ?? '', st[0]]], undefined, ['الجهة المتعاقدة', 'عن الجامعة'])}>طباعة</Button>
        </Box>
        <Typography>الجهة: {d.counterparty} {d.supplier ? `(${d.supplier.code})` : ''} — النوع: {d.typeLabel} — من {d.startDate} إلى {d.endDate} ({d.daysLeft >= 0 ? `باقي ${d.daysLeft} يوماً` : `منتهٍ منذ ${-d.daysLeft} يوماً`})</Typography>
        <Typography>القيمة: {fmt(d.value)} — آلية الدفع: {d.paymentTerms ?? '—'} — تنبيه قبل {d.alertDays} يوماً</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 13 }}>أنشأه: {d.createdByName ?? '—'} — اعتمده: {d.approvedByName ?? '—'}{d.terminateReason ? ` — سبب الفسخ: ${d.terminateReason}` : ''}</Typography>
        {d.note && <Typography color="text.secondary">{d.note}</Typography>}
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 800 }}>الالتزامات المالية — الإجمالي {fmt(d.committed)} / المدفوع {fmt(d.paid)} / المتبقي {fmt(d.remaining)}</Typography>
          {d.status !== 'TERMINATED' && <Button size="small" variant="outlined" onClick={() => setAct({ kind: 'OBLIGATION', v: {} })}>إضافة دفعة</Button>}
        </Box>
        <Box component="table" sx={TH}><thead><tr><th>الدفعة</th><th>المبلغ</th><th>الاستحقاق</th><th>الحالة</th><th /></tr></thead>
          <tbody>{d.obligations.map((o) => <tr key={o.id}><td>{o.title}</td><td>{fmt(o.amount)}</td><td>{o.dueDate}</td><td>{o.paidAt ? <Chip size="small" color="success" label={`سُدّدت ${o.paidAt}${o.voucherNumber ? ` (${o.voucherNumber})` : ''}`} /> : o.overdue ? <Chip size="small" color="error" label="متأخرة" /> : <Chip size="small" label="مستحقة" />}</td>
            <td>{!o.paidAt && live && <Button size="small" onClick={() => { if (window.confirm(d.supplier ? 'سيُصدر سند دفع على حساب المورّد. متابعة؟' : 'ستُعلَّم الدفعة مسدّدة (العقد غير مرتبط بمورّد فلا يصدر سند). متابعة؟')) void run(() => procApi.payObligation(o.id), 'سُدّدت الدفعة.'); }}>تسديد</Button>}
              {!o.paidAt && <Button size="small" color="error" onClick={() => void run(() => procApi.deleteObligation(o.id), 'حُذفت الدفعة.')}>حذف</Button>}</td></tr>)}
            {!d.obligations.length && <tr><td colSpan={5}>لا توجد دفعات مسجَّلة.</td></tr>}</tbody></Box>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>سجل التجديدات والتعديلات</Typography>
        {d.events.map((e) => <Typography key={e.id} sx={{ fontSize: 13 }}>{e.at} — <b>{EVENT[e.kind] ?? safeLabel(e.kind)}</b>{e.newEndDate ? ` — نهاية جديدة ${e.newEndDate}` : ''}{e.newValue !== null ? ` — قيمة جديدة ${fmt(e.newValue)}` : ''}{e.note ? ` — ${e.note}` : ''} ({e.byName ?? ''})</Typography>)}
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}><Typography sx={{ fontWeight: 800 }}>العقد والملاحق والوثائق</Typography><FilesPanel kind="contracts" id={id} canEdit={d.status !== 'TERMINATED'} /></Card>

      <Dialog open={!!act} onClose={() => setAct(null)} fullWidth maxWidth="xs">
        <DialogTitle>{act?.kind === 'RENEW' ? 'تجديد العقد' : act?.kind === 'AMEND' ? 'تعديل/ملحق' : act?.kind === 'TERMINATE' ? 'فسخ العقد' : 'دفعة جديدة'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          {act?.kind === 'OBLIGATION' && <><TextField size="small" label="وصف الدفعة" value={act.v.title ?? ''} onChange={(e) => setV('title', e.target.value)} /><TextField size="small" type="number" label="المبلغ" value={act.v.amount ?? ''} onChange={(e) => setV('amount', e.target.value)} /><TextField size="small" type="date" label="تاريخ الاستحقاق" value={act.v.dueDate ?? ''} onChange={(e) => setV('dueDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></>}
          {(act?.kind === 'RENEW' || act?.kind === 'AMEND') && <><TextField size="small" type="date" label="تاريخ النهاية الجديد" value={act.v.newEndDate ?? ''} onChange={(e) => setV('newEndDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField size="small" type="number" label="القيمة الجديدة (اختياري)" value={act.v.newValue ?? ''} onChange={(e) => setV('newValue', e.target.value)} /></>}
          {act?.kind === 'AMEND' && <TextField size="small" label="آلية الدفع الجديدة (اختياري)" value={act.v.paymentTerms ?? ''} onChange={(e) => setV('paymentTerms', e.target.value)} />}
          {(act?.kind === 'RENEW' || act?.kind === 'AMEND') && <TextField size="small" label={act.kind === 'AMEND' ? 'وصف التعديل (مطلوب)' : 'ملاحظة'} value={act.v.note ?? ''} onChange={(e) => setV('note', e.target.value)} />}
          {act?.kind === 'TERMINATE' && <TextField size="small" label="سبب الفسخ" value={act.v.reason ?? ''} onChange={(e) => setV('reason', e.target.value)} />}
        </DialogContent>
        <DialogActions><Button onClick={() => setAct(null)}>إلغاء</Button><Button variant="contained" color={act?.kind === 'TERMINATE' ? 'error' : 'primary'} onClick={() => void submit()}>تأكيد</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

const EMPTY = { title: '', type: 'SUPPLY', supplierId: '', counterparty: '', startDate: new Date().toISOString().slice(0, 10), endDate: '', value: '', paymentTerms: '', alertDays: '30', note: '' };

export default function ContractsTab() {
  const [rows, setRows] = useState<ContractRow[]>([]); const [alerts, setAlerts] = useState<ContractAlerts | null>(null); const [types, setTypes] = useState<Array<{ value: string; label: string }>>([]); const [sups, setSups] = useState<SupplierRow[]>([]);
  const [f, setF] = useState({ state: '', type: '', search: '' }); const [open, setOpen] = useState<string | null>(null); const [err, setErr] = useState(''); const [dlg, setDlg] = useState<typeof EMPTY | null>(null);
  useEffect(() => { procApi.contractTypes().then(setTypes).catch(() => undefined); procApi.suppliers({ active: '1' }).then(setSups).catch(() => undefined); }, []);
  const load = useCallback(() => { procApi.contracts({ state: f.state || undefined, type: f.type || undefined, search: f.search || undefined }).then(setRows).catch((e) => setErr(accessError(e))); procApi.alerts().then(setAlerts).catch(() => undefined); }, [f]);
  useEffect(() => { load(); }, [load]);
  const save = async () => { if (!dlg) return; setErr(''); try { await procApi.saveContract(null, { ...dlg, supplierId: dlg.supplierId || null, value: Number(dlg.value || 0), alertDays: Number(dlg.alertDays) }); setDlg(null); load(); } catch (e) { setErr(accessError(e)); } };
  const set = (k: keyof typeof EMPTY, v: string) => dlg && setDlg({ ...dlg, [k]: v });
  if (open) return <Detail id={open} onBack={() => { setOpen(null); load(); }} />;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {alerts && (alerts.contracts.length > 0 || alerts.obligations.length > 0) && (
        <Alert severity="warning">
          {alerts.contracts.map((c) => <div key={c.id}>عقد {c.number} ({c.counterparty}): {c.state === 'EXPIRED' ? `انتهى منذ ${-c.daysLeft} يوماً` : `ينتهي خلال ${c.daysLeft} يوماً`}</div>)}
          {alerts.obligations.map((o) => <div key={o.id}>دفعة «{o.title}» من عقد {o.number}: {fmt(o.amount)} — {o.overdue ? 'متأخرة منذ' : 'تستحق في'} {o.dueDate}</div>)}
        </Alert>
      )}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label="بحث" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 200 }} />
        <TextField size="small" select label="الحالة" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">الكل</MenuItem>{Object.entries(STATE).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
        <TextField size="small" select label="النوع" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">الكل</MenuItem>{types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ ...EMPTY })}>عقد جديد</Button>
        <Button onClick={() => printTable('كشف العقود والاتفاقيات', ['الرقم', 'العنوان', 'الجهة', 'النوع', 'النهاية', 'القيمة', 'المتبقي للدفع', 'الحالة'], rows.map((r) => [r.number, r.title, r.counterparty, r.typeLabel, r.endDate, r.value, r.remaining, STATE[r.state][0]]), undefined, ['المدير المالي'])}>طباعة</Button>
      </Card>
      <Card sx={{ p: 2, overflowX: 'auto' }}>
        <Box component="table" sx={TH}><thead><tr><th>الرقم</th><th>العنوان</th><th>الجهة</th><th>النوع</th><th>النهاية</th><th>القيمة</th><th>المتبقي للدفع</th><th>الحالة</th><th /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td>{r.number}</td><td>{r.title}</td><td>{r.counterparty}</td><td>{r.typeLabel}</td><td>{r.endDate}</td><td>{fmt(r.value)}</td><td>{fmt(r.remaining)}</td><td><Chip size="small" label={STATE[r.state][0]} color={STATE[r.state][1]} /></td><td><Button size="small" onClick={() => setOpen(r.id)}>فتح</Button></td></tr>)}
            {!rows.length && <tr><td colSpan={9}>لا توجد عقود.</td></tr>}</tbody></Box>
      </Card>
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>عقد جديد (يُحفظ مسودة حتى اعتماده)</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label="عنوان العقد" value={dlg?.title ?? ''} onChange={(e) => set('title', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" select label="النوع" value={dlg?.type ?? ''} onChange={(e) => set('type', e.target.value)}>{types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</TextField>
          <TextField size="small" select label="المورّد (اختياري)" value={dlg?.supplierId ?? ''} onChange={(e) => set('supplierId', e.target.value)}><MenuItem value="">— جهة أخرى —</MenuItem>{sups.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}</TextField>
          <TextField size="small" label="الجهة المتعاقدة (إن لم يكن مورّداً)" value={dlg?.counterparty ?? ''} onChange={(e) => set('counterparty', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" type="date" label="البداية" value={dlg?.startDate ?? ''} onChange={(e) => set('startDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label="النهاية" value={dlg?.endDate ?? ''} onChange={(e) => set('endDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="number" label="القيمة" value={dlg?.value ?? ''} onChange={(e) => set('value', e.target.value)} />
          <TextField size="small" type="number" label="تنبيه قبل (يوم)" value={dlg?.alertDays ?? ''} onChange={(e) => set('alertDays', e.target.value)} />
          <TextField size="small" label="آلية الدفع" value={dlg?.paymentTerms ?? ''} onChange={(e) => set('paymentTerms', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
          <TextField size="small" label="ملاحظة" value={dlg?.note ?? ''} onChange={(e) => set('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ كمسودة</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
