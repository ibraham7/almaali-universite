import { Box, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { Panel } from '../../components/dashboard/DashboardKit';
import { universityColors } from '../../theme/theme';
import type { StudentProfile } from '../../api/exams';
import { STUDENT_STATUS_LABEL } from '../../api/students';
import TranscriptView from './TranscriptView';

const GENDER: Record<string, string> = { '1': 'ذكر', '2': 'أنثى', MALE: 'ذكر', FEMALE: 'أنثى', M: 'ذكر', F: 'أنثى' };
const day = (v: string | null) => (v ? new Date(v).toLocaleDateString('ar') : '—');

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{label}</Typography>
      <Typography sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{value || '—'}</Typography>
    </Box>
  );
}

const grid = { p: 2, display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 } as const;

export default function StudentProfileView({ p }: { p: StudentProfile }) {
  const { personal: a, academic: c } = p;
  const status = (STUDENT_STATUS_LABEL as Record<string, string>)[c.status] ?? c.status;
  return (
    <Box>
      <Panel title="البيانات الشخصية">
        <Box sx={grid}>
          <Field label="الاسم" value={a.name} />
          <Field label="الاسم بالإنجليزية" value={a.englishName} />
          <Field label="الرقم الجامعي" value={a.universityId} />
          <Field label="اسم الأم" value={a.motherName} />
          <Field label="مكان الولادة" value={a.birthPlace} />
          <Field label="تاريخ الولادة" value={day(a.dateOfBirth)} />
          <Field label="الجنس" value={a.gender ? (GENDER[a.gender] ?? a.gender) : null} />
          <Field label="الجنسية" value={a.nationality} />
          {'nationalId' in a && <Field label="الرقم الوطني" value={a.nationalId} />}
          {'phone' in a && <Field label="الهاتف" value={a.phone} />}
          {'email' in a && <Field label="البريد الجامعي" value={a.email} />}
        </Box>
      </Panel>
      <Box sx={{ mt: 2 }}>
        <Panel title="البيانات الأكاديمية">
          <Box sx={grid}>
            <Box><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>حالة الطالب</Typography><Chip size="small" label={status} sx={{ fontWeight: 700 }} /></Box>
            <Field label="الكلية" value={c.college} />
            <Field label="القسم" value={c.department} />
            <Field label="البرنامج" value={c.program} />
            <Field label="الخطة الدراسية" value={c.plan} />
            <Field label="تاريخ القبول" value={day(c.admissionDate)} />
            <Field label="المشرف الأكاديمي" value={c.advisor} />
          </Box>
        </Panel>
      </Box>
      <Box sx={{ mt: 2 }}>
        <Panel title="المقررات الحالية">
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>الرمز</TableCell><TableCell>المقرر</TableCell><TableCell>الساعات</TableCell><TableCell>الشعبة</TableCell><TableCell>الفصل</TableCell><TableCell>المدرس</TableCell></TableRow></TableHead>
              <TableBody>
                {p.currentCourses.map((r) => (
                  <TableRow key={`${r.code}-${r.section}`}><TableCell>{r.code}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.credits}</TableCell><TableCell>{r.section}</TableCell><TableCell>{r.semester}</TableCell><TableCell>{r.teacher ?? '—'}</TableCell></TableRow>
                ))}
                {p.currentCourses.length === 0 && <TableRow><TableCell colSpan={6} sx={{ color: universityColors.textSecondary }}>لا توجد مقررات مسجّلة حالياً.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
      </Box>
      <Typography sx={{ mt: 3, mb: 1, fontWeight: 800 }}>السجل الدراسي</Typography>
      <TranscriptView t={p.transcript} />
    </Box>
  );
}
