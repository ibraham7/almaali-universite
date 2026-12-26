import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { showDay } from '../central/centralPeriod';
import { Bar, Block, Busy, FormDialog, Grid, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import AssessmentView from './AssessmentView';
import { FindingList } from './ImproveTab';
import { Due } from './QualityParts';
import { COMPLAINT_CATEGORY, COMPLAINT_KIND, pct, STATE, type Mine } from './qualityApi';

interface Referred { id: string; number: string; unit: string; kind: string; category: string; subject: string; body: string; from: string | null; on: string; steps: Array<{ id: string; kind: string; body: string; by: string | null; on: string }> }
// جودة وحدتي: لمسؤول الجودة ومدير الوحدة، ولمن أُسند إليه إجراء تحسين.
export default function MyQualityPage() {
  const [params, setParams] = useSearchParams(); const a = params.get('a'); const { data: d, err, reload } = useApi<Mine>(a ? null : '/quality/mine'); const { data: ref, reload: again } = useApi<Referred[]>(a ? null : '/quality/complaints/referred');
  const head = <PageHead icon={<FactCheckRoundedIcon />} title="جودة وحدتي" note="تقييمات الوحدة وخطط تحسينها" />;
  if (a) return <Box>{head}<AssessmentView key={a} id={a} backLabel="تقييمات وحدتي" onBack={() => setParams({})} /></Box>; if (err && !d) return <Box>{head}<Alert inline severity="error">{err}</Alert></Box>; if (!d) return <Box>{head}<Busy /></Box>;
  const manager = d.units.some((u) => u.side === 'MANAGER'); const tab = params.get('tab') ?? (d.units.length ? 'assess' : 'improve'); const mineNow = (s: string, side: string) => (side === 'OFFICER' ? ['OPEN', 'RETURNED'].includes(s) : s === 'UNIT_REVIEW'); const open = d.findings.filter((f) => f.status === 'OPEN').length;
  if (!d.units.length && !d.findings.length) return <Box>{head}<Alert inline severity="info">لم تُعيَّن مسؤول جودة أو مديراً لأي وحدة. يعيّنك مكتب ضمان الجودة.</Alert></Box>;
  return (
    <Box sx={{ '& td:first-of-type': { minWidth: 140 } }}>
      {head}
      <Tabs value={tab} onChange={(_, t: string) => setParams({ tab: t })} variant="scrollable" sx={{ mb: 2 }}>{d.units.length > 0 && <Tab value="assess" label="التقييمات" />}<Tab value="improve" label={`التحسين المستمر${open ? ` (${open})` : ''}`} />{manager && <Tab value="complaints" label={`شكاوى محالة${ref?.length ? ` (${ref.length})` : ''}`} />}</Tabs>
      {tab === 'assess' && <Block title={d.units.map((u) => u.name).join('، ')}><Note>{d.units.map((u) => `${u.name}: أنت ${u.side === 'OFFICER' ? 'مسؤول الجودة' : 'مدير الوحدة'}`).join('. ')}.</Note>
        <Grid heads={['التقييم', 'الحالة', 'الموعد', 'النتيجة', '']} count={d.assessments.length} empty="لا توجد تقييمات بعد. يصلك تنبيه عند إطلاق أول دورة.">{d.assessments.map((x) => <tr key={x.id}><td><b>{x.title}</b><Note>{x.number}{d.units.length > 1 ? ` — ${x.unit}` : ''}</Note></td><td><Tag of={x.status} map={STATE} />{!x.live && x.status !== 'APPROVED' && <Note>أُغلقت الدورة</Note>}</td><td><Due day={x.dueOn} late={x.late} /></td><td>{pct(x.score)}</td><td><Button size="small" variant={x.live && mineNow(x.status, x.side) ? 'contained' : 'text'} onClick={() => setParams({ a: x.id })}>{x.live && mineNow(x.status, x.side) ? (x.side === 'OFFICER' ? 'استكمال' : 'مراجعة') : 'عرض'}</Button></td></tr>)}</Grid></Block>}
      {tab === 'improve' && <Block title="الملاحظات وخطط التحسين"><FindingList rows={d.findings} reload={reload} empty="لا ملاحظات على وحدتك." /></Block>}
      {tab === 'complaints' && manager && <ReferredList rows={ref ?? []} reload={again} />}
    </Box>
  );
}

function ReferredList({ rows, reload }: { rows: Referred[]; reload: () => void }) {
  const fb = useFeedback(); const [open, setOpen] = useState<Referred | null>(null);
  return (
    <Block title="شكاوى أحالها إليك مكتب الجودة">{fb.node}<Note>سرية. ردّك يصل إلى المكتب، وهو من يرد على صاحبها.</Note>{!rows.length && <Note>لا توجد شكاوى بانتظار ردّك.</Note>}
      {rows.map((c) => <Box key={c.id} sx={{ p: 1.5, border: `1px solid ${C.border}`, borderRadius: 2, display: 'grid', gap: 0.75 }}><Bar><Typography sx={{ fontWeight: 800, fontSize: 14.5, flex: 1 }}>{c.subject}</Typography><Button size="small" variant="contained" onClick={() => setOpen(c)}>رد الوحدة</Button></Bar><Note>{c.number} — {COMPLAINT_KIND[c.kind]} — {COMPLAINT_CATEGORY[c.category]} — {c.unit} — {showDay(c.on)}{c.from ? ` — ${c.from}` : ''}</Note><Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</Typography>{c.steps.map((s) => <Note key={s.id}>{s.kind === 'REFERRED' ? 'المطلوب' : 'ردك السابق'}: {s.body}</Note>)}</Box>)}
      {open && <FormDialog title="رد الوحدة" note={open.subject} fields={[{ key: 'body', label: 'الرد', type: 'area' }]} initial={{}} saveLabel="إرسال إلى المكتب" onClose={() => setOpen(null)} onSave={async (v) => { await call('post', `/quality/complaints/${open.id}/unit-reply`, v); fb.setOk('أُرسل ردّك إلى المكتب.'); reload(); }} />}
    </Block>
  );
}
