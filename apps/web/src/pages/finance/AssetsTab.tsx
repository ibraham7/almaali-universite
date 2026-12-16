import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { assetApi, type AssetList, type AssetRow } from '../../api/finance';
import { printTable } from './tablePrint';

const STATUS: Record<string, [string, 'success' | 'warning' | 'default']> = { IN_USE: ['قيد الاستخدام', 'success'], MAINTENANCE: ['في الصيانة', 'warning'], DISPOSED: ['مستبعَد', 'default'] };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const EMPTY = { id: '', name: '', category: '', location: '', custodian: '', serialNo: '', quantity: '1', unitCost: '', acquiredAt: new Date().toISOString().slice(0, 10), usefulLifeYears: '', requestNumber: '', note: '', status: 'IN_USE' };

export default function AssetsTab() {
  const [data, setData] = useState<AssetList | null>(null); const [cats, setCats] = useState<string[]>([]);
  const [f, setF] = useState({ category: '', status: '', search: '', location: '' });
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [dlg, setDlg] = useState<typeof EMPTY | null>(null); const [disp, setDisp] = useState<{ row: AssetRow; reason: string } | null>(null);
  useEffect(() => { assetApi.categories().then(setCats).catch(() => undefined); }, []);
  const load = useCallback(() => { assetApi.list({ category: f.category || undefined, status: f.status || undefined, search: f.search || undefined, location: f.location || undefined }).then(setData).catch((e) => setErr(accessError(e))); }, [f]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (!dlg) return; setErr('');
    const body = { name: dlg.name, category: dlg.category, location: dlg.location, custodian: dlg.custodian, serialNo: dlg.serialNo, quantity: Number(dlg.quantity), unitCost: Number(dlg.unitCost), acquiredAt: dlg.acquiredAt, usefulLifeYears: dlg.usefulLifeYears ? Number(dlg.usefulLifeYears) : null, requestNumber: dlg.requestNumber, note: dlg.note, status: dlg.status };
    try { if (dlg.id) await assetApi.update(dlg.id, body); else await assetApi.create(body); setDlg(null); setOk('حُفظ الأصل.'); load(); } catch (e) { setErr(accessError(e)); }
  };
  const dispose = async () => { if (!disp) return; try { await assetApi.dispose(disp.row.id, disp.reason); setDisp(null); load(); } catch (e) { setErr(accessError(e)); } };
  const set = (k: keyof typeof EMPTY, v: string) => dlg && setDlg({ ...dlg, [k]: v });
  const edit = (r: AssetRow) => setDlg({ id: r.id, name: r.name, category: r.category, location: r.location ?? '', custodian: r.custodian ?? '', serialNo: r.serialNo ?? '', quantity: String(r.quantity), unitCost: String(r.unitCost), acquiredAt: r.acquiredAt, usefulLifeYears: r.usefulLifeYears ? String(r.usefulLifeYears) : '', requestNumber: r.requestNumber ?? '', note: r.note ?? '', status: r.status });
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label="بحث (اسم/رمز/تسلسلي/عهدة)" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 220 }} />
        <TextField size="small" select label="الفئة" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} sx={{ minWidth: 150 }}><MenuItem value="">الكل</MenuItem>{cats.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
        <TextField size="small" label="الموقع" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} sx={{ width: 140 }} />
        <TextField size="small" select label="الحالة" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} sx={{ minWidth: 130 }}><MenuItem value="">الكل</MenuItem>{Object.entries(STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ ...EMPTY })}>تسجيل أصل</Button>
        {data && <Button onClick={() => printTable('كشف موجودات الجامعة (الأصول)', ['الرمز', 'الأصل', 'الفئة', 'الموقع', 'العهدة', 'الكمية', 'التكلفة الإجمالية', 'القيمة الدفترية', 'الحالة'], data.rows.map((r) => [r.code, r.name, r.category, r.location ?? '', r.custodian ?? '', r.quantity, r.total, r.book, STATUS[r.status][0]]), ['', 'المجموع (دون المستبعَد)', '', '', '', data.totals.items, data.totals.cost, data.totals.book, ''], ['أمين المستودع', 'المحاسب', 'المدير المالي'])}>طباعة الكشف</Button>}
      </Card>
      {data && (
        <>
          <Card sx={{ p: 2, display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 800 }}>عدد القطع: {data.totals.items}</Typography><Typography sx={{ fontWeight: 800 }}>التكلفة: {fmt(data.totals.cost)}</Typography><Typography sx={{ fontWeight: 800 }}>القيمة الدفترية: {fmt(data.totals.book)}</Typography>
            {data.byCategory.map((c) => <Chip key={c.category} label={`${c.category}: ${c.items} قطعة — ${fmt(c.total)}`} />)}
          </Card>
          <Card sx={{ p: 2, overflowX: 'auto' }}>
            <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
              <thead><tr><th>الرمز</th><th>الأصل</th><th>الفئة</th><th>الموقع</th><th>العهدة</th><th>الكمية</th><th>الإجمالي</th><th>الدفترية</th><th>الحالة</th><th /></tr></thead>
              <tbody>{data.rows.map((r) => <tr key={r.id}><td>{r.code}</td><td>{r.name}{r.serialNo ? <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> — {r.serialNo}</Typography> : null}</td><td>{r.category}</td><td>{r.location ?? '—'}</td><td>{r.custodian ?? '—'}</td><td>{r.quantity}</td><td>{fmt(r.total)}</td><td>{fmt(r.book)}</td><td><Chip size="small" label={STATUS[r.status][0]} color={STATUS[r.status][1]} /></td>
                <td>{r.status !== 'DISPOSED' && <><Button size="small" onClick={() => edit(r)}>تعديل</Button><Button size="small" color="error" onClick={() => setDisp({ row: r, reason: '' })}>استبعاد</Button></>}</td></tr>)}
                {!data.rows.length && <tr><td colSpan={10}>لا توجد أصول مسجلة.</td></tr>}</tbody>
            </Box>
          </Card>
        </>
      )}
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg?.id ? 'تعديل أصل' : 'تسجيل أصل'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label="اسم الأصل" value={dlg?.name ?? ''} onChange={(e) => set('name', e.target.value)} />
          <TextField size="small" select label="الفئة" value={dlg?.category ?? ''} onChange={(e) => set('category', e.target.value)}>{cats.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
          <TextField size="small" type="number" label="الكمية" value={dlg?.quantity ?? ''} onChange={(e) => set('quantity', e.target.value)} />
          <TextField size="small" type="number" label="تكلفة الوحدة" value={dlg?.unitCost ?? ''} onChange={(e) => set('unitCost', e.target.value)} />
          <TextField size="small" type="date" label="تاريخ الاقتناء" value={dlg?.acquiredAt ?? ''} onChange={(e) => set('acquiredAt', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="number" label="العمر الافتراضي (سنوات، اختياري)" value={dlg?.usefulLifeYears ?? ''} onChange={(e) => set('usefulLifeYears', e.target.value)} />
          <TextField size="small" label="الموقع" value={dlg?.location ?? ''} onChange={(e) => set('location', e.target.value)} />
          <TextField size="small" label="مسؤول العهدة" value={dlg?.custodian ?? ''} onChange={(e) => set('custodian', e.target.value)} />
          <TextField size="small" label="الرقم التسلسلي" value={dlg?.serialNo ?? ''} onChange={(e) => set('serialNo', e.target.value)} />
          <TextField size="small" label="رقم طلب الشراء (اختياري)" value={dlg?.requestNumber ?? ''} onChange={(e) => set('requestNumber', e.target.value)} />
          {dlg?.id && <TextField size="small" select label="الحالة" value={dlg.status} onChange={(e) => set('status', e.target.value)}><MenuItem value="IN_USE">قيد الاستخدام</MenuItem><MenuItem value="MAINTENANCE">في الصيانة</MenuItem></TextField>}
          <TextField size="small" label="ملاحظة" value={dlg?.note ?? ''} onChange={(e) => set('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
      </Dialog>
      <Dialog open={!!disp} onClose={() => setDisp(null)} fullWidth maxWidth="xs">
        <DialogTitle>استبعاد {disp?.row.name}</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}><TextField fullWidth size="small" label="سبب الاستبعاد (تلف، بيع، فقدان…)" value={disp?.reason ?? ''} onChange={(e) => disp && setDisp({ ...disp, reason: e.target.value })} /></DialogContent>
        <DialogActions><Button onClick={() => setDisp(null)}>إلغاء</Button><Button color="error" variant="contained" onClick={() => void dispose()}>استبعاد</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
