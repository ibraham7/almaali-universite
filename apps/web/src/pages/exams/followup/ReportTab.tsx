import { tr } from '../i18n';
import { Box, Button } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { useApi } from '../../../api/useApi';
import { Block, Busy, Export, Grid, Info, Note } from '../../hr-admin/HrKit';
import { BASE, type Rate, type Report } from './followupApi';
import { BoardTable } from './board';
import { HEADS, LATE, cells, exportReport, lateRow, pct } from './reportExport';

const Rates = ({ title, name, rows, scope }: { title: string; name: string; rows: Rate[]; scope: string }) => (
  <Block title={title} action={<Export title={`${title} - ${scope}`} heads={[name, ...HEADS]} rows={() => rows.map((r) => [r.label, ...cells(r)])} />}>
    <BoardTable><Box sx={{ maxHeight: 420, overflowY: 'auto' }}><Grid heads={[name, ...HEADS]} count={rows.length}>{rows.map((r) => <tr key={r.label}><td><b>{r.label}</b></td>{cells(r).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</Grid></Box></BoardTable>
  </Block>
);

export default function ReportTab({ query, scope, version }: { query: string; scope: string; version: number }) {
  const { data: r, err } = useApi<Report>(`${BASE}/report?${query}&v=${version}`); if (err) return <Alert inline severity="error">{err}</Alert>; if (!r) return <Busy />;
  if (!r.total.tracks) return <Alert inline severity="info">{tr('thereAreNoCoursesInThe2')}</Alert>;
  // i18n-data: أسماء العمليات تصل من الخادم بلغة المستخدم.
  const objections = r.byStep.filter((s) => /اعتراضات|objections/i.test(s.label)), committee = r.byStep.filter((s) => /الرصد|recording committee/i.test(s.label));
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Block title={tr('summaryOf', { scope })} action={<Button size="small" variant="contained" onClick={() => exportReport(r, scope)}>{tr('exportTheFullReport')}</Button>}>
        <Info items={[[tr('onTimeRate'), <b key="r">{pct(r.total)}</b>], [tr('averageDelay'), r.total.avgLate === null ? tr('noDelay') : tr('day', { count: r.total.avgLate })], [tr('overdueOperationsNotCompleted'), r.total.overdue], [tr('operationsCompletedLate'), r.total.doneLate], [tr('numberOfCourses'), r.total.tracks], [tr('overdueCourses'), r.tracks.LATE], [tr('completedCourses'), r.tracks.DONE + r.tracks.DONE_LATE], [tr('coursesWithoutDates'), r.tracks.NO_DATE]]} />
        <Note>{tr('theComplianceRateIsWhatWas')}</Note>
      </Block>
      <Block title={tr('overdueOperationsNotCompleted2', { overdue: r.overdue.length })} action={r.overdue.length > 0 && <Export title={tr('overdueOperations', { scope })} heads={LATE} rows={() => r.overdue.map(lateRow)} />}>
        <BoardTable><Box sx={{ maxHeight: 420, overflowY: 'auto' }}><Grid heads={LATE} count={r.overdue.length} empty={tr('thereAreNoOverdueOperations')}>{r.overdue.map((o) => <tr key={o.id}>{lateRow(o).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</Grid></Box></BoardTable>
      </Block>
      <Rates title={tr('complianceAndDelayByOperationType')} name={tr('operation')} rows={r.byStep} scope={scope} />
      <Rates title={tr('byResponsibleParty')} name={tr('party')} rows={r.byParty} scope={scope} />
      <Rates title={tr('byCollege')} name={tr('college')} rows={r.byCollege} scope={scope} />
      <Rates title={tr('byInstructor')} name={tr('instructor2')} rows={r.byTeacher} scope={scope} />
      <Rates title={tr('byCourse')} name={tr('course2')} rows={r.byCourse} scope={scope} />
      {r.byTerm.length > 1 && <Rates title={tr('compareTheSemestersOfTheYear')} name={tr('semester2')} rows={r.byTerm} scope={scope} />}
      <Rates title={tr('objectionsAndGradeRecordingCommitteeFollow')} name={tr('operation')} rows={[...objections, ...committee]} scope={scope} />
      <Block title={tr('studentObjectionsRecordedElectronically')} action={r.appeals.rows.length > 0 && <Export title={tr('studentObjections', { scope })} heads={[tr('course2'), tr('numberOfObjections'), tr('underReview')]} rows={() => r.appeals.rows.map((a) => [a.course, a.total, a.open])} />}>
        <Note>{tr('totalOfThemUnderReviewCounted', { total: r.appeals.total, open: r.appeals.open })}</Note>
        <BoardTable><Grid heads={[tr('course2'), tr('numberOfObjections'), tr('underReview')]} count={r.appeals.rows.length} empty={tr('thereAreNoRecordedObjections')}>{r.appeals.rows.map((a, i) => <tr key={i}><td>{a.course}</td><td>{a.total}</td><td>{a.open}</td></tr>)}</Grid></BoardTable>
      </Block>
    </Box>
  );
}
