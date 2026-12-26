import { useState } from 'react';
import { Box, Button } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { PALETTE } from '../central/centralLabels';
import { Tile, Tiles } from '../central/CentralParts';
import { span } from '../central/centralPeriod';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, Grid, Note, Pager, Pick, Tag } from '../hr-admin/HrKit';
import { actionLabel, detailKey, detailValue, entityLabel, parseDetails, subjectOf } from '../supervisor/auditLabels';
import { Meter } from './QualityParts';
import { pct, STATE, type CycleRow, type Options, type PagedRows } from './qualityApi';

interface Report { cycle: { number: string; title: string; periodFrom: string; periodTo: string; closeNote: string | null }; against: string | null; score: number | null; before: number | null; commitment: number | null; approved: number; standards: Array<{ title: string; score: number | null; before: number | null }>; units: Array<{ id: string; unit: string; status: string; score: number | null; before: number | null; onTime: boolean | null; extensions: number; gaps: number; openGaps: number; byStandard: Array<number | null> }> }
export default function ReportsTab() {
  const { data: cycles, err } = useApi<CycleRow[]>('/quality/cycles'); const [id, setId] = useState(''); const [vs, setVs] = useState(''); const list = (cycles ?? []).filter((c) => c.status !== 'DRAFT'); const pick = id || list[0]?.id || '';
  const { data: r, err: bad } = useApi<Report>(pick ? `/quality/reports/${pick}${vs && vs !== pick ? `?vs=${vs}` : ''}` : null); const names = list.map((c) => [c.id, `${c.title} (${c.number})`] as [string, string]);
  if (err || bad) return <Alert inline severity="error">{err || bad}</Alert>; if (!cycles) return <Busy />; if (!list.length) return <Block title="تقارير التقييم"><Note>تظهر التقارير بعد إطلاق أول دورة تقييم.</Note></Block>;
  const cmp = Boolean(r?.against); const n = (v: number | null) => v ?? '';
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Block title="تقرير دورة التقييم" action={r && <Export title={`تقرير ${r.cycle.title}`} heads={['الوحدة', 'الحالة', 'النتيجة %', ...(cmp ? [`${r.against} %`] : []), 'ضمن الموعد', 'التمديدات', 'الفجوات', 'المفتوح منها', ...r.standards.map((s) => s.title)]} rows={() => r.units.map((u) => [u.unit, STATE[u.status][0], n(u.score), ...(cmp ? [n(u.before)] : []), u.onTime === null ? '—' : u.onTime ? 'نعم' : 'لا', u.extensions, u.gaps, u.openGaps, ...u.byStandard.map(n)])} />}>
        <Bar><Pick label="الدورة" value={pick} onChange={setId} options={names} all={null} width={240} /><Pick label="قارنها مع" value={vs === pick ? '' : vs} onChange={setVs} options={names.filter(([k]) => k !== pick)} all="بلا مقارنة" width={240} /></Bar>
        {!r ? <Busy /> : <><Note>الفترة المقيَّمة {span({ from: r.cycle.periodFrom, to: r.cycle.periodTo })}. النتائج من التقييمات المعتمدة فقط.{r.cycle.closeNote ? ` ملاحظة الإغلاق: ${r.cycle.closeNote}` : ''}</Note>
          <Tiles wide={4}><Tile label="متوسط النتائج" value={pct(r.score)} color={PALETTE.blue} sub={cmp ? <Note>كان {pct(r.before)}</Note> : undefined} /><Tile label="الالتزام بالمواعيد" value={pct(r.commitment)} color={PALETTE.green} /><Tile label="تقييمات معتمدة" value={`${r.approved} من ${r.units.length}`} color={PALETTE.violet} /><Tile label="فجوات" value={r.units.reduce((a, u) => a + u.gaps, 0)} color={PALETTE.gold} sub={<Note>مفتوحة: {r.units.reduce((a, u) => a + u.openGaps, 0)}</Note>} /></Tiles></>}
      </Block>
      {r && <Block title="النتائج حسب المعيار">{r.standards.map((s) => <Meter key={s.title} label={s.title} value={s.score} before={cmp ? s.before : undefined} />)}</Block>}
      {r && <Block title="النتائج حسب الوحدة"><Grid heads={['الوحدة', 'الحالة', 'النتيجة', 'ضمن الموعد', 'التمديدات', 'الفجوات', 'المفتوح منها']} count={r.units.length}>{r.units.map((u) => <tr key={u.id}><td><b>{u.unit}</b></td><td><Tag of={u.status} map={STATE} /></td><td>{pct(u.score)}{cmp && <Note>كان {pct(u.before)}</Note>}</td><td>{u.onTime === null ? '—' : u.onTime ? 'نعم' : 'لا'}</td><td>{u.extensions}</td><td>{u.gaps}</td><td>{u.openGaps}</td></tr>)}</Grid></Block>}
    </Box>
  );
}

interface LogRow { id: string; action: string; entity: string; details: string | null; by: string | null; at: string }
const ENTITIES = ['QaCycle', 'QaAssessment', 'QaDocument', 'QaFinding', 'QaAction', 'QaStandard', 'QaGoal', 'QaKpi', 'QaUnit'];
const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
// سجل كل عمليات الجودة: من، ومتى، وماذا.
export function RegisterTab({ o }: { o: Options }) {
  const [entity, setEntity] = useState(''); const [page, setPage] = useState(1); const { data, err } = useApi<PagedRows<LogRow>>(`/quality/register${query({ entity, page })}`); const types = [...ENTITIES, ...(o.keys.includes('quality.complaints.manage') ? ['QaComplaint'] : [])];
  const extra = (d: string | null) => { const p = parseDetails(d); return p && typeof p === 'object' ? Object.entries(p).filter(([k, v]) => k !== 'title' && k !== 'name' && detailKey(k) && detailValue(v) && detailValue(v) !== subjectOf(d)).map(([k, v]) => `${detailKey(k)}: ${detailValue(v)}`).join(' — ') : ''; };
  return (
    <Block title="سجل الجودة" action={<Button size="small" disabled={page === 1} onClick={() => setPage(1)}>الأحدث</Button>}>
      <Bar><Pick label="ما يخص" value={entity} onChange={(e) => { setEntity(e); setPage(1); }} options={types.map((t) => [t, entityLabel(t)])} width={220} /></Bar>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <><Grid heads={['العملية', 'المنفّذ', 'الوقت']} count={data.rows.length} empty="لا عمليات بعد.">{data.rows.map((r) => <tr key={r.id}><td><b>{actionLabel(r.action)}</b>{subjectOf(r.details) && <>: {subjectOf(r.details)}</>}{extra(r.details) && <Note>{extra(r.details)}</Note>}</td><td>{r.by ?? 'النظام'}</td><td style={{ whiteSpace: 'nowrap' }}><span dir="ltr">{time.format(new Date(r.at))}</span></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={setPage} /></>}
    </Block>
  );
}
