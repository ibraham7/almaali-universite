import { Box, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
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
          <Typography>البرنامج: <b>{t.student.program ?? '—'}</b></Typography>
          <Typography>المعدل التراكمي: <b>{fmt(t.cumGpa)}</b></Typography>
          <Typography>الساعات المنجزة: <b>{t.earnedCredits}</b></Typography>
          <Chip size="small" label={STANDING_LABELS[t.standing]} sx={{ fontWeight: 700, bgcolor: tone.soft, color: tone.main }} />
        </Box>
      </Panel>
      {t.semesters.length === 0 && <Typography sx={{ p: 2, color: universityColors.textSecondary }}>لا توجد نتائج منشورة بعد.</Typography>}
      {t.semesters.map((s) => (
        <Box key={s.semesterId} sx={{ mt: 2, breakInside: 'avoid' }}>
          <Panel title={`${s.name} — معدل الفصل ${fmt(s.gpa)} | التراكمي ${fmt(s.cumGpa)}`}>
            <Table size="small">
              <TableHead><TableRow><TableCell>الرمز</TableCell><TableCell>المقرر</TableCell><TableCell>الساعات</TableCell><TableCell>العلامة</TableCell><TableCell>التقدير</TableCell><TableCell>النتيجة</TableCell></TableRow></TableHead>
              <TableBody>
                {s.courses.map((c) => (
                  <TableRow key={c.code}>
                    <TableCell>{shownCode(c.code) || '—'}</TableCell><TableCell>{c.name}</TableCell><TableCell>{c.credits}</TableCell><TableCell>{c.score}</TableCell><TableCell>{c.label}</TableCell>
                    <TableCell sx={{ color: c.passed ? TONES.green.main : TONES.red.main, fontWeight: 700 }}>{c.passed ? 'ناجح' : 'راسب'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </Box>
      ))}
      <Typography sx={{ mt: 2, fontSize: 12, color: universityColors.textSecondary }}>كشف غير رسمي للاطلاع — بتاريخ {new Date(t.generatedAt).toLocaleDateString('ar')}. عند الإعادة تُحتسب أعلى علامة للمقرر في المعدل التراكمي.</Typography>
    </Box>
  );
}
