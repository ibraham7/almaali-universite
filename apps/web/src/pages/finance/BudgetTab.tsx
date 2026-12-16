import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { budgetApi, type BudgetHealth, type BudgetReport, type BudgetRow, type CashFlow } from '../../api/finance';
import { printTable } from './tablePrint';

type View = 'EXPENSE_ITEMS' | 'EXPENSE' | 'FULL' | 'UNITS' | 'VARIANCE' | 'FLOW';
const VIEWS: Array<[View, string]> = [['EXPENSE_ITEMS', 'بنود المصروفات'], ['EXPENSE', 'موازنة المصروفات'], ['FULL', 'الموازنة الشاملة'], ['UNITS', 'التوزيع على الوحدات'], ['VARIANCE', 'الفروقات والتجاوزات'], ['FLOW', 'المخطط المالي (التدفق)']];
const HEALTH: Record<BudgetHealth, [string, 'success' | 'warning' | 'error']> = { OK: ['ضمن السقف', 'success'], NEAR: ['اقترب من السقف', 'warning'], OVER: ['تجاوز', 'error'] };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const pctText = (r: BudgetRow) => (r.pct === null ? '—' : `${r.pct}%`);
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
type Dlg = { id: string; kind: 'REVENUE' | 'EXPENSE'; category: string; unitId: string; planned: string; ceiling: string; note: string };

function Side({ title, rows, planned, actual, expense, locked, onDelete, onEdit }: { title: string; rows: BudgetRow[]; planned: number; actual: number; expense: boolean; locked: boolean; onDelete: (id: string) => void; onEdit: (r: BudgetRow) => void }) {
  return (
    <Card sx={{ p: 2, overflowX: 'auto' }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
      <Box component="table" sx={TH}>
        <thead><tr><th>الوحدة</th><th>البند</th><th>المخطط</th>{expense && <th>السقف</th>}<th>الفعلي</th><th>المتبقي</th><th>النسبة</th>{expense && <th>الحالة</th>}<th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.category}|${r.unitId}`}><td>{r.unitName}</td><td>{r.category}{r.note ? <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> — {r.note}</Typography> : null}</td><td>{fmt(r.planned)}</td>{expense && <td>{r.id ? fmt(r.ceiling) : '—'}</td>}<td>{fmt(r.actual)}</td><td style={{ color: r.remaining < 0 ? '#c62828' : undefined }}>{fmt(r.remaining)}</td><td>{pctText(r)}</td>
              {expense && <td>{r.id ? <Chip size="small" label={HEALTH[r.health][0]} color={HEALTH[r.health][1]} /> : '—'}</td>}
              <td>{r.id && !locked && <><Button size="small" onClick={() => onEdit(r)}>تعديل</Button><Button size="small" color="error" onClick={() => onDelete(r.id as string)}>حذف</Button></>}</td></tr>
          ))}
          {!rows.length && <tr><td colSpan={9}>لا توجد بنود بعد.</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={2}><b>المجموع</b></td><td><b>{fmt(planned)}</b></td>{expense && <td />}<td><b>{fmt(actual)}</b></td><td><b>{fmt(planned - actual)}</b></td><td /><td /><td />{expense && <td />}</tr></tfoot>
      </Box>
    </Card>
  );
}

export default function BudgetTab() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [view, setView] = useState<View>('EXPENSE_ITEMS'); const [unit, setUnit] = useState('ALL');
  const [data, setData] = useState<BudgetReport | null>(null); const [flow, setFlow] = useState<CashFlow | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [dlg, setDlg] = useState<Dlg | null>(null); const [unitsOpen, setUnitsOpen] = useState(false); const [newUnit, setNewUnit] = useState(''); const [pct, setPct] = useState('');
  const load = useCallback(() => { budgetApi.budget(year, unit === 'ALL' ? undefined : unit).then(setData).catch((e) => setErr(accessError(e))); budgetApi.cashflow(year).then(setFlow).catch(() => undefined); }, [year, unit]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, msg?: string) => { setErr(''); try { await fn(); if (msg) setOk(msg); load(); } catch (e) { setErr(accessError(e)); } };
  const save = () => dlg && run(async () => { await budgetApi.saveLine({ year, kind: dlg.kind, category: dlg.category, unitId: dlg.unitId, planned: Number(dlg.planned), ceiling: dlg.ceiling === '' ? null : Number(dlg.ceiling), note: dlg.note }); setDlg(null); }, 'حُفظ البند.');
  const del = (id: string) => { if (window.confirm('حذف هذا البند من الموازنة؟')) void run(() => budgetApi.deleteLine(id)); };
  const edit = (r: BudgetRow, kind: 'REVENUE' | 'EXPENSE') => setDlg({ id: r.id as string, kind, category: r.category, unitId: r.unitId, planned: String(r.planned), ceiling: r.id && r.ceiling !== r.planned ? String(r.ceiling) : '', note: r.note ?? '' });
  const locked = data?.status === 'APPROVED';
  const maxFlow = Math.max(1, ...(flow?.months.flatMap((m) => [m.inflow, m.outflow]) ?? [1]));
  const byUnit = useMemo(() => {
    const m = new Map<string, { name: string; planned: number; ceiling: number; actual: number; over: number }>();
    for (const r of data?.expense.rows ?? []) { if (!r.id) continue; const e = m.get(r.unitId) ?? { name: r.unitName, planned: 0, ceiling: 0, actual: 0, over: 0 }; e.planned += r.planned; e.ceiling += r.ceiling; e.actual += r.actual; if (r.health === 'OVER') e.over += 1; m.set(r.unitId, e); }
    return [...m.values()];
  }, [data]);
  const flagged = useMemo(() => (data?.expense.rows ?? []).filter((r) => r.id && r.health !== 'OK').sort((a, b) => (a.health === 'OVER' ? 0 : 1) - (b.health === 'OVER' ? 0 : 1)), [data]);
  const printIt = () => {
    if (!data) return;
    const rowsOf = (rs: BudgetRow[], tag?: string) => rs.map((r) => [...(tag ? [tag] : []), r.unitName, r.category, r.planned, r.ceiling || '', r.actual, r.remaining, pctText(r)]);
    const sign = ['المحاسب', 'المدير المالي', 'رئيس الجامعة'];
    if (view === 'FLOW' && flow) printTable(`المخطط المالي (التدفق النقدي) ${year}`, ['الشهر', 'الداخل', 'الخارج', 'الصافي', 'الرصيد التراكمي'], flow.months.map((m) => [m.month, m.inflow, m.outflow, m.net, m.balance]), ['المجموع', flow.totals.inflow, flow.totals.outflow, flow.totals.inflow - flow.totals.outflow, ''], sign);
    else if (view === 'FULL') printTable(`الموازنة العامة الشاملة ${year}`, ['النوع', 'الوحدة', 'البند', 'المخطط', 'السقف', 'الفعلي', 'المتبقي', 'النسبة'], [...rowsOf(data.revenue.rows, 'إيراد'), ...rowsOf(data.expense.rows, 'مصروف')], ['', '', `الفائض: مخطط ${data.surplusPlanned} / فعلي ${data.surplusActual}`, '', '', '', '', ''], sign);
    else if (view === 'UNITS') printTable(`توزيع الموازنة على الوحدات ${year}`, ['الوحدة', 'المخطط', 'السقف', 'الفعلي', 'نسبة التنفيذ', 'بنود متجاوزة'], byUnit.map((u) => [u.name, u.planned, u.ceiling, u.actual, u.ceiling ? `${Math.round((u.actual / u.ceiling) * 1000) / 10}%` : '—', u.over]), undefined, sign);
    else if (view === 'VARIANCE') printTable(`تقرير الفروقات والتجاوزات ${year}`, ['الوحدة', 'البند', 'المخطط', 'السقف', 'الفعلي', 'المتبقي', 'النسبة', 'الحالة'], flagged.map((r) => [r.unitName, r.category, r.planned, r.ceiling, r.actual, r.remaining, pctText(r), HEALTH[r.health][0]]), undefined, sign);
    else printTable(view === 'EXPENSE' ? `موازنة المصروفات ${year}` : `بنود المصروفات ${year}`, ['الوحدة', 'البند', 'المخطط', 'السقف', 'الفعلي', 'المتبقي', 'النسبة'], rowsOf(data.expense.rows), ['', 'المجموع', data.expense.planned, '', data.expense.actual, data.expense.planned - data.expense.actual, ''], sign);
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      {data && (data.overCount > 0 || data.nearCount > 0) && <Alert severity={data.overCount ? 'error' : 'warning'}>{data.overCount ? `${data.overCount} بند تجاوز سقفه. ` : ''}{data.nearCount ? `${data.nearCount} بند اقترب من سقفه (≥ ${data.alertPercent}%).` : ''} راجع «الفروقات والتجاوزات».</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField size="small" type="number" label="السنة" value={year} onChange={(e) => setYear(Number(e.target.value))} sx={{ width: 100 }} />
          {data && <Chip color={locked ? 'success' : 'warning'} label={locked ? `معتمدة (${data.approvedByName ?? ''})` : 'مسودة — السقوف غير مفروضة بعد'} />}
          <TextField size="small" select label="الوحدة" value={unit} onChange={(e) => setUnit(e.target.value)} sx={{ minWidth: 170 }}><MenuItem value="ALL">كل الوحدات</MenuItem><MenuItem value="GENERAL">الجامعة (عام)</MenuItem>{data?.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
          <Button onClick={() => setUnitsOpen(true)}>وحدات الموازنة</Button>
          {!locked && <Button variant="outlined" onClick={() => setDlg({ id: '', kind: 'EXPENSE', category: '', unitId: unit === 'ALL' || unit === 'GENERAL' ? '' : unit, planned: '', ceiling: '', note: '' })}>إضافة بند</Button>}
          {data && !locked && <Button variant="contained" onClick={() => { if (window.confirm(`اعتماد موازنة ${year}؟ ستُفرض سقوف البنود على سندات الدفع.`)) void run(() => budgetApi.approveYear(year), 'اعتُمدت الموازنة.'); }}>اعتماد الموازنة</Button>}
          {locked && <Button color="warning" onClick={() => { const r = window.prompt('سبب إعادة فتح الموازنة؟'); if (r) void run(() => budgetApi.reopenYear(year, r), 'أُعيد فتح الموازنة كمسودة.'); }}>إعادة فتح</Button>}
          <Button onClick={printIt}>طباعة</Button>
        </Box>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: View | null) => v && setView(v)} sx={{ flexWrap: 'wrap' }}>{VIEWS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup>
        {data && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><TextField size="small" type="number" label="نسبة التنبيه %" value={pct || data.alertPercent} onChange={(e) => setPct(e.target.value)} sx={{ width: 130 }} /><Button size="small" onClick={() => void run(() => budgetApi.setAlert(year, Number(pct || data.alertPercent)), 'حُفظت نسبة التنبيه.')}>حفظ النسبة</Button></Box>}
      </Card>
      {!data && view !== 'FLOW' && <Typography color="text.secondary">جارٍ التحميل…</Typography>}
      {data && (view === 'EXPENSE_ITEMS' || view === 'EXPENSE') && <Side title={view === 'EXPENSE' ? 'موازنة المصروفات (مصروفات فقط)' : 'بنود المصروفات'} {...data.expense} expense locked={!!locked} onDelete={del} onEdit={(r) => edit(r, 'EXPENSE')} />}
      {data && view === 'FULL' && (
        <>
          <Side title="الإيرادات" {...data.revenue} expense={false} locked={!!locked} onDelete={del} onEdit={(r) => edit(r, 'REVENUE')} />
          <Side title="المصروفات" {...data.expense} expense locked={!!locked} onDelete={del} onEdit={(r) => edit(r, 'EXPENSE')} />
          <Card sx={{ p: 2 }}><Typography sx={{ fontWeight: 800 }}>الفائض/العجز — مخطط: {fmt(data.surplusPlanned)} — فعلي: {fmt(data.surplusActual)}</Typography></Card>
        </>
      )}
      {data && view === 'UNITS' && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>توزيع موازنة المصروفات على الكليات والإدارات</Typography>
          <Box component="table" sx={TH}><thead><tr><th>الوحدة</th><th>المخطط</th><th>السقف</th><th>الفعلي</th><th>نسبة التنفيذ</th><th>بنود متجاوزة</th></tr></thead>
            <tbody>{byUnit.map((u) => <tr key={u.name}><td>{u.name}</td><td>{fmt(u.planned)}</td><td>{fmt(u.ceiling)}</td><td>{fmt(u.actual)}</td><td>{u.ceiling ? `${Math.round((u.actual / u.ceiling) * 1000) / 10}%` : '—'}</td><td>{u.over ? <Chip size="small" color="error" label={u.over} /> : 0}</td></tr>)}{!byUnit.length && <tr><td colSpan={6}>لا توجد بنود مصروفات.</td></tr>}</tbody></Box>
        </Card>
      )}
      {data && view === 'VARIANCE' && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>البنود المتجاوزة أو القريبة من سقفها</Typography>
          <Box component="table" sx={TH}><thead><tr><th>الوحدة</th><th>البند</th><th>المخطط</th><th>السقف</th><th>الفعلي</th><th>المتبقي</th><th>النسبة</th><th>الحالة</th></tr></thead>
            <tbody>{flagged.map((r) => <tr key={`${r.category}|${r.unitId}`}><td>{r.unitName}</td><td>{r.category}</td><td>{fmt(r.planned)}</td><td>{fmt(r.ceiling)}</td><td>{fmt(r.actual)}</td><td style={{ color: r.remaining < 0 ? '#c62828' : undefined }}>{fmt(r.remaining)}</td><td>{pctText(r)}</td><td><Chip size="small" label={HEALTH[r.health][0]} color={HEALTH[r.health][1]} /></td></tr>)}{!flagged.length && <tr><td colSpan={8}>لا توجد تجاوزات ولا بنود قريبة من سقفها.</td></tr>}</tbody></Box>
        </Card>
      )}
      {view === 'FLOW' && flow && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>التدفق النقدي الشهري {flow.year} — داخل {fmt(flow.totals.inflow)} / خارج {fmt(flow.totals.outflow)}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>الداخل = سندات القبض، الخارج = سندات الدفع والسلف. المستحقات لا تدخل حتى تُسدَّد.</Typography>
          <Box component="table" sx={TH}>
            <thead><tr><th>الشهر</th><th>الداخل</th><th>الخارج</th><th style={{ width: '34%' }}>المخطط</th><th>الصافي</th><th>الرصيد</th></tr></thead>
            <tbody>{flow.months.map((m) => (
              <tr key={m.month}><td>{m.month}</td><td>{fmt(m.inflow)}</td><td>{fmt(m.outflow)}</td>
                <td><Box sx={{ display: 'grid', gap: 0.3 }}><Box sx={{ height: 7, bgcolor: 'success.main', width: `${(m.inflow / maxFlow) * 100}%` }} /><Box sx={{ height: 7, bgcolor: 'error.main', width: `${(m.outflow / maxFlow) * 100}%` }} /></Box></td>
                <td>{fmt(m.net)}</td><td>{fmt(m.balance)}</td></tr>
            ))}</tbody>
          </Box>
        </Card>
      )}
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>بند موازنة — {year}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField select size="small" label="النوع" value={dlg?.kind ?? 'EXPENSE'} onChange={(e) => dlg && setDlg({ ...dlg, kind: e.target.value as 'REVENUE' | 'EXPENSE' })} disabled={!!dlg?.id}><MenuItem value="EXPENSE">مصروف</MenuItem><MenuItem value="REVENUE">إيراد</MenuItem></TextField>
          <TextField select size="small" label="الوحدة" value={dlg?.unitId ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, unitId: e.target.value })} disabled={!!dlg?.id}><MenuItem value="">الجامعة (عام)</MenuItem>{data?.units.filter((u) => u.isActive).map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
          <TextField size="small" label="اسم البند (يطابق تصنيف السندات ليُحسب الفعلي)" value={dlg?.category ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, category: e.target.value })} disabled={!!dlg?.id} />
          <TextField size="small" type="number" label="المبلغ المخطط" value={dlg?.planned ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, planned: e.target.value })} />
          {dlg?.kind === 'EXPENSE' && <TextField size="small" type="number" label="السقف الأعلى للصرف (فارغ = المخطط)" value={dlg?.ceiling ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, ceiling: e.target.value })} />}
          <TextField size="small" label="ملاحظة" value={dlg?.note ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, note: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
      </Dialog>
      <Dialog open={unitsOpen} onClose={() => setUnitsOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>وحدات الموازنة (كليات وإدارات)</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1, pt: '12px !important' }}>
          <Button variant="outlined" size="small" onClick={() => void run(async () => { const r = await budgetApi.syncColleges(); setOk(r.added ? `أُضيفت ${r.added} كلية كوحدات.` : 'كل الكليات مضافة مسبقاً.'); })}>إضافة الكليات تلقائياً</Button>
          {data?.units.map((u) => <Box key={u.id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><Typography>{u.name}{u.collegeId ? ' (كلية)' : ''}</Typography><Button size="small" color={u.isActive ? 'error' : 'primary'} onClick={() => void run(() => budgetApi.setUnitActive(u.id, !u.isActive))}>{u.isActive ? 'تعطيل' : 'تفعيل'}</Button></Box>)}
          <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth label="إدارة/وحدة جديدة" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} /><Button variant="outlined" onClick={() => void run(async () => { await budgetApi.addUnit(newUnit); setNewUnit(''); })}>إضافة</Button></Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setUnitsOpen(false)}>إغلاق</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
