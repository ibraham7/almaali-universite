import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, TextField, Typography } from '@mui/material';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import { useSearchParams } from 'react-router-dom';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { call, useApi } from '../../api/useApi';
import TimetableGrid from '../timetable/TimetableGrid';
import AvailabilityFields, { type Availability } from '../scheduling/AvailabilityFields';
import { Bar, Block, Busy, Grid, Note, Pick, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import SectionAttendance from './SectionAttendance';
import { MARKS, NOT_LINKED, pct, type MyAttendance, type MyAvailability, type MyTeaching, type SectionRow } from './teachingApi';

const Head = ({ icon, title, note }: { icon: React.ReactNode; title: string; note: string }) => <PageHeader icon={icon}><Box><Typography variant="h5">{title}</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{note}</Typography></Box></PageHeader>;

export function MyTimetablePage() {
  const { data, err } = useApi<MyTeaching>('/teaching/mine');
  return (
    <Box>
      <Head icon={<CalendarMonthRoundedIcon />} title={tr('myWeeklySchedule')} note={data?.termLabel ? tr('myLecturesIn', { termLabel: data.termLabel }) : tr('myLecturesInThePublishedSchedule')} />
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && (data.teacher ? <Block>{data.termLabel ? <TimetableGrid entries={data.entries} showGroup /> : <Note>{tr('theWeeklyScheduleHasNotBeen')}</Note>}</Block> : <Alert inline severity="info">{NOT_LINKED}</Alert>)}
    </Box>
  );
}

function SectionsTable({ rows, onOpen, showTeacher, canRecord }: { rows: SectionRow[]; onOpen: (id: string) => void; showTeacher?: boolean; canRecord?: boolean }) {
  return (
    <Grid heads={[tr('course'), tr('section2'), ...(showTeacher ? [tr('instructor')] : []), tr('programAndSemester'), tr('students2'), tr('recordedLectures2'), tr('lastLecture'), '']} count={rows.length} empty={tr('thereAreNoSections')}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td><b>{r.course}</b></td><td>{r.sectionNumber}</td>{showTeacher && <td>{r.teacher ?? '—'}</td>}<td>{tTerm(r.program)}<Note>{tTerm(r.semester)}</Note></td><td>{r.students}</td><td>{r.lectures}</td><td>{r.lastLecture ?? '—'}</td>
          <td><Button size="small" variant="outlined" onClick={() => onOpen(r.id)}>{canRecord ? tr('studentsAndAttendance') : tc('view')}</Button></td>
        </tr>
      ))}
    </Grid>
  );
}

export function TeachingSectionsPage() {
  const [params, setParams] = useSearchParams(); const open = params.get('section');
  const mine = useApi<MyTeaching>(open ? null : '/teaching/mine');
  // للمتابعين (رئيس قسم، عميد، امتحانات): فصول نطاقهم. لا تُطلب لمن لا يملك الصلاحية.
  const sems = useApi<Array<{ id: string; label: string }>>(!open && mine.data?.canWatch ? '/teaching/semesters' : null);
  const [sem, setSem] = useState(''); const semesterId = sem || sems.data?.[0]?.id || '';
  const list = useApi<SectionRow[]>(!open && semesterId ? `/teaching/sections?semesterId=${semesterId}` : null);
  const go = (id: string | null) => setParams(id ? { section: id } : {});
  if (open) return <SectionAttendance id={open} onBack={() => go(null)} />;
  const watcher = Boolean(mine.data?.canWatch);
  return (
    <Box>
      <Head icon={<FactCheckRoundedIcon />} title={tr('sectionsAndLectureAttendance')} note={tr('theStudentsOfEachSectionTheir')} />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {mine.err && <Alert inline severity="error">{mine.err}</Alert>}{!mine.data && !mine.err && <Busy />}
        {mine.data?.teacher && <Block title={tr('mySections')}>{!mine.data.canRecord && !watcher && <Alert inline severity="info">{tr('recordingAttendanceRequiresTheCourseInstructor')}</Alert>}<SectionsTable rows={mine.data.sections} onOpen={go} canRecord={mine.data.canRecord} /></Block>}
        {mine.data && !mine.data.teacher && !watcher && <Alert inline severity="info">{NOT_LINKED}</Alert>}
        {watcher && (
          <Block title={tr('followTheSectionsWithinMyScope')}>
            <Bar><Pick label={tr('semester')} value={semesterId} onChange={setSem} all={null} width={320} options={(sems.data ?? []).map((s) => [s.id, s.label])} /></Bar>
            {list.err && <Alert inline severity="error">{list.err}</Alert>}
            <SectionsTable rows={list.data ?? []} onOpen={go} showTeacher />
          </Block>
        )}
      </Box>
    </Box>
  );
}

const EMPTY: Availability = { availableDays: [], preferredDays: [], availableTimes: [], preferredTimes: [], blockedTimes: [] };
function AvailabilityForm({ data, onSaved }: { data: MyAvailability; onSaved: () => void }) {
  const fb = useFeedback(); const [v, setV] = useState<Availability>(data.saved ?? EMPTY); const [note, setNote] = useState(data.saved?.note ?? '');
  const save = async () => { if (await fb.run(() => call('put', '/teaching/availability', { availableDays: v.availableDays, preferredDays: v.preferredDays, availableTimes: v.availableTimes, preferredTimes: v.preferredTimes, blockedTimes: v.blockedTimes, note }), tr('yourTimesWereSavedTheSchedule'))) onSaved(); };
  return (
    <Block>
      {fb.node}
      <Note>{tr('availableAndICannotAreRules', { v0: data.saved && !data.saved.byTeacher ? ` ${tr('theCurrentTimesWereEnteredBy')}` : '' })}</Note>
      <AvailabilityFields value={v} onChange={(x) => setV((o) => ({ ...o, ...x }))} />
      <TextField label={tr('noteToTheAdministration')} value={note} onChange={(e) => setNote(e.target.value)} size="small" />
      <Box><Button variant="contained" onClick={() => void save()}>{tc('save')}</Button></Box>
    </Block>
  );
}
export function MyAvailabilityPage() {
  const { data, err, reload } = useApi<MyAvailability>('/teaching/availability');
  return (
    <Box>
      <Head icon={<EventAvailableRoundedIcon />} title={tr('myAvailability')} note={tr('theDaysAndTimesThatSuit')} />
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && (data.teacher ? <AvailabilityForm data={data} onSaved={reload} /> : <Alert inline severity="info">{NOT_LINKED}</Alert>)}
    </Box>
  );
}

export function StudentAttendancePage() {
  const { data, err } = useApi<MyAttendance[]>('/teaching/my-attendance'); const [open, setOpen] = useState('');
  return (
    <Box>
      <Head icon={<FactCheckRoundedIcon />} title={tr('myAttendance')} note={tr('yourAttendanceAndAbsenceInThe')} />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        {data && !data.length && <Alert inline severity="info">{tr('thereAreNoRegisteredCoursesAt')}</Alert>}
        {data?.map((c) => (
          <Block key={c.id} title={tr('section', { course: c.course, sectionNumber: c.sectionNumber })} action={c.held > 0 && <Button size="small" onClick={() => setOpen(open === c.id ? '' : c.id)}>{open === c.id ? tr('hideTheLectures') : tr('lectures2')}</Button>}>
            {c.held === 0 ? <Note>{tr('noAttendanceHasBeenRecordedFor')}</Note> : <Bar><Typography sx={{ fontSize: 14 }}>{tr('absenceRate3')} <b>{pct(c)}</b></Typography><Note>{tr('presentLateExcusedAbsence', { present: c.present, late: c.late, excused: c.excused })}</Note></Bar>}
            {open === c.id && <Grid heads={[tr('date2'), tr('time'), tr('subject'), tr('status')]} count={c.lectures.length}>{c.lectures.map((l) => <tr key={`${l.date}${l.startTime}`}><td>{l.date}</td><td>{l.startTime} – {l.endTime}</td><td>{l.topic ?? '—'}</td><td><Tag of={l.status} map={MARKS} /></td></tr>)}</Grid>}
          </Block>
        ))}
        {data && data.length > 0 && <Note>{tr('absenceWithAnAcceptedExcuseIs')}</Note>}
      </Box>
    </Box>
  );
}
