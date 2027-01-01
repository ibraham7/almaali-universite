import { tr } from './i18n';
import { locale, tTerm } from '../../i18n';
import { Box, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { STANDING_LABELS, type Transcript } from '../../api/exams';
import { shownCode } from '../../api/courseCode';

const fmt = (n: number | null) => (n == null ? '—' : n.toFixed(2));

export default function TranscriptView({ t }: { t: Transcript }) {
  const tone = t.standing === 'GOOD' ? TONES.green : t.standing === 'PROBATION' || t.standing === 'REVIEW' ? TONES.red : TONES.blue;
  return (
    <Box>
      <Panel title={`${t.student.name} — ${t.student.universityId}`}>
        <Box sx={{ p: 2, display: 'flex', gap: 3, flexWrap: 'wrap', alignItems: 'center' }}>
          <Typography>{tr('program')} <b>{tTerm(t.student.program) ?? '—'}</b></Typography>
          <Typography>{tr('cumulativeGpa2')} <b>{fmt(t.cumGpa)}</b></Typography>
          <Typography>{tr('completedHours2')} <b>{t.earnedCredits ?? '—'}</b></Typography>
          {t.standing && <Chip size="small" label={STANDING_LABELS[t.standing]} sx={{ fontWeight: 700, bgcolor: tone.soft, color: tone.main }} />}
        </Box>
      </Panel>
      {t.marksHidden && <Alert inline severity="warning" sx={{ mt: 2 }}>{t.marksHidden}</Alert>}
      {!t.marksHidden && t.semesters.length === 0 && <Typography sx={{ p: 2, color: universityColors.textSecondary }}>{tr('thereAreNoPublishedResultsYet')}</Typography>}
      {t.semesters.map((s) => (
        <Box key={s.semesterId} sx={{ mt: 2, breakInside: 'avoid' }}>
          <Panel title={tr('semesterGpaCumulative', { name: tTerm(s.name), gpa: fmt(s.gpa), cumGpa: fmt(s.cumGpa) })}>
            <Table size="small">
              <TableHead><TableRow><TableCell>{tr('code')}</TableCell><TableCell>{tr('course')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('grade')}</TableCell><TableCell>{tr('rating')}</TableCell><TableCell>{tr('result')}</TableCell></TableRow></TableHead>
              <TableBody>
                {s.courses.map((c) => (
                  <TableRow key={c.code}>
                    <TableCell>{shownCode(c.code) || '—'}</TableCell><TableCell>{c.name}</TableCell><TableCell>{c.credits}</TableCell><TableCell>{c.score}</TableCell><TableCell>{tTerm(c.label)}</TableCell>
                    <TableCell sx={{ color: c.passed ? TONES.green.main : TONES.red.main, fontWeight: 700 }}>{c.passed ? tr('passed2') : tr('failed')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </Box>
      ))}
      <Typography sx={{ mt: 2, fontSize: 12, color: universityColors.textSecondary }}>{tr('unofficialTranscriptForInformationOnWhen', { v0: new Date(t.generatedAt).toLocaleDateString(locale('ar')) })}</Typography>
    </Box>
  );
}
