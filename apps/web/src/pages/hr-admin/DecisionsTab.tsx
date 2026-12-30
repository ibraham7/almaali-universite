import { joinList } from '../../i18n';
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
  const statuses = (v: Values): Array<[string, string]> => o.lookups.filter((l) => l.kind === 'STATUS' && l.isActive && (effect(v) !== 'END' || l.meta.effect === 'ENDED')).map((l) => [l.id, l.nameAr]);
  const keep = 'دون تغيير';
  const fields: Field[] = [
    ...(employee ? [] : [{ key: 'employeeId', label: 'الموظف', type: 'employee' as const, full: true }]),
    { key: 'typeId', label: 'نوع القرار', type: 'select', options: active(o, 'DECISION'), none: null }, { key: 'number', label: 'رقم القرار' }, { key: 'decidedAt', label: 'تاريخ القرار', type: 'date' }, { key: 'effectiveAt', label: 'تاريخ النفاذ', type: 'date', help: 'إن كان لاحقاً يُطبَّق تلقائياً بموعده' },
    { key: 'classificationId', label: 'التصنيف الجديد', type: 'select', options: active(o, 'CLASSIFICATION'), show: has('classificationId'), none: keep }, { key: 'jobTitleId', label: 'المسمى الجديد', type: 'select', options: active(o, 'JOB_TITLE'), show: has('jobTitleId'), none: keep }, { key: 'rankId', label: 'الرتبة الجديدة', type: 'select', options: active(o, 'RANK'), show: has('rankId'), none: keep },
    { key: 'collegeId', label: 'الكلية', type: 'select', options: o.colleges.map((c) => [c.id, c.nameAr]), show: has('collegeId'), none: keep }, { key: 'departmentId', label: 'القسم', type: 'select', options: (v) => o.departments.filter((d) => d.collegeId === v.collegeId).map((d) => [d.id, d.nameAr]), show: (v) => has('departmentId')(v) && Boolean(v.collegeId), none: 'بلا قسم' },
    { key: 'unitId', label: 'الإدارة', type: 'select', options: active(o, 'UNIT'), show: has('unitId'), none: keep }, { key: 'managerId', label: 'المدير المباشر الجديد', type: 'employee', show: has('managerId') }, { key: 'statusId', label: 'الحالة الوظيفية بعد القرار', type: 'select', options: statuses, show: has('statusId'), none: null }, { key: 'note', label: 'ملاحظات', type: 'area' },
  ];
  const save = async (v: Values) => {
    const body = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined && x !== '')); const dep = o.departments.find((d) => d.id === body.departmentId); if (dep && dep.collegeId !== body.collegeId) delete body.departmentId;
    const r = await send<{ applied: boolean; accountActive: boolean }>('post', '/decisions', { ...body, ...(employee ? { employeeId: employee.id } : {}) });
    fb.setOk(r.accountActive ? 'سُجّل القرار. حساب دخول هذا الموظف ما زال فعّالاً: أوقفه من ملفه (حساب الدخول) إن لزم.' : r.applied ? 'سُجّل القرار وطُبّق على الملف.' : 'سُجّل القرار، ويُطبَّق تلقائياً بتاريخ نفاذه.'); reload(); onChanged?.();
  };
  const heads = ['الموظف', 'القرار', 'الرقم', 'تاريخ القرار', 'النفاذ', 'التغيير', 'الوضع', 'ملاحظات'];
  return (
    <Block title={employee ? 'القرارات الوظيفية' : undefined}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Bar>
        {!employee && <><Pick label="نوع القرار" value={typeId} onChange={setTypeId} options={active(o, 'DECISION')} /><DateInput label="من" value={from} onChange={setFrom} /><DateInput label="إلى" value={to} onChange={setTo} /></>}
        <Box sx={{ flex: 1 }} />{data && <Export title={employee ? `القرارات الوظيفية — ${employee.name}` : 'القرارات الوظيفية'} heads={heads} rows={() => data.map((d) => [d.employee, d.type, d.number ?? '', d.decidedAt, d.effectiveAt, joinList(d.changes.map((c) => `${c.label}: ${c.to}`)), d.cancelled ? 'ملغى' : d.pending ? 'لم يحن موعده' : 'نافذ', d.note ?? ''])} />}
        {manage && <Button variant="contained" onClick={() => setAdding(true)}>تسجيل قرار</Button>}
      </Bar>
      {!data && !err ? <Busy /> : <Grid heads={[...(employee ? [] : ['الموظف']), 'القرار', 'تاريخ القرار', 'النفاذ', 'التغيير', 'ملاحظات', 'سجّله', '']} count={data?.length ?? 0} empty="لا توجد قرارات.">
        {data?.map((d) => <tr key={d.id}>{!employee && <td><b>{d.employee}</b></td>}<td>{d.type}{d.number ? ` رقم ${d.number}` : ''}</td><td>{d.decidedAt}</td><td>{d.effectiveAt} {d.pending && <Chip size="small" color="info" label="لم يحن موعده" />}{d.cancelled && <Chip size="small" label={d.cancelledBy ? `ملغى — ${d.cancelledBy}` : 'ملغى'} />}</td><td>{d.changes.length ? d.changes.map((c, i) => <Box key={i}>{c.label}: {changeText(c)}</Box>) : '—'}</td><td>{d.note ?? ''}</td><td>{d.by ?? ''}</td>
          <td>{manage && d.pending && <Button size="small" color="error" onClick={() => { if (window.confirm('إلغاء هذا القرار قبل موعده؟')) void fb.run(() => send('delete', `/decisions/${d.id}`), 'أُلغي القرار.').then(reload); }}>إلغاء</Button>}</td></tr>)}
      </Grid>}
      {adding && <FormDialog title={employee ? `قرار لـ ${employee.name}` : 'تسجيل قرار وظيفي'} fields={fields} initial={{ decidedAt: localDay(), typeId: active(o, 'DECISION')[0]?.[0] }} onSave={save} onClose={() => setAdding(false)} note="القرار يُحدّث ملف الموظف تلقائياً ويبقى محفوظاً في تاريخه الوظيفي." />}
    </Block>
  );
}
