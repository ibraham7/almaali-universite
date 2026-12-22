import { useState } from 'react';
import { Box, Button, Dialog, DialogContent, DialogTitle } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, Export, FormDialog, Grid, HrFiles, Pick, Search, Tag, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, CONTRACT_STATE, localDay, query, send, useGet, type ContractRow, type HrOptions } from './hrApi';

const left = (c: ContractRow) => (c.daysLeft === null || !['ACTIVE', 'EXPIRING', 'EXPIRED'].includes(c.state) ? '' : c.daysLeft < 0 ? `منذ ${-c.daysLeft} يوم` : `بعد ${c.daysLeft} يوم`);
const plus = (d: string, days: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };
export function ContractsPanel({ o, can, employee }: { o: HrOptions; can: (k: string) => boolean; employee?: { id: string; name: string } }) {
  const [state, setState] = useState(''); const [typeId, setTypeId] = useState(''); const [search, setSearch] = useState(''); const [form, setForm] = useState<{ mode: 'new' | 'edit' | 'renew'; row?: ContractRow } | null>(null); const [files, setFiles] = useState<ContractRow | null>(null);
  const fb = useFeedback(); const manage = can('hr.contracts.manage'); const { data, err, reload } = useGet<ContractRow[]>(`/contracts${query({ employeeId: employee?.id, state, typeId, search })}`);
  const renew = form?.mode === 'renew';
  const fields: Field[] = [
    ...(form?.mode === 'new' && !employee ? [{ key: 'employeeId', label: 'الموظف', type: 'employee' as const, full: true }] : []),
    { key: 'typeId', label: 'نوع العقد', type: 'select', options: active(o, 'CONTRACT_TYPE', form?.row?.typeId), none: null }, ...(renew ? [] : [{ key: 'statusId', label: 'حالة العقد', type: 'select' as const, options: active(o, 'CONTRACT_STATUS', form?.row?.statusId), none: null }, { key: 'number', label: 'رقم العقد', help: 'اتركه فارغاً ليُولَّد تلقائياً' }]),
    { key: 'startDate', label: 'بداية العقد', type: 'date' }, { key: 'endDate', label: 'نهاية العقد', type: 'date', help: 'فارغ = مدة مفتوحة' }, { key: 'weeklyHours', label: 'الساعات الأسبوعية', type: 'number' }, { key: 'alertDays', label: 'التنبيه قبل الانتهاء (يوم)', type: 'number' }, { key: 'note', label: 'ملاحظات', type: 'area' },
  ];
  const r = form?.row; const initial = !r ? { typeId: active(o, 'CONTRACT_TYPE')[0]?.[0], statusId: o.lookups.find((l) => l.kind === 'CONTRACT_STATUS' && l.isActive && l.meta.effect === 'ACTIVE')?.id, startDate: localDay(), alertDays: 30 } : renew ? { typeId: r.typeId, startDate: r.endDate ? plus(r.endDate, 1) : localDay(), weeklyHours: r.weeklyHours, alertDays: r.alertDays } : { ...r };
  const heads = ['رقم العقد', 'الموظف', 'النوع', 'البداية', 'النهاية', 'الوضع'];
  return (
    <Block title={employee ? 'العقود' : undefined}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Bar>
        {!employee && <><Search onChange={setSearch} label="بحث بالاسم أو رقم العقد" /><Pick label="وضع العقد" value={state} onChange={setState} options={Object.entries(CONTRACT_STATE).map(([k, v]) => [k, v[0]])} /><Pick label="النوع" value={typeId} onChange={setTypeId} options={active(o, 'CONTRACT_TYPE')} /></>}
        <Box sx={{ flex: 1 }} />{data && <Export title={employee ? `عقود ${employee.name}` : 'عقود الموظفين'} heads={heads} rows={() => data.map((c) => [c.number, c.employee, c.type, c.startDate, c.endDate ?? 'مفتوح', CONTRACT_STATE[c.state]?.[0] ?? ''])} />}
        {manage && <Button variant="contained" onClick={() => setForm({ mode: 'new' })}>عقد جديد</Button>}
      </Bar>
      {!data && !err ? <Busy /> : <Grid heads={['رقم العقد', ...(employee ? [] : ['الموظف']), 'النوع', 'البداية', 'النهاية', 'الوضع', 'الحالة المسجّلة', '']} count={data?.length ?? 0} empty="لا توجد عقود.">
        {data?.map((c) => <tr key={c.id}><td>{c.number}{c.renewedFrom && <Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>تجديد للعقد {c.renewedFrom}</Box>}</td>{!employee && <td><b>{c.employee}</b></td>}<td>{c.type}</td><td>{c.startDate}</td><td>{c.endDate ?? 'مفتوح'}<Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>{left(c)}</Box></td><td><Tag of={c.state} map={CONTRACT_STATE} /></td><td>{c.status}</td>
          <td><Button size="small" onClick={() => setFiles(c)}>المرفقات</Button>{manage && c.state !== 'RENEWED' && <><Button size="small" onClick={() => setForm({ mode: 'edit', row: c })}>تعديل</Button>{c.state !== 'DRAFT' && <Button size="small" onClick={() => setForm({ mode: 'renew', row: c })}>تجديد</Button>}</>}</td></tr>)}
      </Grid>}
      {form && <FormDialog title={renew ? `تجديد العقد ${r?.number}` : r ? `تعديل العقد ${r.number}` : 'عقد جديد'} note={renew ? 'يُنشأ عقد جديد مرتبط بالسابق، ويُغلق السابق تلقائياً.' : undefined} fields={fields} initial={initial} saveLabel={renew ? 'تجديد' : 'حفظ'} onClose={() => setForm(null)}
        onSave={async (v) => { if (renew) await send('post', `/contracts/${r!.id}/renew`, v); else if (r) await send('put', `/contracts/${r.id}`, v); else await send('post', '/contracts', { ...v, ...(employee ? { employeeId: employee.id } : {}) }); fb.setOk(renew ? 'جُدّد العقد.' : 'حُفظ العقد.'); reload(); }} />}
      <Dialog open={!!files} onClose={() => setFiles(null)} fullWidth maxWidth="sm"><DialogTitle>مرفقات العقد {files?.number}</DialogTitle><DialogContent>{files && <HrFiles kind="contracts" id={files.id} canEdit={manage} />}</DialogContent></Dialog>
    </Block>
  );
}
