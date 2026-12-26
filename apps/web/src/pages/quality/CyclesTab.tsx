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
  if (a) return <AssessmentView key={a} id={a} backLabel="رجوع" onBack={() => go(id ? { id } : {})} />;
  if (id) return <CycleView key={id} id={id} o={o} onBack={() => go({})} onOpen={(x) => go({ id, a: x })} />;
  return <CycleList o={o} onOpen={(x) => go({ id: x })} />;
}

function CycleList({ o, onOpen }: { o: Options; onOpen: (id: string) => void }) {
  const { data, err } = useApi<CycleRow[]>('/quality/cycles'); const [form, setForm] = useState(false); const manage = o.keys.includes('quality.evaluations.manage');
  return (
    <Block title="دورات التقييم" action={manage && <Button size="small" variant="contained" onClick={() => setForm(true)}>دورة جديدة</Button>}>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <Grid heads={['الدورة', 'النوع', 'الموعد', 'الحالة', 'المعتمد', 'المتأخر', 'النتيجة', '']} count={data.length} empty="لا توجد دورات تقييم بعد.">{data.map((c) => <tr key={c.id}><td><b>{c.title}</b><Note>{c.number}</Note></td><td>{COVERAGE[c.coverage]} — {KIND[c.kind]}</td><td>{showDay(c.dueOn)}</td><td><Tag of={c.status} map={CYCLE_STATUS} /></td><td>{c.status === 'DRAFT' ? '—' : `${c.approved} من ${c.units}`}</td><td>{c.late || '—'}</td><td>{pct(c.score)}</td><td><Button size="small" onClick={() => onOpen(c.id)}>فتح</Button></td></tr>)}</Grid>}
      {form && <CycleForm o={o} onClose={() => setForm(false)} onSaved={onOpen} />}
    </Block>
  );
}

function CycleView({ id, o, onBack, onOpen }: { id: string; o: Options; onBack: () => void; onOpen: (id: string) => void }) {
  const { data: c, err, reload } = useApi<Cycle>(`/quality/cycles/${id}`); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [form, setForm] = useState(false); const [close, setClose] = useState(false); const [ext, setExt] = useState<{ id: string; unit: string; dueOn: string } | null>(null); const manage = o.keys.includes('quality.evaluations.manage');
  if (err && !c) return <Block><Alert inline severity="error">{err}</Alert><Box><Button onClick={onBack}>كل الدورات</Button></Box></Block>; if (!c) return <Busy />;
  const draft = c.status === 'DRAFT'; const left = c.rows.filter((r) => r.status !== 'APPROVED').length;
  const launch = async () => { let n: { units: number; requirements: number } | undefined; if ((await fb.run(async () => { n = await call('post', `/quality/cycles/${id}/launch`, { check: true }); })) && n && (await sure({ title: 'إطلاق الدورة؟', text: `الوحدات: ${n.units}، والمتطلبات: ${n.requirements}. تصل إلى الوحدات وتُثبَّت، ولا تُعدَّل الدورة بعدها.`, label: 'إطلاق' })) && (await fb.run(() => call('post', `/quality/cycles/${id}/launch`), 'أُطلقت الدورة ووصل التنبيه إلى الوحدات.'))) reload(); };
  const remove = async () => { if ((await sure({ title: `حذف مسودة «${c.title}»؟`, label: 'حذف', danger: true })) && (await fb.run(() => call('delete', `/quality/cycles/${id}`)))) onBack(); };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title={c.title} action={<Button size="small" onClick={onBack}>كل الدورات</Button>}>
        <Bar><Tag of={c.status} map={CYCLE_STATUS} /><Note>{c.number} — تقييم {COVERAGE[c.coverage]} {KIND[c.kind]}</Note></Bar>
        <Info items={[['فترة التقييم', `${showDay(c.periodFrom)} إلى ${showDay(c.periodTo)}`], ['الموعد النهائي', showDay(c.dueOn)], ['أُطلقت', c.launchedOn && showDay(c.launchedOn)], ['المتطلبات', draft ? 'تُحدَّد عند الإطلاق' : c.requirements.length], ...(c.reason ? [['سبب التقييم الاستثنائي', c.reason] as [string, string]] : []), ...(c.closeNote ? [['ملاحظة الإغلاق', c.closeNote] as [string, string]] : [])]} />
        {manage && <Bar>{draft && <><Button variant="contained" onClick={() => void launch()}>إطلاق الدورة</Button><Button variant="outlined" onClick={() => setForm(true)}>تعديل</Button><Button color="error" onClick={() => void remove()}>حذف</Button></>}{c.status === 'LAUNCHED' && <Button variant="outlined" onClick={() => setClose(true)}>إغلاق الدورة</Button>}</Bar>}
      </Block>
      {draft ? <Block title="المشمول"><Note>{c.coverage === 'FULL' ? 'كل الوحدات الفعّالة وكل المعايير الفعّالة عند الإطلاق.' : `الوحدات: ${o.units.filter((u) => c.unitIds.includes(u.id)).map((u) => u.name).join('، ')}. والمعايير المختارة: ${c.standardIds.length}.`}</Note></Block> : (
        <Block title="الوحدات"><Grid heads={['الوحدة', 'مسؤول الجودة', 'الحالة', 'المكتمل', 'الموعد', 'الالتزام', 'النتيجة', '']} count={c.rows.length}>{c.rows.map((r) => <tr key={r.id}><td><b>{r.unit}</b></td><td>{r.officer ?? 'غير معيّن'}<Note>المدير: {r.manager ?? 'غير معيّن'}</Note></td><td><Tag of={r.status} map={STATE} /></td><td>{r.ready} من {c.requirements.length}</td><td><Due day={r.dueOn} late={r.late} />{r.extensions > 0 && <Note>كان {showDay(r.originalDueOn)}</Note>}</td><td>{r.onTime === null ? '—' : r.onTime ? 'ضمن الموعد' : 'بعد الموعد'}</td><td>{pct(r.score)}</td>
          <td><Bar><Button size="small" variant="outlined" onClick={() => onOpen(r.id)}>فتح</Button>{manage && c.status === 'LAUNCHED' && r.status !== 'APPROVED' && <Button size="small" onClick={() => setExt(r)}>تمديد</Button>}</Bar></td></tr>)}</Grid></Block>
      )}
      {form && <CycleForm o={o} cycle={c} onClose={() => setForm(false)} onSaved={reload} />}
      {close && <FormDialog title="إغلاق الدورة" note={left ? `بقي ${left} من الوحدات لم يُعتمد تقييمها. يتوقف العمل عليها بعد الإغلاق.` : 'اعتُمدت كل الوحدات.'} fields={[{ key: 'note', label: left ? 'سبب الإغلاق قبل الاكتمال' : 'ملاحظة (اختياري)', type: 'area' }]} initial={{}} saveLabel="إغلاق الدورة" onClose={() => setClose(false)} onSave={async (v) => { await call('post', `/quality/cycles/${id}/close`, v); fb.setOk('أُغلقت الدورة.'); reload(); }} />}
      {ext && <FormDialog title={`تمديد موعد ${ext.unit}`} note="يخص هذه الوحدة وحدها، ويُسجَّل السبب والتاريخ." fields={[{ key: 'dueOn', label: 'الموعد الجديد', type: 'date', help: `الموعد الحالي ${showDay(ext.dueOn)}` }, { key: 'reason', label: 'سبب التمديد', type: 'area' }]} initial={{}} saveLabel="تمديد" onClose={() => setExt(null)} onSave={async (v) => { await call('post', `/quality/assessments/${ext.id}/extend`, v); fb.setOk('مُدّد الموعد.'); reload(); }} />}
    </Box>
  );
}

function CycleForm({ o, cycle, onClose, onSaved }: { o: Options; cycle?: CycleHead; onClose: () => void; onSaved: (id: string) => void }) {
  const [v, setV] = useState({ title: cycle?.title ?? '', coverage: cycle?.coverage ?? 'FULL', kind: cycle?.kind ?? 'PERIODIC', reason: cycle?.reason ?? '', periodFrom: cycle?.periodFrom ?? '', periodTo: cycle?.periodTo ?? '', dueOn: cycle?.dueOn ?? '', unitIds: cycle?.unitIds ?? [], standardIds: cycle?.standardIds ?? [] }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const custom = v.coverage === 'CUSTOM'; const { data: std } = useApi<Standard[]>(custom ? '/quality/standards' : null); const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p })); const flip = (k: 'unitIds' | 'standardIds', x: string) => set({ [k]: v[k].includes(x) ? v[k].filter((y) => y !== x) : [...v[k], x] });
  const save = async () => { setBusy(true); setErr(''); try { const r = await call<{ id: string }>(cycle ? 'put' : 'post', cycle ? `/quality/cycles/${cycle.id}` : '/quality/cycles', v); onSaved(r.id); onClose(); } catch (e) { setErr(accessError(e)); setBusy(false); } };
  const pickers = ({ title, rows, k }: { title: string; rows: Array<[string, string]>; k: 'unitIds' | 'standardIds' }) => <Box sx={{ gridColumn: '1 / -1' }}><Bar><Typography sx={{ fontWeight: 800, fontSize: 14 }}>{title}</Typography><Button size="small" onClick={() => set({ [k]: v[k].length === rows.length ? [] : rows.map(([x]) => x) })}>{v[k].length === rows.length && rows.length ? 'إلغاء الكل' : 'اختيار الكل'}</Button></Bar>{!rows.length && <Note>لا يوجد شيء بعد.</Note>}<Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>{rows.map(([x, l]) => <FormControlLabel key={x} control={<Checkbox size="small" checked={v[k].includes(x)} onChange={() => flip(k, x)} />} label={l} />)}</Box></Box>;
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{cycle ? 'تعديل الدورة' : 'دورة تقييم جديدة'}</DialogTitle>
      <DialogContent sx={{ pt: '10px !important' }}><Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        <TextField size="small" label="عنوان الدورة" value={v.title} onChange={(e) => set({ title: e.target.value })} sx={{ gridColumn: '1 / -1' }} />
        <TextField select size="small" label="الشمول" value={v.coverage} onChange={(e) => set({ coverage: e.target.value })} helperText={custom ? 'وحدات ومعايير تختارها' : 'كل الوحدات وكل المعايير'}>{pairs(COVERAGE).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
        <TextField select size="small" label="النوع" value={v.kind} onChange={(e) => set({ kind: e.target.value })}>{pairs(KIND).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
        {v.kind === 'EXCEPTIONAL' && <TextField size="small" label="سبب التقييم الاستثنائي" value={v.reason} onChange={(e) => set({ reason: e.target.value })} sx={{ gridColumn: '1 / -1' }} />}
        <DateInput label="بداية الفترة المقيَّمة" value={v.periodFrom} onChange={(x) => set({ periodFrom: x })} width="100%" /><DateInput label="نهاية الفترة المقيَّمة" value={v.periodTo} onChange={(x) => set({ periodTo: x })} width="100%" /><DateInput label="الموعد النهائي للوحدات" value={v.dueOn} onChange={(x) => set({ dueOn: x })} width="100%" />
        {custom && pickers({ title: 'الوحدات', k: 'unitIds', rows: o.units.filter((u) => u.isActive).map((u) => [u.id, u.name]) })}{custom && pickers({ title: 'المعايير', k: 'standardIds', rows: (std ?? []).filter((s) => s.level === 1 && s.isActive).map((s) => [s.id, `${s.code} ${s.title}`]) })}
      </Box>{err && <Box sx={{ mt: 1.5 }}><Alert inline severity="error">{err}</Alert></Box>}</DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>إلغاء</Button><Button variant="contained" disabled={busy} onClick={() => void save()}>حفظ المسودة</Button></DialogActions>
    </Dialog>
  );
}
