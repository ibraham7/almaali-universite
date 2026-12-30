import { tr } from './i18n';
import { start, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { budgetApi, type AdvancesSheet, type PayrollRunRow, type PayrollSheet, type SalaryRow, type TaxStatement } from '../../api/finance';
import { printTable } from './tablePrint';
import { safeLabel } from '../../api/safeLabel';

type View = 'RUNS' | 'SALARIES' | 'TAX' | 'ADVANCES';
const VIEWS: Array<[View, string]> = [['RUNS', tr('monthlyPayrollSheet')], ['SALARIES', tr('employeeSalaries')], ['TAX', tr('taxAndWagesStatement')], ['ADVANCES', tr('advancesAndLoansSheet')]];
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const KIND: Record<string, string> = { EMPLOYEE: tr('employee'), TEACHER: tr('instructor') };
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;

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
  const approve = async () => { if (!sheet || !window.confirm(tr('approveTheSheetSalaryDuesWill', { month: sheet.month }))) return; try { setSheet(await budgetApi.approve(sheet.id)); setOk(tr('theSheetWasApprovedAndSalary')); load(); } catch (e) { fail(e); } };
  const delRun = async () => { if (!sheet || !window.confirm(tr('deleteTheDraftSheet'))) return; try { await budgetApi.deleteRun(sheet.id); setSheet(null); load(); } catch (e) { fail(e); } };
  const saveSal = async () => { if (!edit) return; try { await budgetApi.saveSalary(edit.row.partyId, { basic: Number(edit.basic), allowances: Number(edit.allowances || 0), taxRate: Number(edit.taxRate || 0) }); setEdit(null); load(); } catch (e) { fail(e); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2 }}><ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: View | null) => { if (v) { setView(v); setSheet(null); } }} sx={{ flexWrap: 'wrap' }}>{VIEWS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup></Card>

      {view === 'RUNS' && !sheet && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField size="small" label={tr('month202703')} value={month} onChange={(e) => setMonth(e.target.value)} sx={{ width: 150 }} />
            <Button variant="contained" onClick={() => void create()}>{tr('createTheMonthlySheet')}</Button>
          </Box>
          <Box component="table" sx={TH}><thead><tr><th>{tr('month')}</th><th>{tr('status')}</th><th>{tr('count')}</th><th>{tr('net')}</th><th>{tr('createdBy')}</th><th>{tr('approvedBy2')}</th><th /></tr></thead>
            <tbody>{runs.map((r) => <tr key={r.id}><td>{r.month}</td><td><Chip size="small" label={r.status === 'APPROVED' ? tr('approved2') : tr('draft')} color={r.status === 'APPROVED' ? 'success' : 'warning'} /></td><td>{r.count}</td><td>{fmt(r.net)}</td><td>{r.createdByName ?? '—'}</td><td>{r.approvedByName ?? '—'}</td><td><Button size="small" onClick={() => void open(r.id)}>{tr('open2')}</Button></td></tr>)}{!runs.length && <tr><td colSpan={7}>{tr('thereAreNoSheets')}</td></tr>}</tbody></Box>
        </Card>
      )}
      {view === 'RUNS' && sheet && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button onClick={() => setSheet(null)}>{tc('back')}</Button>
            <Typography sx={{ fontWeight: 800 }}>{tr('payrollSheet', { month: sheet.month })}</Typography>
            <Chip size="small" label={sheet.status === 'APPROVED' ? tr('approved2') : tr('draft')} color={sheet.status === 'APPROVED' ? 'success' : 'warning'} />
            <Box sx={{ flex: 1 }} />
            <Button onClick={() => printTable(tr('employeeAndInstructorPayrollSheet', { month: sheet.month }), ['#', tr('name'), tr('position'), tr('basic'), tr('allowances'), tr('total'), tr('tax'), tr('advanceDeduction'), tr('otherDeductions'), tr('net'), tr('signature')], sheet.lines.map((l, i) => [i + 1, l.name, KIND[l.kind] ?? safeLabel(l.kind), l.basic, l.allowances, l.gross, l.tax, l.advanceRecovery, l.otherDeductions, l.net, '']), ['', tr('total2'), '', '', '', sheet.totals.gross, sheet.totals.tax, sheet.totals.advanceRecovery, sheet.totals.otherDeductions, sheet.totals.net, ''], [tr('accountant'), tr('financeManager'), tr('universityPresident')])}>{tr('printTheList')}</Button>
            {sheet.status === 'DRAFT' && <><Button color="error" onClick={() => void delRun()}>{tr('deleteTheDraft')}</Button><Button variant="contained" onClick={() => void approve()}>{tr('approveTheSheet')}</Button></>}
          </Box>
          <Box sx={{ overflowX: 'auto' }}><Box component="table" sx={TH}>
            <thead><tr><th>{tr('name')}</th><th>{tr('position')}</th><th>{tr('total')}</th><th>{tr('tax')}</th><th>{tr('remainingAdvance')}</th><th>{tr('advanceDeduction2')}</th><th>{tr('otherDeduction')}</th><th>{tr('net')}</th><th /></tr></thead>
            <tbody>{sheet.lines.map((l) => {
              const d = ded[l.id] ?? { a: String(l.advanceRecovery), o: String(l.otherDeductions) };
              return <tr key={l.id}><td>{l.name}{l.details?.map((x, i) => <Box key={i} sx={{ fontSize: 11.5, color: 'text.secondary' }}>{x.name}: {x.effect === 'DEDUCT' ? '−' : '+'}{fmt(x.amount)}</Box>)}</td><td>{KIND[l.kind] ?? safeLabel(l.kind)}</td><td>{fmt(l.gross)}</td><td>{fmt(l.tax)}</td><td>{fmt(l.advanceBalance)}</td>
                <td>{sheet.status === 'DRAFT' ? <TextField size="small" type="number" value={d.a} onChange={(e) => setDed({ ...ded, [l.id]: { ...d, a: e.target.value } })} sx={{ width: 100 }} /> : fmt(l.advanceRecovery)}</td>
                <td>{sheet.status === 'DRAFT' ? <TextField size="small" type="number" value={d.o} onChange={(e) => setDed({ ...ded, [l.id]: { ...d, o: e.target.value } })} sx={{ width: 100 }} /> : fmt(l.otherDeductions)}</td>
                <td><b>{fmt(l.net)}</b></td><td>{ded[l.id] && <Button size="small" onClick={() => void saveDed(l.id)}>{tc('save')}</Button>}</td></tr>;
            })}</tbody>
            <tfoot><tr><td colSpan={2}><b>{tr('total2')}</b></td><td><b>{fmt(sheet.totals.gross)}</b></td><td><b>{fmt(sheet.totals.tax)}</b></td><td /><td><b>{fmt(sheet.totals.advanceRecovery)}</b></td><td><b>{fmt(sheet.totals.otherDeductions)}</b></td><td><b>{fmt(sheet.totals.net)}</b></td><td /></tr></tfoot>
          </Box></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>{tr('thePersonWhoCreatedTheSheet')}</Typography>
        </Card>
      )}

      {view === 'SALARIES' && (
        <Card sx={{ p: 2 }}>
          <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>{tr('partiesRecordedAsEmployeesOrInstructors')}</Typography>
          <Box component="table" sx={TH}><thead><tr><th>{tr('name')}</th><th>{tr('position')}</th><th>{tr('basic')}</th><th>{tr('allowances')}</th><th>{tr('tax2')}</th><th /></tr></thead>
            <tbody>{sal.map((s) => <tr key={s.partyId}><td>{s.name}</td><td>{KIND[s.kind] ?? safeLabel(s.kind)}</td><td>{s.basic === null ? <Chip size="small" label={tr('notSpecified')} /> : fmt(s.basic)}</td><td>{s.allowances ?? '—'}</td><td>{s.taxRate ?? '—'}</td><td><Button size="small" onClick={() => setEdit({ row: s, basic: String(s.basic ?? ''), allowances: String(s.allowances ?? 0), taxRate: String(s.taxRate ?? 0) })}>{tr('setEdit')}</Button></td></tr>)}{!sal.length && <tr><td colSpan={6}>{tr('thereAreNoEmployeesOrInstructors')}</td></tr>}</tbody></Box>
        </Card>
      )}

      {view === 'TAX' && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
            <TextField size="small" type="number" label={tr('year')} value={year} onChange={(e) => setYear(Number(e.target.value))} sx={{ width: 110 }} />
            {tax && <Button onClick={() => printTable(tr('salariesAndWagesStatementForThe', { year: tax.year }), ['#', tr('name'), tr('position'), tr('numberOfMonths'), tr('totalWages'), tr('taxDeducted'), tr('net')], tax.rows.map((r, i) => [i + 1, r.name, KIND[r.kind] ?? safeLabel(r.kind), r.months, r.gross, r.tax, r.net]), ['', tr('total2'), '', '', tax.totals.gross, tax.totals.tax, tax.totals.net], [tr('accountant'), tr('financeManager')])}>{tr('printTheStatement')}</Button>}
          </Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>{tr('calculatedFromApprovedPayrollSheetsOnly')}</Typography>
          {tax && <Box component="table" sx={TH}><thead><tr><th>{tr('name')}</th><th>{tr('position')}</th><th>{tr('months')}</th><th>{tr('totalWages')}</th><th>{tr('tax')}</th><th>{tr('net')}</th></tr></thead>
            <tbody>{tax.rows.map((r) => <tr key={r.partyId}><td>{r.name}</td><td>{KIND[r.kind] ?? safeLabel(r.kind)}</td><td>{r.months}</td><td>{fmt(r.gross)}</td><td>{fmt(r.tax)}</td><td>{fmt(r.net)}</td></tr>)}{!tax.rows.length && <tr><td colSpan={6}>{tr('thereAreNoApprovedSheetsIn')}</td></tr>}</tbody>
            <tfoot><tr><td colSpan={3}><b>{tr('total2')}</b></td><td><b>{fmt(tax.totals.gross)}</b></td><td><b>{fmt(tax.totals.tax)}</b></td><td><b>{fmt(tax.totals.net)}</b></td></tr></tfoot></Box>}
        </Card>
      )}

      {view === 'ADVANCES' && adv && (
        <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
          <Box><Button onClick={() => printTable(tr('advancesAndLoansOfAllEmployees'), ['#', tr('name'), tr('advances2'), tr('loans'), tr('repaid'), tr('remaining')], adv.rows.map((r, i) => [i + 1, r.name, r.advance, r.loan, r.repaid, r.remaining]), ['', tr('total2'), adv.totals.advance, adv.totals.loan, adv.totals.repaid, adv.totals.remaining], [tr('accountant'), tr('financeManager')])}>{tr('printTheList')}</Button></Box>
          <Box component="table" sx={TH}><thead><tr><th>{tr('name')}</th><th>{tr('advances2')}</th><th>{tr('loans')}</th><th>{tr('repaid')}</th><th>{tr('remaining')}</th></tr></thead>
            <tbody>{adv.rows.map((r) => <tr key={r.partyId}><td>{r.name}</td><td>{fmt(r.advance)}</td><td>{fmt(r.loan)}</td><td>{fmt(r.repaid)}</td><td><b>{fmt(r.remaining)}</b></td></tr>)}{!adv.rows.length && <tr><td colSpan={5}>{tr('thereAreNoAdvancesOrLoans')}</td></tr>}</tbody>
            <tfoot><tr><td><b>{tr('total2')}</b></td><td><b>{fmt(adv.totals.advance)}</b></td><td><b>{fmt(adv.totals.loan)}</b></td><td><b>{fmt(adv.totals.repaid)}</b></td><td><b>{fmt(adv.totals.remaining)}</b></td></tr></tfoot></Box>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>{tr('repaidReceiptVouchersClassifiedAsAdvance')}</Typography>
        </Card>
      )}

      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('salaryOf', { name: edit?.row.name })}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField size="small" type="number" label={tr('basicSalary')} value={edit?.basic ?? ''} onChange={(e) => edit && setEdit({ ...edit, basic: e.target.value })} />
          <TextField size="small" type="number" label={tr('allowances')} value={edit?.allowances ?? ''} onChange={(e) => edit && setEdit({ ...edit, allowances: e.target.value })} />
          <TextField size="small" type="number" label={tr('taxRate')} value={edit?.taxRate ?? ''} onChange={(e) => edit && setEdit({ ...edit, taxRate: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void saveSal()}>{tc('save')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
