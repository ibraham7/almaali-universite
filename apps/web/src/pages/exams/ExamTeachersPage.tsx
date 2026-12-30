import { tr } from './i18n';
import { dir, joinList, locale } from '../../i18n';
import { useMemo, useState } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import PersonOffRoundedIcon from '@mui/icons-material/PersonOffRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { PageHeader, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { Bar, Block, Busy, Export, Grid, Note, Pick, Search } from '../hr-admin/HrKit';
import { matches } from '../help/helpApi';

interface Row { teacher: string | null; teacherSpecialty: string | null; course: string; code: string | null; college: string | null; specialty: string | null; year: number | null; track: string | null }
interface Directory { term: string | null; timetable: string | null; rows: Row[]; idle: Array<{ name: string; specialty: string | null }> }

const YEARS = ['', tr('n1'), tr('n2'), tr('n3'), tr('n4'), tr('n5'), tr('n6')];
const yearOf = (r: Row) => joinList([r.year ? YEARS[r.year] ?? String(r.year) : '', r.track].filter(Boolean)) || '—';
const options = (values: Array<string | null>): Array<[string, string]> => [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, locale('ar'))).map((v) => [v, v]);

// المدرّسون ومقرراتهم واختصاصاتها للامتحانات: تُستحضر من البرنامج الأسبوعي وشعب الفصل، بلا إدخال.
export default function ExamTeachersPage() {
  const { data: d, err } = useApi<Directory>('/exams/teaching-directory'); const [q, setQ] = useState(''); const [college, setCollege] = useState(''); const [specialty, setSpecialty] = useState(''); const [year, setYear] = useState(''); const [show, setShow] = useState('');
  const rows = useMemo(() => (d?.rows ?? []).filter((r) => (!q || matches(q, r.teacher, r.course, r.code, r.specialty, r.teacherSpecialty)) && (!college || r.college === college) && (!specialty || r.specialty === specialty) && (!year || String(r.year) === year) && (show === 'NONE' ? !r.teacher : show !== 'ASSIGNED' || Boolean(r.teacher))), [d, q, college, specialty, year, show]);
  const idle = (d?.idle ?? []).filter((t) => !q || matches(q, t.name, t.specialty));
  const all = d?.rows ?? []; const count = (f: (r: Row) => string | null) => new Set(all.map(f).filter(Boolean)).size;
  // عمود بلا أي قيمة (لم تُدخل اختصاصات المدرّسين أو رموز المقررات بعد) لا يُعرض.
  const hasSpecialty = all.some((r) => r.teacherSpecialty); const hasCode = all.some((r) => r.code);
  const heads = [tr('instructor2'), ...(hasSpecialty ? [tr('instructorSpecialty')] : []), tr('course'), ...(hasCode ? [tr('courseCode')] : []), tr('college'), tr('departmentOrSpecialty'), tr('year')];
  const spans = rows.map((r, i) => (r.teacher && i > 0 && rows[i - 1].teacher === r.teacher ? 0 : r.teacher ? rows.slice(i).findIndex((x) => x.teacher !== r.teacher) : 1)).map((n, i) => (n === -1 ? rows.length - i : n));
  return (
    <Box dir={dir}>
      <PageHeader icon={<GroupsRoundedIcon />}><Box><Typography component="h1" variant="h5">{tr('instructorsAndCourses')}</Typography><Note>{tr('instructorNamesTheCoursesTheyTeach')}</Note></Box></PageHeader>
      {err && <Alert inline severity="error">{err}</Alert>}{!d && !err && <Busy />}
      {d && (
        <>
          <StatRow>
            <StatTile label={tr('instructorsWithCourses')} value={count((r) => r.teacher)} icon={<GroupsRoundedIcon />} tone="blue" />
            <StatTile label={tr('courses2')} value={count((r) => r.course)} icon={<MenuBookRoundedIcon />} tone="green" />
            <StatTile label={tr('departmentsOrSpecialties')} value={count((r) => r.specialty)} icon={<SchoolRoundedIcon />} tone="gold" />
            <StatTile label={tr('coursesWithoutAnInstructor')} value={new Set(all.filter((r) => !r.teacher).map((r) => r.course)).size} icon={<PersonOffRoundedIcon />} tone="red" onClick={() => setShow(show === 'NONE' ? '' : 'NONE')} />
          </StatRow>
          <Block title={tr('instructorsAndTheirCourses', { count: rows.length })} action={<Export title={tr('instructorsAndCourses')} heads={heads} rows={() => rows.map((r) => [r.teacher ?? tr('noInstructor'), ...(hasSpecialty ? [r.teacherSpecialty ?? ''] : []), r.course, ...(hasCode ? [r.code ?? ''] : []), r.college ?? '', r.specialty ?? '', yearOf(r)])} />}>
            <Note>{tr('sourceThisTableChangesAutomaticallyWhen', { v0: [d.timetable && tr('theWeeklySchedule', { timetable: d.timetable }), tr('theCourseSections', { v0: d.term ? ` ${tr('in', { term: d.term })}` : '' })].filter(Boolean).join(tr('and')) })}</Note>
            <Bar>
              <Search label={tr('searchByInstructorOrCourse')} onChange={setQ} />
              <Pick label={tr('college')} value={college} onChange={(v) => { setCollege(v); setSpecialty(''); }} options={options(all.map((r) => r.college))} />
              <Pick label={tr('departmentOrSpecialty')} width={200} value={specialty} onChange={setSpecialty} options={options(all.filter((r) => !college || r.college === college).map((r) => r.specialty))} />
              <Pick label={tr('year')} width={130} value={year} onChange={setYear} options={[...new Set(all.map((r) => r.year).filter((y): y is number => Boolean(y)))].sort().map((y) => [String(y), YEARS[y] ?? String(y)])} />
              <Pick label={tr('view')} value={show} onChange={setShow} options={[['ASSIGNED', tr('withAnInstructor')], ['NONE', tr('noInstructor')]]} />
            </Bar>
            <Grid heads={heads} count={rows.length} empty={all.length ? tr('thereAreNoMatchingResults') : tr('thereIsNoWeeklyScheduleAnd')}>
              {rows.map((r, i) => (
                <tr key={`${r.teacher}-${r.course}-${r.specialty}-${r.college}-${r.year}-${r.track}`}>
                  {spans[i] > 0 && <><td rowSpan={spans[i]} style={{ verticalAlign: 'top' }}>{r.teacher ? <b>{r.teacher}</b> : <Chip size="small" color="warning" label={tr('noInstructor')} />}</td>{hasSpecialty && <td rowSpan={spans[i]} style={{ verticalAlign: 'top' }}>{r.teacherSpecialty ?? '—'}</td>}</>}
                  <td>{r.course}</td>{hasCode && <td>{r.code ?? '—'}</td>}<td>{r.college ?? '—'}</td><td>{r.specialty ?? '—'}</td><td>{yearOf(r)}</td>
                </tr>
              ))}
            </Grid>
          </Block>
          {idle.length > 0 && <Box sx={{ mt: 2 }}><Block title={tr('registeredInstructorsWithNoCoursesAt', { count: idle.length })}><Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{idle.map((t, i) => <Chip key={`${t.name}-${i}`} label={t.specialty ? tr('text2', { name: t.name, specialty: t.specialty }) : t.name} />)}</Box></Block></Box>}
        </>
      )}
    </Box>
  );
}
