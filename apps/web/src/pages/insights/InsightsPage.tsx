import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Checkbox, Chip, Tab, Tabs, TextField, Typography } from '@mui/material';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { call, useApi } from '../../api/useApi';
import { studentStatusLabel } from '../../api/students';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, Grid, Note, Pick, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';

interface Slice { students: number; passRate: number | null; attendance: number | null; atRisk: number; high: number; sections: number; noTeacher: number; noLectures: number; sheetsPublished: number; sheetsLate: number }
interface Overview { absenceFrom: number; limitsMissing: boolean; filters: { colleges: Array<[string, string]>; programs: Array<{ id: string; name: string; collegeId: string | null }> }; totals: Slice & { lateRequests: number; openAppeals: number; byStatus: Array<{ status: string; count: number }> }; rows: Array<Slice & { id: string; name: string; college: string }> }
interface Warnings { canNotify: boolean; total: number; rows: Array<{ studentId: string; universityId: string; name: string; program: string; hasAccount: boolean; high: boolean; risks: Array<{ kind: string; high: boolean; text: string }>; lastSent: string | null }> }
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const KINDS: Array<[string, string]> = [['HIGH', tr('highestRisk')], ['ABSENCE', tr('absence')], ['STANDING', tr('gpa')], ['FAILED', tr('failures')], ['UNREGISTERED', tr('notRegistered')]];

const Stat = ({ label, value, note, bad }: { label: string; value: string | number; note?: string; bad?: boolean }) => (
  <Block><Box><Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{label}</Typography><Typography sx={{ fontSize: 24, fontWeight: 800 }} color={bad ? 'error.main' : undefined}>{value}</Typography>{note && <Note>{note}</Note>}</Box></Block>
);

// مؤشرات الأداء والإنذارات المبكرة ضمن نطاق المستخدم (كليته أو قسمه).
export default function InsightsPage() {
  const [tab, setTab] = useState(0); const [f, setF] = useState({ collegeId: '', programId: '', absence: '15' });
  const { data, err } = useApi<Overview>(`/insights${query(f)}`); const t = data?.totals;
  return (
    <Box>
      <PageHeader icon={<InsightsRoundedIcon />}><Box><Typography variant="h5">{tr('performanceIndicatorsAndEarlyWarnings')}</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{tr('theCurrentSemestersWithinYourScope')}</Typography></Box></PageHeader>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Bar>
          <Pick label={tr('college')} value={f.collegeId} onChange={(v) => setF({ ...f, collegeId: v, programId: '' })} all={tr('allColleges')} width={200} options={data?.filters.colleges ?? []} />
          <Pick label={tr('program')} value={f.programId} onChange={(v) => setF({ ...f, programId: v })} all={tr('allPrograms')} width={220} options={(data?.filters.programs ?? []).filter((p) => !f.collegeId || p.collegeId === f.collegeId).map((p) => [p.id, p.name])} />
          <TextField size="small" type="number" label={tr('absenceAlertFrom')} value={f.absence} onChange={(e) => setF({ ...f, absence: e.target.value })} sx={{ width: 160 }} slotProps={{ htmlInput: { min: 1, max: 100 } }} />
        </Bar>
        {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        {data?.limitsMissing && <Alert inline severity="info">{tr('theAcademicWarningLimitOrThe')}</Alert>}
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)}><Tab label={tr('indicators')} /><Tab label={tr('earlyWarnings', { v0: t ? ` (${t.atRisk})` : '' })} /></Tabs>
        {tab === 0 && data && t && (
          <>
            <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' } }}>
              <Stat label={tr('continuingStudents')} value={t.students} note={t.byStatus.filter((s) => s.status !== 'CONTINUING').map((s) => `${studentStatusLabel(s.status)}: ${s.count}`).join(' · ')} />
              <Stat label={tr('passRate')} value={pct(t.passRate)} note={tr('ofAllPublishedResults')} />
              <Stat label={tr('attendanceRate')} value={pct(t.attendance)} note={tr('ofTheRecordedLectures')} />
              <Stat label={tr('studentsWhoNeedFollowUp')} value={t.atRisk} note={tr('atHighRisk', { high: t.high })} bad={t.high > 0} />
              <Stat label={tr('sectionsWithoutAnInstructor')} value={t.noTeacher} note={tr('ofSectionWithStudents', { count: t.sections })} bad={t.noTeacher > 0} />
              <Stat label={tr('sectionsWithNoRecordedAttendance')} value={t.noLectures} note={tr('inTheLast14Days')} />
              <Stat label={tr('overdueGradeSheets')} value={t.sheetsLate} note={tr('ofPublished', { sheetsPublished: t.sheetsPublished, sections: t.sections })} bad={t.sheetsLate > 0} />
              <Stat label={tr('overdueStudentRequests')} value={t.lateRequests} note={tr('appealUnderReview', { count: t.openAppeals })} bad={t.lateRequests > 0} />
            </Box>
            <Block title={tr('programComparison')} action={<Export title={tr('performanceIndicatorsByProgram')} heads={[tr('program'), tr('college'), tr('students'), tr('pass'), tr('attendance'), tr('needFollowUp'), tr('highRisk'), tr('sections'), tr('noInstructor'), tr('overdueSheets')]} rows={() => data.rows.map((r) => [r.name, r.college, r.students, r.passRate ?? '', r.attendance ?? '', r.atRisk, r.high, r.sections, r.noTeacher, r.sheetsLate])} />}>
              <Grid heads={[tr('program'), tr('students'), tr('pass2'), tr('attendance2'), tr('needFollowUp'), tr('sections'), tr('noInstructor'), tr('overdueSheets')]} count={data.rows.length} empty={tr('thereAreNoProgramsWithStudents')}>
                {data.rows.map((r) => <tr key={r.id}><td><b>{tTerm(r.name)}</b><Note>{r.college}</Note></td><td>{r.students}</td><td>{pct(r.passRate)}</td><td>{pct(r.attendance)}</td><td>{r.atRisk}{r.high > 0 && <Note>{tr('high', { high: r.high })}</Note>}</td><td>{r.sections}</td><td>{r.noTeacher}</td><td>{r.sheetsLate}</td></tr>)}
              </Grid>
            </Block>
          </>
        )}
        {tab === 1 && <WarningsTab filter={f} />}
      </Box>
    </Box>
  );
}

function WarningsTab({ filter }: { filter: { collegeId: string; programId: string; absence: string } }) {
  const fb = useFeedback(); const [kind, setKind] = useState(''); const [search, setSearch] = useState(''); const [picked, setPicked] = useState<Set<string>>(new Set());
  const { data, err, reload } = useApi<Warnings>(`/insights/warnings${query({ ...filter, kind, search })}`);
  const shown = data?.rows ?? []; const chosen = shown.filter((r) => picked.has(r.studentId)); const all = shown.length > 0 && chosen.length === shown.length;
  const send = async () => {
    if (!window.confirm(tr('sendTheAlertToStudentAnd', { count: chosen.length }))) return;
    await fb.run(async () => { const r = await call<{ students: number; advisors: number; noAccount: number }>('post', '/insights/warnings/notify', { studentIds: chosen.map((x) => x.studentId), absence: filter.absence }); fb.setOk(tr('theAlertReachedStudentsAndAdvisors', { students: r.students, advisors: r.advisors, v2: r.noAccount ? ` ${tr('studentHasNoLoginAccount', { count: r.noAccount })}` : '' })); setPicked(new Set()); reload(); });
  };
  return (
    <Block title={data ? tr('students2', { total: data.total }) : undefined} action={<>{data?.canNotify && <Button size="small" variant="contained" disabled={!chosen.length} onClick={() => void send()}>{tr('alertTheSelected', { count: chosen.length })}</Button>}<Export title={tr('earlyWarnings2')} heads={[tr('universityId'), tc('student'), tr('program'), tr('reasons'), tr('lastAlert')]} rows={() => shown.map((r) => [r.universityId, r.name, r.program, joinList(r.risks.map((x) => x.text)), r.lastSent ?? ''])} /></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Pick label={tr('reason')} value={kind} onChange={setKind} options={KINDS} /><Search onChange={setSearch} /></Bar>
      {!data && !err && <Busy />}
      {data && (
        <Grid heads={[...(data.canNotify ? [<Checkbox key="all" size="small" checked={all} onChange={() => setPicked(all ? new Set() : new Set(shown.map((r) => r.studentId)))} slotProps={{ input: { 'aria-label': tr('selectAll') } }} />] : []), tc('student'), tr('program'), tr('reasons'), tr('lastAlert')]} count={shown.length} empty={tr('noStudentsNeedFollowUpBy')}>
          {shown.map((r) => (
            <tr key={r.studentId}>
              {data.canNotify && <td><Checkbox size="small" checked={picked.has(r.studentId)} onChange={() => setPicked((o) => { const n = new Set(o); if (!n.delete(r.studentId)) n.add(r.studentId); return n; })} slotProps={{ input: { 'aria-label': tr('select', { name: r.name }) } }} /></td>}
              <td><b>{r.name}</b><Note>{r.universityId}{r.hasAccount ? '' : ` ${tr('noLoginAccount')}`}</Note></td><td>{tTerm(r.program)}</td>
              <td><Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.risks.map((x) => <Chip key={x.text} size="small" color={x.high ? 'error' : 'warning'} variant={x.high ? 'filled' : 'outlined'} label={x.text} sx={{ height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.4 } }} />)}</Box></td><td>{r.lastSent ?? '—'}</td>
            </tr>
          ))}
        </Grid>
      )}
      <Note>{tr('thisAlertIsForFollowUp')}</Note>
    </Block>
  );
}
