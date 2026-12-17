import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { assetApi, type AssetDetail, type AssetList, type AssetOptions, type AssetRow } from '../../api/finance';
import { printTable } from './tablePrint';
import { safeLabel } from '../../api/safeLabel';

const STATUS: Record<string, [string, 'success' | 'warning' | 'error' | 'default']> = { IN_USE: ['قيد الاستخدام', 'success'], MAINTENANCE: ['في الصيانة', 'warning'], OUT_OF_SERVICE: ['خارج الخدمة', 'error'], DISPOSED: ['مستبعَد', 'default'] };
const EVENT: Record<string, string> = { CREATED: 'تسجيل', TRANSFER: 'نقل', STATUS: 'تغيير حالة', MAINTENANCE_OPEN: 'بدء صيانة/إصلاح', MAINTENANCE_DONE: 'إنهاء صيانة/إصلاح', DISPOSE: 'استبعاد' };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
const today = () => new Date().toISOString().slice(0, 10);
const EMPTY: Record<string, string> = { id: '', name: '', category: '', collegeId: '', departmentId: '', building: '', location: '', supplierId: '', custodian: '', serialNo: '', quantity: '1', unitCost: '', acquiredAt: today(), usefulLifeYears: '', requestNumber: '', note: '' };
type Act = { kind: 'TRANSFER' | 'STATUS' | 'MAINT' | 'CLOSE' | 'DISPOSE'; v: Record<string, string>; mid?: string };

function Detail({ id, opts, onBack }: { id: string; opts: AssetOptions | null; onBack: () => void }) {
  const [d, setD] = useState<AssetDetail | null>(null); const [err, setErr] = useState(''); const [act, setAct] = useState<Act | null>(null);
  useEffect(() => { assetApi.get(id).then(setD).catch((e) => setErr(accessError(e))); }, [id]);
  if (!d) return <Typography color="text.secondary">{err || 'جارٍ التحميل…'}</Typography>;
  const st = STATUS[d.status]; const live = d.status !== 'DISPOSED'; const setV = (k: string, v: string) => act && setAct({ ...act, v: { ...act.v, [k]: v } });
  const depts = opts?.colleges.find((c) => c.id === act?.v.collegeId)?.departments ?? [];
  const submit = async () => {
    if (!act) return; setErr(''); const v = act.v;
    try {
      if (act.kind === 'TRANSFER') setD(await assetApi.transfer(id, { collegeId: v.collegeId, departmentId: v.departmentId, building: v.building, location: v.location, custodian: v.custodian, reason: v.reason }));
      else if (act.kind === 'STATUS') setD(await assetApi.setStatus(id, { status: v.status, note: v.note }));
      else if (act.kind === 'MAINT') setD(await assetApi.openMaintenance(id, { kind: v.kind, description: v.description, vendor: v.vendor, cost: v.cost || undefined, date: v.date }));
      else if (act.kind === 'CLOSE') setD(await assetApi.closeMaintenance(act.mid as string, { result: v.result, cost: v.cost || undefined, returnStatus: v.returnStatus }));
      else setD(await assetApi.dispose(id, v.reason));
      setAct(null);
    } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button onClick={onBack}>رجوع</Button><Typography sx={{ fontWeight: 800 }}>{d.code} — {d.name}</Typography><Chip size="small" label={st[0]} color={st[1]} /><Box sx={{ flex: 1 }} />
          {live && <>
            <Button onClick={() => setAct({ kind: 'TRANSFER', v: { collegeId: d.collegeId ?? '', departmentId: d.departmentId ?? '', building: d.building ?? '', location: d.location ?? '', custodian: d.custodian ?? '' } })}>نقل/تغيير العهدة</Button>
            {d.status !== 'MAINTENANCE' && <Button onClick={() => setAct({ kind: 'MAINT', v: { kind: 'MAINTENANCE', date: today() } })}>صيانة/إصلاح</Button>}
            {d.status !== 'MAINTENANCE' && <Button onClick={() => setAct({ kind: 'STATUS', v: { status: d.status === 'OUT_OF_SERVICE' ? 'IN_USE' : 'OUT_OF_SERVICE' } })}>{d.status === 'OUT_OF_SERVICE' ? 'إعادة للخدمة' : 'إخراج من الخدمة'}</Button>}
            <Button color="error" onClick={() => setAct({ kind: 'DISPOSE', v: {} })}>استبعاد</Button></>}
        </Box>
        <Typography>الفئة: {d.category} — الكمية: {d.quantity} × {fmt(d.unitCost)} = {fmt(d.total)} — اقتُني في {d.acquiredAt}{d.supplier ? ` — المورّد: ${d.supplier.name}` : ''}</Typography>
        <Typography>المكان والعهدة: {d.place}</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 13 }}>الرقم التسلسلي: {d.serialNo ?? '—'} — طلب الشراء: {d.requestNumber ?? '—'} — إجمالي الصيانة والإصلاح: {fmt(d.maintenanceCost)}{d.disposeReason ? ` — سبب الاستبعاد: ${d.disposeReason}` : ''}</Typography>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>الصيانة والإصلاحات</Typography>
        <Box component="table" sx={TH}><thead><tr><th>النوع</th><th>الوصف</th><th>الجهة</th><th>التكلفة</th><th>بدأت</th><th>انتهت</th><th>النتيجة</th><th /></tr></thead>
          <tbody>{d.maintenance.map((m) => <tr key={m.id}><td>{m.kind === 'REPAIR' ? 'إصلاح' : 'صيانة'}</td><td>{m.description}</td><td>{m.vendor ?? '—'}</td><td>{m.cost === null ? '—' : fmt(m.cost)}</td><td>{m.openedAt}</td><td>{m.closedAt ?? <Chip size="small" color="warning" label="مفتوح" />}</td><td>{m.result ?? '—'}</td><td>{!m.closedAt && <Button size="small" onClick={() => setAct({ kind: 'CLOSE', mid: m.id, v: { returnStatus: 'IN_USE', cost: m.cost === null ? '' : String(m.cost) } })}>إنهاء</Button>}</td></tr>)}{!d.maintenance.length && <tr><td colSpan={8}>لا توجد أعمال صيانة.</td></tr>}</tbody></Box>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 0.7 }}>
        <Typography sx={{ fontWeight: 800 }}>سجل الأصل (نقل، حالات، صيانة)</Typography>
        {d.events.map((e) => <Typography key={e.id} sx={{ fontSize: 13 }}>{e.at} — <b>{EVENT[e.kind] ?? safeLabel(e.kind)}</b>{e.fromLabel && e.kind === 'TRANSFER' ? ` — من: ${e.fromLabel}` : ''}{e.toLabel && e.kind === 'TRANSFER' ? ` ← إلى: ${e.toLabel}` : ''}{e.note ? ` — ${e.note}` : ''} ({e.byName ?? ''})</Typography>)}
        <Box><Button size="small" onClick={() => printTable(`سجل الأصل ${d.code} — ${d.name}`, ['التاريخ', 'الحدث', 'من', 'إلى', 'ملاحظة', 'بواسطة'], d.events.map((e) => [e.at, EVENT[e.kind] ?? safeLabel(e.kind), e.kind === 'TRANSFER' ? e.fromLabel ?? '' : '', e.kind === 'TRANSFER' ? e.toLabel ?? '' : '', e.note ?? '', e.byName ?? '']), undefined, ['أمين المستودع', 'المحاسب'])}>طباعة السجل</Button></Box>
      </Card>
      <Dialog open={!!act} onClose={() => setAct(null)} fullWidth maxWidth="sm">
        <DialogTitle>{act?.kind === 'TRANSFER' ? 'نقل الأصل' : act?.kind === 'STATUS' ? 'تغيير الحالة' : act?.kind === 'MAINT' ? 'بدء صيانة/إصلاح' : act?.kind === 'CLOSE' ? 'إنهاء الصيانة' : 'استبعاد الأصل'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          {act?.kind === 'TRANSFER' && <>
            <TextField size="small" select label="الكلية" value={act.v.collegeId ?? ''} onChange={(e) => setAct({ ...act, v: { ...act.v, collegeId: e.target.value, departmentId: '' } })}><MenuItem value="">—</MenuItem>{opts?.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" select label="القسم" value={act.v.departmentId ?? ''} onChange={(e) => setV('departmentId', e.target.value)}><MenuItem value="">—</MenuItem>{depts.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" label="المبنى" value={act.v.building ?? ''} onChange={(e) => setV('building', e.target.value)} />
            <TextField size="small" label="الموقع/القاعة" value={act.v.location ?? ''} onChange={(e) => setV('location', e.target.value)} />
            <TextField size="small" label="مسؤول العهدة الجديد" value={act.v.custodian ?? ''} onChange={(e) => setV('custodian', e.target.value)} />
            <TextField size="small" label="سبب النقل" value={act.v.reason ?? ''} onChange={(e) => setV('reason', e.target.value)} /></>}
          {act?.kind === 'STATUS' && <TextField size="small" label={act.v.status === 'OUT_OF_SERVICE' ? 'سبب الإخراج من الخدمة (مطلوب)' : 'ملاحظة'} value={act.v.note ?? ''} onChange={(e) => setV('note', e.target.value)} />}
          {act?.kind === 'MAINT' && <>
            <TextField size="small" select label="النوع" value={act.v.kind} onChange={(e) => setV('kind', e.target.value)}><MenuItem value="MAINTENANCE">صيانة دورية</MenuItem><MenuItem value="REPAIR">إصلاح عطل</MenuItem></TextField>
            <TextField size="small" label="وصف العمل" value={act.v.description ?? ''} onChange={(e) => setV('description', e.target.value)} />
            <TextField size="small" label="الجهة المنفّذة" value={act.v.vendor ?? ''} onChange={(e) => setV('vendor', e.target.value)} />
            <TextField size="small" type="number" label="التكلفة المقدّرة (اختياري)" value={act.v.cost ?? ''} onChange={(e) => setV('cost', e.target.value)} />
            <TextField size="small" type="date" label="تاريخ البدء" value={act.v.date ?? ''} onChange={(e) => setV('date', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></>}
          {act?.kind === 'CLOSE' && <>
            <TextField size="small" label="نتيجة العمل" value={act.v.result ?? ''} onChange={(e) => setV('result', e.target.value)} />
            <TextField size="small" type="number" label="التكلفة الفعلية" value={act.v.cost ?? ''} onChange={(e) => setV('cost', e.target.value)} />
            <TextField size="small" select label="حالة الأصل بعد الانتهاء" value={act.v.returnStatus} onChange={(e) => setV('returnStatus', e.target.value)}><MenuItem value="IN_USE">قيد الاستخدام</MenuItem><MenuItem value="OUT_OF_SERVICE">خارج الخدمة (لم يُصلَح)</MenuItem></TextField></>}
          {act?.kind === 'DISPOSE' && <TextField size="small" label="سبب الاستبعاد (تلف، بيع، فقدان…)" value={act.v.reason ?? ''} onChange={(e) => setV('reason', e.target.value)} />}
        </DialogContent>
        <DialogActions><Button onClick={() => setAct(null)}>إلغاء</Button><Button variant="contained" color={act?.kind === 'DISPOSE' ? 'error' : 'primary'} onClick={() => void submit()}>تأكيد</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

export default function AssetsTab() {
  const [data, setData] = useState<AssetList | null>(null); const [cats, setCats] = useState<string[]>([]); const [opts, setOpts] = useState<AssetOptions | null>(null);
  const [f, setF] = useState({ category: '', status: '', search: '', location: '', collegeId: '' });
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [open, setOpen] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Record<string, string> | null>(null);
  useEffect(() => { assetApi.categories().then(setCats).catch(() => undefined); assetApi.options().then(setOpts).catch(() => undefined); }, []);
  const load = useCallback(() => { assetApi.list({ category: f.category || undefined, status: f.status || undefined, search: f.search || undefined, location: f.location || undefined, collegeId: f.collegeId || undefined }).then(setData).catch((e) => setErr(accessError(e))); }, [f]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (!dlg) return; setErr('');
    const body = { ...dlg, quantity: Number(dlg.quantity), unitCost: Number(dlg.unitCost), usefulLifeYears: dlg.usefulLifeYears ? Number(dlg.usefulLifeYears) : null };
    try { if (dlg.id) await assetApi.update(dlg.id, body); else await assetApi.create(body); setDlg(null); setOk('حُفظ الأصل.'); load(); } catch (e) { setErr(accessError(e)); }
  };
  const edit = async (r: AssetRow) => { try { const d = await assetApi.get(r.id); setDlg({ id: d.id, name: d.name, category: d.category, collegeId: d.collegeId ?? '', departmentId: d.departmentId ?? '', building: d.building ?? '', location: d.location ?? '', supplierId: d.supplierId ?? '', custodian: d.custodian ?? '', serialNo: d.serialNo ?? '', quantity: String(d.quantity), unitCost: String(d.unitCost), acquiredAt: d.acquiredAt, usefulLifeYears: d.usefulLifeYears ? String(d.usefulLifeYears) : '', requestNumber: d.requestNumber ?? '', note: d.note ?? '' }); } catch (e) { setErr(accessError(e)); } };
  const set = (k: string, v: string) => dlg && setDlg({ ...dlg, [k]: v });
  const depts = opts?.colleges.find((c) => c.id === dlg?.collegeId)?.departments ?? [];
  if (open) return <Detail id={open} opts={opts} onBack={() => { setOpen(null); load(); }} />;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label="بحث (اسم/رمز/تسلسلي/عهدة)" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 200 }} />
        <TextField size="small" select label="الكلية" value={f.collegeId} onChange={(e) => setF({ ...f, collegeId: e.target.value })} sx={{ minWidth: 150 }}><MenuItem value="">الكل</MenuItem>{opts?.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
        <TextField size="small" select label="الفئة" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">الكل</MenuItem>{cats.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
        <TextField size="small" label="المبنى/الموقع" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} sx={{ width: 130 }} />
        <TextField size="small" select label="الحالة" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} sx={{ minWidth: 130 }}><MenuItem value="">الكل</MenuItem>{Object.entries(STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ ...EMPTY })}>تسجيل أصل</Button>
        {data && <Button onClick={() => printTable('كشف موجودات الجامعة (الأصول)', ['الرمز', 'الأصل', 'الفئة', 'الكلية/القسم', 'الموقع', 'العهدة', 'الكمية', 'التكلفة الإجمالية', 'القيمة الدفترية', 'الحالة'], data.rows.map((r) => [r.code, r.name, r.category, [r.collegeName, r.departmentName].filter(Boolean).join(' / '), [r.building && `مبنى ${r.building}`, r.location].filter(Boolean).join(' — '), r.custodian ?? '', r.quantity, r.total, r.book, STATUS[r.status][0]]), ['', 'المجموع (دون المستبعَد)', '', '', '', '', data.totals.items, data.totals.cost, data.totals.book, ''], ['أمين المستودع', 'المحاسب', 'المدير المالي'])}>طباعة الكشف</Button>}
      </Card>
      {data && (
        <>
          <Card sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 800 }}>عدد القطع: {data.totals.items}</Typography><Typography sx={{ fontWeight: 800 }}>التكلفة: {fmt(data.totals.cost)}</Typography><Typography sx={{ fontWeight: 800 }}>القيمة الدفترية: {fmt(data.totals.book)}</Typography>
            {data.byCollege.map((c) => <Chip key={c.name} color="primary" variant="outlined" label={`${c.name}: ${c.items} — ${fmt(c.total)}`} />)}
            {data.byCategory.map((c) => <Chip key={c.category} label={`${c.category}: ${c.items} — ${fmt(c.total)}`} />)}
          </Card>
          <Card sx={{ p: 2, overflowX: 'auto' }}>
            <Box component="table" sx={TH}>
              <thead><tr><th>الرمز</th><th>الأصل</th><th>الفئة</th><th>الكلية/القسم</th><th>الموقع</th><th>العهدة</th><th>الكمية</th><th>الإجمالي</th><th>الدفترية</th><th>الحالة</th><th /></tr></thead>
              <tbody>{data.rows.map((r) => <tr key={r.id}><td>{r.code}</td><td>{r.name}{r.supplierName ? <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> — {r.supplierName}</Typography> : null}</td><td>{r.category}</td><td>{[r.collegeName, r.departmentName].filter(Boolean).join(' / ') || '—'}</td><td>{[r.building && `مبنى ${r.building}`, r.location].filter(Boolean).join(' — ') || '—'}</td><td>{r.custodian ?? '—'}</td><td>{r.quantity}</td><td>{fmt(r.total)}</td><td>{fmt(r.book)}</td><td><Chip size="small" label={STATUS[r.status][0]} color={STATUS[r.status][1]} /></td>
                <td><Button size="small" onClick={() => setOpen(r.id)}>فتح</Button>{r.status !== 'DISPOSED' && <Button size="small" onClick={() => void edit(r)}>تعديل</Button>}</td></tr>)}
                {!data.rows.length && <tr><td colSpan={11}>لا توجد أصول مسجلة.</td></tr>}</tbody>
            </Box>
          </Card>
        </>
      )}
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg?.id ? 'تعديل بيانات أصل (النقل من «فتح»)' : 'تسجيل أصل'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label="اسم الأصل" value={dlg?.name ?? ''} onChange={(e) => set('name', e.target.value)} />
          <TextField size="small" select label="الفئة" value={dlg?.category ?? ''} onChange={(e) => set('category', e.target.value)}>{cats.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
          <TextField size="small" type="number" label="الكمية" value={dlg?.quantity ?? ''} onChange={(e) => set('quantity', e.target.value)} />
          <TextField size="small" type="number" label="تكلفة الوحدة" value={dlg?.unitCost ?? ''} onChange={(e) => set('unitCost', e.target.value)} />
          <TextField size="small" type="date" label="تاريخ الشراء" value={dlg?.acquiredAt ?? ''} onChange={(e) => set('acquiredAt', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="number" label="العمر الافتراضي (سنوات، اختياري)" value={dlg?.usefulLifeYears ?? ''} onChange={(e) => set('usefulLifeYears', e.target.value)} />
          <TextField size="small" select label="المورّد" value={dlg?.supplierId ?? ''} onChange={(e) => set('supplierId', e.target.value)}><MenuItem value="">—</MenuItem>{opts?.suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}</TextField>
          <TextField size="small" label="الرقم التسلسلي" value={dlg?.serialNo ?? ''} onChange={(e) => set('serialNo', e.target.value)} />
          {!dlg?.id && <>
            <TextField size="small" select label="الكلية" value={dlg?.collegeId ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, collegeId: e.target.value, departmentId: '' })}><MenuItem value="">—</MenuItem>{opts?.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" select label="القسم" value={dlg?.departmentId ?? ''} onChange={(e) => set('departmentId', e.target.value)}><MenuItem value="">—</MenuItem>{depts.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" label="المبنى" value={dlg?.building ?? ''} onChange={(e) => set('building', e.target.value)} />
            <TextField size="small" label="الموقع/القاعة" value={dlg?.location ?? ''} onChange={(e) => set('location', e.target.value)} />
            <TextField size="small" label="مسؤول العهدة" value={dlg?.custodian ?? ''} onChange={(e) => set('custodian', e.target.value)} /></>}
          <TextField size="small" label="رقم طلب الشراء (اختياري)" value={dlg?.requestNumber ?? ''} onChange={(e) => set('requestNumber', e.target.value)} />
          <TextField size="small" label="ملاحظة" value={dlg?.note ?? ''} onChange={(e) => set('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
