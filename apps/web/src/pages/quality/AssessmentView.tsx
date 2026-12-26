import { useState } from 'react';
import { Box, Button, Card, Chip, TextField, Typography } from '@mui/material';
import MenuItem from '@mui/material/MenuItem';
import Alert from '../../components/FeedbackAlert';
import { useConfirm, type Question } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { PALETTE } from '../central/centralLabels';
import { Tile, Tiles } from '../central/CentralParts';
import { showDay } from '../central/centralPeriod';
import { Bar, Block, Busy, FormDialog, Info, Note, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { DocChips, DocDialog, Due, UploadButton } from './QualityParts';
import { pct, RATING, RATINGS, STATE, uploadDoc, val, type Assessment, type Item } from './qualityApi';

interface Ask { title: string; note?: string; fields: Field[]; path: string; body?: Record<string, unknown>; ok: string; label: string }
const NO_APPROVER = 'لا يوجد حالياً من يملك اعتماد التقييمات، فيبقى بانتظار الاعتماد حتى يُكلَّف به شخص من «الأدوار والصلاحيات».';
// أعاده المكتب وعليه ملاحظة أو تقدير غير مكتمل.
const flagged = (i: Item) => Boolean(i.reviewNote) || ['PARTIAL', 'NOT_MET'].includes(i.rating ?? '');
type Edit = Partial<Pick<Item, 'text' | 'selfRating' | 'rating' | 'reviewNote'>>;

// تقييم وحدة واحدة: يعرض لكل طرف ما يخصه من الاستكمال أو المراجعة أو الاعتماد.
export default function AssessmentView({ id, onBack, backLabel }: { id: string; onBack: () => void; backLabel: string }) {
  const { data: d, err, reload } = useApi<Assessment>(`/quality/assessments/${id}`); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [edits, setEdits] = useState<Record<string, Edit>>({}); const [ask, setAsk] = useState<Ask | null>(null); const [doc, setDoc] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [only, setOnly] = useState(false);
  if (err && !d) return <Block><Alert inline severity="error">{err}</Alert><Box><Button onClick={onBack}>{backLabel}</Button></Box></Block>; if (!d) return <Busy />;
  const cur = (i: Item) => ({ ...i, ...edits[i.id] }); const set = (k: string, e: Edit) => setEdits((o) => ({ ...o, [k]: { ...o[k], ...e } })); const dirty = Object.keys(edits).length > 0;
  const save = () => { const rows = d.items.filter((i) => edits[i.id]).map(cur); return d.can.edit ? call('put', `/quality/assessments/${id}/answers`, { answers: rows.map((i) => ({ requirementId: i.id, text: i.text, selfRating: i.selfRating })) }) : call('put', `/quality/assessments/${id}/ratings`, { ratings: rows.map((i) => ({ requirementId: i.id, rating: i.rating, reviewNote: i.reviewNote })) }); };
  // كل إجراء يحفظ ما كُتب قبله.
  const act = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); const done = await fb.run(async () => { if (dirty) await save(); setEdits({}); await fn(); }, ok); setBusy(false); reload(); return done; };
  // يفحص الخادم النواقص أولاً (check)، ولا يُسأل المستخدم عن التأكيد إلا إن كان الإرسال ممكناً.
  const go = async (path: string, ok: string, q: Question, body: Record<string, unknown> = {}, check = true) => {
    const url = `/quality/assessments/${id}/${path}`; let approvers: number | undefined;
    if (check) { setBusy(true); const passed = await fb.run(async () => { if (dirty) { await save(); setEdits({}); } approvers = (await call<{ approvers?: number }>('post', url, { ...body, check: true })).approvers; }); setBusy(false); if (dirty || !passed) reload(); if (!passed) return; }
    if (await sure(approvers === 0 ? { ...q, text: `${q.text ?? ''} ${NO_APPROVER}`.trim() } : q)) void act(() => call('post', url, body), ok);
  };
  const back = async () => { if (!dirty || (await sure({ title: 'الخروج دون حفظ؟', text: 'لم تحفظ ما كتبته.', label: 'خروج دون حفظ', danger: true }))) onBack(); };
  const upload = (i: Item) => async (f: File) => { if (await fb.run(async () => { if (dirty) { await save(); setEdits({}); } await uploadDoc('/quality/documents', f, { assessmentId: id, requirementId: i.id, title: f.name.replace(/\.[^.]*$/, '') }); }, 'أُرفق الدليل.')) reload(); };
  const ready = d.items.filter((i) => !i.missing).length; const rated = d.items.filter((i) => cur(i).rating).length; const fixing = d.can.edit && d.status === 'RETURNED'; const todo = (i: Item) => Boolean(i.missing) || (fixing && flagged(i)); const shown = only ? d.items.filter((i) => (d.can.rate ? !cur(i).rating : todo(i))) : d.items; const groups = [...new Set(shown.map((i) => `${i.standard} › ${i.axis}`))]; const review = d.can.rate || ['REVIEWED', 'APPROVED'].includes(d.status) || d.items.some((i) => i.rating || i.reviewNote);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{question}
      <Block title={`${d.unit} — ${d.cycle.title}`} action={<Button size="small" onClick={() => void back()}>{backLabel}</Button>}>
        <Bar><Tag of={d.status} map={STATE} />{d.cycle.status === 'CLOSED' && <Chip size="small" label="الدورة مغلقة" />}<Note>{d.cycle.number}</Note></Bar>
        <Info items={[['الموعد النهائي', <Due key="d" day={d.dueOn} late={d.late} />], ['فترة التقييم', `${showDay(d.cycle.periodFrom)} إلى ${showDay(d.cycle.periodTo)}`], ['مسؤول الجودة', d.officer], ['مدير الوحدة', d.manager], ['مكتمل', `${ready} من ${d.items.length}`], ['راجعه', d.reviewedBy && `${d.reviewedBy} — ${showDay(d.reviewedOn)}`], ['اعتمده', d.approvedBy && `${d.approvedBy} — ${showDay(d.approvedOn)}`], [d.status === 'APPROVED' ? 'النتيجة' : 'النتيجة الأولية', pct(d.score ?? d.draftScore)]]} />
        {d.note && ['OPEN', 'RETURNED'].includes(d.status) && <Alert inline severity="warning">سبب الإعادة: {d.note}</Alert>}
        {d.noApprover && <Alert inline severity="warning">{NO_APPROVER}</Alert>}
        {d.can.ownReview && <Alert inline severity="info">راجعت هذا التقييم بنفسك، فيعتمده شخص آخر.</Alert>}
        {d.extensions.map((e) => <Note key={e.id}>عُدّل الموعد من {showDay(e.from)} إلى {showDay(e.to)} — {e.reason}{e.overdue ? ' — بعد فوات الموعد' : ''} ({e.by ?? 'المكتب'}، {showDay(e.on)})</Note>)}
        <Bar>
          {(d.can.edit || d.can.rate) && <Button variant="outlined" disabled={!dirty || busy} onClick={() => void act(async () => undefined, 'حُفظ.')}>حفظ</Button>}
          {d.can.edit && <Button variant="contained" disabled={busy} onClick={() => void go('forward', 'أُرسل إلى مدير الوحدة.', { title: 'إرسال إلى مدير الوحدة؟', text: 'كل المتطلبات مكتملة. لا يمكنك التعديل بعد الإرسال إلا إن أُعيد إليك.', label: 'إرسال' })}>إرسال إلى مدير الوحدة</Button>}
          {d.can.manager && <><Button variant="contained" disabled={busy} onClick={() => void go('manager', 'أُرسل إلى مكتب الجودة.', { title: 'إرسال إلى مكتب الجودة؟', text: 'تأكد أنك راجعت الاستجابات والأدلة.', label: 'إرسال' }, { submit: true })}>إرسال إلى مكتب الجودة</Button><Button color="error" onClick={() => setAsk({ title: 'إعادة إلى مسؤول الجودة', fields: [{ key: 'note', label: 'المطلوب تعديله', type: 'area' }], path: 'manager', body: { submit: false }, ok: 'أُعيد إلى مسؤول الجودة.', label: 'إعادة' })}>إعادة إلى مسؤول الجودة</Button></>}
          {d.can.rate && <><Button variant="contained" disabled={busy} onClick={() => void go('reviewed', 'اكتملت المراجعة، وهو الآن بانتظار الاعتماد.', { title: 'إنهاء المراجعة؟', text: 'يُحال التقييم للاعتماد.', label: 'إنهاء المراجعة' })}>إنهاء المراجعة</Button><Button color="error" onClick={() => setAsk({ title: 'إعادة لاستكمال النواقص', note: 'تصل ملاحظاتك المكتوبة على كل متطلب مع الإعادة.', fields: [{ key: 'note', label: 'النواقص المطلوبة', type: 'area' }, { key: 'dueOn', label: 'موعد جديد', type: 'date', help: `الموعد الحالي ${showDay(d.dueOn)}` }], path: 'return', ok: 'أُعيد التقييم إلى الوحدة.', label: 'إعادة' })}>إعادة للوحدة</Button></>}
          {d.can.approve && <Button variant="contained" disabled={busy} onClick={() => void go('approve', 'اعتُمد التقييم وثُبّتت نتيجته.', { title: 'اعتماد التقييم؟', text: 'تُثبَّت الاستجابات والأدلة وبيانات الوحدة كما هي الآن ولا تتغيّر بعدها.', label: 'اعتماد' }, {}, false)}>اعتماد</Button>}
          {d.can.unreview && <Button color="error" onClick={() => setAsk({ title: 'إعادة إلى المراجعة', fields: [{ key: 'note', label: 'السبب', type: 'area' }], path: 'unreview', ok: 'أُعيد إلى المراجعة.', label: 'إعادة' })}>إعادة إلى المراجعة</Button>}
          {d.can.extend && <Button onClick={() => setAsk({ title: `تمديد موعد ${d.unit}`, note: 'يخص هذه الوحدة وحدها، ويُسجَّل السبب والتاريخ.', fields: [{ key: 'dueOn', label: 'الموعد الجديد', type: 'date', help: `الموعد الحالي ${showDay(d.dueOn)}` }, { key: 'reason', label: 'سبب التمديد', type: 'area' }], path: 'extend', ok: 'مُدّد الموعد.', label: 'تمديد' })}>تمديد الموعد</Button>}
        </Bar>
      </Block>
      {d.data.length > 0 && <Block title="بيانات الوحدة من النظام"><Note>{d.status === 'APPROVED' ? 'مثبّتة كما كانت لحظة الاعتماد.' : 'تُسحب تلقائياً عن فترة التقييم، وتُثبَّت عند الاعتماد.'}</Note><Tiles wide={5}>{d.data.map((x) => <Tile key={x.key} label={x.label} value={x.value === null ? <Box component="span" sx={{ fontSize: 14 }}>{x.empty ?? 'لا بيانات كافية'}</Box> : val(x.value, x.suffix)} />)}</Tiles></Block>}
      <Block title="المتطلبات" action={(d.can.edit || d.can.rate) && <Button size="small" variant={only ? 'contained' : 'outlined'} onClick={() => setOnly(!only)}>{d.can.rate ? `ما لم يُقدَّر (${d.items.length - rated})` : `${fixing ? 'المطلوب استكماله' : 'الناقص فقط'} (${d.items.filter(todo).length})`}</Button>}>
        {!shown.length && <Note>لا شيء ناقص.</Note>}
        {groups.map((g) => (
          <Box key={g} sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Typography component="h3" sx={{ fontWeight: 800, fontSize: 14, color: C.blue }}>{g}</Typography>
            {shown.filter((i) => `${i.standard} › ${i.axis}` === g).map((raw) => { const i = cur(raw); return (
              <Card key={i.id} variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1fr)', borderInlineStart: `4px solid ${todo(raw) && d.can.edit ? PALETTE.gold : C.border}` }}>
                <Box><Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{i.code} — {i.title}</Typography>{i.evidence && <Note>الدليل المطلوب: {i.evidence}{i.evidenceRequired ? ' (إلزامي)' : ''}</Note>}{!i.evidence && i.evidenceRequired && <Note>يلزم إرفاق دليل.</Note>}{i.metric && <Note>من النظام — {i.metric.label}: <b>{i.metric.value === null && i.metric.empty ? i.metric.empty : val(i.metric.value, i.metric.suffix)}</b></Note>}</Box>
                {d.can.edit ? (
                  <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '200px minmax(0, 1fr)' } }}>
                    <TextField select size="small" label="التقدير الذاتي" value={i.selfRating ?? ''} onChange={(e) => set(i.id, { selfRating: e.target.value || null })}><MenuItem value="">اختر</MenuItem>{RATINGS.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
                    <TextField size="small" multiline minRows={2} label="ما أُنجز وكيف" value={i.text ?? ''} onChange={(e) => set(i.id, { text: e.target.value })} />
                  </Box>
                ) : <Box><Bar><Note>تقدير الوحدة:</Note>{i.selfRating ? <Tag of={i.selfRating} map={RATING} /> : <Note>لم يُحدَّد</Note>}</Bar>{i.text && <Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', mt: 0.5, overflowWrap: 'anywhere' }}>{i.text}</Typography>}</Box>}
                {(i.docs.length > 0 || d.can.edit) && <Bar><DocChips docs={i.docs} onOpen={setDoc} />{d.can.edit && <UploadButton label="إرفاق دليل" onFile={upload(raw)} />}</Bar>}
                {d.can.edit && raw.missing && !edits[i.id] && <Typography sx={{ fontSize: 12.5, color: 'warning.dark', fontWeight: 600 }}>{raw.missing}</Typography>}
                {d.can.rate ? (
                  <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '200px minmax(0, 1fr)' }, p: 1.25, borderRadius: 2, bgcolor: '#F6F8FB' }}>
                    <TextField select size="small" label="تقدير المكتب" value={i.rating ?? ''} onChange={(e) => set(i.id, { rating: e.target.value || null })}><MenuItem value="">اختر</MenuItem>{RATINGS.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
                    <TextField size="small" multiline label="ملاحظة للوحدة" value={i.reviewNote ?? ''} onChange={(e) => set(i.id, { reviewNote: e.target.value })} />
                  </Box>
                ) : review && (i.rating || i.reviewNote) && <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: '#F6F8FB' }}><Bar><Note>تقدير المكتب:</Note>{i.rating ? <Tag of={i.rating} map={RATING} /> : <Note>لم يُحدَّد</Note>}</Bar>{i.reviewNote && <Typography sx={{ fontSize: 13.5, mt: 0.5, whiteSpace: 'pre-wrap' }}>{i.reviewNote}</Typography>}</Box>}
              </Card>
            ); })}
          </Box>
        ))}
        {(d.can.edit || d.can.rate) && shown.length > 1 && <Box><Button variant="contained" disabled={!dirty || busy} onClick={() => void act(async () => undefined, 'حُفظ.')}>حفظ</Button></Box>}
      </Block>
      {ask && <FormDialog title={ask.title} note={ask.note} fields={ask.fields} initial={{}} saveLabel={ask.label} onClose={() => setAsk(null)} onSave={async (v) => { if (dirty) { await save(); setEdits({}); } await call('post', `/quality/assessments/${id}/${ask.path}`, { ...v, ...ask.body }); fb.setOk(ask.ok); reload(); }} />}
      {doc && <DocDialog id={doc} onClose={() => setDoc(null)} onChanged={reload} />}
    </Box>
  );
}
