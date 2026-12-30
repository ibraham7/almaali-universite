import { tr } from './i18n';
import { tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Chip, MenuItem, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { examsApi, STANDING_LABELS, type CourseStat, type SemesterOption, type StandingRow } from '../../api/exams';
import { shownCode } from '../../api/courseCode';

const fmt = (n: number | null) => (n == null ? '—' : n.toFixed(2));

function downloadCsv(name: string, rows: Array<Array<string | number | null>>) {
  const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob([`${String.fromCharCode(0xfeff)}${rows.map((r) => r.map(esc).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export default function ExamReportsPage() {
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [semesterId, setSemesterId] = useState('');
  const [tab, setTab] = useState(0);
  const [stats, setStats] = useState<CourseStat[]>([]);
  const [standing, setStanding] = useState<{ thresholdsSet: boolean; rows: StandingRow[] } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { examsApi.semesters('reports').then((s) => { setSemesters(s); setSemesterId((c) => c || s[0]?.id || ''); }).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => {
    if (!semesterId) return;
    let alive = true;
    examsApi.reportStats(semesterId).then((d) => { if (alive) { setStats(d.rows); setErr(''); } }).catch((e) => { if (alive) setErr(accessError(e)); });
    examsApi.reportStanding(semesterId).then((d) => { if (alive) setStanding(d); }).catch(() => { if (alive) setStanding(null); });
    return () => { alive = false; };
  }, [semesterId]);
  const dist = (d: Record<string, number>) => Object.entries(d).map(([k, v]) => `${tTerm(k)}: ${v}`).join(' | ') || '—';
  return (
    <Box>
      <PageHeader icon={<AssessmentRoundedIcon />} tone="navy">
        <Box><Typography variant="h5">{tr('resultReports')}</Typography><Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('courseStatisticsAndTheAcademicStanding')}</Typography></Box>
      </PageHeader>
      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField select size="small" label={tr('semester2')} value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: 260 }}>
          {semesters.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.label)}</MenuItem>)}
        </TextField>
        <Button variant="outlined" startIcon={<DownloadRoundedIcon />} disabled={!semesterId}
          onClick={() => tab === 0
            ? downloadCsv('course-stats.csv', [[tr('code'), tr('course'), tr('registered'), tr('published'), tr('passed'), tr('passRate'), tr('average'), tr('lowest'), tr('highest')], ...stats.map((r) => [shownCode(r.code), r.name, r.enrolled, r.published, r.passed, r.passRate, r.average, r.min, r.max])])
            : downloadCsv('standing.csv', [[tr('universityId'), tr('name'), tr('semesterGpa'), tr('cumulativeGpa'), tr('semesterHours'), tr('completedHours'), tr('standing')], ...(standing?.rows ?? []).map((r) => [r.universityId, r.name, r.semesterGpa, r.cumGpa, r.semesterCredits, r.earnedCredits, STANDING_LABELS[r.standing]])])}>
          {tr('exportCsv')}
        </Button>
      </Box>
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      <Tabs value={tab} onChange={(_, v: number) => setTab(v)} sx={{ mb: 2 }}><Tab label={tr('courseStatistics')} /><Tab label={tr('academicStanding')} /></Tabs>
      {tab === 0 && (
        <Panel title={tr('courses')}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>{tr('course')}</TableCell><TableCell>{tr('registered')}</TableCell><TableCell>{tr('published')}</TableCell><TableCell>{tr('passed')}</TableCell><TableCell>{tr('passRate2')}</TableCell><TableCell>{tr('average')}</TableCell><TableCell>{tr('lowestHighest')}</TableCell><TableCell>{tr('distribution')}</TableCell></TableRow></TableHead>
              <TableBody>
                {stats.map((r) => (
                  <TableRow key={r.courseId}>
                    <TableCell>{r.name} {shownCode(r.code) && <Typography component="span" sx={{ fontSize: 12, color: universityColors.textSecondary }}>({r.code})</Typography>}</TableCell>
                    <TableCell>{r.enrolled}</TableCell><TableCell>{r.published}</TableCell><TableCell>{r.passed}</TableCell>
                    <TableCell>{r.passRate == null ? '—' : `${r.passRate}%`}</TableCell><TableCell>{fmt(r.average)}</TableCell>
                    <TableCell>{r.min ?? '—'} / {r.max ?? '—'}</TableCell><TableCell sx={{ fontSize: 12 }}>{dist(r.distribution)}</TableCell>
                  </TableRow>
                ))}
                {stats.length === 0 && <TableRow><TableCell colSpan={8} sx={{ color: universityColors.textSecondary }}>{tr('thereIsNoDataForThis')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
      )}
      {tab === 1 && (
        <Box>
          {standing && !standing.thresholdsSet && <Alert severity="info" sx={{ mb: 2 }}>{tr('theGpaLimitsWarningAndPass')}</Alert>}
          <Panel title={tr('studentsOfTheSemester')}>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>{tr('universityId')}</TableCell><TableCell>{tr('name')}</TableCell><TableCell>{tr('semesterGpa')}</TableCell><TableCell>{tr('cumulative')}</TableCell><TableCell>{tr('completedHours')}</TableCell><TableCell>{tr('standing')}</TableCell></TableRow></TableHead>
                <TableBody>
                  {(standing?.rows ?? []).map((r) => {
                    const tone = r.standing === 'GOOD' ? TONES.green : r.standing === 'PROBATION' || r.standing === 'REVIEW' ? TONES.red : TONES.blue;
                    return (
                      <TableRow key={r.studentId}>
                        <TableCell>{r.universityId}</TableCell><TableCell>{r.name}</TableCell><TableCell>{fmt(r.semesterGpa)}</TableCell><TableCell>{fmt(r.cumGpa)}</TableCell><TableCell>{r.earnedCredits}</TableCell>
                        <TableCell><Chip size="small" label={STANDING_LABELS[r.standing]} sx={{ fontWeight: 700, bgcolor: tone.soft, color: tone.main }} />{r.probationStreak > 0 && <Typography component="span" sx={{ fontSize: 11, marginInlineStart: 1 }}> {tr('consecutiveWarningSemester', { count: r.probationStreak })}</Typography>}</TableCell>
                      </TableRow>
                    );
                  })}
                  {(standing?.rows.length ?? 0) === 0 && <TableRow><TableCell colSpan={6} sx={{ color: universityColors.textSecondary }}>{tr('thereAreNoPublishedResultsFor')}</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Box>
          </Panel>
          <Typography sx={{ mt: 1, fontSize: 12, color: universityColors.textSecondary }}>{tr('theStandingIsForInformationOnly')}</Typography>
        </Box>
      )}
    </Box>
  );
}
