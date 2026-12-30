import { tr } from './i18n';
import { useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Button } from '@mui/material';
import ArticleRoundedIcon from '@mui/icons-material/ArticleRounded';
import BusinessCenterRoundedIcon from '@mui/icons-material/BusinessCenterRounded';
import CastForEducationRoundedIcon from '@mui/icons-material/CastForEducationRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import WorkRoundedIcon from '@mui/icons-material/WorkRounded';
import Alert from '../../components/FeedbackAlert';
import SceneBanner from '../../components/SceneBanner';
import { Block, Busy, DateInput, Grid, Info, Note } from './HrKit';
import { useFeedback } from './useFeedback';
import { fmt, localDay, query, useGet, type BalanceRow, type LeaveRow, type LoadRow, type LoadView, type MonthRow, type Profile, type Slip, termName } from './hrApi';
import { DegreesCard, FileTabs, FileTiles, JobCard, JobsCard, PersonalCard, RecordsCard, UpdatesCard } from './MyFileCards';
import { BalanceGrid, LeaveDialog, LeaveGrid } from './LeavesTab';
import { DaysGrid, MonthInfo } from './AttendanceTab';
import { LoadDetails } from './LoadTab';
import { DetailLines } from './SalariesTab';

interface Me { profile: Profile | null; teaches?: boolean; inbox: number; balances?: BalanceRow[] }
type TabDef = [key: string, label: string, icon: ReactNode];
// صفحة الموظف نفسه: ملفه للاطلاع، وأرصدة إجازاته، ودوامه، وعبؤه، وقسائم راتبه، وما ينتظر اعتماده.
export default function MyFilePage() {
  const [params, setParams] = useSearchParams(); const { data: me, err, reload } = useGet<Me>('/me'); const navigate = useNavigate();
  if (err && !me) return <Alert inline severity="error">{err}</Alert>; if (!me) return <Busy />;
  const p = me.profile;
  const file: TabDef[] = p ? [['info', tr('personalData'), <PersonRoundedIcon key="i" />], ['job', tr('jobDetails'), <WorkRoundedIcon key="i" />], ['degrees', tr('qualificationsAndCertificates'), <SchoolRoundedIcon key="i" />], ['experience', tr('workExperience'), <BusinessCenterRoundedIcon key="i" />], ['skills', tr('skillsAndCompetencies'), <StarRoundedIcon key="i" />], ['courses', tr('trainingCourses'), <MenuBookRoundedIcon key="i" />]] : [];
  const extra: TabDef[] = [...(p ? [['leaves', tr('myLeaveBalances'), <EventNoteRoundedIcon key="i" />], ['attendance', tr('myAttendance'), <HowToRegRoundedIcon key="i" />], ...(me.teaches ? [['load', tr('myTeachingLoad'), <CastForEducationRoundedIcon key="i" />]] : []), ['slips', tr('payslips'), <PaymentsRoundedIcon key="i" />]] as TabDef[] : []), ['approvals', tr('waitingForMyApproval', { v0: me.inbox ? ` (${me.inbox})` : '' }), <FactCheckRoundedIcon key="i" />]];
  const wanted = params.get('tab') ?? ''; const tab = [...file, ...extra].some(([k]) => k === wanted) ? wanted : [...file, ...extra][0][0]; const go = (t: string) => setParams({ tab: t }, { replace: true });
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <SceneBanner title={tr('myEmploymentFile')} subtitle={p ? tr('yourProfessionalAndPersonalDetailsIn') : tr('noEmploymentFileIsLinkedTo')} image="/my-file-banner.webp" icon={<><PersonOutlineRoundedIcon /><WorkRoundedIcon sx={{ bottom: 2, insetInlineEnd: -6 }} /></>} />
      {!p && <Alert inline severity="info">{tr('noEmploymentFileIsLinkedTo2')}</Alert>}
      {p && <FileTiles p={p} onOpen={go} />}
      <FileTabs file={file} extra={extra} tab={tab} onChange={go} />
      {p && tab === 'info' && <><PersonalCard p={p} /><Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}><JobsCard p={p} brief onAll={() => go('experience')} /><UpdatesCard /></Box></>}
      {p && tab === 'job' && <JobCard p={p} />}
      {p && tab === 'degrees' && <DegreesCard p={p} />}
      {p && tab === 'experience' && <><JobsCard p={p} /><RecordsCard p={p} kinds={['RESEARCH', 'MEMBERSHIP']} title={tr('researchAndMemberships')} icon={<ArticleRoundedIcon />} /></>}
      {p && tab === 'skills' && <RecordsCard p={p} kinds={['SKILL']} title={tr('skillsAndCompetencies')} icon={<StarRoundedIcon />} always />}
      {p && tab === 'courses' && <RecordsCard p={p} kinds={['TRAINING']} title={tr('trainingCourses')} icon={<MenuBookRoundedIcon />} always />}
      {p && file.some(([k]) => k === tab) && <Note>{tr('toCorrectOrAddAnyInformation')}</Note>}
      {tab === 'leaves' && p && <Block title={tr('myBalance', { v0: new Date().getFullYear() })} action={<Button variant="contained" onClick={() => navigate('/my-hr-requests?view=hr&new=leave')}>{tr('leaveOrPermitRequest')}</Button>}><BalanceGrid rows={me.balances ?? []} /><Note>{tr('submitAndFollowLeavesFromThe')}</Note></Block>}
      {tab === 'attendance' && p && <MyAttendance />}{tab === 'load' && p && <MyLoad />}{tab === 'slips' && p && <MySlips />}{tab === 'approvals' && <Inbox onChanged={reload} />}
    </Box>
  );
}
function MyAttendance() {
  const [month, setMonth] = useState(localDay().slice(0, 7)); const { data, err } = useGet<{ row: MonthRow | null }>(month ? `/me/attendance${query({ month })}` : null);
  return <Block title={tr('myAttendance')} action={<DateInput type="month" label={tr('month')} value={month} onChange={setMonth} />}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : data?.row ? <><MonthInfo r={data.row} /><DaysGrid days={data.row.days ?? []} /></> : <Note>{tr('thereIsNoDataForThis')}</Note>}</Block>;
}
function MyLoad() {
  const { data, err } = useGet<{ term: LoadView['term']; row: LoadRow | null }>('/me/load');
  return <Block title={tr('myTeachingLoad2', { v0: data?.term ? ` — ${termName(data.term)}` : '' })}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : data?.row ? <><Info items={[[tr('requiredLoad'), data.row.quota === null ? tr('notSpecified') : tr('hour', { count: fmt(data.row.quota) })], [tr('total'), tr('hour', { count: fmt(data.row.total) })]]} /><LoadDetails row={data.row} /></> : <Note>{tr('thereIsNoOpenSemester')}</Note>}</Block>;
}
function MySlips() {
  const { data, err } = useGet<Slip[]>('/me/slips');
  return <Block title={tr('payslips')}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : <Grid heads={[tr('month'), tr('basic'), tr('allowances'), tr('tax'), tr('advanceDeduction'), tr('deductions'), tr('net'), tr('breakdown')]} count={data?.length ?? 0} empty={tr('youHaveNoApprovedPayslipsYet')}>{data?.map((s) => <tr key={s.month}><td>{s.month}</td><td>{fmt(s.basic)}</td><td>{fmt(s.allowances)}</td><td>{fmt(s.tax)}</td><td>{fmt(s.advanceRecovery)}</td><td>{fmt(s.otherDeductions)}</td><td><b>{fmt(s.net)}</b></td><td><DetailLines details={s.details} /></td></tr>)}</Grid>}</Block>;
}
function Inbox({ onChanged }: { onChanged: () => void }) {
  const { data, err, reload } = useGet<LeaveRow[]>('/me/inbox'); const [openId, setOpenId] = useState<string | null>(null); const fb = useFeedback(); const row = data?.find((r) => r.id === openId);
  return <Block title={tr('requestsWaitingForMyApproval')}>{fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : <LeaveGrid rows={data ?? []} onOpen={(r) => setOpenId(r.id)} empty={tr('nothingIsWaitingForYourDecision')} />}{row && <LeaveDialog row={row} canEditFiles={false} onChanged={(m) => { if (m) fb.setOk(m); reload(); onChanged(); }} onClose={() => setOpenId(null)} />}</Block>;
}
