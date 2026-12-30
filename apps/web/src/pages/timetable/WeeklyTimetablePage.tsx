import { tr } from './i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Autocomplete, Box, MenuItem, Tab, Tabs, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { useAuth } from '../../auth/AuthContext';
import { accessError } from '../../api/access';
import { timetableApi, type MyTimetable, type TimetableEntry, type TimetableMeta } from '../../api/timetable';
import TimetableGrid from './TimetableGrid';
import TimetableImport from './TimetableImport';

const YEAR = ['', tr('n1'), tr('n2'), tr('n3'), tr('n4'), tr('n5')];

// البرنامج الأسبوعي: الطالب يرى جدول كليته وسنته، والمدرس جدوله، والموظف يتصفح حسب الكلية/السنة أو المدرس. الاستيراد لمدير النظام والمسجّل.
export default function WeeklyTimetablePage() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const isStaff = ['SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS', 'ADVISOR', 'AFFAIRS_STAFF'].includes(role);
  const canImport = role === 'SYSTEM_ADMIN' || role === 'REGISTRAR';
  const [mine, setMine] = useState<MyTimetable | null>(null);
  const [meta, setMeta] = useState<TimetableMeta | null>(null);
  const [tab, setTab] = useState('');
  const [err, setErr] = useState('');
  const [group, setGroup] = useState('');
  const [yearKey, setYearKey] = useState('');
  const [teacher, setTeacher] = useState<{ key: string; name: string } | null>(null);

  const load = useCallback(() => {
    timetableApi.mine().then(setMine).catch((e) => setErr(accessError(e)));
    if (isStaff) timetableApi.meta().then(setMeta).catch(() => setMeta(null));
  }, [isStaff]);
  useEffect(load, [load]);

  const tabs = useMemo(() => {
    const list: Array<{ key: string; label: string }> = [];
    if (mine?.student) list.push({ key: 'student', label: tr('myScheduleAsAStudent') });
    if (mine?.teacher) list.push({ key: 'teacher', label: tr('myScheduleAsAnInstructor') });
    if (isStaff) { list.push({ key: 'group', label: tr('byCollegeAndYear') }, { key: 'byTeacher', label: tr('byInstructor') }); }
    if (canImport) list.push({ key: 'import', label: tr('importTheSchedule') });
    return list;
  }, [mine, isStaff, canImport]);
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key ?? '';

  const years = useMemo(() => meta?.groups.find((g) => g.label === group)?.years ?? [], [meta, group]);
  // الاستعلام الحالي (كلية+سنة أو مدرس)؛ النتيجة تُعرض فقط إن طابقت الاستعلام الحالي.
  const queryKey = activeTab === 'group' && group && yearKey ? `g|${group}|${yearKey}` : activeTab === 'byTeacher' && teacher ? `t|${teacher.key}` : '';
  const [result, setResult] = useState<{ key: string; entries: TimetableEntry[] }>({ key: '', entries: [] });
  useEffect(() => {
    if (!queryKey) return;
    let alive = true;
    const request = queryKey.startsWith('g|')
      ? (() => { const [y, t] = yearKey.split('|'); return timetableApi.browse({ group, year: Number(y), track: t || '' }); })()
      : timetableApi.browse({ teacher: teacher?.key });
    request.then((d) => { if (alive) setResult({ key: queryKey, entries: d.entries }); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [queryKey, group, yearKey, teacher]);
  const browsed = result.key === queryKey ? result.entries : [];

  return (
    <Box>
      <PageHeader icon={<CalendarMonthRoundedIcon />}>
        <Box>
          <Typography variant="h5">{tr('weeklySchedule')}</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{mine?.termLabel ? tr('lectureSchedule', { termLabel: mine.termLabel }) : tr('weeklyLectureSchedule')}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      {mine && !mine.termLabel && !canImport && <Alert severity="info">{tr('theWeeklyScheduleHasNotBeen')}</Alert>}
      {tabs.length > 1 && (
        <Tabs value={activeTab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2 }}>
          {tabs.map((t) => <Tab key={t.key} value={t.key} label={t.label} />)}
        </Tabs>
      )}
      {activeTab === 'student' && mine && (
        <Panel title={tr('lecturesOfMyStudyYear')} icon={<CalendarMonthRoundedIcon />}>
          <Box sx={{ p: 2 }}>
            {mine.note && <Alert severity="warning" sx={{ mb: 2 }}>{mine.note}</Alert>}
            <TimetableGrid entries={mine.studentEntries} />
          </Box>
        </Panel>
      )}
      {activeTab === 'teacher' && mine && (
        <Panel title={tr('lecturesOf', { v0: mine.teacher?.name ?? '' })} icon={<CalendarMonthRoundedIcon />}>
          <Box sx={{ p: 2 }}><TimetableGrid entries={mine.teacherEntries} showGroup /></Box>
        </Panel>
      )}
      {activeTab === 'group' && (
        <Panel title={tr('scheduleOfACollegeAndYear')} icon={<CalendarMonthRoundedIcon />}>
          <Box sx={{ p: 2, display: 'grid', gap: 2 }}>
            {!meta?.batch && <Alert severity="info">{tr('noWeeklyScheduleHasBeenPublished')}</Alert>}
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <TextField select size="small" label={tr('collegeDepartment')} value={group} onChange={(e) => { setGroup(e.target.value); setYearKey(''); }}>
                {(meta?.groups ?? []).map((g) => <MenuItem key={g.label} value={g.label}>{g.label}</MenuItem>)}
              </TextField>
              <TextField select size="small" label={tr('year2')} value={yearKey} disabled={!group} onChange={(e) => setYearKey(e.target.value)}>
                {years.map((y) => <MenuItem key={`${y.yearLevel}|${y.track ?? ''}`} value={`${y.yearLevel}|${y.track ?? ''}`}>{tr('year3', { v0: YEAR[y.yearLevel] ?? y.yearLevel, v1: y.track ? ` (${y.track})` : '' })}</MenuItem>)}
              </TextField>
            </Box>
            {group && yearKey && <TimetableGrid entries={browsed} />}
          </Box>
        </Panel>
      )}
      {activeTab === 'byTeacher' && (
        <Panel title={tr('scheduleOfAnInstructor')} icon={<CalendarMonthRoundedIcon />}>
          <Box sx={{ p: 2, display: 'grid', gap: 2 }}>
            <Autocomplete
              size="small" options={meta?.teachers ?? []} value={teacher}
              getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.key === b.key}
              onChange={(_, v) => setTeacher(v)}
              renderInput={(params) => <TextField {...params} label={tr('chooseTheInstructor')} />}
              noOptionsText={tr('noResults')}
            />
            {teacher && <TimetableGrid entries={browsed} showGroup />}
          </Box>
        </Panel>
      )}
      {activeTab === 'import' && <TimetableImport onDone={load} />}
    </Box>
  );
}
