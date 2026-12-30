import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { showDay } from '../central/centralPeriod';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { Meter } from './QualityParts';
import { GOAL_STATE, KPI_STATE, pairs, showMonth, unitPairs, val, type Goal, type Kpi, type Options, type Plan } from './qualityApi';

type Form = { what: 'goal'; row?: Goal; kind: string; parentId?: string } | { what: 'kpi'; row?: Kpi; goalId?: string; unitId?: string | null } | { what: 'reading'; row: Kpi };
export default function PlanTab({ o }: { o: Options }) {
  const { data: p, err, reload } = useApi<Plan>('/quality/plan'); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [form, setForm] = useState<Form | null>(null); const [open, setOpen] = useState<string | null>(null); const manage = o.keys.includes('quality.planning.manage');
  if (err && !p) return <Alert inline severity="error">{err}</Alert>; if (!p) return <Busy />;
  const drop = async (path: string, name: string) => { if ((await sure({ title: tr('delete', { name }), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/quality/${path}`), tr('deleted')))) reload(); };
  const goals = p.goals.filter((g) => g.kind === 'STRATEGIC'); const loose = p.goals.filter((g) => g.kind === 'OPERATIONAL' && !p.goals.some((x) => x.id === g.parentId)); const free = p.kpis.filter((k) => !p.goals.some((g) => g.id === k.goalId));
  const suited = (v: Record<string, unknown>) => { const u = o.units.find((x) => x.id === v.unitId); return o.metrics.filter((m) => u && (m.for === 'COLLEGE' ? u.collegeId : u.moduleKey)).map((m) => [m.key, m.label] as [string, string]); };
  const kpis = (rows: Kpi[]) => rows.length > 0 && (
    <Grid heads={[tr('indicator'), tr('latestValue'), tr('target'), tr('achieved'), '']} count={rows.length}>{rows.map((k) => [
      <tr key={k.id}><td><b>{k.title}</b><Note>{[tTerm(k.unit), k.metricLabel ? tr('automatic', { metricLabel: k.metricLabel }) : tr('enteredManually'), !k.isActive && tr('stopped')].filter(Boolean).join(' — ')}</Note></td><td>{val(k.value, k.suffix)}{k.month && <Note>{showMonth(k.month)}</Note>}</td><td>{k.direction === 'DOWN' ? `${tr('noMoreThan')} ` : `${tr('noLessThan')} `}{val(k.target, k.suffix)}</td><td><Tag of={k.state} map={KPI_STATE} />{k.percent !== null && <Note>{k.percent}%</Note>}</td>
        <td><Bar><Button size="small" onClick={() => setOpen(open === k.id ? null : k.id)}>{open === k.id ? tr('hideTheMeasurements') : tr('measurements')}</Button>{manage && !k.metric && k.isActive && <Button size="small" variant="outlined" onClick={() => setForm({ what: 'reading', row: k })}>{tr('recordAMeasurement')}</Button>}{manage && <><Button size="small" onClick={() => setForm({ what: 'kpi', row: k })}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => void drop(`kpis/${k.id}`, k.title)}>{tc('delete')}</Button></>}</Bar></td></tr>,
      open === k.id && <tr key={`${k.id}r`}><td colSpan={5}><Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{!k.readings.length && <Note>{tr('thereAreNoMeasurementsYet')}</Note>}{k.readings.map((r) => <Box key={r.id} sx={{ px: 1.25, py: 0.75, border: `1px solid ${C.border}`, borderRadius: 2 }}><Note>{showMonth(r.month)}{r.auto ? ` ${tr('automatic2')}` : r.by ? ` — ${r.by}` : ''}</Note><b>{val(r.value, k.suffix)}</b>{r.note && <Note>{r.note}</Note>}</Box>)}</Box></td></tr>,
    ])}</Grid>
  );
  const goal = (g: Goal, sub = false) => (
    <Box key={g.id} sx={{ p: 1.5, border: `1px solid ${C.border}`, borderRadius: 2, borderInlineStart: `4px solid ${sub ? '#A9BBD1' : C.blue}`, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Bar><Box sx={{ flex: 1, minWidth: 180 }}><Typography sx={{ fontWeight: 800, fontSize: sub ? 14 : 15 }}>{g.title}</Typography><Note>{[sub ? tr('operationalGoal') : tr('strategicGoal'), tTerm(g.unit), tr('to2', { startsOn: showDay(g.startsOn), endsOn: showDay(g.endsOn) })].filter(Boolean).join(' — ')}</Note></Box><Tag of={g.status} map={GOAL_STATE} />
        {manage && <>{!sub && <Button size="small" onClick={() => setForm({ what: 'goal', kind: 'OPERATIONAL', parentId: g.id })}>{tr('operationalGoal')}</Button>}<Button size="small" onClick={() => setForm({ what: 'kpi', goalId: g.id, unitId: g.unitId })}>{tr('indicator2')}</Button><Button size="small" onClick={() => setForm({ what: 'goal', row: g, kind: g.kind })}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => void drop(`goals/${g.id}`, g.title)}>{tc('delete')}</Button></>}</Bar>
      {g.description && <Note>{g.description}</Note>}{g.percent !== null && <Meter label={tr('achievementOfTheIndicators')} value={g.percent} />}{kpis(p.kpis.filter((k) => k.goalId === g.id))}{p.goals.filter((x) => x.parentId === g.id).map((x) => goal(x, true))}
    </Box>
  );
  const goalFields: Field[] = [{ key: 'title', label: tr('goal'), full: true }, ...(form?.what === 'goal' && form.kind === 'OPERATIONAL' ? [{ key: 'parentId', label: tr('underTheStrategicGoal'), type: 'select', options: goals.map((g) => [g.id, g.title] as [string, string]) }, { key: 'unitId', label: tr('unit'), type: 'select', options: unitPairs(o), none: tr('wholeUniversity') }] as Field[] : []), { key: 'startsOn', label: tr('from'), type: 'date' }, { key: 'endsOn', label: tr('to3'), type: 'date' }, { key: 'status', label: tr('status'), type: 'select', options: pairs(GOAL_STATE), none: null }, { key: 'description', label: tr('details2'), type: 'area' }];
  const kpiFields: Field[] = [{ key: 'title', label: tr('indicatorName'), full: true }, { key: 'goalId', label: tr('goal'), type: 'select', options: p.goals.map((g) => [g.id, g.title] as [string, string]) }, { key: 'unitId', label: tr('unit'), type: 'select', options: unitPairs(o), none: tr('wholeUniversity') }, { key: 'metric', label: tr('valueSource'), type: 'select', none: tr('enteredManuallyEveryMonth'), options: suited, help: tr('chooseTheUnitToSeeIts') }, { key: 'direction', label: tr('bestWhen'), type: 'select', none: null, options: [['UP', tr('theValueIsHigher')], ['DOWN', tr('theValueIsLower')]] }, { key: 'baseline', label: tr('startingValueOptional'), type: 'number' }, { key: 'target', label: tr('target'), type: 'number' }, { key: 'suffix', label: tr('unitOfMeasurement'), help: tr('suchAsOrDay'), show: (v) => !v.metric }, { key: 'isActive', label: tr('active'), type: 'bool' }];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title={tr('goalsAndPerformanceIndicators')} action={<>{manage && <><Button size="small" variant="contained" onClick={() => setForm({ what: 'goal', kind: 'STRATEGIC' })}>{tr('strategicGoal')}</Button><Button size="small" variant="outlined" onClick={() => setForm({ what: 'kpi' })}>{tr('newIndicator')}</Button></>}<Export title={tr('performanceIndicators')} heads={[tr('indicator'), tr('goal'), tr('unit'), tr('latestValue'), tr('month'), tr('target'), tr('achieved2'), tr('status')]} rows={() => p.kpis.map((k) => [k.title, p.goals.find((g) => g.id === k.goalId)?.title ?? '', k.unit ?? tr('wholeUniversity'), k.value ?? '', k.month ? showMonth(k.month) : '', k.target, k.percent ?? '', KPI_STATE[k.state][0]])} /></>}>
        {!p.goals.length && !p.kpis.length && <Note>{tr('thereAreNoGoalsOrIndicators')}</Note>}{goals.map((g) => goal(g))}{loose.map((g) => goal(g, true))}{free.length > 0 && <Box><Typography sx={{ fontWeight: 800, fontSize: 14 }}>{tr('indicatorsWithNoGoal')}</Typography>{kpis(free)}</Box>}
      </Block>
      {form?.what === 'goal' && <FormDialog title={form.row ? tr('editTheGoal') : form.kind === 'OPERATIONAL' ? tr('newOperationalGoal') : tr('newStrategicGoal')} fields={goalFields} initial={{ status: 'ACTIVE', parentId: form.parentId, ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await call(form.row ? 'put' : 'post', form.row ? `/quality/goals/${form.row.id}` : '/quality/goals', { ...v, kind: form.kind }); reload(); }} />}
      {form?.what === 'kpi' && <FormDialog title={form.row ? tr('editTheIndicator') : tr('newIndicator')} fields={kpiFields} initial={{ direction: 'UP', isActive: true, goalId: form.goalId, unitId: form.unitId, ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await call(form.row ? 'put' : 'post', form.row ? `/quality/kpis/${form.row.id}` : '/quality/kpis', v); reload(); }} />}
      {form?.what === 'reading' && <FormDialog title={tr('measurement', { title: form.row.title })} note={tr('aMeasurementForTheSameMonth')} fields={[{ key: 'month', label: tr('month'), type: 'month' }, { key: 'value', label: tr('value'), type: 'number' }, { key: 'note', label: tr('note2'), full: true }]} initial={{ month: o.today.slice(0, 7) }} onClose={() => setForm(null)} onSave={async (v) => { await call('post', `/quality/kpis/${form.row.id}/readings`, v); setOpen(form.row.id); reload(); }} />}
    </Box>
  );
}
