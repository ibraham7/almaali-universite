import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { showDay } from '../central/centralPeriod';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, FormDialog, Grid, Info, Note, Pager, Pick, Search, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { COMPLAINT_CATEGORY, COMPLAINT_KIND, COMPLAINT_STATE, pairs, PRIORITY, unitPairs, type Options, type PagedRows } from './qualityApi';

interface Row { id: string; number: string; kind: string; category: string; subject: string; status: string; priority: string; anonymous: boolean; from: string | null; unit: string | null; on: string }
interface Step { id: string; kind: string; body: string; by: string | null; visible: boolean; on: string }
interface One extends Row { body: string; confidential: boolean; reply: string | null; closedOn: string | null; open: boolean; steps: Step[] }
const STEP: Record<string, string> = { NOTE: 'ملاحظة داخلية', REFERRED: 'إحالة', UNIT_REPLY: 'رد الوحدة', MESSAGE: 'رسالة لصاحبها', INFO: 'إضافة من صاحبها' };

export default function ComplaintsTab({ o, id, onOpen }: { o: Options; id: string | null; onOpen: (id: string | null) => void }) {
  const [f, setF] = useState({ q: '', status: 'OPEN', kind: '', category: '', page: 1 }); const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, page: 1, ...p })); const { data, err } = useApi<PagedRows<Row>>(id ? null : `/quality/complaints${query(f)}`);
  if (id) return <ComplaintView key={id} o={o} id={id} onBack={() => onOpen(null)} />;
  return (
    <Block title="الشكاوى والمقترحات">
      <Bar><Search label="بحث بالموضوع أو الرقم" onChange={(q) => { if (q !== f.q) set({ q }); }} /><Pick label="الحالة" value={f.status} onChange={(status) => set({ status })} options={[['OPEN', 'كل المفتوحة'], ...pairs(COMPLAINT_STATE)]} /><Pick label="النوع" value={f.kind} onChange={(kind) => set({ kind })} options={pairs(COMPLAINT_KIND)} /><Pick label="التصنيف" value={f.category} onChange={(category) => set({ category })} options={pairs(COMPLAINT_CATEGORY)} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <><Grid heads={['الموضوع', 'التصنيف', 'صاحبها', 'التاريخ', 'الأولوية', 'الحالة', '']} count={data.rows.length} empty="لا شيء بهذا التصنيف.">{data.rows.map((c) => <tr key={c.id}><td><b>{c.subject}</b><Note>{c.number} — {COMPLAINT_KIND[c.kind]}</Note></td><td>{COMPLAINT_CATEGORY[c.category]}</td><td>{c.anonymous ? 'مجهول' : c.from}</td><td>{showDay(c.on)}</td><td><Tag of={c.priority} map={PRIORITY} /></td><td><Tag of={c.status} map={COMPLAINT_STATE} />{c.unit && <Note>{c.unit}</Note>}</td><td><Button size="small" onClick={() => onOpen(c.id)}>فتح</Button></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF((x) => ({ ...x, page }))} /></>}
    </Block>
  );
}

function ComplaintView({ o, id, onBack }: { o: Options; id: string; onBack: () => void }) {
  const { data: c, err, reload } = useApi<One>(`/quality/complaints/${id}`); const fb = useFeedback(); const [ask, setAsk] = useState<{ do: string; title: string; note?: string; fields: Field[]; ok: string; label: string } | null>(null);
  if (err && !c) return <Block><Alert inline severity="error">{err}</Alert><Box><Button onClick={onBack}>رجوع</Button></Box></Block>; if (!c) return <Busy />;
  const body = (label: string): Field[] => [{ key: 'body', label, type: 'area' }];
  return (
    <Block title={c.subject} action={<Button size="small" onClick={onBack}>رجوع</Button>}>
      {fb.node}<Bar><Tag of={c.status} map={COMPLAINT_STATE} /><Tag of={c.priority} map={PRIORITY} /><Note>{c.number}</Note>{c.confidential && <Chip size="small" label="سرية" />}</Bar>
      <Info items={[['النوع', COMPLAINT_KIND[c.kind]], ['التصنيف', COMPLAINT_CATEGORY[c.category]], ['صاحبها', c.anonymous ? 'مجهول' : c.from], ['التاريخ', showDay(c.on)], ...(c.unit ? [['أُحيلت إلى', c.unit] as [string, string]] : [])]} />
      <Typography sx={{ whiteSpace: 'pre-wrap', fontSize: 14.5, p: 1.5, borderRadius: 2, bgcolor: '#F6F8FB', overflowWrap: 'anywhere' }}>{c.body}</Typography>
      {c.open && <Bar>
        <Button variant="contained" onClick={() => setAsk({ do: 'ANSWER', title: 'الرد النهائي', note: 'يصل الرد إلى صاحبها وتُغلق.', fields: body('الرد'), ok: 'أُرسل الرد.', label: 'إرسال الرد' })}>رد نهائي</Button>
        <Button variant="outlined" onClick={() => setAsk({ do: 'REFER', title: 'إحالة إلى وحدة', note: 'تصل إلى مدير الوحدة وحده، ولا يظهر له اسم صاحبها ما دامت سرية. تأكد أن النص نفسه لا يكشفه.', fields: [{ key: 'unitId', label: 'الوحدة', type: 'select', options: unitPairs(o), none: null, full: true }, ...body('المطلوب من الوحدة')], ok: 'أُحيلت.', label: 'إحالة' })}>إحالة</Button>
        <Button variant="outlined" onClick={() => setAsk({ do: 'MESSAGE', title: 'رسالة لصاحبها', note: 'تظهر له عند المتابعة، ويمكنه الإضافة.', fields: body('الرسالة'), ok: 'أُرسلت الرسالة.', label: 'إرسال' })}>طلب توضيح</Button>
        <Button onClick={() => setAsk({ do: 'NOTE', title: 'ملاحظة داخلية', note: 'لا تظهر لصاحبها.', fields: body('الملاحظة'), ok: 'أُضيفت.', label: 'إضافة' })}>ملاحظة داخلية</Button>
        <Button onClick={() => setAsk({ do: 'CLASSIFY', title: 'التصنيف والأولوية', fields: [{ key: 'category', label: 'التصنيف', type: 'select', options: pairs(COMPLAINT_CATEGORY), none: null }, { key: 'priority', label: 'الأولوية', type: 'select', options: pairs(PRIORITY), none: null }], ok: 'حُفظ التصنيف.', label: 'حفظ' })}>تصنيف</Button>
        <Button color="error" onClick={() => setAsk({ do: 'CLOSE', title: 'إغلاق دون معالجة', note: 'يظهر السبب لصاحبها.', fields: body('السبب'), ok: 'أُغلقت.', label: 'إغلاق' })}>إغلاق</Button>
      </Bar>}
      {c.reply && <Alert inline severity="success">الرد: {c.reply}</Alert>}
      {c.steps.length > 0 && <Box sx={{ display: 'grid', gap: 1 }}>{c.steps.map((s) => <Box key={s.id} sx={{ p: 1.25, border: `1px solid ${C.border}`, borderRadius: 2 }}><Note>{STEP[s.kind]}{s.by ? ` — ${s.by}` : ''} — {showDay(s.on)}{s.visible ? '' : ' — داخلي'}</Note><Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s.body}</Typography></Box>)}</Box>}
      {ask && <FormDialog title={ask.title} note={ask.note} fields={ask.fields} initial={{ category: c.category, priority: c.priority }} saveLabel={ask.label} onClose={() => setAsk(null)} onSave={async (v) => { await call('post', `/quality/complaints/${id}/act`, { ...v, do: ask.do }); fb.setOk(ask.ok); reload(); }} />}
    </Block>
  );
}
