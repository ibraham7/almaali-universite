import { Box, Button } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { PALETTE } from '../central/centralLabels';
import { Tile, Tiles } from '../central/CentralParts';
import { Block, Busy, Grid, Note, Tag } from '../hr-admin/HrKit';
import { Due, Meter } from './QualityParts';
import { KPI_STATE, pct, STATE } from './qualityApi';

interface Row { id: string; unit: string; cycle: string; status: string; dueOn: string }
interface Dash {
  score: number | null; commitment: number | null; cycles: { running: number; draft: number; closed: number }; states: Array<{ status: string; count: number }>; late: Row[]; soon: Row[]; units: Array<{ unit: string; score: number; cycle: string }>; trend: Array<{ title: string; score: number | null; units: number }>;
  kpis: Record<'total' | 'achieved' | 'near' | 'behind' | 'none', number>; findings: { high: number; medium: number; low: number }; actions: { open: number; waiting: number; late: Array<{ id: string; title: string; owner: string | null; unit: string; dueOn: string }> }; documents: { pending: number; reviewed: number; approved: number }; complaints: { open: number; fresh: number; closed: number; canOpen: boolean }; unassigned: string[];
}

export default function DashboardTab({ go }: { go: (p: Record<string, string>) => void }) {
  const { data: d, err } = useApi<Dash>('/quality/dashboard'); if (err && !d) return <Alert inline severity="error">{err}</Alert>; if (!d) return <Busy />;
  const at = (s: string) => d.states.find((x) => x.status === s)?.count ?? 0; const gaps = d.findings.high + d.findings.medium + d.findings.low; const total = d.states.reduce((a, x) => a + x.count, 0);
  const todo: Array<[string, number, Record<string, string>]> = [['تقييمات وصلت وتنتظر المراجعة', at('SUBMITTED'), { tab: 'cycles' }], ['تقييمات تنتظر الاعتماد', at('REVIEWED'), { tab: 'cycles' }], ['وثائق تنتظر المراجعة', d.documents.pending, { tab: 'documents', status: 'PENDING' }], ['وثائق تنتظر الاعتماد', d.documents.reviewed, { tab: 'documents', status: 'REVIEWED' }], ['إجراءات تحسين تنتظر التحقق', d.actions.waiting, { tab: 'improve' }], ...(d.complaints.canOpen ? [['شكاوى ومقترحات جديدة', d.complaints.fresh, { tab: 'complaints' }] as [string, number, Record<string, string>]] : [])];
  const waiting = todo.filter(([, n]) => n);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Box sx={{ mb: -2 }}><Tiles>
        <Tile label="متوسط نتائج الوحدات" value={pct(d.score)} color={PALETTE.blue} sub={<Note>من آخر تقييم معتمد لكل وحدة</Note>} /><Tile label="الالتزام بالمواعيد" value={pct(d.commitment)} color={PALETTE.green} sub={<Note>بالدورات الجارية</Note>} /><Tile label="دورات جارية" value={d.cycles.running} color={PALETTE.violet} sub={<Note>مغلقة: {d.cycles.closed}</Note>} onClick={() => go({ tab: 'cycles' })} />
        <Tile label="وحدات متأخرة" value={d.late.length} color={d.late.length ? PALETTE.red : PALETTE.gray} /><Tile label="فجوات وملاحظات مفتوحة" value={gaps} color={PALETTE.gold} sub={<Note>عالية: {d.findings.high}</Note>} onClick={() => go({ tab: 'improve' })} /><Tile label="شكاوى ومقترحات مفتوحة" value={d.complaints.open} color={PALETTE.teal} sub={<Note>أُغلقت: {d.complaints.closed}</Note>} onClick={d.complaints.canOpen ? () => go({ tab: 'complaints' }) : undefined} />
      </Tiles></Box>
      {d.unassigned.length > 0 && <Alert inline severity="info" action={<Button size="small" onClick={() => go({ tab: 'units' })}>الوحدات</Button>}>وحدات بلا مسؤول جودة أو مدير: {d.unassigned.join('، ')}.</Alert>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Block title="بانتظار المكتب">{!waiting.length && <Note>لا شيء ينتظر المكتب الآن.</Note>}{waiting.map(([l, n, p]) => <Box key={l} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Box sx={{ flex: 1, fontSize: 14 }}>{l}</Box><b>{n}</b><Button size="small" onClick={() => go(p)}>فتح</Button></Box>)}</Block>
        <Block title="حالة التقييمات الجارية">{!total ? <Note>لا توجد دورة جارية.</Note> : d.states.map((s) => <Box key={s.status} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Tag of={s.status} map={STATE} /><Box sx={{ flex: 1 }} /><b>{s.count}</b></Box>)}</Block>
        <Block title="متأخر عن موعده"><Grid heads={['ما تأخر', 'الموعد']} count={d.late.length + d.actions.late.length} empty="لا تأخير.">{d.late.map((r) => <tr key={r.id}><td><Button size="small" onClick={() => go({ tab: 'cycles', a: r.id })} sx={{ textAlign: 'right' }}>تقييم {r.unit}</Button><Note>{r.cycle}</Note></td><td><Due day={r.dueOn} late /></td></tr>)}{d.actions.late.map((r) => <tr key={r.id}><td><Button size="small" onClick={() => go({ tab: 'improve' })} sx={{ textAlign: 'right' }}>{r.title}</Button><Note>إجراء تحسين — {r.unit}{r.owner ? ` — ${r.owner}` : ''}</Note></td><td><Due day={r.dueOn} late /></td></tr>)}</Grid></Block>
        <Block title="يستحق خلال 7 أيام"><Grid heads={['الوحدة', 'الحالة', 'الموعد']} count={d.soon.length} empty="لا مواعيد قريبة.">{d.soon.map((r) => <tr key={r.id}><td><Button size="small" onClick={() => go({ tab: 'cycles', a: r.id })}>{r.unit}</Button></td><td><Tag of={r.status} map={STATE} /></td><td><Due day={r.dueOn} late={false} /></td></tr>)}</Grid></Block>
        <Block title="آخر نتيجة معتمدة لكل وحدة">{!d.units.length && <Note>تظهر بعد اعتماد أول تقييم.</Note>}{d.units.map((u) => <Meter key={u.unit} label={u.unit} value={u.score} />)}</Block>
        <Block title="متوسط النتائج دورةً بعد دورة">{!d.trend.length && <Note>تظهر بعد اعتماد أول تقييم.</Note>}{d.trend.map((c, i) => <Meter key={`${c.title}${i}`} label={c.title} note={`وحدات معتمدة: ${c.units}`} value={c.score} />)}</Block>
        <Block title="مؤشرات الأداء" action={<Button size="small" onClick={() => go({ tab: 'plan' })}>فتح</Button>}>{!d.kpis.total ? <Note>لا توجد مؤشرات بعد.</Note> : ([['ACHIEVED', d.kpis.achieved], ['NEAR', d.kpis.near], ['BEHIND', d.kpis.behind], ['NONE', d.kpis.none]] as const).map(([k, n]) => <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Tag of={k} map={KPI_STATE} /><Box sx={{ flex: 1 }} /><b>{n}</b></Box>)}</Block>
      </Box>
    </Box>
  );
}
