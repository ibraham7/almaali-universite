import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { accessError } from '../../api/access';
import { call, useApi } from '../../api/useApi';
import { showDay } from '../central/centralPeriod';
import { Bar, Block, Busy, DateInput, FormDialog, Grid, Info, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import AssessmentView from './AssessmentView';
import { Due } from './QualityParts';
import { COVERAGE, CYCLE_STATUS, KIND, pairs, pct, STATE, type Cycle, type CycleHead, type CycleRow, type Options, type Standard } from './qualityApi';

export default function CyclesTab({ o, params, go }: { o: Options; params: URLSearchParams; go: (p: Record<string, string>) => void }) {
  const id = params.get('id'); const a = params.get('a');
  if (a) return <AssessmentView key={a} id={a} backLabel={tc('back')} onBack={() => go(id ? { id } : {})} />;
  if (id) return <CycleView key={id} id={id} o={o} onBack={() => go({})} onOpen={(x) => go({ id, a: x })} />;
  return <CycleList o={o} onOpen={(x) => go({ id: x })} />;
}

function CycleList({ o, onOpen }: { o: Options; onOpen: (id: string) => void }) {
  const { data, err } = useApi<CycleRow[]>('/quality/cycles'); const [form, setForm] = useState(false); const manage = o.keys.includes('quality.evaluations.manage');
  return (
    <Block title={tr('assessmentCycles')} action={manage && <Button size="small" variant="contained" onClick={() => setForm(true)}>{tr('newCycle')}</Button>}>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <Grid heads={[tr('cycle'), tr('type'), tr('date2'), tr('status'), tr('approved'), tr('overdue'), tr('result'), '']} count={data.length} empty={tr('thereAreNoAssessmentCyclesYet')}>{data.map((c) => <tr key={c.id}><td><b>{c.title}</b><Note>{c.number}</Note></td><td>{COVERAGE[c.coverage]} — {KIND[c.kind]}</td><td>{showDay(c.dueOn)}</td><td><Tag of={c.status} map={CYCLE_STATUS} /></td><td>{c.status === 'DRAFT' ? '—' : tr('of2', { approved: c.approved, units: c.units })}</td><td>{c.late || '—'}</td><td>{pct(c.score)}</td><td><Button size="small" onClick={() => onOpen(c.id)}>{tr('open')}</Button></td></tr>)}</Grid>}
      {form && <CycleForm o={o} onClose={() => setForm(false)} onSaved={onOpen} />}
    </Block>
  );
}

function CycleView({ id, o, onBack, onOpen }: { id: string; o: Options; onBack: () => void; onOpen: (id: string) => void }) {
  const { data: c, err, reload } = useApi<Cycle>(`/quality/cycles/${id}`); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [form, setForm] = useState(false); const [close, setClose] = useState(false); const [ext, setExt] = useState<{ id: string; unit: string; dueOn: string } | null>(null); const manage = o.keys.includes('quality.evaluations.manage');
  if (err && !c) return <Block><Alert inline severity="error">{err}</Alert><Box><Button onClick={onBack}>{tr('allCycles')}</Button></Box></Block>; if (!c) return <Busy />;
  const draft = c.status === 'DRAFT'; const left = c.rows.filter((r) => r.status !== 'APPROVED').length;
  const launch = async () => { let n: { units: number; requirements: number } | undefined; if ((await fb.run(async () => { n = await call('post', `/quality/cycles/${id}/launch`, { check: true }); })) && n && (await sure({ title: tr('launchTheCycle'), text: tr('unitsRequirementsTheyAreSentTo', { units: n.units, requirements: n.requirements }), label: tr('launch') })) && (await fb.run(() => call('post', `/quality/cycles/${id}/launch`), tr('theCycleWasLaunchedAndThe')))) reload(); };
  const remove = async () => { if ((await sure({ title: tr('deleteTheDraft', { title: c.title }), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/quality/cycles/${id}`)))) onBack(); };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title={c.title} action={<Button size="small" onClick={onBack}>{tr('allCycles')}</Button>}>
        <Bar><Tag of={c.status} map={CYCLE_STATUS} /><Note>{tr('assessment', { number: c.number, v1: COVERAGE[c.coverage], v2: KIND[c.kind] })}</Note></Bar>
        <Info items={[[tr('assessmentPeriod'), tr('to', { periodFrom: showDay(c.periodFrom), periodTo: showDay(c.periodTo) })], [tr('deadline'), showDay(c.dueOn)], [tr('launched'), c.launchedOn && showDay(c.launchedOn)], [tr('requirements'), draft ? tr('setOnLaunch') : c.requirements.length], ...(c.reason ? [[tr('reasonForTheExceptionalAssessment'), c.reason] as [string, string]] : []), ...(c.closeNote ? [[tr('closingNote'), c.closeNote] as [string, string]] : [])]} />
        {manage && <Bar>{draft && <><Button variant="contained" onClick={() => void launch()}>{tr('launchTheCycle2')}</Button><Button variant="outlined" onClick={() => setForm(true)}>{tr('edit')}</Button><Button color="error" onClick={() => void remove()}>{tc('delete')}</Button></>}{c.status === 'LAUNCHED' && <Button variant="outlined" onClick={() => setClose(true)}>{tr('closeTheCycle')}</Button>}</Bar>}
      </Block>
      {draft ? <Block title={tr('covered')}><Note>{c.coverage === 'FULL' ? tr('allActiveUnitsAndAllActive') : tr('unitsChosenStandards', { v0: joinList(o.units.filter((u) => c.unitIds.includes(u.id)).map((u) => u.name)), standardIds: c.standardIds.length })}</Note></Block> : (
        <Block title={tr('units')}><Grid heads={[tr('unit'), tr('qualityOfficer'), tr('status'), tr('completed2'), tr('date2'), tr('onTime'), tr('result'), '']} count={c.rows.length}>{c.rows.map((r) => <tr key={r.id}><td><b>{tTerm(r.unit)}</b></td><td>{r.officer ?? tr('notAssigned')}<Note>{tr('manager', { v0: r.manager ?? tr('notAssigned') })}</Note></td><td><Tag of={r.status} map={STATE} /></td><td>{tr('of3', { ready: r.ready, requirements: c.requirements.length })}</td><td><Due day={r.dueOn} late={r.late} />{r.extensions > 0 && <Note>{tr('was', { originalDueOn: showDay(r.originalDueOn) })}</Note>}</td><td>{r.onTime === null ? '—' : r.onTime ? tr('onTime2') : tr('afterTheDate')}</td><td>{pct(r.score)}</td>
          <td><Bar><Button size="small" variant="outlined" onClick={() => onOpen(r.id)}>{tr('open')}</Button>{manage && c.status === 'LAUNCHED' && r.status !== 'APPROVED' && <Button size="small" onClick={() => setExt(r)}>{tr('extend')}</Button>}</Bar></td></tr>)}</Grid></Block>
      )}
      {form && <CycleForm o={o} cycle={c} onClose={() => setForm(false)} onSaved={reload} />}
      {close && <FormDialog title={tr('closeTheCycle')} note={left ? tr('ofTheUnitsHaveNoApproved', { left }) : tr('allUnitsWereApproved')} fields={[{ key: 'note', label: left ? tr('reasonForClosingBeforeCompletion') : tr('noteOptional'), type: 'area' }]} initial={{}} saveLabel={tr('closeTheCycle')} onClose={() => setClose(false)} onSave={async (v) => { await call('post', `/quality/cycles/${id}/close`, v); fb.setOk(tr('theCycleWasClosed')); reload(); }} />}
      {ext && <FormDialog title={tr('extendTheDateFor', { unit: tTerm(ext.unit) })} note={tr('appliesToThisUnitOnlyAnd')} fields={[{ key: 'dueOn', label: tr('newDate2'), type: 'date', help: tr('currentDate', { dueOn: showDay(ext.dueOn) }) }, { key: 'reason', label: tr('extensionReason'), type: 'area' }]} initial={{}} saveLabel={tr('extend')} onClose={() => setExt(null)} onSave={async (v) => { await call('post', `/quality/assessments/${ext.id}/extend`, v); fb.setOk(tr('theDateWasExtended')); reload(); }} />}
    </Box>
  );
}

function CycleForm({ o, cycle, onClose, onSaved }: { o: Options; cycle?: CycleHead; onClose: () => void; onSaved: (id: string) => void }) {
  const [v, setV] = useState({ title: cycle?.title ?? '', coverage: cycle?.coverage ?? 'FULL', kind: cycle?.kind ?? 'PERIODIC', reason: cycle?.reason ?? '', periodFrom: cycle?.periodFrom ?? '', periodTo: cycle?.periodTo ?? '', dueOn: cycle?.dueOn ?? '', unitIds: cycle?.unitIds ?? [], standardIds: cycle?.standardIds ?? [] }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const custom = v.coverage === 'CUSTOM'; const { data: std } = useApi<Standard[]>(custom ? '/quality/standards' : null); const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p })); const flip = (k: 'unitIds' | 'standardIds', x: string) => set({ [k]: v[k].includes(x) ? v[k].filter((y) => y !== x) : [...v[k], x] });
  const save = async () => { setBusy(true); setErr(''); try { const r = await call<{ id: string }>(cycle ? 'put' : 'post', cycle ? `/quality/cycles/${cycle.id}` : '/quality/cycles', v); onSaved(r.id); onClose(); } catch (e) { setErr(accessError(e)); setBusy(false); } };
  const pickers = ({ title, rows, k }: { title: string; rows: Array<[string, string]>; k: 'unitIds' | 'standardIds' }) => <Box sx={{ gridColumn: '1 / -1' }}><Bar><Typography sx={{ fontWeight: 800, fontSize: 14 }}>{title}</Typography><Button size="small" onClick={() => set({ [k]: v[k].length === rows.length ? [] : rows.map(([x]) => x) })}>{v[k].length === rows.length && rows.length ? tr('clearAll') : tr('selectAll')}</Button></Bar>{!rows.length && <Note>{tr('thereIsNothingYet')}</Note>}<Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>{rows.map(([x, l]) => <FormControlLabel key={x} control={<Checkbox size="small" checked={v[k].includes(x)} onChange={() => flip(k, x)} />} label={l} />)}</Box></Box>;
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{cycle ? tr('editTheCycle') : tr('newAssessmentCycle')}</DialogTitle>
      <DialogContent sx={{ pt: '10px !important' }}><Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        <TextField size="small" label={tr('cycleTitle')} value={v.title} onChange={(e) => set({ title: e.target.value })} sx={{ gridColumn: '1 / -1' }} />
        <TextField select size="small" label={tr('coverage')} value={v.coverage} onChange={(e) => set({ coverage: e.target.value })} helperText={custom ? tr('unitsAndStandardsYouChoose') : tr('allUnitsAndAllStandards')}>{pairs(COVERAGE).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
        <TextField select size="small" label={tr('type')} value={v.kind} onChange={(e) => set({ kind: e.target.value })}>{pairs(KIND).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
        {v.kind === 'EXCEPTIONAL' && <TextField size="small" label={tr('reasonForTheExceptionalAssessment')} value={v.reason} onChange={(e) => set({ reason: e.target.value })} sx={{ gridColumn: '1 / -1' }} />}
        <DateInput label={tr('startOfTheAssessedPeriod')} value={v.periodFrom} onChange={(x) => set({ periodFrom: x })} width="100%" /><DateInput label={tr('endOfTheAssessedPeriod')} value={v.periodTo} onChange={(x) => set({ periodTo: x })} width="100%" /><DateInput label={tr('deadlineForTheUnits')} value={v.dueOn} onChange={(x) => set({ dueOn: x })} width="100%" />
        {custom && pickers({ title: tr('units'), k: 'unitIds', rows: o.units.filter((u) => u.isActive).map((u) => [u.id, u.name]) })}{custom && pickers({ title: tr('standards'), k: 'standardIds', rows: (std ?? []).filter((s) => s.level === 1 && s.isActive).map((s) => [s.id, `${s.code} ${s.title}`]) })}
      </Box>{err && <Box sx={{ mt: 1.5 }}><Alert inline severity="error">{err}</Alert></Box>}</DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" disabled={busy} onClick={() => void save()}>{tr('saveTheDraft')}</Button></DialogActions>
    </Dialog>
  );
}
