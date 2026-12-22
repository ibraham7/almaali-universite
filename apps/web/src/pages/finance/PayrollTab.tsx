import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { budgetApi, type AdvancesSheet, type PayrollRunRow, type PayrollSheet, type SalaryRow, type TaxStatement } from '../../api/finance';
import { printTable } from './tablePrint';
import { safeLabel } from '../../api/safeLabel';

type View = 'RUNS' | 'SALARIES' | 'TAX' | 'ADVANCES';
const VIEWS: Array<[View, string]> = [['RUNS', 'كشف الرواتب الشهري'], ['SALARIES', 'رواتب العاملين'], ['TAX', 'بيان الضرائب والأجور'], ['ADVANCES', 'كشف السلف والقروض']];
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const KIND: Record<string, string> = { EMPLOYEE: 'موظف', TEACHER: 'مدرس' };
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;

export default function PayrollTab() {
  const [view, setView] = useState<View>('RUNS');
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [runs, setRuns] = useState<PayrollRunRow[]>([]); const [sheet, setSheet] = useState<PayrollSheet | null>(null); const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [sal, setSal] = useState<SalaryRow[]>([]); const [edit, setEdit] = useState<{ row: SalaryRow; basic: string; allowances: string; taxRate: string } | null>(null);
  const [year, setYear] = useState(new Date().getFullYear()); const [tax, setTax] = useState<TaxStatement | null>(null); const [adv, setAdv] = useState<AdvancesSheet | null>(null);
  const [ded, setDed] = useState<Record<string, { a: string; o: string }>>({});
  const fail = (e: unknown) => setErr(accessError(e));
  const load = useCallback(() => {
    if (view === 'RUNS') budgetApi.runs().then(setRuns).catch(fail);
    if (view === 'SALARIES') budgetApi.salaries().then(setSal).catch(fail);
    if (view === 'TAX') budgetApi.tax(year).then(setTax).catch(fail);
    if (view === 'ADVANCES') budgetApi.advances().then(setAdv).catch(fail);
  }, [view, year]);
  useEffect(() => { load(); }, [load]);
  const open = async (id: string) => { try { setSheet(await budgetApi.run(id)); setDed({}); } catch (e) { fail(e); } };
  const create = async () => { setErr(''); try { setSheet(await budgetApi.createRun(month)); setDed({}); load(); } catch (e) { fail(e); } };
  const saveDed = async (lineId: string) => { const d = ded[lineId]; if (!d) return; try { setSheet(await budgetApi.saveLineDeductions(lineId, { advanceRecovery: Number(d.a || 0), otherDeductions: Number(d.o || 0) })); setDed((x) => { const n = { ...x }; delete n[lineId]; return n; }); } catch (e) { fail(e); } };
  const approve = async () => { if (!sheet || !window.confirm(`اعتماد كشف ${sheet.month}؟ سيُصدر مستحقات الرواتب ولا يمكن تعديله بعد ذلك.`)) return; try { setSheet(await budgetApi.approve(sheet.id)); setOk('اعتُمد الكشف وصدرت مستحقات الرواتب.'); load(); } catch (e) { fail(e); } };
  const delRun = async () => { if (!sheet || !window.confirm('حذف مسودة الكشف؟')) return; try { await budgetApi.deleteRun(sheet.id); setSheet(null); load(); } catch (e) { fail(e); } };
  const saveSal = async () => { if (!edit) return; try { await budgetApi.saveSalary(edit.row.partyId, { basic: Number(edit.basic), allowances: Number(edit.allowances || 0), taxRate: Number(edit.taxRate || 0) }); setEdit(null); load(); } catch (e) { fail(e); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2 }}><ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: View | null) => { if (v) { setView(v); setSheet(null); } }} sx={{ flexWrap: 'wrap' }}>{VIEWS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup></Card>

      {view === 'RUNS' && !sheet && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField size="small" label="الشهر (2027-03)" value={month} onChange={(e) => setMonth(e.target.value)} sx={{ width: 150 }} />
            <Button variant="contained" onClick={() => void create()}>إنشاء كشف الشهر</Button>
          </Box>
          <Box component="table" sx={TH}><thead><tr><th>الشهر</th><th>الحالة</th><th>العدد</th><th>الصافي</th><th>أنشأه</th><th>اعتمده</th><th /></tr></thead>
            <tbody>{runs.map((r) => <tr key={r.id}><td>{r.month}</td><td><Chip size="small" label={r.status === 'APPROVED' ? 'معتمد' : 'مسودة'} color={r.status === 'APPROVED' ? 'success' : 'warning'} /></td><td>{r.count}</td><td>{fmt(r.net)}</td><td>{r.createdByName ?? '—'}</td><td>{r.approvedByName ?? '—'}</td><td><Button size="small" onClick={() => void open(r.id)}>فتح</Button></td></tr>)}{!runs.length && <tr><td colSpan={7}>لا توجد كشوف.</td></tr>}</tbody></Box>
        </Card>
      )}
      {view === 'RUNS' && sheet && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button onClick={() => setSheet(null)}>رجوع</Button>
            <Typography sx={{ fontWeight: 800 }}>كشف رواتب {sheet.month}</Typography>
            <Chip size="small" label={sheet.status === 'APPROVED' ? 'معتمد' : 'مسودة'} color={sheet.status === 'APPROVED' ? 'success' : 'warning'} />
            <Box sx={{ flex: 1 }} />
            <Button onClick={() => printTable(`كشف رواتب الموظفين والمدرسين — ${sheet.month}`, ['#', 'الاسم', 'الصفة', 'الأساسي', 'البدلات', 'الإجمالي', 'الضريبة', 'استقطاع سلف', 'استقطاعات أخرى', 'الصافي', 'التوقيع'], sheet.lines.map((l, i) => [i + 1, l.name, KIND[l.kind] ?? safeLabel(l.kind), l.basic, l.allowances, l.gross, l.tax, l.advanceRecovery, l.otherDeductions, l.net, '']), ['', 'المجموع', '', '', '', sheet.totals.gross, sheet.totals.tax, sheet.totals.advanceRecovery, sheet.totals.otherDeductions, sheet.totals.net, ''], ['المحاسب', 'المدير المالي', 'رئيس الجامعة'])}>طباعة الكشف</Button>
            {sheet.status === 'DRAFT' && <><Button color="error" onClick={() => void delRun()}>حذف المسودة</Button><Button variant="contained" onClick={() => void approve()}>اعتماد الكشف</Button></>}
          </Box>
          <Box sx={{ overflowX: 'auto' }}><Box component="table" sx={TH}>
            <thead><tr><th>الاسم</th><th>الصفة</th><th>الإجمالي</th><th>الضريبة</th><th>سلفة متبقية</th><th>استقطاع سلفة</th><th>استقطاع آخر</th><th>الصافي</th><th /></tr></thead>
            <tbody>{sheet.lines.map((l) => {
              const d = ded[l.id] ?? { a: String(l.advanceRecovery), o: String(l.otherDeductions) };
              return <tr key={l.id}><td>{l.name}{l.details?.map((x, i) => <Box key={i} sx={{ fontSize: 11.5, color: 'text.secondary' }}>{x.name}: {x.effect === 'DEDUCT' ? '−' : '+'}{fmt(x.amount)}</Box>)}</td><td>{KIND[l.kind] ?? safeLabel(l.kind)}</td><td>{fmt(l.gross)}</td><td>{fmt(l.tax)}</td><td>{fmt(l.advanceBalance)}</td>
                <td>{sheet.status === 'DRAFT' ? <TextField size="small" type="number" value={d.a} onChange={(e) => setDed({ ...ded, [l.id]: { ...d, a: e.target.value } })} sx={{ width: 100 }} /> : fmt(l.advanceRecovery)}</td>
                <td>{sheet.status === 'DRAFT' ? <TextField size="small" type="number" value={d.o} onChange={(e) => setDed({ ...ded, [l.id]: { ...d, o: e.target.value } })} sx={{ width: 100 }} /> : fmt(l.otherDeductions)}</td>
                <td><b>{fmt(l.net)}</b></td><td>{ded[l.id] && <Button size="small" onClick={() => void saveDed(l.id)}>حفظ</Button>}</td></tr>;
            })}</tbody>
            <tfoot><tr><td colSpan={2}><b>المجموع</b></td><td><b>{fmt(sheet.totals.gross)}</b></td><td><b>{fmt(sheet.totals.tax)}</b></td><td /><td><b>{fmt(sheet.totals.advanceRecovery)}</b></td><td><b>{fmt(sheet.totals.otherDeductions)}</b></td><td><b>{fmt(sheet.totals.net)}</b></td><td /></tr></tfoot>
          </Box></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>الاعتماد لا يكون من منشئ الكشف. عند الاعتماد يُسجَّل لكل عامل مستحق براتبه الصافي، وما استُقطع من السلف يُسجَّل تسديداً.</Typography>
        </Card>
      )}

      {view === 'SALARIES' && (
        <Card sx={{ p: 2 }}>
          <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>تظهر هنا الأطراف المسجلة كموظف أو مدرس (من تبويب «كشف حساب طرف»). حدّد راتب كل منهم لتدخل في الكشف الشهري.</Typography>
          <Box component="table" sx={TH}><thead><tr><th>الاسم</th><th>الصفة</th><th>الأساسي</th><th>البدلات</th><th>الضريبة %</th><th /></tr></thead>
            <tbody>{sal.map((s) => <tr key={s.partyId}><td>{s.name}</td><td>{KIND[s.kind] ?? safeLabel(s.kind)}</td><td>{s.basic === null ? <Chip size="small" label="غير محدد" /> : fmt(s.basic)}</td><td>{s.allowances ?? '—'}</td><td>{s.taxRate ?? '—'}</td><td><Button size="small" onClick={() => setEdit({ row: s, basic: String(s.basic ?? ''), allowances: String(s.allowances ?? 0), taxRate: String(s.taxRate ?? 0) })}>تحديد/تعديل</Button></td></tr>)}{!sal.length && <tr><td colSpan={6}>لا يوجد موظفون أو مدرسون مسجلون كأطراف.</td></tr>}</tbody></Box>
        </Card>
      )}

      {view === 'TAX' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
            <TextField size="small" type="number" label="السنة" value={year} onChange={(e) => setYear(Number(e.target.value))} sx={{ width: 110 }} />
            {tax && <Button onClick={() => printTable(`بيان الرواتب والأجور لهيئة الضرائب والرسوم — ${tax.year}`, ['#', 'الاسم', 'الصفة', 'عدد الأشهر', 'إجمالي الأجور', 'الضريبة المقتطعة', 'الصافي'], tax.rows.map((r, i) => [i + 1, r.name, KIND[r.kind] ?? safeLabel(r.kind), r.months, r.gross, r.tax, r.net]), ['', 'المجموع', '', '', tax.totals.gross, tax.totals.tax, tax.totals.net], ['المحاسب', 'المدير المالي'])}>طباعة البيان</Button>}
          </Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>يُحسب من كشوف الرواتب المعتمدة فقط.</Typography>
          {tax && <Box component="table" sx={TH}><thead><tr><th>الاسم</th><th>الصفة</th><th>الأشهر</th><th>إجمالي الأجور</th><th>الضريبة</th><th>الصافي</th></tr></thead>
            <tbody>{tax.rows.map((r) => <tr key={r.partyId}><td>{r.name}</td><td>{KIND[r.kind] ?? safeLabel(r.kind)}</td><td>{r.months}</td><td>{fmt(r.gross)}</td><td>{fmt(r.tax)}</td><td>{fmt(r.net)}</td></tr>)}{!tax.rows.length && <tr><td colSpan={6}>لا توجد كشوف معتمدة في هذه السنة.</td></tr>}</tbody>
            <tfoot><tr><td colSpan={3}><b>المجموع</b></td><td><b>{fmt(tax.totals.gross)}</b></td><td><b>{fmt(tax.totals.tax)}</b></td><td><b>{fmt(tax.totals.net)}</b></td></tr></tfoot></Box>}
        </Card>
      )}

      {view === 'ADVANCES' && adv && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box><Button onClick={() => printTable('كشف السلف والقروض لجميع العاملين', ['#', 'الاسم', 'سلف', 'قروض', 'المسدَّد', 'المتبقي'], adv.rows.map((r, i) => [i + 1, r.name, r.advance, r.loan, r.repaid, r.remaining]), ['', 'المجموع', adv.totals.advance, adv.totals.loan, adv.totals.repaid, adv.totals.remaining], ['المحاسب', 'المدير المالي'])}>طباعة الكشف</Button></Box>
          <Box component="table" sx={TH}><thead><tr><th>الاسم</th><th>سلف</th><th>قروض</th><th>المسدَّد</th><th>المتبقي</th></tr></thead>
            <tbody>{adv.rows.map((r) => <tr key={r.partyId}><td>{r.name}</td><td>{fmt(r.advance)}</td><td>{fmt(r.loan)}</td><td>{fmt(r.repaid)}</td><td><b>{fmt(r.remaining)}</b></td></tr>)}{!adv.rows.length && <tr><td colSpan={5}>لا توجد سلف أو قروض.</td></tr>}</tbody>
            <tfoot><tr><td><b>المجموع</b></td><td><b>{fmt(adv.totals.advance)}</b></td><td><b>{fmt(adv.totals.loan)}</b></td><td><b>{fmt(adv.totals.repaid)}</b></td><td><b>{fmt(adv.totals.remaining)}</b></td></tr></tfoot></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>المسدَّد = سندات قبض بتصنيف «تسديد سلفة» (تُنشأ تلقائياً من استقطاع الراتب أو يدوياً).</Typography>
        </Card>
      )}

      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="xs">
        <DialogTitle>راتب {edit?.row.name}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField size="small" type="number" label="الراتب الأساسي" value={edit?.basic ?? ''} onChange={(e) => edit && setEdit({ ...edit, basic: e.target.value })} />
          <TextField size="small" type="number" label="البدلات" value={edit?.allowances ?? ''} onChange={(e) => edit && setEdit({ ...edit, allowances: e.target.value })} />
          <TextField size="small" type="number" label="نسبة الضريبة %" value={edit?.taxRate ?? ''} onChange={(e) => edit && setEdit({ ...edit, taxRate: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setEdit(null)}>إلغاء</Button><Button variant="contained" onClick={() => void saveSal()}>حفظ</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
