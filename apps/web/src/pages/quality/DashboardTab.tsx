import { tr } from './i18n';
import { joinList, start, tTerm } from '../../i18n';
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
  const todo: Array<[string, number, Record<string, string>]> = [[tr('assessmentsReceivedAndWaitingForReview'), at('SUBMITTED'), { tab: 'cycles' }], [tr('assessmentsWaitingForApproval'), at('REVIEWED'), { tab: 'cycles' }], [tr('documentsWaitingForReview'), d.documents.pending, { tab: 'documents', status: 'PENDING' }], [tr('documentsWaitingForApproval'), d.documents.reviewed, { tab: 'documents', status: 'REVIEWED' }], [tr('improvementActionsWaitingForVerification'), d.actions.waiting, { tab: 'improve' }], ...(d.complaints.canOpen ? [[tr('newComplaintsAndSuggestions'), d.complaints.fresh, { tab: 'complaints' }] as [string, number, Record<string, string>]] : [])];
  const waiting = todo.filter(([, n]) => n);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Box sx={{ mb: -2 }}><Tiles>
        <Tile label={tr('averageUnitResults')} value={pct(d.score)} color={PALETTE.blue} sub={<Note>{tr('fromEachUnitsLatestApprovedAssessment')}</Note>} /><Tile label={tr('meetingDeadlines')} value={pct(d.commitment)} color={PALETTE.green} sub={<Note>{tr('inTheCurrentCycles')}</Note>} /><Tile label={tr('currentCycles')} value={d.cycles.running} color={PALETTE.violet} sub={<Note>{tr('closed2', { closed: d.cycles.closed })}</Note>} onClick={() => go({ tab: 'cycles' })} />
        <Tile label={tr('overdueUnits')} value={d.late.length} color={d.late.length ? PALETTE.red : PALETTE.gray} /><Tile label={tr('openGapsAndNotes')} value={gaps} color={PALETTE.gold} sub={<Note>{tr('high', { high: d.findings.high })}</Note>} onClick={() => go({ tab: 'improve' })} /><Tile label={tr('openComplaintsAndSuggestions')} value={d.complaints.open} color={PALETTE.teal} sub={<Note>{tr('closed3', { closed: d.complaints.closed })}</Note>} onClick={d.complaints.canOpen ? () => go({ tab: 'complaints' }) : undefined} />
      </Tiles></Box>
      {d.unassigned.length > 0 && <Alert inline severity="info" action={<Button size="small" onClick={() => go({ tab: 'units' })}>{tr('units')}</Button>}>{tr('unitsWithNoQualityOfficerOr', { unassigned: joinList(d.unassigned) })}</Alert>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Block title={tr('waitingForTheOffice')}>{!waiting.length && <Note>{tr('nothingIsWaitingForTheOffice')}</Note>}{waiting.map(([l, n, p]) => <Box key={l} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Box sx={{ flex: 1, fontSize: 14 }}>{l}</Box><b>{n}</b><Button size="small" onClick={() => go(p)}>{tr('open')}</Button></Box>)}</Block>
        <Block title={tr('statusOfCurrentAssessments')}>{!total ? <Note>{tr('thereIsNoCurrentCycle')}</Note> : d.states.map((s) => <Box key={s.status} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Tag of={s.status} map={STATE} /><Box sx={{ flex: 1 }} /><b>{s.count}</b></Box>)}</Block>
        <Block title={tr('pastItsDate')}><Grid heads={[tr('whatIsOverdue'), tr('date2')]} count={d.late.length + d.actions.late.length} empty={tr('nothingIsOverdue')}>{d.late.map((r) => <tr key={r.id}><td><Button size="small" onClick={() => go({ tab: 'cycles', a: r.id })} sx={{ textAlign: start }}>{tr('assessmentOf', { unit: tTerm(r.unit) })}</Button><Note>{r.cycle}</Note></td><td><Due day={r.dueOn} late /></td></tr>)}{d.actions.late.map((r) => <tr key={r.id}><td><Button size="small" onClick={() => go({ tab: 'improve' })} sx={{ textAlign: start }}>{r.title}</Button><Note>{tr('improvementAction', { unit: tTerm(r.unit), v1: r.owner ? ` — ${r.owner}` : '' })}</Note></td><td><Due day={r.dueOn} late /></td></tr>)}</Grid></Block>
        <Block title={tr('dueWithin7Days')}><Grid heads={[tr('unit'), tr('status'), tr('date2')]} count={d.soon.length} empty={tr('thereAreNoDatesComingUp')}>{d.soon.map((r) => <tr key={r.id}><td><Button size="small" onClick={() => go({ tab: 'cycles', a: r.id })}>{tTerm(r.unit)}</Button></td><td><Tag of={r.status} map={STATE} /></td><td><Due day={r.dueOn} late={false} /></td></tr>)}</Grid></Block>
        <Block title={tr('latestApprovedResultOfEachUnit')}>{!d.units.length && <Note>{tr('appearsAfterTheFirstAssessmentIs')}</Note>}{d.units.map((u) => <Meter key={u.unit} label={tTerm(u.unit)} value={u.score} />)}</Block>
        <Block title={tr('averageResultsCycleByCycle')}>{!d.trend.length && <Note>{tr('appearsAfterTheFirstAssessmentIs')}</Note>}{d.trend.map((c, i) => <Meter key={`${c.title}${i}`} label={c.title} note={tr('approvedUnits', { units: c.units })} value={c.score} />)}</Block>
        <Block title={tr('performanceIndicators')} action={<Button size="small" onClick={() => go({ tab: 'plan' })}>{tr('open')}</Button>}>{!d.kpis.total ? <Note>{tr('thereAreNoIndicatorsYet')}</Note> : ([['ACHIEVED', d.kpis.achieved], ['NEAR', d.kpis.near], ['BEHIND', d.kpis.behind], ['NONE', d.kpis.none]] as const).map(([k, n]) => <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Tag of={k} map={KPI_STATE} /><Box sx={{ flex: 1 }} /><b>{n}</b></Box>)}</Block>
      </Box>
    </Box>
  );
}
