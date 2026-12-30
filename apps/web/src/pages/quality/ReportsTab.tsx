import { tTerm } from '../../i18n';
import { tr } from './i18n';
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
  if (err || bad) return <Alert inline severity="error">{err || bad}</Alert>; if (!cycles) return <Busy />; if (!list.length) return <Block title={tr('assessmentReports')}><Note>{tr('reportsAppearAfterTheFirstAssessment')}</Note></Block>;
  const cmp = Boolean(r?.against); const n = (v: number | null) => v ?? '';
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Block title={tr('assessmentCycleReport')} action={r && <Export title={tr('report', { title: r.cycle.title })} heads={[tr('unit'), tr('status'), tr('result3'), ...(cmp ? [`${r.against} %`] : []), tr('onTime2'), tr('extensions'), tr('gaps'), tr('openGaps'), ...r.standards.map((s) => s.title)]} rows={() => r.units.map((u) => [u.unit, STATE[u.status][0], n(u.score), ...(cmp ? [n(u.before)] : []), u.onTime === null ? '—' : u.onTime ? tr('yes') : tr('no'), u.extensions, u.gaps, u.openGaps, ...u.byStandard.map(n)])} />}>
        <Bar><Pick label={tr('cycle')} value={pick} onChange={setId} options={names} all={null} width={240} /><Pick label={tr('compareItWith')} value={vs === pick ? '' : vs} onChange={setVs} options={names.filter(([k]) => k !== pick)} all={tr('noComparison')} width={240} /></Bar>
        {!r ? <Busy /> : <><Note>{tr('assessedPeriodResultsAreFromApproved', { v0: span({ from: r.cycle.periodFrom, to: r.cycle.periodTo }), v1: r.cycle.closeNote ? ` ${tr('closingNote2', { closeNote: r.cycle.closeNote })}` : '' })}</Note>
          <Tiles wide={4}><Tile label={tr('averageResults')} value={pct(r.score)} color={PALETTE.blue} sub={cmp ? <Note>{tr('was2', { before: pct(r.before) })}</Note> : undefined} /><Tile label={tr('meetingDeadlines')} value={pct(r.commitment)} color={PALETTE.green} /><Tile label={tr('approvedAssessments')} value={tr('of2', { approved: r.approved, units: r.units.length })} color={PALETTE.violet} /><Tile label={tr('gaps2')} value={r.units.reduce((a, u) => a + u.gaps, 0)} color={PALETTE.gold} sub={<Note>{tr('open3', { v0: r.units.reduce((a, u) => a + u.openGaps, 0) })}</Note>} /></Tiles></>}
      </Block>
      {r && <Block title={tr('resultsByStandard')}>{r.standards.map((s) => <Meter key={s.title} label={s.title} value={s.score} before={cmp ? s.before : undefined} />)}</Block>}
      {r && <Block title={tr('resultsByUnit')}><Grid heads={[tr('unit'), tr('status'), tr('result'), tr('onTime2'), tr('extensions'), tr('gaps'), tr('openGaps')]} count={r.units.length}>{r.units.map((u) => <tr key={u.id}><td><b>{tTerm(u.unit)}</b></td><td><Tag of={u.status} map={STATE} /></td><td>{pct(u.score)}{cmp && <Note>{tr('was2', { before: pct(u.before) })}</Note>}</td><td>{u.onTime === null ? '—' : u.onTime ? tr('yes') : tr('no')}</td><td>{u.extensions}</td><td>{u.gaps}</td><td>{u.openGaps}</td></tr>)}</Grid></Block>}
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
    <Block title={tr('qualityLog')} action={<Button size="small" disabled={page === 1} onClick={() => setPage(1)}>{tr('newest')}</Button>}>
      <Bar><Pick label={tr('relatedTo')} value={entity} onChange={(e) => { setEntity(e); setPage(1); }} options={types.map((t) => [t, entityLabel(t)])} width={220} /></Bar>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <><Grid heads={[tr('operation'), tr('carriedOutBy'), tr('time')]} count={data.rows.length} empty={tr('thereAreNoOperationsYet')}>{data.rows.map((r) => <tr key={r.id}><td><b>{actionLabel(r.action)}</b>{subjectOf(r.details) && <>: {subjectOf(r.details)}</>}{extra(r.details) && <Note>{extra(r.details)}</Note>}</td><td>{r.by ?? tr('system')}</td><td style={{ whiteSpace: 'nowrap' }}><span dir="ltr">{time.format(new Date(r.at))}</span></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={setPage} /></>}
    </Block>
  );
}
