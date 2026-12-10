import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import BuildRoundedIcon from '@mui/icons-material/BuildRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import { PageHeader, Panel, PanelGrid, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';

// تصميم «ملف صلاحيات المستخدم» (واجهة فقط ببيانات تجريبية، بدون ربط بالخادم).
const EFFECTIVE = [
  { name: 'عرض بيانات الطلاب', src: 'دور: موظف التسجيل' }, { name: 'إدارة طلبات التسجيل', src: 'دور: موظف التسجيل' },
  { name: 'إدارة الامتحانات', src: 'دور: مسؤول الامتحانات' }, { name: 'إصدار التقارير', src: 'دور: مسؤول الامتحانات' },
  { name: 'اعتماد طلبات التسجيل', src: 'تفويض من سارة أحمد' },
];
const ROLES = [
  { name: 'موظف التسجيل', scope: 'كلية الهندسة', from: '01/01/2025', to: 'مفتوح' },
  { name: 'مسؤول شؤون الامتحانات', scope: 'كلية الهندسة', from: '01/01/2025', to: 'مفتوح' },
];
const CHANGES = [
  { t: 'تمت إضافة دور مسؤول شؤون الامتحانات', by: 'بشرى عمر المحمد', at: '10/12/2026 – 09:20', c: universityColors.blue },
  { t: 'تم منح صلاحية إصدار التقارير', by: 'أحمد محمد', at: '08/12/2026 – 04:15', c: universityColors.green },
  { t: 'انتهاء تفويض مؤقت', by: 'النظام (تلقائي)', at: '01/12/2026 – 12:00', c: '#9AA7B4' },
];

export default function AccessUserProfilePage() {
  return (
    <Box dir="rtl" sx={{ width: '100%' }}>
      <PageHeader icon={<PersonRoundedIcon />} tone="blue">
        <Box>
          <Typography variant="h4" component="h1">ملف صلاحيات المستخدم</Typography>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>الصلاحيات الفعلية للمستخدم ومصدر كل صلاحية.</Typography>
        </Box>
        <Button component={RouterLink} to="/access" startIcon={<ArrowBackRoundedIcon />} variant="outlined" sx={{ borderRadius: '10px' }}>العودة للأدوار</Button>
      </PageHeader>

      <Alert severity="info" sx={{ mb: 2 }}>نسخة تصميمية: البيانات تجريبية والأزرار غير مربوطة بالخادم بعد.</Alert>

      <Paper elevation={0} sx={{ p: { xs: 2, md: 2.5 }, mb: 2, borderRadius: '16px', border: `1px solid ${universityColors.border}`, display: 'grid', gap: 2, alignItems: 'center', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.4fr) repeat(3, minmax(0,1fr))' } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75 }}>
          <Box sx={{ width: 64, height: 64, borderRadius: '50%', bgcolor: TONES.blue.soft, color: TONES.blue.main, display: 'grid', placeItems: 'center', fontSize: 28, fontWeight: 800 }}>أ</Box>
          <Box><Typography sx={{ fontSize: 20, fontWeight: 800, color: universityColors.navyDark }}>أحمد محمد الأحمد</Typography><Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>موظف تسجيل – قسم التسجيل</Typography></Box>
        </Box>
        {[{ l: 'تاريخ الإسناد', v: '01/01/2025' }, { l: 'النطاق الإداري', v: 'كلية الهندسة' }, { l: 'آخر دخول', v: '10/12/2026 – 09:15' }].map((x) => (
          <Box key={x.l}><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{x.l}</Typography><Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{x.v}</Typography></Box>
        ))}
      </Paper>

      <StatRow>
        <StatTile label="الأدوار المسندة" value={2} icon={<VerifiedUserRoundedIcon />} tone="blue" />
        <StatTile label="الصلاحيات الفعلية" value={48} icon={<BuildRoundedIcon />} tone="navy" />
        <StatTile label="التفويضات السارية" value={1} icon={<SwapHorizRoundedIcon />} tone="green" />
        <StatTile label="تنبيهات مهمة" value={1} icon={<ReportProblemRoundedIcon />} tone="gold" />
      </StatRow>

      <PanelGrid>
        <Panel title="الصلاحيات الفعلية" icon={<VerifiedUserRoundedIcon />}>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary, mb: 1.5 }}>مجموع الصلاحيات الممنوحة من جميع الأدوار مع مراعاة النطاق والقيود. تظهر عند كل صلاحية جهة منحها.</Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {EFFECTIVE.map((e) => (
              <Chip key={e.name} label={<Box component="span">{e.name}<Box component="span" sx={{ display: 'block', fontSize: 10.5, opacity: 0.7 }}>{e.src}</Box></Box>} sx={{ height: 'auto', py: 0.5, bgcolor: TONES.green.soft, color: TONES.green.main, fontWeight: 700, '& .MuiChip-label': { whiteSpace: 'normal' } }} />
            ))}
            <Chip label="+ 43 صلاحية أخرى" variant="outlined" sx={{ fontWeight: 700 }} />
          </Stack>
        </Panel>

        <Panel title="الأدوار المسندة" icon={<SchoolRoundedIcon />}>
          <Stack spacing={1.25}>
            {ROLES.map((r) => (
              <Paper key={r.name} elevation={0} sx={{ p: 1.5, border: `1px solid ${universityColors.border}`, borderRadius: '12px', display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                <Box sx={{ width: 42, height: 42, borderRadius: '12px', bgcolor: TONES.blue.soft, color: TONES.blue.main, display: 'grid', placeItems: 'center' }}><SchoolRoundedIcon /></Box>
                <Box sx={{ flex: 1, minWidth: 160 }}><Typography sx={{ fontWeight: 800, fontSize: 14.5 }}>{r.name}</Typography><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>النطاق: {r.scope}</Typography></Box>
                <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>من {r.from} · إلى {r.to}</Typography>
                <Chip size="small" label="نشط" sx={{ bgcolor: TONES.green.soft, color: TONES.green.main, fontWeight: 700 }} />
              </Paper>
            ))}
          </Stack>
        </Panel>

        <Panel title="التفويضات الحالية" icon={<ScheduleRoundedIcon />}>
          <Alert severity="success" icon={<ScheduleRoundedIcon />} sx={{ fontSize: 13 }}>
            <b>تفويض مؤقت لاعتماد طلبات التسجيل</b><br />من الموظفة: سارة أحمد · ينتهي في 31/12/2026
          </Alert>
          <Button size="small" endIcon={<ArrowBackRoundedIcon />} sx={{ mt: 1.5 }}>إدارة التفويضات</Button>
        </Panel>

        <Panel title="القيود والتنبيهات" icon={<ReportProblemRoundedIcon />}>
          <Alert severity="warning" sx={{ fontSize: 13 }} action={<Button size="small" color="inherit">عرض التفاصيل</Button>}>
            تعارض صلاحيات يحتاج مراجعة: الجمع بين إدخال الدرجات واعتمادها.
          </Alert>
        </Panel>

        <Panel title="سجل التغييرات الأخيرة" icon={<HistoryRoundedIcon />}>
          <Stack spacing={1.5}>
            {CHANGES.map((c) => (
              <Box key={c.t} sx={{ display: 'flex', gap: 1.25 }}>
                <Box sx={{ mt: 0.7, width: 10, height: 10, borderRadius: '50%', bgcolor: c.c, flexShrink: 0 }} />
                <Box><Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{c.t}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>من قبل: {c.by} · {c.at}</Typography></Box>
              </Box>
            ))}
          </Stack>
          <Button size="small" endIcon={<ArrowBackRoundedIcon />} sx={{ mt: 1.5 }}>عرض كل السجل</Button>
        </Panel>
      </PanelGrid>

      <Stack direction="row" spacing={1.5} sx={{ mt: 2.5 }}>
        <Button variant="contained" startIcon={<EditRoundedIcon />} sx={{ borderRadius: '10px', px: 3 }}>تعديل الصلاحيات</Button>
        <Button variant="outlined" startIcon={<PrintRoundedIcon />} sx={{ borderRadius: '10px', px: 3 }}>طباعة التقرير</Button>
      </Stack>
    </Box>
  );
}
