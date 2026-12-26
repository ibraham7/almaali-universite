import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { findPeople, type Options, type Standard, type Unit } from './qualityApi';

const LEVEL = ['', 'معيار', 'محور', 'متطلب'];
export default function StandardsTab({ o }: { o: Options }) {
  const { data, err, reload } = useApi<Standard[]>('/quality/standards'); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [form, setForm] = useState<{ row?: Standard; parent?: Standard; level: number } | null>(null); const manage = o.keys.includes('quality.standards.manage');
  if (err && !data) return <Alert inline severity="error">{err}</Alert>; if (!data) return <Busy />;
  const kids = (id: string | null) => data.filter((s) => s.parentId === id); const metric = (k: string | null) => o.metrics.find((m) => m.key === k)?.label;
  const toggle = async (s: Standard) => { if (await fb.run(() => call('post', `/quality/standards/${s.id}/toggle`, { isActive: !s.isActive }), s.isActive ? 'أُوقف، ولا يدخل في الدورات القادمة.' : 'فُعّل.')) reload(); };
  const drop = async (s: Standard) => { if ((await sure({ title: `حذف «${s.title}»؟`, label: 'حذف', danger: true })) && (await fb.run(() => call('delete', `/quality/standards/${s.id}`), 'حُذف.'))) reload(); };
  const tools = (s: Standard) => manage && <Bar>{s.level < 3 && <Button size="small" onClick={() => setForm({ parent: s, level: s.level + 1 })}>إضافة {LEVEL[s.level + 1]}</Button>}<Button size="small" onClick={() => setForm({ row: s, level: s.level })}>تعديل</Button><Button size="small" onClick={() => void toggle(s)}>{s.isActive ? 'إيقاف' : 'تفعيل'}</Button><Button size="small" color="error" onClick={() => void drop(s)}>حذف</Button></Bar>;
  const off = (s: Standard) => !s.isActive && <Chip size="small" label="موقوف" />; const count = data.filter((s) => s.level === 3 && s.isActive).length;
  const fields: Field[] = form ? [{ key: 'title', label: `نص ال${LEVEL[form.level]}`, type: 'area' }, { key: 'code', label: 'الرمز', help: 'فارغ = تلقائي' }, ...(form.level === 3 ? [{ key: 'weight', label: 'الوزن (1 إلى 10)', type: 'number' }, { key: 'evidence', label: 'الدليل المطلوب', full: true }, { key: 'metric', label: 'بيان يُسحب تلقائياً', type: 'select', none: 'لا شيء', options: o.metrics.map((m) => [m.key, `${m.label} (${m.for === 'COLLEGE' ? 'للكليات' : 'لأقسام العمل'})`]) }, { key: 'evidenceRequired', label: 'الدليل إلزامي', type: 'bool' }] as Field[] : [{ key: 'description', label: 'شرح', type: 'area' }] as Field[])] : [];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title="معايير الجودة والاعتماد" action={<>{manage && <Button size="small" variant="contained" onClick={() => setForm({ level: 1 })}>معيار جديد</Button>}<Export title="معايير الجودة" heads={['الرمز', 'المستوى', 'النص', 'الدليل المطلوب', 'الوزن', 'الحالة']} rows={() => { const out: Standard[] = []; const walk = (id: string | null) => kids(id).forEach((s) => { out.push(s); walk(s.id); }); walk(null); return out.map((s) => [s.code, LEVEL[s.level], s.title, s.evidence ?? '', s.level === 3 ? s.weight : '', s.isActive ? 'فعّال' : 'موقوف']); }} /></>}>
        <Note>المتطلبات الفعّالة: {count}. الدورات الجارية والسابقة تحتفظ بنص المتطلبات كما كان عند إطلاقها.</Note>
        {!data.length && <Note>لا معايير بعد. أضف المعيار، ثم محاوره، ثم متطلبات كل محور.</Note>}
        {kids(null).map((s) => <Box key={s.id} sx={{ p: 1.5, border: `1px solid ${C.border}`, borderRadius: 2, borderInlineStart: `4px solid ${C.blue}`, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)', opacity: s.isActive ? 1 : 0.65 }}>
          <Bar><Typography sx={{ fontWeight: 800, fontSize: 15.5, flex: 1, minWidth: 180 }}>{s.code}. {s.title}</Typography>{off(s)}{tools(s)}</Bar>{s.description && <Note>{s.description}</Note>}
          {kids(s.id).map((a) => <Box key={a.id} sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: 'minmax(0, 1fr)' }}><Bar><Typography sx={{ fontWeight: 700, fontSize: 14, color: C.blue, flex: 1, minWidth: 180 }}>{a.code} {a.title}</Typography>{off(a)}{tools(a)}</Bar>{a.description && <Note>{a.description}</Note>}
            {kids(a.id).length > 0 && <Grid heads={['المتطلب', 'الدليل', 'الوزن', '']} count={1}>{kids(a.id).map((r) => <tr key={r.id}><td>{r.code} — {r.title} {off(r)}{r.metric && <Note>من النظام: {metric(r.metric)}</Note>}</td><td>{r.evidence ?? '—'}{r.evidenceRequired && <Note>إلزامي</Note>}</td><td>{r.weight}</td><td>{tools(r)}</td></tr>)}</Grid>}</Box>)}
        </Box>)}
      </Block>
      {form && <FormDialog title={form.row ? `تعديل ال${LEVEL[form.level]}` : `${LEVEL[form.level]} جديد${form.parent ? ` — ${form.parent.title}` : ''}`} fields={fields} initial={{ weight: 1, ...form.row }} onClose={() => setForm(null)} onSave={async (v) => { await call(form.row ? 'put' : 'post', form.row ? `/quality/standards/${form.row.id}` : '/quality/standards', { ...v, parentId: form.parent?.id }); reload(); }} />}
    </Box>
  );
}

// الوحدات التي تُقيَّم، ولكل منها مسؤول جودة ومدير ومصدر بيانات.
export function UnitsTab({ o, onChanged }: { o: Options; onChanged: () => void }) {
  const [form, setForm] = useState<{ row?: Unit } | null>(null); const manage = o.keys.includes('quality.standards.manage'); const row = form?.row;
  const sources = [...o.modules.map((m) => [m.key, m.label] as [string, string]), ...o.colleges.map((c) => [`college:${c.id}`, c.nameAr] as [string, string])];
  return (
    <Block title="الوحدات" action={manage && <Button size="small" variant="contained" onClick={() => setForm({})}>وحدة جديدة</Button>}>
      <Note>مسؤول الجودة يستكمل بيانات وحدته وأدلتها، ومدير الوحدة يراجعها قبل إرسالها إلى المكتب.</Note>
      <Grid heads={['الوحدة', 'مسؤول الجودة', 'المدير', 'بياناتها من', 'الحالة', '']} count={o.units.length}>{o.units.map((u) => <tr key={u.id}><td><b>{u.name}</b></td><td>{u.officer ?? <Chip size="small" color="warning" label="غير معيّن" />}</td><td>{u.manager ?? <Chip size="small" color="warning" label="غير معيّن" />}</td><td>{u.source ?? 'لا يوجد'}</td><td>{u.isActive ? 'فعّالة' : 'موقوفة'}</td><td>{manage && <Button size="small" onClick={() => setForm({ row: u })}>تعديل</Button>}</td></tr>)}</Grid>
      {form && <FormDialog title={row ? `تعديل ${row.name}` : 'وحدة جديدة'} fields={[{ key: 'name', label: 'اسم الوحدة', full: true }, { key: 'officerId', label: 'مسؤول الجودة في الوحدة', type: 'find', find: findPeople }, { key: 'managerId', label: 'مدير الوحدة', type: 'find', find: findPeople }, { key: 'source', label: 'تُسحب بياناتها من', type: 'select', options: sources, none: 'لا شيء', help: 'قراءة فقط، دون أي تعديل على بيانات الوحدة' }, { key: 'isActive', label: 'فعّالة (تدخل في التقييم الشامل)', type: 'bool' }]}
        initial={{ name: row?.name, officerId: row?.officerId, officerIdName: row?.officer, managerId: row?.managerId, managerIdName: row?.manager, source: row?.moduleKey ?? (row?.collegeId ? `college:${row.collegeId}` : ''), isActive: row?.isActive ?? true }} onClose={() => setForm(null)} onSave={async (v) => { await call(row ? 'put' : 'post', row ? `/quality/units/${row.id}` : '/quality/units', v); onChanged(); }} />}
    </Block>
  );
}
