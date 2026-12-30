import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, DateInput, Export, FormDialog, Grid, Pick, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, changeText, localDay, query, send, useGet, type DecisionRow, type HrOptions, type Values } from './hrApi';

type Emp = { id: string; name: string };
// الحقول التي يغيّرها كل نوع قرار في الملف (مطابقة لقواعد الخادم).
const CHANGES: Record<string, string[]> = { APPOINT: ['classificationId', 'jobTitleId', 'rankId', 'collegeId', 'departmentId', 'unitId'], CHANGE: ['classificationId', 'jobTitleId', 'rankId'], TRANSFER: ['collegeId', 'departmentId', 'unitId', 'managerId'], STATUS: ['statusId'], END: ['statusId'] };
export function DecisionsPanel({ o, can, employee, onChanged }: { o: HrOptions; can: (k: string) => boolean; employee?: Emp; onChanged?: () => void }) {
  const [typeId, setTypeId] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [adding, setAdding] = useState(false); const fb = useFeedback(); const manage = can('hr.contracts.manage');
  const { data, err, reload } = useGet<DecisionRow[]>(`/decisions${query({ employeeId: employee?.id, typeId, from, to })}`);
  const effect = (v: Values) => String(o.lookups.find((l) => l.id === v.typeId)?.meta.effect ?? ''); const has = (k: string) => (v: Values) => (CHANGES[effect(v)] ?? []).includes(k);
  const statuses = (v: Values): Array<[string, string]> => o.lookups.filter((l) => l.kind === 'STATUS' && l.isActive && (effect(v) !== 'END' || l.meta.effect === 'ENDED')).map((l) => [l.id, tTerm(l.nameAr)]);
  const keep = tr('noChange');
  const fields: Field[] = [
    ...(employee ? [] : [{ key: 'employeeId', label: tr('employee'), type: 'employee' as const, full: true }]),
    { key: 'typeId', label: tr('decisionType'), type: 'select', options: active(o, 'DECISION'), none: null }, { key: 'number', label: tr('decisionNumber') }, { key: 'decidedAt', label: tr('decisionDate'), type: 'date' }, { key: 'effectiveAt', label: tr('effectiveDate'), type: 'date', help: tr('ifItIsLaterItIs') },
    { key: 'classificationId', label: tr('newClassification'), type: 'select', options: active(o, 'CLASSIFICATION'), show: has('classificationId'), none: keep }, { key: 'jobTitleId', label: tr('newJobTitle'), type: 'select', options: active(o, 'JOB_TITLE'), show: has('jobTitleId'), none: keep }, { key: 'rankId', label: tr('newRank'), type: 'select', options: active(o, 'RANK'), show: has('rankId'), none: keep },
    { key: 'collegeId', label: tr('college'), type: 'select', options: o.colleges.map((c) => [c.id, tTerm(c.nameAr)]), show: has('collegeId'), none: keep }, { key: 'departmentId', label: tr('department'), type: 'select', options: (v) => o.departments.filter((d) => d.collegeId === v.collegeId).map((d) => [d.id, tTerm(d.nameAr)]), show: (v) => has('departmentId')(v) && Boolean(v.collegeId), none: tr('noDepartment') },
    { key: 'unitId', label: tr('administration'), type: 'select', options: active(o, 'UNIT'), show: has('unitId'), none: keep }, { key: 'managerId', label: tr('newDirectManager'), type: 'employee', show: has('managerId') }, { key: 'statusId', label: tr('employmentStatusAfterTheDecision'), type: 'select', options: statuses, show: has('statusId'), none: null }, { key: 'note', label: tr('notes'), type: 'area' },
  ];
  const save = async (v: Values) => {
    const body = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined && x !== '')); const dep = o.departments.find((d) => d.id === body.departmentId); if (dep && dep.collegeId !== body.collegeId) delete body.departmentId;
    const r = await send<{ applied: boolean; accountActive: boolean }>('post', '/decisions', { ...body, ...(employee ? { employeeId: employee.id } : {}) });
    fb.setOk(r.accountActive ? tr('theDecisionWasRecordedThisEmployees') : r.applied ? tr('theDecisionWasRecordedAndApplied') : tr('theDecisionWasRecordedAndWill')); reload(); onChanged?.();
  };
  const heads = [tr('employee'), tr('decision'), tr('number'), tr('decisionDate'), tr('effective'), tr('change'), tr('state'), tr('notes')];
  return (
    <Block title={employee ? tr('jobDecisions') : undefined}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Bar>
        {!employee && <><Pick label={tr('decisionType')} value={typeId} onChange={setTypeId} options={active(o, 'DECISION')} /><DateInput label={tr('from')} value={from} onChange={setFrom} /><DateInput label={tr('to')} value={to} onChange={setTo} /></>}
        <Box sx={{ flex: 1 }} />{data && <Export title={employee ? tr('jobDecisions2', { name: employee.name }) : tr('jobDecisions')} heads={heads} rows={() => data.map((d) => [d.employee, d.type, d.number ?? '', d.decidedAt, d.effectiveAt, joinList(d.changes.map((c) => `${c.label}: ${c.to}`)), d.cancelled ? tr('cancelled') : d.pending ? tr('notDueYet') : tr('active'), d.note ?? ''])} />}
        {manage && <Button variant="contained" onClick={() => setAdding(true)}>{tr('recordADecision')}</Button>}
      </Bar>
      {!data && !err ? <Busy /> : <Grid heads={[...(employee ? [] : [tr('employee')]), tr('decision'), tr('decisionDate'), tr('effective'), tr('change'), tr('notes'), tr('recordedBy'), '']} count={data?.length ?? 0} empty={tr('thereAreNoDecisions')}>
        {data?.map((d) => <tr key={d.id}>{!employee && <td><b>{d.employee}</b></td>}<td>{tTerm(d.type)}{d.number ? ` ${tr('number2', { number: d.number })}` : ''}</td><td>{d.decidedAt}</td><td>{d.effectiveAt} {d.pending && <Chip size="small" color="info" label={tr('notDueYet')} />}{d.cancelled && <Chip size="small" label={d.cancelledBy ? tr('cancelled2', { cancelledBy: d.cancelledBy }) : tr('cancelled')} />}</td><td>{d.changes.length ? d.changes.map((c, i) => <Box key={i}>{c.label}: {changeText(c)}</Box>) : '—'}</td><td>{d.note ?? ''}</td><td>{d.by ?? ''}</td>
          <td>{manage && d.pending && <Button size="small" color="error" onClick={() => { if (window.confirm(tr('cancelThisDecisionBeforeItsDate'))) void fb.run(() => send('delete', `/decisions/${d.id}`), tr('theDecisionWasCancelled')).then(reload); }}>{tc('cancel')}</Button>}</td></tr>)}
      </Grid>}
      {adding && <FormDialog title={employee ? tr('decisionFor', { name: employee.name }) : tr('recordAJobDecision')} fields={fields} initial={{ decidedAt: localDay(), typeId: active(o, 'DECISION')[0]?.[0] }} onSave={save} onClose={() => setAdding(false)} note={tr('theDecisionUpdatesTheEmployeesFile')} />}
    </Block>
  );
}
