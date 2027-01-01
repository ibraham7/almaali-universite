import { locale, tTerm } from '../../i18n';
import { tr } from './i18n';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useEffect, useMemo, useState } from 'react';
import { Box, Card, CardContent, Chip, CircularProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getMyAcademicStatus, type StudentAcademicStatus } from '../../api/students';
import { shownCode } from '../../api/courseCode';

const levelLabels: Record<number, string> = {
  1: tr('firstYear'),
  2: tr('secondYear'),
  3: tr('thirdYear'),
  4: tr('fourthYear'),
};

const statusLabels: Record<StudentAcademicStatus['courses'][number]['status'], string> = {
  PASSED: tr('passed'),
  FAILED: tr('failed'),
  REGISTERED: tr('registered'),
  FUTURE: tr('upcomingYear'),
  NOT_TAKEN: tr('notRegistered'),
};

const statusColors: Record<StudentAcademicStatus['courses'][number]['status'], 'success' | 'error' | 'primary' | 'default' | 'warning'> = {
  PASSED: 'success',
  FAILED: 'error',
  REGISTERED: 'primary',
  FUTURE: 'default',
  NOT_TAKEN: 'warning',
};

const day = (value: string) => new Date(value).toLocaleDateString(locale());
const mark = (score: number, label?: string | null) => (label ? `${score} · ${tTerm(label)}` : `${score}`);

export default function StudentAcademicStatusPage() {
  const [data, setData] = useState<StudentAcademicStatus | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<number | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyAcademicStatus()
      .then(setData)
      .catch(() => setError(tr('theAcademicStatusCouldNotBe')))
      .finally(() => setLoading(false));
  }, []);

  const levels = useMemo(() => [...new Map((data?.courses ?? []).map((course) => [course.levelNumber, course.academicYear])).entries()].sort((a, b) => a[0] - b[0]), [data]);

  const courses = useMemo(() => {
    const all = data?.courses ?? [];
    return selectedLevel === 'all' ? all : all.filter((course) => course.levelNumber === selectedLevel);
  }, [data, selectedLevel]);

  if (loading) return <Box sx={{ display: 'grid', minHeight: 320, placeItems: 'center' }}><CircularProgress /></Box>;
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return null;

  const notices = [data.locked, data.marksHidden].filter((text): text is string => Boolean(text));
  const locks = notices.map((text) => <Alert key={text} inline severity="warning" sx={{ mb: 2 }}>{text}</Alert>);
  if (data.locked && !data.courses.length) return (
    <Box>
      <PageHeader icon={<SchoolRoundedIcon />} tone="green" sx={{ mb: 2 }}><Typography variant="h4">{tr('academicStatus')}</Typography></PageHeader>
      {locks}
    </Box>
  );

  return (
    <Box>
      <Box sx={{ position: { md: 'sticky' }, top: { md: 70 }, zIndex: 5, bgcolor: 'background.default', pt: 1, pb: 2, mb: 1 }}>
      <PageHeader icon={<SchoolRoundedIcon />} tone="green" sx={{ mb: 2 }}><Box>
        <Typography variant="h4">{data.recordOnly ? tr('myAcademicRecord') : tr('academicStatus')}</Typography>
        <Typography color="text.secondary">
          {tr('universityIdCurrentLevel', { universityId: data.student.universityId, currentLevel: tTerm(data.student.currentLevel), studyPlan: data.studyPlan })}
        </Typography>
        {data.progress && <Typography sx={{ mt: 0.5, fontWeight: 700 }}>
          {tr('passedHoursSoFar', { hours: data.progress.hours })}{data.progress.next && ` · ${tr(data.progress.next.hours > data.progress.hours ? 'hoursLeftForYear' : 'hoursReachedForYear', { year: tTerm(data.progress.next.level), required: data.progress.next.hours, left: data.progress.next.hours - data.progress.hours })}`}
        </Typography>}
      </Box></PageHeader>

      {locks}
      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ mb: 1.5, fontWeight: 700 }}>{tr('showTheCoursesOfTheYears')}</Typography>
          <ToggleButtonGroup
            value={selectedLevel}
            exclusive
            onChange={(_, value: number | 'all' | null) => value !== null && setSelectedLevel(value)}
            size="small"
            sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, '& .MuiToggleButtonGroup-grouped': { border: '1px solid', borderRadius: '8px !important', px: 2 } }}
          >
            <ToggleButton value="all">{tr('allYears')}</ToggleButton>
            {levels.map(([level, name]) => <ToggleButton key={level} value={level}>{levelLabels[level] ?? tTerm(name)}</ToggleButton>)}
          </ToggleButtonGroup>
        </CardContent>
      </Card>
      </Box>

      <Card>
        <CardContent>
          {courses.length === 0 ? <Alert severity="info">{data.recordOnly && !data.courses.length ? tr('noMarksInYourRecordYet') : tr('thereAreNoCoursesListedFor')}</Alert> : (
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow>
                  <TableCell>{tr('year')}</TableCell><TableCell>{tr('semester')}</TableCell><TableCell>{tr('courseCode')}</TableCell><TableCell>{tr('courseName')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('mark')}</TableCell><TableCell>{tr('resultDate')}</TableCell>
                </TableRow></TableHead>
                <TableBody>{courses.map((course) => (
                  <TableRow key={course.id} hover>
                    <TableCell>{tTerm(course.academicYear) || levelLabels[course.levelNumber] || course.levelNumber}</TableCell>
                    <TableCell>{tTerm(course.semester)}</TableCell>
                    <TableCell>{shownCode(course.code) || '—'}</TableCell>
                    <TableCell><Stack><Typography variant="body2">{tTerm(course.nameAr)}</Typography>{course.nameEn && <Typography variant="caption" color="text.secondary">{course.nameEn}</Typography>}</Stack></TableCell>
                    <TableCell>{course.credits}</TableCell>
                    <TableCell><Chip size="small" color={statusColors[course.status]} label={statusLabels[course.status]} /></TableCell>
                    <TableCell>
                      {course.score == null ? '—' : mark(course.score, course.gradeLabel)}
                      {course.attempts.length > 1 && course.attempts.map((attempt, index) => (
                        <Typography key={attempt.id} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {tr('attemptLine', { number: index + 1, mark: mark(attempt.score, attempt.gradeLabel), date: day(attempt.date) })}
                        </Typography>
                      ))}
                    </TableCell>
                    <TableCell>{course.resultDate ? day(course.resultDate) : '—'}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
