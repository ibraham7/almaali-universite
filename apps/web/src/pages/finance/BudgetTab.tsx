import { tr } from './i18n';
import { start, tTerm, tc } from '../../i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { budgetApi, type BudgetHealth, type BudgetReport, type BudgetRow, type CashFlow } from '../../api/finance';
import { printTable } from './tablePrint';

type View = 'EXPENSE_ITEMS' | 'EXPENSE' | 'FULL' | 'UNITS' | 'VARIANCE' | 'FLOW';
const VIEWS: Array<[View, string]> = [['EXPENSE_ITEMS', tr('expenseItems')], ['EXPENSE', tr('expenseBudget')], ['FULL', tr('overallBudget')], ['UNITS', tr('distributionToUnits')], ['VARIANCE', tr('differencesAndOverspending')], ['FLOW', tr('financialPlanCashFlow')]];
const HEALTH: Record<BudgetHealth, [string, 'success' | 'warning' | 'error']> = { OK: [tr('withinTheCeiling'), 'success'], NEAR: [tr('closeToTheCeiling'), 'warning'], OVER: [tr('over'), 'error'] };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const pctText = (r: BudgetRow) => (r.pct === null ? '—' : `${r.pct}%`);
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
type Dlg = { id: string; kind: 'REVENUE' | 'EXPENSE'; category: string; unitId: string; planned: string; ceiling: string; note: string };

function Side({ title, rows, planned, actual, expense, locked, onDelete, onEdit }: { title: string; rows: BudgetRow[]; planned: number; actual: number; expense: boolean; locked: boolean; onDelete: (id: string) => void; onEdit: (r: BudgetRow) => void }) {
  return (
    <Card sx={{ p: 2, overflowX: 'auto' }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
      <Box component="table" sx={TH}>
        <thead><tr><th>{tr('unit')}</th><th>{tr('item')}</th><th>{tr('planned')}</th>{expense && <th>{tr('ceiling')}</th>}<th>{tr('actual')}</th><th>{tr('remaining')}</th><th>{tr('percentage')}</th>{expense && <th>{tr('status')}</th>}<th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${tTerm(r.category)}|${r.unitId}`}><td>{tTerm(r.unitName)}</td><td>{tTerm(r.category)}{r.note ? <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> — {r.note}</Typography> : null}</td><td>{fmt(r.planned)}</td>{expense && <td>{r.id ? fmt(r.ceiling) : '—'}</td>}<td>{fmt(r.actual)}</td><td style={{ color: r.remaining < 0 ? '#c62828' : undefined }}>{fmt(r.remaining)}</td><td>{pctText(r)}</td>
              {expense && <td>{r.id ? <Chip size="small" label={HEALTH[r.health][0]} color={HEALTH[r.health][1]} /> : '—'}</td>}
              <td>{r.id && !locked && <><Button size="small" onClick={() => onEdit(r)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => onDelete(r.id as string)}>{tc('delete')}</Button></>}</td></tr>
          ))}
          {!rows.length && <tr><td colSpan={9}>{tr('thereAreNoItemsYet')}</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={2}><b>{tr('total2')}</b></td><td><b>{fmt(planned)}</b></td>{expense && <td />}<td><b>{fmt(actual)}</b></td><td><b>{fmt(planned - actual)}</b></td><td /><td /><td />{expense && <td />}</tr></tfoot>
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
  const save = () => dlg && run(async () => { await budgetApi.saveLine({ year, kind: dlg.kind, category: dlg.category, unitId: dlg.unitId, planned: Number(dlg.planned), ceiling: dlg.ceiling === '' ? null : Number(dlg.ceiling), note: dlg.note }); setDlg(null); }, tr('theItemWasSaved'));
  const del = (id: string) => { if (window.confirm(tr('deleteThisItemFromTheBudget'))) void run(() => budgetApi.deleteLine(id)); };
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
    const rowsOf = (rs: BudgetRow[], tag?: string) => rs.map((r) => [...(tag ? [tag] : []), r.unitName, tTerm(r.category), r.planned, r.ceiling || '', r.actual, r.remaining, pctText(r)]);
    const sign = [tr('accountant'), tr('financeManager'), tr('universityPresident')];
    if (view === 'FLOW' && flow) printTable(tr('financialPlanCashFlow2', { year }), [tr('month'), tr('in'), tr('out'), tr('net'), tr('cumulativeBalance')], flow.months.map((m) => [m.month, m.inflow, m.outflow, m.net, m.balance]), [tr('total2'), flow.totals.inflow, flow.totals.outflow, flow.totals.inflow - flow.totals.outflow, ''], sign);
    else if (view === 'FULL') printTable(tr('overallGeneralBudget', { year }), [tr('type'), tr('unit'), tr('item'), tr('planned'), tr('ceiling'), tr('actual'), tr('remaining'), tr('percentage')], [...rowsOf(data.revenue.rows, tr('revenue')), ...rowsOf(data.expense.rows, tr('expense'))], ['', '', tr('surplusPlannedActual', { surplusPlanned: data.surplusPlanned, surplusActual: data.surplusActual }), '', '', '', '', ''], sign);
    else if (view === 'UNITS') printTable(tr('budgetDistributionToUnits', { year }), [tr('unit'), tr('planned'), tr('ceiling'), tr('actual'), tr('spendingRate'), tr('itemsOverTheCeiling')], byUnit.map((u) => [u.name, u.planned, u.ceiling, u.actual, u.ceiling ? `${Math.round((u.actual / u.ceiling) * 1000) / 10}%` : '—', u.over]), undefined, sign);
    else if (view === 'VARIANCE') printTable(tr('differencesAndOverspendingReport', { year }), [tr('unit'), tr('item'), tr('planned'), tr('ceiling'), tr('actual'), tr('remaining'), tr('percentage'), tr('status')], flagged.map((r) => [r.unitName, tTerm(r.category), r.planned, r.ceiling, r.actual, r.remaining, pctText(r), HEALTH[r.health][0]]), undefined, sign);
    else printTable(view === 'EXPENSE' ? tr('expenseBudget2', { year }) : tr('expenseItems2', { year }), [tr('unit'), tr('item'), tr('planned'), tr('ceiling'), tr('actual'), tr('remaining'), tr('percentage')], rowsOf(data.expense.rows), ['', tr('total2'), data.expense.planned, '', data.expense.actual, data.expense.planned - data.expense.actual, ''], sign);
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      {data && (data.overCount > 0 || data.nearCount > 0) && <Alert severity={data.overCount ? 'error' : 'warning'}>{tr('seeDifferencesAndOverspending', { v0: data.overCount ? `${tr('itemIsOverItsCeiling', { count: data.overCount })} ` : '', v1: data.nearCount ? tr('i0ItemIsCloseTo', { count: data.nearCount, alertPercent: data.alertPercent }) : '' })}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField size="small" type="number" label={tr('year')} value={year} onChange={(e) => setYear(Number(e.target.value))} sx={{ width: 100 }} />
          {data && <Chip color={locked ? 'success' : 'warning'} label={locked ? tr('approved', { v0: data.approvedByName ?? '' }) : tr('draftTheCeilingsAreNotEnforced')} />}
          <TextField size="small" select label={tr('unit')} value={unit} onChange={(e) => setUnit(e.target.value)} sx={{ minWidth: 170 }}><MenuItem value="ALL">{tr('allUnits')}</MenuItem><MenuItem value="GENERAL">{tr('universityGeneral')}</MenuItem>{data?.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
          <Button onClick={() => setUnitsOpen(true)}>{tr('budgetUnits')}</Button>
          {!locked && <Button variant="outlined" onClick={() => setDlg({ id: '', kind: 'EXPENSE', category: '', unitId: unit === 'ALL' || unit === 'GENERAL' ? '' : unit, planned: '', ceiling: '', note: '' })}>{tr('addAnItem')}</Button>}
          {data && !locked && <Button variant="contained" onClick={() => { if (window.confirm(tr('approveTheBudgetTheItemCeilings', { year }))) void run(() => budgetApi.approveYear(year), tr('theBudgetWasApproved')); }}>{tr('approveTheBudget')}</Button>}
          {locked && <Button color="warning" onClick={() => { const r = window.prompt(tr('reasonForReopeningTheBudget')); if (r) void run(() => budgetApi.reopenYear(year, r), tr('theBudgetWasReopenedAsA')); }}>{tr('reopen')}</Button>}
          <Button onClick={printIt}>{tr('print')}</Button>
        </Box>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v: View | null) => v && setView(v)} sx={{ flexWrap: 'wrap' }}>{VIEWS.map(([k, l]) => <ToggleButton key={k} value={k}>{l}</ToggleButton>)}</ToggleButtonGroup>
        {data && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><TextField size="small" type="number" label={tr('alertPercentage')} value={pct || data.alertPercent} onChange={(e) => setPct(e.target.value)} sx={{ width: 130 }} /><Button size="small" onClick={() => void run(() => budgetApi.setAlert(year, Number(pct || data.alertPercent)), tr('theAlertPercentageWasSaved'))}>{tr('saveThePercentage')}</Button></Box>}
      </Card>
      {!data && view !== 'FLOW' && <Typography color="text.secondary">{tr('loading')}</Typography>}
      {data && (view === 'EXPENSE_ITEMS' || view === 'EXPENSE') && <Side title={view === 'EXPENSE' ? tr('expenseBudgetExpensesOnly') : tr('expenseItems')} {...data.expense} expense locked={!!locked} onDelete={del} onEdit={(r) => edit(r, 'EXPENSE')} />}
      {data && view === 'FULL' && (
        <>
          <Side title={tr('revenues')} {...data.revenue} expense={false} locked={!!locked} onDelete={del} onEdit={(r) => edit(r, 'REVENUE')} />
          <Side title={tr('expenses')} {...data.expense} expense locked={!!locked} onDelete={del} onEdit={(r) => edit(r, 'EXPENSE')} />
          <Card sx={{ p: 2 }}><Typography sx={{ fontWeight: 800 }}>{tr('surplusDeficitPlannedActual', { surplusPlanned: fmt(data.surplusPlanned), surplusActual: fmt(data.surplusActual) })}</Typography></Card>
        </>
      )}
      {data && view === 'UNITS' && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('expenseBudgetDistributionToCollegesAnd')}</Typography>
          <Box component="table" sx={TH}><thead><tr><th>{tr('unit')}</th><th>{tr('planned')}</th><th>{tr('ceiling')}</th><th>{tr('actual')}</th><th>{tr('spendingRate')}</th><th>{tr('itemsOverTheCeiling')}</th></tr></thead>
            <tbody>{byUnit.map((u) => <tr key={u.name}><td>{u.name}</td><td>{fmt(u.planned)}</td><td>{fmt(u.ceiling)}</td><td>{fmt(u.actual)}</td><td>{u.ceiling ? `${Math.round((u.actual / u.ceiling) * 1000) / 10}%` : '—'}</td><td>{u.over ? <Chip size="small" color="error" label={u.over} /> : 0}</td></tr>)}{!byUnit.length && <tr><td colSpan={6}>{tr('thereAreNoExpenseItems')}</td></tr>}</tbody></Box>
        </Card>
      )}
      {data && view === 'VARIANCE' && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('itemsOverOrCloseToTheir')}</Typography>
          <Box component="table" sx={TH}><thead><tr><th>{tr('unit')}</th><th>{tr('item')}</th><th>{tr('planned')}</th><th>{tr('ceiling')}</th><th>{tr('actual')}</th><th>{tr('remaining')}</th><th>{tr('percentage')}</th><th>{tr('status')}</th></tr></thead>
            <tbody>{flagged.map((r) => <tr key={`${tTerm(r.category)}|${r.unitId}`}><td>{tTerm(r.unitName)}</td><td>{tTerm(r.category)}</td><td>{fmt(r.planned)}</td><td>{fmt(r.ceiling)}</td><td>{fmt(r.actual)}</td><td style={{ color: r.remaining < 0 ? '#c62828' : undefined }}>{fmt(r.remaining)}</td><td>{pctText(r)}</td><td><Chip size="small" label={HEALTH[r.health][0]} color={HEALTH[r.health][1]} /></td></tr>)}{!flagged.length && <tr><td colSpan={8}>{tr('noItemsAreOverOrClose')}</td></tr>}</tbody></Box>
        </Card>
      )}
      {view === 'FLOW' && flow && (
        <Card sx={{ p: 2, overflowX: 'auto' }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('monthlyCashFlowInOut', { year: flow.year, inflow: fmt(flow.totals.inflow), outflow: fmt(flow.totals.outflow) })}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>{tr('inReceiptVouchersOutPaymentAnd')}</Typography>
          <Box component="table" sx={TH}>
            <thead><tr><th>{tr('month')}</th><th>{tr('in')}</th><th>{tr('out')}</th><th style={{ width: '34%' }}>{tr('planned')}</th><th>{tr('net')}</th><th>{tr('balance2')}</th></tr></thead>
            <tbody>{flow.months.map((m) => (
              <tr key={m.month}><td>{m.month}</td><td>{fmt(m.inflow)}</td><td>{fmt(m.outflow)}</td>
                <td><Box sx={{ display: 'grid', gap: 0.3 }}><Box sx={{ height: 7, bgcolor: 'success.main', width: `${(m.inflow / maxFlow) * 100}%` }} /><Box sx={{ height: 7, bgcolor: 'error.main', width: `${(m.outflow / maxFlow) * 100}%` }} /></Box></td>
                <td>{fmt(m.net)}</td><td>{fmt(m.balance)}</td></tr>
            ))}</tbody>
          </Box>
        </Card>
      )}
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('budgetItem', { year })}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <TextField select size="small" label={tr('type')} value={dlg?.kind ?? 'EXPENSE'} onChange={(e) => dlg && setDlg({ ...dlg, kind: e.target.value as 'REVENUE' | 'EXPENSE' })} disabled={!!dlg?.id}><MenuItem value="EXPENSE">{tr('expense')}</MenuItem><MenuItem value="REVENUE">{tr('revenue')}</MenuItem></TextField>
          <TextField select size="small" label={tr('unit')} value={dlg?.unitId ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, unitId: e.target.value })} disabled={!!dlg?.id}><MenuItem value="">{tr('universityGeneral')}</MenuItem>{data?.units.filter((u) => u.isActive).map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('itemNameSameAsTheVoucher')} value={dlg?.category ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, category: e.target.value })} disabled={!!dlg?.id} />
          <TextField size="small" type="number" label={tr('plannedAmount')} value={dlg?.planned ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, planned: e.target.value })} />
          {dlg?.kind === 'EXPENSE' && <TextField size="small" type="number" label={tr('spendingCeilingEmptyPlanned')} value={dlg?.ceiling ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, ceiling: e.target.value })} />}
          <TextField size="small" label={tr('note')} value={dlg?.note ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, note: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      <Dialog open={unitsOpen} onClose={() => setUnitsOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('budgetUnitsCollegesAndDepartments')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1, pt: '12px !important' }}>
          <Button variant="outlined" size="small" onClick={() => void run(async () => { const r = await budgetApi.syncColleges(); setOk(r.added ? tr('collegeWasAddedAsAUnit', { count: r.added }) : tr('allCollegesAreAlreadyAdded')); })}>{tr('addTheCollegesAutomatically')}</Button>
          {data?.units.map((u) => <Box key={u.id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><Typography>{u.name}{u.collegeId ? ` ${tr('college2')}` : ''}</Typography><Button size="small" color={u.isActive ? 'error' : 'primary'} onClick={() => void run(() => budgetApi.setUnitActive(u.id, !u.isActive))}>{u.isActive ? tr('deactivate') : tr('activate')}</Button></Box>)}
          <Box sx={{ display: 'flex', gap: 1 }}><TextField size="small" fullWidth label={tr('newDepartmentUnit')} value={newUnit} onChange={(e) => setNewUnit(e.target.value)} /><Button variant="outlined" onClick={() => void run(async () => { await budgetApi.addUnit(newUnit); setNewUnit(''); })}>{tr('add')}</Button></Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setUnitsOpen(false)}>{tc('close')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
