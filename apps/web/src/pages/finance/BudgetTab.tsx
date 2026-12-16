import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { budgetApi, type BudgetReport, type BudgetRow, type CashFlow } from '../../api/finance';
import { printTable } from './tablePrint';

type View = 'EXPENSE_ITEMS' | 'EXPENSE' | 'FULL' | 'FLOW';
const VIEWS: Array<[View, string]> = [['EXPENSE_ITEMS', 'بنود المصروفات العامة'], ['EXPENSE', 'موازنة المصروفات'], ['FULL', 'الموازنة الشاملة'], ['FLOW', 'المخطط المالي (التدفق)']];
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const pctText = (r: BudgetRow) => (r.pct === null ? '—' : `${r.pct}%`);

function Side({ title, rows, planned, actual, onDelete, onEdit }: { title: string; rows: BudgetRow[]; planned: number; actual: number; onDelete?: (id: string) => void; onEdit?: (r: BudgetRow) => void }) {
  return (
    <Card sx={{ p: 2 }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
        <thead><tr><th>البند</th><th>المخطط</th><th>الفعلي</th><th>المتبقي</th><th>النسبة</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.category}><td>{r.category}{r.note ? <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> — {r.note}</Typography> : null}</td><td>{fmt(r.planned)}</td><td>{fmt(r.actual)}</td><td style={{ color: r.remaining < 0 ? '#c62828' : undefined }}>{fmt(r.remaining)}</td><td>{pctText(r)}</td>
              <td>{r.id && onEdit && <Button size="small" onClick={() => onEdit(r)}>تعديل</Button>}{r.id && onDelete && <Button size="small" color="error" onClick={() => onDelete(r.id as string)}>حذف</Button>}</td></tr>
          ))}
          {!rows.length && <tr><td colSpan={6}>لا توجد بنود بعد.</td></tr>}
        </tbody>
        <tfoot><tr><td><b>المجموع</b></td><td><b>{fmt(planned)}</b></td><td><b>{fmt(actual)}</b></td><td><b>{fmt(planned - actual)}</b></td><td /><td /></tr></tfoot>
      </Box>
    </Card>
  );
}

export default function BudgetTab() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [view, setView] = useState<View>('EXPENSE_ITEMS');
  const [data, setData] = useState<BudgetReport | null>(null); const [flow, setFlow] = useState<CashFlow | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [dlg, setDlg] = useState<{ kind: 'REVENUE' | 'EXPENSE'; category: string; planned: string; note: string } | null>(null);
  const load = useCallback(() => { budgetApi.budget(year).then(setData).catch((e) => setErr(accessError(e))); budgetApi.cashflow(year).then(setFlow).catch(() => undefined); }, [year]);
  useEffect(() => { load(); }, [load]);
  const save = async () => { if (!dlg) return; setErr(''); try { await budgetApi.saveLine({ year, kind: dlg.kind, category: dlg.category, planned: Number(dlg.planned), note: dlg.note }); setDlg(null); setOk('حُفظ البند.'); load(); } catch (e) { setErr(accessError(e)); } };
  const del = async (id: string) => { if (!window.confirm('حذف هذا البند من الموازنة؟')) return; try { await budgetApi.deleteLine(id); load(); } catch (e) { setErr(accessError(e)); } };
  const maxFlow = Math.max(1, ...(flow?.months.flatMap((m) => [m.inflow, m.outflow]) ?? [1]));
  const printIt = () => {
    if (!data) return;
    const rowsOf = (rs: BudgetRow[], tag?: string) => rs.map((r) => [...(tag ? [tag] : []), r.category, r.planned, r.actual, r.remaining, pctText(r)]);
    if (view === 'FLOW' && flow) printTable(`المخطط المالي (التدفق النقدي) ${year}`, ['الشهر', 'الداخل', 'الخارج', 'الصافي', 'الرصيد التراكمي'], flow.months.map((m) => [m.month, m.inflow, m.outflow, m.net, m.balance]), ['المجموع', flow.totals.inflow, flow.totals.outflow, flow.totals.inflow - flow.totals.outflow, ''], ['المحاسب', 'المدير المالي']);
    else if (view === 'FULL') printTable(`الموازنة العامة الشاملة ${year}`, ['النوع', 'البند', 'المخطط', 'الفعلي', 'المتبقي', 'النسبة'], [...rowsOf(data.revenue.rows, 'إيراد'), ...rowsOf(data.expense.rows, 'مصروف')], ['', `الفائض: مخطط ${data.surplusPlanned} / فعلي ${data.surplusActual}`, '', '', '', ''], ['المحاسب', 'المدير المالي', 'رئيس الجامعة']);
    else printTable(view === 'EXPENSE' ? `موازنة المصروفات ${year}` : `بنود المصروفات العامة ${year}`, ['البند', 'المخطط', 'الفعلي', 'المتبقي', 'النسبة'], rowsOf(data.expense.rows), ['المجموع', data.expense.planned, data.expense.actual, data.expense.planned - data.expense.actual, ''], ['المحاسب', 'المدير المالي']);
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" type="number" label="السنة" value={year} onChange={(e) => setYear(Number(e.target.value))} sx={{ width: 110 }} />
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: View | null) => v && setView(v)}>{VIEWS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup>
        {view !== 'FLOW' && <Button variant="outlined" onClick={() => setDlg({ kind: 'EXPENSE', category: '', planned: '', note: '' })}>إضافة بند</Button>}
        <Button onClick={printIt}>طباعة</Button>
      </Card>
      {view !== 'FLOW' && !data && <Typography color="text.secondary">جارٍ التحميل…</Typography>}
      {data && (view === 'EXPENSE_ITEMS' || view === 'EXPENSE') && <Side title={view === 'EXPENSE' ? 'موازنة المصروفات (مصروفات فقط)' : 'بنود المصروفات العامة'} {...data.expense} onDelete={(id) => void del(id)} onEdit={(r) => setDlg({ kind: 'EXPENSE', category: r.category, planned: String(r.planned), note: r.note ?? '' })} />}
      {data && view === 'FULL' && (
        <>
          <Side title="الإيرادات" {...data.revenue} onDelete={(id) => void del(id)} onEdit={(r) => setDlg({ kind: 'REVENUE', category: r.category, planned: String(r.planned), note: r.note ?? '' })} />
          <Side title="المصروفات" {...data.expense} onDelete={(id) => void del(id)} onEdit={(r) => setDlg({ kind: 'EXPENSE', category: r.category, planned: String(r.planned), note: r.note ?? '' })} />
          <Card sx={{ p: 2 }}><Typography sx={{ fontWeight: 800 }}>الفائض/العجز — مخطط: {fmt(data.surplusPlanned)} — فعلي: {fmt(data.surplusActual)}</Typography></Card>
        </>
      )}
      {view === 'FLOW' && flow && (
        <Card sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>التدفق النقدي الشهري {flow.year} — داخل {fmt(flow.totals.inflow)} / خارج {fmt(flow.totals.outflow)}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>الداخل = سندات القبض، الخارج = سندات الدفع والسلف. المستحقات لا تدخل حتى تُسدَّد.</Typography>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.6, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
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
          <TextField select size="small" label="النوع" value={dlg?.kind ?? 'EXPENSE'} onChange={(e) => dlg && setDlg({ ...dlg, kind: e.target.value as 'REVENUE' | 'EXPENSE' })}><MenuItem value="EXPENSE">مصروف</MenuItem><MenuItem value="REVENUE">إيراد</MenuItem></TextField>
          <TextField size="small" label="اسم البند (يطابق تصنيف السندات ليُحسب الفعلي)" value={dlg?.category ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, category: e.target.value })} />
          <TextField size="small" type="number" label="المبلغ المخطط" value={dlg?.planned ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, planned: e.target.value })} />
          <TextField size="small" label="ملاحظة" value={dlg?.note ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, note: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
