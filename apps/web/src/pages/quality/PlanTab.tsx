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
  const drop = async (path: string, name: string) => { if ((await sure({ title: `حذف «${name}»؟`, label: 'حذف', danger: true })) && (await fb.run(() => call('delete', `/quality/${path}`), 'حُذف.'))) reload(); };
  const goals = p.goals.filter((g) => g.kind === 'STRATEGIC'); const loose = p.goals.filter((g) => g.kind === 'OPERATIONAL' && !p.goals.some((x) => x.id === g.parentId)); const free = p.kpis.filter((k) => !p.goals.some((g) => g.id === k.goalId));
  const suited = (v: Record<string, unknown>) => { const u = o.units.find((x) => x.id === v.unitId); return o.metrics.filter((m) => u && (m.for === 'COLLEGE' ? u.collegeId : u.moduleKey)).map((m) => [m.key, m.label] as [string, string]); };
  const kpis = (rows: Kpi[]) => rows.length > 0 && (
    <Grid heads={['المؤشر', 'آخر قيمة', 'المستهدف', 'التحقق', '']} count={rows.length}>{rows.map((k) => [
      <tr key={k.id}><td><b>{k.title}</b><Note>{[k.unit, k.metricLabel ? `تلقائي: ${k.metricLabel}` : 'إدخال يدوي', !k.isActive && 'موقوف'].filter(Boolean).join(' — ')}</Note></td><td>{val(k.value, k.suffix)}{k.month && <Note>{showMonth(k.month)}</Note>}</td><td>{k.direction === 'DOWN' ? 'لا يزيد عن ' : 'لا يقل عن '}{val(k.target, k.suffix)}</td><td><Tag of={k.state} map={KPI_STATE} />{k.percent !== null && <Note>{k.percent}%</Note>}</td>
        <td><Bar><Button size="small" onClick={() => setOpen(open === k.id ? null : k.id)}>{open === k.id ? 'إخفاء القياسات' : 'القياسات'}</Button>{manage && !k.metric && k.isActive && <Button size="small" variant="outlined" onClick={() => setForm({ what: 'reading', row: k })}>تسجيل قياس</Button>}{manage && <><Button size="small" onClick={() => setForm({ what: 'kpi', row: k })}>تعديل</Button><Button size="small" color="error" onClick={() => void drop(`kpis/${k.id}`, k.title)}>حذف</Button></>}</Bar></td></tr>,
      open === k.id && <tr key={`${k.id}r`}><td colSpan={5}><Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{!k.readings.length && <Note>لا قياسات بعد.</Note>}{k.readings.map((r) => <Box key={r.id} sx={{ px: 1.25, py: 0.75, border: `1px solid ${C.border}`, borderRadius: 2 }}><Note>{showMonth(r.month)}{r.auto ? ' — تلقائي' : r.by ? ` — ${r.by}` : ''}</Note><b>{val(r.value, k.suffix)}</b>{r.note && <Note>{r.note}</Note>}</Box>)}</Box></td></tr>,
    ])}</Grid>
  );
  const goal = (g: Goal, sub = false) => (
    <Box key={g.id} sx={{ p: 1.5, border: `1px solid ${C.border}`, borderRadius: 2, borderInlineStart: `4px solid ${sub ? '#A9BBD1' : C.blue}`, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Bar><Box sx={{ flex: 1, minWidth: 180 }}><Typography sx={{ fontWeight: 800, fontSize: sub ? 14 : 15 }}>{g.title}</Typography><Note>{[sub ? 'هدف تشغيلي' : 'هدف استراتيجي', g.unit, `${showDay(g.startsOn)} إلى ${showDay(g.endsOn)}`].filter(Boolean).join(' — ')}</Note></Box><Tag of={g.status} map={GOAL_STATE} />
        {manage && <>{!sub && <Button size="small" onClick={() => setForm({ what: 'goal', kind: 'OPERATIONAL', parentId: g.id })}>هدف تشغيلي</Button>}<Button size="small" onClick={() => setForm({ what: 'kpi', goalId: g.id, unitId: g.unitId })}>مؤشر</Button><Button size="small" onClick={() => setForm({ what: 'goal', row: g, kind: g.kind })}>تعديل</Button><Button size="small" color="error" onClick={() => void drop(`goals/${g.id}`, g.title)}>حذف</Button></>}</Bar>
      {g.description && <Note>{g.description}</Note>}{g.percent !== null && <Meter label="تحقق المؤشرات" value={g.percent} />}{kpis(p.kpis.filter((k) => k.goalId === g.id))}{p.goals.filter((x) => x.parentId === g.id).map((x) => goal(x, true))}
    </Box>
  );
  const goalFields: Field[] = [{ key: 'title', label: 'الهدف', full: true }, ...(form?.what === 'goal' && form.kind === 'OPERATIONAL' ? [{ key: 'parentId', label: 'يتبع للهدف الاستراتيجي', type: 'select', options: goals.map((g) => [g.id, g.title] as [string, string]) }, { key: 'unitId', label: 'الوحدة', type: 'select', options: unitPairs(o), none: 'كل الجامعة' }] as Field[] : []), { key: 'startsOn', label: 'من', type: 'date' }, { key: 'endsOn', label: 'إلى', type: 'date' }, { key: 'status', label: 'الحالة', type: 'select', options: pairs(GOAL_STATE), none: null }, { key: 'description', label: 'تفاصيل', type: 'area' }];
  const kpiFields: Field[] = [{ key: 'title', label: 'اسم المؤشر', full: true }, { key: 'goalId', label: 'الهدف', type: 'select', options: p.goals.map((g) => [g.id, g.title] as [string, string]) }, { key: 'unitId', label: 'الوحدة', type: 'select', options: unitPairs(o), none: 'كل الجامعة' }, { key: 'metric', label: 'مصدر القيمة', type: 'select', none: 'إدخال يدوي كل شهر', options: suited, help: 'اختر الوحدة لتظهر مقاييسها التلقائية' }, { key: 'direction', label: 'الأفضل', type: 'select', none: null, options: [['UP', 'كلما زادت القيمة'], ['DOWN', 'كلما نقصت القيمة']] }, { key: 'baseline', label: 'القيمة الابتدائية (اختياري)', type: 'number' }, { key: 'target', label: 'المستهدف', type: 'number' }, { key: 'suffix', label: 'الوحدة القياسية', help: 'مثل % أو يوم', show: (v) => !v.metric }, { key: 'isActive', label: 'فعّال', type: 'bool' }];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title="الأهداف ومؤشرات الأداء" action={<>{manage && <><Button size="small" variant="contained" onClick={() => setForm({ what: 'goal', kind: 'STRATEGIC' })}>هدف استراتيجي</Button><Button size="small" variant="outlined" onClick={() => setForm({ what: 'kpi' })}>مؤشر جديد</Button></>}<Export title="مؤشرات الأداء" heads={['المؤشر', 'الهدف', 'الوحدة', 'آخر قيمة', 'الشهر', 'المستهدف', 'التحقق %', 'الحالة']} rows={() => p.kpis.map((k) => [k.title, p.goals.find((g) => g.id === k.goalId)?.title ?? '', k.unit ?? 'كل الجامعة', k.value ?? '', k.month ? showMonth(k.month) : '', k.target, k.percent ?? '', KPI_STATE[k.state][0]])} /></>}>
        {!p.goals.length && !p.kpis.length && <Note>لا أهداف ولا مؤشرات بعد. ابدأ بهدف استراتيجي، ثم أضف تحته الأهداف التشغيلية ومؤشراتها.</Note>}{goals.map((g) => goal(g))}{loose.map((g) => goal(g, true))}{free.length > 0 && <Box><Typography sx={{ fontWeight: 800, fontSize: 14 }}>مؤشرات بلا هدف</Typography>{kpis(free)}</Box>}
      </Block>
      {form?.what === 'goal' && <FormDialog title={form.row ? 'تعديل الهدف' : form.kind === 'OPERATIONAL' ? 'هدف تشغيلي جديد' : 'هدف استراتيجي جديد'} fields={goalFields} initial={{ status: 'ACTIVE', parentId: form.parentId, ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await call(form.row ? 'put' : 'post', form.row ? `/quality/goals/${form.row.id}` : '/quality/goals', { ...v, kind: form.kind }); reload(); }} />}
      {form?.what === 'kpi' && <FormDialog title={form.row ? 'تعديل المؤشر' : 'مؤشر جديد'} fields={kpiFields} initial={{ direction: 'UP', isActive: true, goalId: form.goalId, unitId: form.unitId, ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await call(form.row ? 'put' : 'post', form.row ? `/quality/kpis/${form.row.id}` : '/quality/kpis', v); reload(); }} />}
      {form?.what === 'reading' && <FormDialog title={`قياس: ${form.row.title}`} note="قياس الشهر نفسه يُستبدل إن سُجّل ثانية." fields={[{ key: 'month', label: 'الشهر', type: 'month' }, { key: 'value', label: 'القيمة', type: 'number' }, { key: 'note', label: 'ملاحظة', full: true }]} initial={{ month: o.today.slice(0, 7) }} onClose={() => setForm(null)} onSave={async (v) => { await call('post', `/quality/kpis/${form.row.id}/readings`, v); setOpen(form.row.id); reload(); }} />}
    </Box>
  );
}
