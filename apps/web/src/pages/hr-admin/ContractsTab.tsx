import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Dialog, DialogContent, DialogTitle } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, Export, FormDialog, Grid, HrFiles, Pick, Search, Tag, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, CONTRACT_STATE, localDay, query, send, useGet, type ContractRow, type HrOptions } from './hrApi';

const left = (c: ContractRow) => (c.daysLeft === null || !['ACTIVE', 'EXPIRING', 'EXPIRED'].includes(c.state) ? '' : c.daysLeft < 0 ? tr('daysAgo', { v0: -c.daysLeft }) : tr('inDays', { daysLeft: c.daysLeft }));
const plus = (d: string, days: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };
export function ContractsPanel({ o, can, employee }: { o: HrOptions; can: (k: string) => boolean; employee?: { id: string; name: string } }) {
  const [state, setState] = useState(''); const [typeId, setTypeId] = useState(''); const [search, setSearch] = useState(''); const [form, setForm] = useState<{ mode: 'new' | 'edit' | 'renew'; row?: ContractRow } | null>(null); const [files, setFiles] = useState<ContractRow | null>(null);
  const fb = useFeedback(); const manage = can('hr.contracts.manage'); const { data, err, reload } = useGet<ContractRow[]>(`/contracts${query({ employeeId: employee?.id, state, typeId, search })}`);
  const renew = form?.mode === 'renew';
  const fields: Field[] = [
    ...(form?.mode === 'new' && !employee ? [{ key: 'employeeId', label: tr('employee'), type: 'employee' as const, full: true }] : []),
    { key: 'typeId', label: tr('contractType'), type: 'select', options: active(o, 'CONTRACT_TYPE', form?.row?.typeId), none: null }, ...(renew ? [] : [{ key: 'statusId', label: tr('contractStatus'), type: 'select' as const, options: active(o, 'CONTRACT_STATUS', form?.row?.statusId), none: null }, { key: 'number', label: tr('contractNumber'), help: tr('leaveItEmptyToGenerateIt') }]),
    { key: 'startDate', label: tr('contractStart'), type: 'date' }, { key: 'endDate', label: tr('contractEnd'), type: 'date', help: tr('emptyOpenEnded') }, { key: 'weeklyHours', label: tr('weeklyHours'), type: 'number' }, { key: 'alertDays', label: tr('alertBeforeItEndsDays'), type: 'number' }, { key: 'note', label: tr('notes'), type: 'area' },
  ];
  const r = form?.row; const initial = !r ? { typeId: active(o, 'CONTRACT_TYPE')[0]?.[0], statusId: o.lookups.find((l) => l.kind === 'CONTRACT_STATUS' && l.isActive && l.meta.effect === 'ACTIVE')?.id, startDate: localDay(), alertDays: 30 } : renew ? { typeId: r.typeId, startDate: r.endDate ? plus(r.endDate, 1) : localDay(), weeklyHours: r.weeklyHours, alertDays: r.alertDays } : { ...r };
  const heads = [tr('contractNumber'), tr('employee'), tr('type'), tr('start'), tr('end'), tr('state')];
  return (
    <Block title={employee ? tr('contracts') : undefined}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Bar>
        {!employee && <><Search onChange={setSearch} label={tr('searchByNameOrContractNumber')} /><Pick label={tr('contractState')} value={state} onChange={setState} options={Object.entries(CONTRACT_STATE).map(([k, v]) => [k, v[0]])} /><Pick label={tr('type')} value={typeId} onChange={setTypeId} options={active(o, 'CONTRACT_TYPE')} /></>}
        <Box sx={{ flex: 1 }} />{data && <Export title={employee ? tr('contractsOf', { name: employee.name }) : tr('employeeContracts')} heads={heads} rows={() => data.map((c) => [c.number, c.employee, c.type, c.startDate, c.endDate ?? tr('open'), CONTRACT_STATE[c.state]?.[0] ?? ''])} />}
        {manage && <Button variant="contained" onClick={() => setForm({ mode: 'new' })}>{tr('newContract')}</Button>}
      </Bar>
      {!data && !err ? <Busy /> : <Grid heads={[tr('contractNumber'), ...(employee ? [] : [tr('employee')]), tr('type'), tr('start'), tr('end'), tr('state'), tr('recordedStatus'), '']} count={data?.length ?? 0} empty={tr('thereAreNoContracts')}>
        {data?.map((c) => <tr key={c.id}><td>{c.number}{c.renewedFrom && <Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>{tr('renewalOfContract', { renewedFrom: c.renewedFrom })}</Box>}</td>{!employee && <td><b>{c.employee}</b></td>}<td>{tTerm(c.type)}</td><td>{c.startDate}</td><td>{c.endDate ?? tr('open')}<Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>{left(c)}</Box></td><td><Tag of={c.state} map={CONTRACT_STATE} /></td><td>{tTerm(c.status)}</td>
          <td><Button size="small" onClick={() => setFiles(c)}>{tr('attachments')}</Button>{manage && c.state !== 'RENEWED' && <><Button size="small" onClick={() => setForm({ mode: 'edit', row: c })}>{tr('edit')}</Button>{c.state !== 'DRAFT' && <Button size="small" onClick={() => setForm({ mode: 'renew', row: c })}>{tr('renew')}</Button>}</>}</td></tr>)}
      </Grid>}
      {form && <FormDialog title={renew ? tr('renewContract', { number: r?.number }) : r ? tr('editContract', { number: r.number }) : tr('newContract')} note={renew ? tr('aNewContractLinkedToThe') : undefined} fields={fields} initial={initial} saveLabel={renew ? tr('renew') : tc('save')} onClose={() => setForm(null)}
        onSave={async (v) => { if (renew) await send('post', `/contracts/${r!.id}/renew`, v); else if (r) await send('put', `/contracts/${r.id}`, v); else await send('post', '/contracts', { ...v, ...(employee ? { employeeId: employee.id } : {}) }); fb.setOk(renew ? tr('theContractWasRenewed') : tr('theContractWasSaved')); reload(); }} />}
      <Dialog open={!!files} onClose={() => setFiles(null)} fullWidth maxWidth="sm"><DialogTitle>{tr('attachmentsOfContract', { number: files?.number })}</DialogTitle><DialogContent>{files && <HrFiles kind="contracts" id={files.id} canEdit={manage} />}</DialogContent></Dialog>
    </Block>
  );
}
