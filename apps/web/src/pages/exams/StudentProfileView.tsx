import { tr } from './i18n';
import Alert from '../../components/FeedbackAlert';
import { locale, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Chip, IconButton, LinearProgress, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { STUDENT_STATUS_LABEL } from '../../api/students';
import type { StudentProfile } from '../../api/exams';
import { safeLabel } from '../../api/safeLabel';
import { shownCode } from '../../api/courseCode';

const GENDER: Record<string, string> = { '1': tr('male'), '2': tr('female'), MALE: tr('male'), FEMALE: tr('female'), M: tr('male'), F: tr('female') };
const day = (v: string | null) => (v ? new Date(v).toLocaleDateString(locale('ar')) : '');
const fmt = (n: number | null) => (n == null ? '—' : n.toFixed(2));
const mask = (v: string) => (v.includes('@') ? `${'*'.repeat(Math.min(8, v.split('@')[0].length))}@${v.split('@')[1].replace(/[^.]/g, '*')}` : '*'.repeat(Math.max(6, Math.min(12, v.length))));

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1.1, borderBottom: `1px solid ${universityColors.border}`, '&:last-of-type': { borderBottom: 'none' } }}>
      <Typography sx={{ width: { xs: 110, sm: 150 }, flexShrink: 0, fontSize: 13, color: universityColors.textSecondary }}>{label}</Typography>
      <Box sx={{ flex: 1, minWidth: 0, fontWeight: 700, color: universityColors.navyDark, wordBreak: 'break-word' }}>{children}</Box>
    </Box>
  );
}

// حقل حساس: يظهر مخفياً بنجوم مع زر إظهار.
function Secret({ value }: { value: string | null | undefined }) {
  const [show, setShow] = useState(false);
  if (!value) return <>—</>;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <span dir="ltr">{show ? value : mask(value)}</span>
      <IconButton size="small" aria-label={show ? tr('hide') : tr('show')} onClick={() => setShow((s) => !s)}>{show ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}</IconButton>
    </Box>
  );
}

export default function StudentProfileView({ p }: { p: StudentProfile }) {
  const { personal: a, academic: c, transcript: t } = p;
  const own = 'nationalId' in a;
  const status = (STUDENT_STATUS_LABEL as Record<string, string>)[c.status] ?? safeLabel(c.status);
  const [sem, setSem] = useState('all');
  const last = t.semesters[t.semesters.length - 1];
  const shown = sem === 'all' ? t.semesters : t.semesters.filter((s) => s.semesterId === sem);
  const picked = sem === 'all' ? null : t.semesters.find((s) => s.semesterId === sem) ?? null;
  const semStatus = (s: (typeof t.semesters)[number]) => (s.courses.every((x) => x.passed) ? { label: tr('passed2'), ok: true } : { label: tr('hasFailures'), ok: false });

  const fields = [a.englishName, a.motherName, a.birthPlace, a.dateOfBirth, a.gender, a.nationality, ...(own ? [a.nationalId, a.phone, a.email] : [])];
  const completion = Math.round((fields.filter(Boolean).length / fields.length) * 100);

  return (
    <Box>
      {own && (
        <Box sx={{ mb: 2, maxWidth: 480, p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, borderRadius: '12px', bgcolor: completion >= 80 ? TONES.green.soft : TONES.gold.soft, border: `1px solid ${universityColors.border}` }}>
          <CheckCircleRoundedIcon sx={{ color: completion >= 80 ? TONES.green.main : TONES.gold.main }} />
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{tr('profileCompletion', { completion })}</Typography>
            <LinearProgress variant="determinate" value={completion} sx={{ mt: 0.5, height: 6, borderRadius: 3 }} />
          </Box>
        </Box>
      )}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Panel title={tr('personalData')} icon={<PersonRoundedIcon />} variant="navy">
          <Row label={tr('fullName')}>{a.name}</Row>
          <Row label={tr('nameInEnglish')}>{a.englishName || '—'}</Row>
          <Row label={tr('mothersName')}>{a.motherName || '—'}</Row>
          <Row label={tr('placeOfBirth')}>{tTerm(a.birthPlace) || '—'}</Row>
          <Row label={tr('gender')}>{a.gender ? (GENDER[a.gender] ?? tTerm(safeLabel(a.gender))) : '—'}</Row>
          <Row label={tr('nationality')}>{tTerm(a.nationality) || '—'}</Row>
          {own && <Row label={tr('nationalIdNumber')}><Secret value={a.nationalId} /></Row>}
          {own && <Row label={tr('dateOfBirth')}><Secret value={day(a.dateOfBirth)} /></Row>}
          {own && <Row label={tr('phoneNumber')}><Secret value={a.phone} /></Row>}
          {own && <Row label={tr('universityEmail')}><Secret value={a.email} /></Row>}
          {!own && <Row label={tr('dateOfBirth')}>{day(a.dateOfBirth) || '—'}</Row>}
        </Panel>
        <Panel title={tr('academicDetails')} icon={<SchoolRoundedIcon />} variant="navy">
          <Row label={tr('universityId')}><span dir="ltr">{a.universityId}</span></Row>
          <Row label={tr('college')}>{c.college || '—'}</Row>
          <Row label={tr('department')}>{tTerm(c.department) || '—'}</Row>
          <Row label={tr('academicProgram')}>{tTerm(c.program) || '—'}</Row>
          <Row label={tr('studyPlan')}>{c.plan || '—'}</Row>
          <Row label={tr('studyLevel')}>{tTerm(c.level) || '—'}</Row>
          <Row label={tr('admissionDate')}>{day(c.admissionDate) || '—'}</Row>
          <Row label={tr('academicSupervisor')}>{c.advisor || '—'}</Row>
          <Row label={tr('studentStatus')}><Chip size="small" label={status} sx={{ fontWeight: 700, bgcolor: TONES.green.soft, color: TONES.green.main }} /></Row>
        </Panel>
      </Box>

      <Box sx={{ mt: 2 }}>
        <Panel title={tr('currentCourses')} icon={<MenuBookRoundedIcon />} variant="navy" action={{ label: tr('viewAllCourses'), to: '/student/schedule' }}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>{tr('course')}</TableCell><TableCell>{tr('code')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('section')}</TableCell><TableCell>{tr('instructor4')}</TableCell><TableCell>{tr('status')}</TableCell></TableRow></TableHead>
              <TableBody>
                {p.currentCourses.map((r) => (
                  <TableRow key={`${r.code}-${r.section}`}>
                    <TableCell>{r.name}</TableCell><TableCell>{shownCode(r.code) || '—'}</TableCell><TableCell>{r.credits}</TableCell><TableCell>{r.section}</TableCell><TableCell>{r.teacher ?? '—'}</TableCell>
                    <TableCell><Chip size="small" label={tr('registered2')} sx={{ fontWeight: 700, bgcolor: TONES.green.soft, color: TONES.green.main }} /></TableCell>
                  </TableRow>
                ))}
                {p.currentCourses.length === 0 && <TableRow><TableCell colSpan={6} sx={{ color: universityColors.textSecondary }}>{tr('thereAreNoRegisteredCoursesAt')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
      </Box>

      <Box sx={{ mt: 2 }}>
        <Panel title={tr('studyRecord')} icon={<BarChartRoundedIcon />} variant="navy">
          {t.marksHidden && <Alert inline severity="warning" sx={{ mb: 2 }}>{t.marksHidden}</Alert>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '260px minmax(0, 1fr)' }, alignItems: 'start' }}>
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {[[tr('semesterGpa2'), last?.gpa ?? null], [tr('cumulativeGpa'), t.cumGpa]].map(([label, v]) => (
                <Box key={label as string} sx={{ p: 2, borderRadius: '14px', bgcolor: TONES.blue.soft, border: `1px solid ${universityColors.border}`, textAlign: 'center' }}>
                  <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{label as string}</Typography>
                  <Typography sx={{ fontSize: 32, fontWeight: 800, color: universityColors.navyDark }}>{fmt(v as number | null)}</Typography>
                </Box>
              ))}
              <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tr('completedHours2')} <b>{t.earnedCredits ?? '—'}</b>{tr('whenACourseIsRepeatedThe')}</Typography>
            </Box>
            <Box>
              <TextField select size="small" value={sem} onChange={(e) => setSem(e.target.value)} sx={{ mb: 1.5, minWidth: 240 }}>
                <MenuItem value="all">{tr('allSemesters')}</MenuItem>
                {t.semesters.map((s) => <MenuItem key={s.semesterId} value={s.semesterId}>{tTerm(s.name)}</MenuItem>)}
              </TextField>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead><TableRow><TableCell>{tr('semester')}</TableCell><TableCell>{tr('semesterGpa2')}</TableCell><TableCell>{tr('cumulative')}</TableCell><TableCell>{tr('status')}</TableCell></TableRow></TableHead>
                  <TableBody>
                    {shown.map((s) => {
                      const st = semStatus(s);
                      return (
                        <TableRow key={s.semesterId}>
                          <TableCell>{tTerm(s.name)}</TableCell><TableCell>{fmt(s.gpa)}</TableCell><TableCell>{fmt(s.cumGpa)}</TableCell>
                          <TableCell><Chip size="small" label={st.label} sx={{ fontWeight: 700, bgcolor: st.ok ? TONES.green.soft : TONES.red.soft, color: st.ok ? TONES.green.main : TONES.red.main }} /></TableCell>
                        </TableRow>
                      );
                    })}
                    {shown.length === 0 && <TableRow><TableCell colSpan={4} sx={{ color: universityColors.textSecondary }}>{tr('thereAreNoPublishedResultsYet')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              {picked && (
                <Box sx={{ mt: 2, overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead><TableRow><TableCell>{tr('code')}</TableCell><TableCell>{tr('course')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('grade')}</TableCell><TableCell>{tr('rating')}</TableCell><TableCell>{tr('result')}</TableCell></TableRow></TableHead>
                    <TableBody>
                      {picked.courses.map((x) => (
                        <TableRow key={x.code}>
                          <TableCell>{shownCode(x.code) || '—'}</TableCell><TableCell>{x.name}</TableCell><TableCell>{x.credits}</TableCell><TableCell>{x.score}</TableCell><TableCell>{tTerm(x.label)}</TableCell>
                          <TableCell sx={{ color: x.passed ? TONES.green.main : TONES.red.main, fontWeight: 700 }}>{x.passed ? tr('passed2') : tr('failed')}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </Box>
          </Box>
        </Panel>
      </Box>
      <Typography sx={{ mt: 2, fontSize: 12, color: universityColors.textSecondary }}>{tr('unofficialViewForInformationOn', { v0: new Date(t.generatedAt).toLocaleDateString(locale('ar')) })}</Typography>
    </Box>
  );
}
