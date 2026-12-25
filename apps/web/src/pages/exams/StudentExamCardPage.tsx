import { useEffect, useState } from 'react';
import { Box, Button, Chip, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { examsApi, type ExamCard } from '../../api/exams';
import { shownCode } from '../../api/courseCode';

export default function StudentExamCardPage() {
  const [card, setCard] = useState<ExamCard | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    examsApi.examCard().then((c) => { if (alive) setCard(c); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, []);
  return (
    <Box>
      <PageHeader icon={<BadgeRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">بطاقة الامتحان</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>أهليتك لدخول امتحانات مقرراتك الحالية.</Typography>
        </Box>
        {card && <Button variant="outlined" startIcon={<PrintRoundedIcon />} onClick={() => window.print()} sx={{ '@media print': { display: 'none' } }}>طباعة</Button>}
      </PageHeader>
      {err && <Alert severity="error">{err}</Alert>}
      {!card && !err ? <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box> : card && (
        <Panel title={`${card.student.name} — ${card.student.universityId}`}>
          <Box sx={{ p: 2 }}>
            {card.courses.length === 0 && <Alert severity="info">لا توجد مقررات مسجّلة بانتظار الامتحان.</Alert>}
            {card.courses.length > 0 && !card.allAllowed && <Alert severity="warning" sx={{ mb: 2 }}>أنت غير مؤهل لدخول بعض الامتحانات. راجع شؤون الطلاب أو قسم الامتحانات.</Alert>}
            {card.courses.length > 0 && (
              <Table size="small">
                <TableHead><TableRow><TableCell>المقرر</TableCell><TableCell>الشعبة</TableCell><TableCell>الفصل</TableCell><TableCell>الموعد</TableCell><TableCell>القاعة / المقعد</TableCell><TableCell>الأهلية</TableCell></TableRow></TableHead>
                <TableBody>
                  {card.courses.map((c) => (
                    <TableRow key={`${c.code}-${c.section}`}>
                      <TableCell>{c.name} {shownCode(c.code) && <Typography component="span" sx={{ fontSize: 12, color: universityColors.textSecondary }}>({c.code})</Typography>}</TableCell>
                      <TableCell>{c.section}</TableCell><TableCell>{c.semester}</TableCell>
                      <TableCell>{c.exam ? `${c.exam.title}: ${new Date(c.exam.date).toLocaleDateString('ar')} ${c.exam.startTime}–${c.exam.endTime}` : 'لم يُنشر بعد'}</TableCell>
                      <TableCell>{c.exam?.room ? `${c.exam.room} / ${c.exam.seat}` : '—'}</TableCell>
                      <TableCell>
                        <Chip size="small" label={c.allowed ? 'مسموح' : 'غير مسموح'} sx={{ fontWeight: 700, bgcolor: c.allowed ? TONES.green.soft : TONES.red.soft, color: c.allowed ? TONES.green.main : TONES.red.main }} />
                        {c.reasons.map((x) => <Typography key={x} sx={{ fontSize: 11, color: universityColors.textSecondary }}>{x}</Typography>)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Box>
        </Panel>
      )}
    </Box>
  );
}
