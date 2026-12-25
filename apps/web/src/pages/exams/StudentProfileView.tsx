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

const GENDER: Record<string, string> = { '1': 'ذكر', '2': 'أنثى', MALE: 'ذكر', FEMALE: 'أنثى', M: 'ذكر', F: 'أنثى' };
const day = (v: string | null) => (v ? new Date(v).toLocaleDateString('ar') : '');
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
      <IconButton size="small" aria-label={show ? 'إخفاء' : 'إظهار'} onClick={() => setShow((s) => !s)}>{show ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}</IconButton>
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
  const semStatus = (s: (typeof t.semesters)[number]) => (s.courses.every((x) => x.passed) ? { label: 'ناجح', ok: true } : { label: 'فيه رسوب', ok: false });

  const fields = [a.englishName, a.motherName, a.birthPlace, a.dateOfBirth, a.gender, a.nationality, ...(own ? [a.nationalId, a.phone, a.email] : [])];
  const completion = Math.round((fields.filter(Boolean).length / fields.length) * 100);

  return (
    <Box>
      {own && (
        <Box sx={{ mb: 2, maxWidth: 480, p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, borderRadius: '12px', bgcolor: completion >= 80 ? TONES.green.soft : TONES.gold.soft, border: `1px solid ${universityColors.border}` }}>
          <CheckCircleRoundedIcon sx={{ color: completion >= 80 ? TONES.green.main : TONES.gold.main }} />
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>نسبة اكتمال الملف الشخصي: {completion}%</Typography>
            <LinearProgress variant="determinate" value={completion} sx={{ mt: 0.5, height: 6, borderRadius: 3 }} />
          </Box>
        </Box>
      )}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Panel title="البيانات الشخصية" icon={<PersonRoundedIcon />} variant="navy">
          <Row label="الاسم الكامل">{a.name}</Row>
          <Row label="الاسم بالإنجليزية">{a.englishName || '—'}</Row>
          <Row label="اسم الأم">{a.motherName || '—'}</Row>
          <Row label="مكان الولادة">{a.birthPlace || '—'}</Row>
          <Row label="الجنس">{a.gender ? (GENDER[a.gender] ?? safeLabel(a.gender)) : '—'}</Row>
          <Row label="الجنسية">{a.nationality || '—'}</Row>
          {own && <Row label="الرقم الوطني"><Secret value={a.nationalId} /></Row>}
          {own && <Row label="تاريخ الميلاد"><Secret value={day(a.dateOfBirth)} /></Row>}
          {own && <Row label="رقم الهاتف"><Secret value={a.phone} /></Row>}
          {own && <Row label="البريد الجامعي"><Secret value={a.email} /></Row>}
          {!own && <Row label="تاريخ الميلاد">{day(a.dateOfBirth) || '—'}</Row>}
        </Panel>
        <Panel title="البيانات الأكاديمية" icon={<SchoolRoundedIcon />} variant="navy">
          <Row label="الرقم الجامعي"><span dir="ltr">{a.universityId}</span></Row>
          <Row label="الكلية">{c.college || '—'}</Row>
          <Row label="القسم">{c.department || '—'}</Row>
          <Row label="البرنامج الأكاديمي">{c.program || '—'}</Row>
          <Row label="الخطة الدراسية">{c.plan || '—'}</Row>
          <Row label="المستوى الدراسي">{c.level || '—'}</Row>
          <Row label="تاريخ القبول">{day(c.admissionDate) || '—'}</Row>
          <Row label="المشرف الأكاديمي">{c.advisor || '—'}</Row>
          <Row label="حالة الطالب"><Chip size="small" label={status} sx={{ fontWeight: 700, bgcolor: TONES.green.soft, color: TONES.green.main }} /></Row>
        </Panel>
      </Box>

      <Box sx={{ mt: 2 }}>
        <Panel title="المقررات الحالية" icon={<MenuBookRoundedIcon />} variant="navy" action={{ label: 'عرض جميع المقررات', to: '/student/schedule' }}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>المقرر</TableCell><TableCell>الرمز</TableCell><TableCell>الساعات</TableCell><TableCell>الشعبة</TableCell><TableCell>المدرس</TableCell><TableCell>الحالة</TableCell></TableRow></TableHead>
              <TableBody>
                {p.currentCourses.map((r) => (
                  <TableRow key={`${r.code}-${r.section}`}>
                    <TableCell>{r.name}</TableCell><TableCell>{shownCode(r.code) || '—'}</TableCell><TableCell>{r.credits}</TableCell><TableCell>{r.section}</TableCell><TableCell>{r.teacher ?? '—'}</TableCell>
                    <TableCell><Chip size="small" label="مسجّل" sx={{ fontWeight: 700, bgcolor: TONES.green.soft, color: TONES.green.main }} /></TableCell>
                  </TableRow>
                ))}
                {p.currentCourses.length === 0 && <TableRow><TableCell colSpan={6} sx={{ color: universityColors.textSecondary }}>لا توجد مقررات مسجّلة حالياً.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
      </Box>

      <Box sx={{ mt: 2 }}>
        <Panel title="السجل الدراسي" icon={<BarChartRoundedIcon />} variant="navy">
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '260px minmax(0, 1fr)' }, alignItems: 'start' }}>
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {[['المعدل الفصلي', last?.gpa ?? null], ['المعدل التراكمي', t.cumGpa]].map(([label, v]) => (
                <Box key={label as string} sx={{ p: 2, borderRadius: '14px', bgcolor: TONES.blue.soft, border: `1px solid ${universityColors.border}`, textAlign: 'center' }}>
                  <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{label as string}</Typography>
                  <Typography sx={{ fontSize: 32, fontWeight: 800, color: universityColors.navyDark }}>{fmt(v as number | null)}</Typography>
                </Box>
              ))}
              <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>الساعات المنجزة: <b>{t.earnedCredits}</b>. عند الإعادة تُحتسب أعلى علامة للمقرر.</Typography>
            </Box>
            <Box>
              <TextField select size="small" value={sem} onChange={(e) => setSem(e.target.value)} sx={{ mb: 1.5, minWidth: 240 }}>
                <MenuItem value="all">كل الفصول</MenuItem>
                {t.semesters.map((s) => <MenuItem key={s.semesterId} value={s.semesterId}>{s.name}</MenuItem>)}
              </TextField>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead><TableRow><TableCell>الفصل الدراسي</TableCell><TableCell>المعدل الفصلي</TableCell><TableCell>التراكمي</TableCell><TableCell>الحالة</TableCell></TableRow></TableHead>
                  <TableBody>
                    {shown.map((s) => {
                      const st = semStatus(s);
                      return (
                        <TableRow key={s.semesterId}>
                          <TableCell>{s.name}</TableCell><TableCell>{fmt(s.gpa)}</TableCell><TableCell>{fmt(s.cumGpa)}</TableCell>
                          <TableCell><Chip size="small" label={st.label} sx={{ fontWeight: 700, bgcolor: st.ok ? TONES.green.soft : TONES.red.soft, color: st.ok ? TONES.green.main : TONES.red.main }} /></TableCell>
                        </TableRow>
                      );
                    })}
                    {shown.length === 0 && <TableRow><TableCell colSpan={4} sx={{ color: universityColors.textSecondary }}>لا توجد نتائج منشورة بعد.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              {picked && (
                <Box sx={{ mt: 2, overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead><TableRow><TableCell>الرمز</TableCell><TableCell>المقرر</TableCell><TableCell>الساعات</TableCell><TableCell>العلامة</TableCell><TableCell>التقدير</TableCell><TableCell>النتيجة</TableCell></TableRow></TableHead>
                    <TableBody>
                      {picked.courses.map((x) => (
                        <TableRow key={x.code}>
                          <TableCell>{shownCode(x.code) || '—'}</TableCell><TableCell>{x.name}</TableCell><TableCell>{x.credits}</TableCell><TableCell>{x.score}</TableCell><TableCell>{x.label}</TableCell>
                          <TableCell sx={{ color: x.passed ? TONES.green.main : TONES.red.main, fontWeight: 700 }}>{x.passed ? 'ناجح' : 'راسب'}</TableCell>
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
      <Typography sx={{ mt: 2, fontSize: 12, color: universityColors.textSecondary }}>عرض غير رسمي للاطلاع — بتاريخ {new Date(t.generatedAt).toLocaleDateString('ar')}.</Typography>
    </Box>
  );
}
