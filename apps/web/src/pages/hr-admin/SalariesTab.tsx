import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Checkbox, FormControlLabel, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, DateInput, Export, FormDialog, Grid, Note, Search, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, CATEGORY, fmt, localDay, query, send, useGet, type HrOptions, type PayDetail, type PayItem, type PayPreview, type PayRules, type SalaryRow } from './hrApi';

type Can = (k: string) => boolean; const EFFECT: Record<string, string> = { ADD: tr('add'), DEDUCT: tr('deduction') };
export const DetailLines = ({ details }: { details: PayDetail[] }) => <Box sx={{ fontSize: 12.5 }}>{details.map((d, i) => <Box key={i} sx={{ color: d.effect === 'DEDUCT' ? 'error.main' : 'success.dark' }}>{d.name}: {d.effect === 'DEDUCT' ? '−' : '+'}{fmt(d.amount)}</Box>)}</Box>;

export function SalariesTab({ o, can }: { o: HrOptions; can: Can }) {
  const [search, setSearch] = useState(''); const { data, err, reload } = useGet<SalaryRow[]>(`/payroll/employees${query({ search })}`); const fb = useFeedback(); const manage = can('hr.payroll.manage'); const [openId, setOpenId] = useState<string | null>(null); const [form, setForm] = useState<{ kind: 'salary' | 'item' | 'end'; item?: PayItem } | null>(null);
  const row = data?.find((r) => r.employeeId === openId);
  const itemFields: Field[] = [{ key: 'typeId', label: tr('item'), type: 'select', options: o.lookups.filter((l) => l.kind === 'PAY_ITEM' && l.isActive).map((l) => [l.id, `${tTerm(l.nameAr)} (${EFFECT[String(l.meta.effect)] ?? ''})`]), none: null, full: true }, { key: 'mode', label: tr('calculationMethod'), type: 'select', options: [['AMOUNT', tr('fixedAmount')], ['PERCENT', tr('percentageOfBasic')]], none: null }, { key: 'value', label: tr('value'), type: 'number' }, { key: 'fromMonth', label: tr('fromMonth'), type: 'month' }, { key: 'toMonth', label: tr('untilMonth'), type: 'month', help: tr('emptyOngoingForOneTimeSame') }, { key: 'note', label: tr('note'), type: 'area' }];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block><Bar><Search onChange={setSearch} /><Box sx={{ flex: 1 }} />{data && <Export title={tr('employeeSalaries')} heads={[tr('number'), tr('name'), tr('category'), tr('basic'), tr('fixedAllowances'), tr('tax2'), tr('payment')]} rows={() => data.map((r) => [r.number, r.fullName, CATEGORY[r.category], r.basic ?? '', r.allowances ?? '', r.taxRate ?? '', r.basic === null ? tr('notSpecified') : r.isActive ? tr('active2') : tr('stopped')])} />}</Bar><Note>{tr('theSalarySetHereIsThe')}</Note></Block>
      {row && (
        <Block title={tr('salaryOf', { fullName: row.fullName })} action={<>{manage && <><Button size="small" variant="outlined" onClick={() => setForm({ kind: 'salary' })}>{row.basic === null ? tr('setTheSalary') : tr('editTheSalary')}</Button><Button size="small" variant="contained" onClick={() => setForm({ kind: 'item' })}>{tr('addAnAllowanceOrDeduction')}</Button></>}<Button size="small" onClick={() => setOpenId(null)}>{tc('close')}</Button></>}>
          <Bar><span>{tr('basic2')} <b>{fmt(row.basic)}</b></span><span>{tr('fixedAllowances2')} <b>{fmt(row.allowances)}</b></span><span>{tr('tax3')} <b>{row.taxRate === null ? '—' : `${row.taxRate}%`}</b></span>{row.basic !== null && !row.isActive && <Chip size="small" color="warning" label={tr('paymentIsStopped')} />}</Bar>
          <Grid heads={[tr('item'), tr('effect'), tr('value'), tr('duration'), tr('note'), '']} count={row.items.length} empty={tr('thereAreNoExtraAllowancesOr')}>
            {row.items.map((i) => <tr key={i.id}><td>{tTerm(i.type)}</td><td><Chip size="small" label={EFFECT[i.effect]} color={i.effect === 'ADD' ? 'success' : 'error'} variant={i.current ? 'filled' : 'outlined'} /></td><td>{i.mode === 'PERCENT' ? tr('ofBasic', { value: fmt(i.value) }) : fmt(i.value)}</td><td>{i.toMonth === i.fromMonth ? tr('monthOnly', { fromMonth: i.fromMonth }) : `${i.fromMonth} – ${i.toMonth ?? tr('ongoing')}`}</td><td>{i.note ?? ''}</td>
              <td>{manage && <><Button size="small" onClick={() => setForm({ kind: 'end', item: i })}>{tr('stop')}</Button><Button size="small" color="error" onClick={() => { if (window.confirm(tr('deleteThisItem'))) void fb.run(() => send('delete', `/payroll/items/${i.id}`), tr('theItemWasDeleted')).then(reload); }}>{tc('delete')}</Button></>}</td></tr>)}
          </Grid>
        </Block>
      )}
      <Block>{!data && !err ? <Busy /> : <Grid heads={[tr('number'), tr('name'), tr('category'), tr('jobTitle2'), tr('basic'), tr('fixedAllowances'), tr('tax'), tr('activeItems'), '']} count={data?.length ?? 0} empty={tr('thereAreNoEmployees')}>
        {data?.map((r) => <tr key={r.employeeId}><td>{r.number}</td><td><b>{r.fullName}</b></td><td>{CATEGORY[r.category]}</td><td>{tTerm(r.jobTitle) ?? '—'}</td><td>{r.basic === null ? <Chip size="small" label={tr('notSpecified')} /> : fmt(r.basic)}</td><td>{fmt(r.allowances)}</td><td>{r.taxRate === null ? '—' : `${r.taxRate}%`}</td><td>{r.items.filter((i) => i.current).length || '—'}</td><td><Button size="small" onClick={() => { setOpenId(r.employeeId); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{tr('details3')}</Button></td></tr>)}
      </Grid>}</Block>
      {row && form?.kind === 'salary' && <FormDialog title={tr('salaryOf', { fullName: row.fullName })} fields={[{ key: 'basic', label: tr('basicSalary'), type: 'number' }, { key: 'allowances', label: tr('monthlyFixedAllowances'), type: 'number' }, { key: 'taxRate', label: tr('taxRate'), type: 'number' }, { key: 'isActive', label: tr('includedInThePayrollSheet'), type: 'bool' }]} initial={{ basic: row.basic ?? '', allowances: row.allowances ?? 0, taxRate: row.taxRate ?? 0, isActive: row.basic === null ? true : row.isActive }} onClose={() => setForm(null)} onSave={async (v) => { await send('put', `/payroll/employees/${row.employeeId}`, v); fb.setOk(tr('theSalaryWasSaved')); reload(); }} />}
      {row && form?.kind === 'item' && <FormDialog title={tr('allowanceOrDeduction', { fullName: row.fullName })} fields={itemFields} initial={{ mode: 'AMOUNT', typeId: active(o, 'PAY_ITEM')[0]?.[0], fromMonth: localDay().slice(0, 7) }} onClose={() => setForm(null)} onSave={async (v) => { await send('post', `/payroll/employees/${row.employeeId}/items`, v); fb.setOk(tr('theItemWasAdded')); reload(); }} />}
      {form?.kind === 'end' && form.item && <FormDialog title={tr('stop2', { type: tTerm(form.item.type) })} fields={[{ key: 'toMonth', label: tr('lastMonthItIsPaid'), type: 'month' }]} initial={{ toMonth: localDay().slice(0, 7) }} saveLabel={tr('stop')} onClose={() => setForm(null)} onSave={async (v) => { await send('post', `/payroll/items/${form.item!.id}/end`, v); reload(); }} />}
    </Box>
  );
}

export function PayMonthTab() {
  const [month, setMonth] = useState(localDay().slice(0, 7)); const { data, err } = useGet<PayPreview>(month ? `/payroll/preview${query({ month })}` : null); const paid = data?.rows.filter((r) => r.calc) ?? []; const skipped = data?.rows.filter((r) => r.skip) ?? [];
  const uncollected = paid.filter((r) => (r.calc?.uncollected ?? 0) > 0);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar><DateInput type="month" label={tr('month')} value={month} onChange={setMonth} />{data?.run && <Chip size="small" color={data.run === 'APPROVED' ? 'success' : 'warning'} label={data.run === 'APPROVED' ? tr('thisMonthsSheetIsApprovedIn') : tr('thereIsADraftSheetFor')} />}<Box sx={{ flex: 1 }} />{data && <Export title={tr('salaryCalculation', { month: data.month })} heads={[tr('name'), tr('basic'), tr('allowances'), tr('tax'), tr('deductions2'), tr('net'), tr('breakdown')]} rows={() => paid.map((r) => [r.fullName, r.calc!.basic, r.calc!.allowances, r.calc!.tax, r.calc!.deductions, r.calc!.net, joinList(r.calc!.details.map((d) => `${d.name}: ${d.effect === 'DEDUCT' ? '-' : ''}${d.amount}`))])} foot={[tr('total'), data.totals.basic, data.totals.allowances, data.totals.tax, data.totals.deductions, data.totals.net, '']} />}</Bar>
        <Note>{tr('calculatedLiveFromTheAbsencesLeaves')}</Note>
        {uncollected.length > 0 && <Alert inline severity="warning">{tr('deductionsLargerThanTheSalaryWith', { v0: joinList(uncollected.map((r) => `${r.fullName} (${fmt(r.calc!.uncollected)})`)) })}</Alert>}
      </Block>
      <Block>{!data && !err ? <Busy /> : <Grid heads={[tr('name'), tr('basic'), tr('allowances'), tr('tax'), tr('deductions2'), tr('net'), tr('breakdown')]} count={paid.length} empty={tr('noSalariesAreSetForEmployees')} foot={data && paid.length > 0 && <tr><td><b>{tr('total')}</b></td><td><b>{fmt(data.totals.basic)}</b></td><td><b>{fmt(data.totals.allowances)}</b></td><td><b>{fmt(data.totals.tax)}</b></td><td><b>{fmt(data.totals.deductions)}</b></td><td><b>{fmt(data.totals.net)}</b></td><td /></tr>}>
        {paid.map((r) => <tr key={r.employeeId}><td><b>{r.fullName}</b></td><td>{fmt(r.calc!.basic)}</td><td>{fmt(r.calc!.allowances)}</td><td>{fmt(r.calc!.tax)}</td><td>{fmt(r.calc!.deductions)}</td><td><b>{fmt(r.calc!.net)}</b></td><td><DetailLines details={r.calc!.details} /></td></tr>)}
      </Grid>}</Block>
      {skipped.length > 0 && <Block title={tr('notIncludedInThisMonthsSheet')}><Grid heads={[tr('name'), tr('reason')]} count={skipped.length}>{skipped.map((r) => <tr key={r.employeeId}><td>{r.fullName}</td><td>{r.skip}</td></tr>)}</Grid></Block>}
    </Box>
  );
}

const RULES: Array<[keyof PayRules, string, string]> = [['deductAbsence', tr('deductAbsenceDays'), tr('onlyAbsencesRecordedWithoutAnExcuse')], ['deductUnpaidLeave', tr('deductUnpaidLeaves'), tr('basedOnThePayPercentageSet')], ['deductLate', tr('deductLateMinutes'), tr('byTheShareOfTheMinutes')], ['prorate', tr('calculatePartOfTheMonthFor'), '']];
export function PayRulesTab({ can }: { can: Can }) { const { data, err, reload } = useGet<PayRules>('/payroll/rules'); return err ? <Alert inline severity="error">{err}</Alert> : !data ? <Busy /> : <RulesForm key={JSON.stringify(data)} data={data} manage={can('hr.payroll.manage')} onSaved={reload} />; }
function RulesForm({ data, manage, onSaved }: { data: PayRules; manage: boolean; onSaved: () => void }) {
  const [v, setV] = useState({ ...data, monthDays: String(data.monthDays), absenceDayPercent: String(data.absenceDayPercent) }); const fb = useFeedback();
  return (
    <Block title={tr('howTheSalaryIsCalculated')}>
      {fb.node}<Note>{tr('dayPayBasicSalaryTheNumber')}</Note>
      <Bar><TextField size="small" type="number" label={tr('daysOfTheMonthForCalculation')} disabled={!manage} value={v.monthDays} onChange={(e) => setV({ ...v, monthDays: e.target.value })} /><TextField size="small" type="number" label={tr('deductionForAnAbsenceDayOf')} disabled={!manage} value={v.absenceDayPercent} onChange={(e) => setV({ ...v, absenceDayPercent: e.target.value })} sx={{ minWidth: 230 }} /></Bar>
      {RULES.map(([k, l, h]) => <Box key={k}><FormControlLabel control={<Checkbox disabled={!manage} checked={Boolean(v[k])} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />} label={l} />{h && <Note>{h}</Note>}</Box>)}
      {manage && <Box><Button variant="contained" onClick={() => void fb.run(() => send('put', '/payroll/rules', v), tr('theRulesWereSaved')).then((ok) => { if (ok) onSaved(); })}>{tc('save')}</Button></Box>}
    </Block>
  );
}
