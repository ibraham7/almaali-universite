import { tc } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { findPeople, type Options, type Standard, type Unit } from './qualityApi';

const LEVEL = ['', tr('standard'), tr('area'), tr('requirement')];
export default function StandardsTab({ o }: { o: Options }) {
  const { data, err, reload } = useApi<Standard[]>('/quality/standards'); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [form, setForm] = useState<{ row?: Standard; parent?: Standard; level: number } | null>(null); const manage = o.keys.includes('quality.standards.manage');
  if (err && !data) return <Alert inline severity="error">{err}</Alert>; if (!data) return <Busy />;
  const kids = (id: string | null) => data.filter((s) => s.parentId === id); const metric = (k: string | null) => o.metrics.find((m) => m.key === k)?.label;
  const toggle = async (s: Standard) => { if (await fb.run(() => call('post', `/quality/standards/${s.id}/toggle`, { isActive: !s.isActive }), s.isActive ? tr('itWasTurnedOffAndIs') : tr('activated'))) reload(); };
  const drop = async (s: Standard) => { if ((await sure({ title: tr('delete2', { title: s.title }), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/quality/standards/${s.id}`), tr('deleted')))) reload(); };
  const tools = (s: Standard) => manage && <Bar>{s.level < 3 && <Button size="small" onClick={() => setForm({ parent: s, level: s.level + 1 })}>{tr('add2', { v0: LEVEL[s.level + 1] })}</Button>}<Button size="small" onClick={() => setForm({ row: s, level: s.level })}>{tr('edit')}</Button><Button size="small" onClick={() => void toggle(s)}>{s.isActive ? tr('turnOff') : tr('activate')}</Button><Button size="small" color="error" onClick={() => void drop(s)}>{tc('delete')}</Button></Bar>;
  const off = (s: Standard) => !s.isActive && <Chip size="small" label={tr('stopped')} />; const count = data.filter((s) => s.level === 3 && s.isActive).length;
  const fields: Field[] = form ? [{ key: 'title', label: tr('text2', { v0: LEVEL[form.level] }), type: 'area' }, { key: 'code', label: tr('code'), help: tr('emptyAutomatic') }, ...(form.level === 3 ? [{ key: 'weight', label: tr('weight1To10'), type: 'number' }, { key: 'evidence', label: tr('requiredEvidence2'), full: true }, { key: 'metric', label: tr('dataTakenAutomatically'), type: 'select', none: tr('none'), options: o.metrics.map((m) => [m.key, `${m.label} (${m.for === 'COLLEGE' ? tr('forColleges') : tr('forWorkDepartments')})`]) }, { key: 'evidenceRequired', label: tr('evidenceIsRequired'), type: 'bool' }] as Field[] : [{ key: 'description', label: tr('explanation'), type: 'area' }] as Field[])] : [];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title={tr('qualityAndAccreditationStandards')} action={<>{manage && <Button size="small" variant="contained" onClick={() => setForm({ level: 1 })}>{tr('newStandard')}</Button>}<Export title={tr('qualityStandards')} heads={[tr('code'), tr('level'), tr('text3'), tr('requiredEvidence2'), tr('weight'), tr('status')]} rows={() => { const out: Standard[] = []; const walk = (id: string | null) => kids(id).forEach((s) => { out.push(s); walk(s.id); }); walk(null); return out.map((s) => [s.code, LEVEL[s.level], s.title, s.evidence ?? '', s.level === 3 ? s.weight : '', s.isActive ? tr('active') : tr('stopped')]); }} /></>}>
        <Note>{tr('activeRequirementsCurrentAndEarlierCycles', { count })}</Note>
        {!data.length && <Note>{tr('thereAreNoStandardsYetAdd')}</Note>}
        {kids(null).map((s) => <Box key={s.id} sx={{ p: 1.5, border: `1px solid ${C.border}`, borderRadius: 2, borderInlineStart: `4px solid ${C.blue}`, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)', opacity: s.isActive ? 1 : 0.65 }}>
          <Bar><Typography sx={{ fontWeight: 800, fontSize: 15.5, flex: 1, minWidth: 180 }}>{s.code}. {s.title}</Typography>{off(s)}{tools(s)}</Bar>{s.description && <Note>{s.description}</Note>}
          {kids(s.id).map((a) => <Box key={a.id} sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: 'minmax(0, 1fr)' }}><Bar><Typography sx={{ fontWeight: 700, fontSize: 14, color: C.blue, flex: 1, minWidth: 180 }}>{a.code} {a.title}</Typography>{off(a)}{tools(a)}</Bar>{a.description && <Note>{a.description}</Note>}
            {kids(a.id).length > 0 && <Grid heads={[tr('requirement2'), tr('evidence'), tr('weight'), '']} count={1}>{kids(a.id).map((r) => <tr key={r.id}><td>{r.code} — {r.title} {off(r)}{r.metric && <Note>{tr('fromTheSystem2', { metric: metric(r.metric) })}</Note>}</td><td>{r.evidence ?? '—'}{r.evidenceRequired && <Note>{tr('required2')}</Note>}</td><td>{r.weight}</td><td>{tools(r)}</td></tr>)}</Grid>}</Box>)}
        </Box>)}
      </Block>
      {form && <FormDialog title={form.row ? tr('edit2', { v0: LEVEL[form.level] }) : tr('new', { v0: LEVEL[form.level], v1: form.parent ? ` — ${form.parent.title}` : '' })} fields={fields} initial={{ weight: 1, ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await call(form.row ? 'put' : 'post', form.row ? `/quality/standards/${form.row.id}` : '/quality/standards', { ...v, parentId: form.parent?.id }); reload(); }} />}
    </Box>
  );
}

// الوحدات التي تُقيَّم، ولكل منها مسؤول جودة ومدير ومصدر بيانات.
export function UnitsTab({ o, onChanged }: { o: Options; onChanged: () => void }) {
  const [form, setForm] = useState<{ row?: Unit } | null>(null); const manage = o.keys.includes('quality.standards.manage'); const row = form?.row;
  const sources = [...o.modules.map((m) => [m.key, m.label] as [string, string]), ...o.colleges.map((c) => [`college:${c.id}`, c.nameAr] as [string, string])];
  return (
    <Block title={tr('units')} action={manage && <Button size="small" variant="contained" onClick={() => setForm({})}>{tr('newUnit')}</Button>}>
      <Note>{tr('theQualityOfficerCompletesTheUnits')}</Note>
      <Grid heads={[tr('unit'), tr('qualityOfficer'), tr('manager2'), tr('itsDataComesFrom'), tr('status'), '']} count={o.units.length}>{o.units.map((u) => <tr key={u.id}><td><b>{u.name}</b></td><td>{u.officer ?? <Chip size="small" color="warning" label={tr('notAssigned')} />}</td><td>{u.manager ?? <Chip size="small" color="warning" label={tr('notAssigned')} />}</td><td>{u.source ?? tr('none2')}</td><td>{u.isActive ? tr('active2') : tr('inactive')}</td><td>{manage && <Button size="small" onClick={() => setForm({ row: u })}>{tr('edit')}</Button>}</td></tr>)}</Grid>
      {form && <FormDialog title={row ? tr('edit3', { name: row.name }) : tr('newUnit')} fields={[{ key: 'name', label: tr('unitName'), full: true }, { key: 'officerId', label: tr('unitsQualityOfficer'), type: 'find', find: findPeople }, { key: 'managerId', label: tr('unitManager'), type: 'find', find: findPeople }, { key: 'source', label: tr('itsDataIsTakenFrom'), type: 'select', options: sources, none: tr('none'), help: tr('readOnlyWithNoChangesTo') }, { key: 'isActive', label: tr('activeIncludedInTheFullAssessment'), type: 'bool' }]}
        initial={{ name: row?.name, officerId: row?.officerId, officerIdName: row?.officer, managerId: row?.managerId, managerIdName: row?.manager, source: row?.moduleKey ?? (row?.collegeId ? `college:${row.collegeId}` : ''), isActive: row?.isActive ?? true }} onClose={() => setForm(null)} onSave={async (v) => { await call(row ? 'put' : 'post', row ? `/quality/units/${row.id}` : '/quality/units', v); onChanged(); }} />}
    </Block>
  );
}
