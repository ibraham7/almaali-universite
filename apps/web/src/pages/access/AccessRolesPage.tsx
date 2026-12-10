import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, Collapse, FormControlLabel, InputAdornment, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import { PageHeader, Panel, PanelGrid, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors, type Tone } from '../../theme/theme';
import { SAMPLE_DELEGATIONS, SAMPLE_LOG, SAMPLE_PERMISSION_GROUPS, SAMPLE_ROLES, SAMPLE_SELECTED } from './accessSample';

// تصميم لوحة «إدارة الأدوار والصلاحيات» (واجهة فقط ببيانات تجريبية، بدون ربط بالخادم).
function StatusChip({ active }: { active: boolean }) {
  return <Chip size="small" label={active ? 'نشط' : 'معطّل'} sx={{ fontWeight: 700, bgcolor: active ? TONES.green.soft : '#F1F3F5', color: active ? TONES.green.main : universityColors.textSecondary }} />;
}

export default function AccessRolesPage() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(SAMPLE_ROLES[0].id);
  const [checked, setChecked] = useState<Set<string>>(new Set(SAMPLE_SELECTED));
  const [open, setOpen] = useState<string | null>(SAMPLE_PERMISSION_GROUPS[0].module);
  const [permQ, setPermQ] = useState('');

  const roles = useMemo(() => SAMPLE_ROLES.filter((r) => (status === 'all' || (status === 'active') === r.active) && (!q.trim() || `${r.name} ${r.description}`.includes(q.trim()))), [q, status]);
  const role = SAMPLE_ROLES.find((r) => r.id === selected) ?? SAMPLE_ROLES[0];
  const total = SAMPLE_PERMISSION_GROUPS.reduce((n, g) => n + g.items.length, 0);

  const toggle = (key: string) => setChecked((cur) => { const next = new Set(cur); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  return (
    <Box dir="rtl" sx={{ width: '100%' }}>
      <PageHeader icon={<AdminPanelSettingsRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h4" component="h1">إدارة الأدوار والصلاحيات</Typography>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>إدارة الأدوار الوظيفية، وتوزيع الصلاحيات، وتتبع التفويضات والتعارضات.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddRoundedIcon />} sx={{ borderRadius: '10px', px: 3 }}>إنشاء دور جديد</Button>
      </PageHeader>

      <Alert severity="info" sx={{ mb: 2 }}>نسخة تصميمية: البيانات تجريبية والأزرار غير مربوطة بالخادم بعد.</Alert>

      <StatRow>
        <StatTile label="الأدوار الوظيفية" value={24} hint="دور نشط" icon={<GroupsRoundedIcon />} tone="blue" />
        <StatTile label="الصلاحيات" value={186} hint="صلاحية معرّفة" icon={<KeyRoundedIcon />} tone="green" />
        <StatTile label="التفويضات النشطة" value={7} hint="تفويض جارٍ" icon={<ScheduleRoundedIcon />} tone="gold" />
        <StatTile label="تعارضات الصلاحيات" value={3} hint="تحتاج مراجعة" icon={<ReportProblemRoundedIcon />} tone="red" />
      </StatRow>

      <PanelGrid>
        <Panel title="قائمة الأدوار الوظيفية" icon={<GroupsRoundedIcon />}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1.5 }}>
            <TextField size="small" placeholder="بحث في الأدوار..." value={q} onChange={(e) => setQ(e.target.value)} fullWidth slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
            <TextField size="small" select value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 130 }}>
              <MenuItem value="all">كل الحالات</MenuItem><MenuItem value="active">نشط</MenuItem><MenuItem value="inactive">معطّل</MenuItem>
            </TextField>
          </Stack>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow>{['الدور الوظيفي', 'نطاق الإسناد الشائع', 'المستخدمون', 'الحالة'].map((h) => <TableCell key={h} sx={{ fontWeight: 800, color: universityColors.textSecondary, whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {roles.map((r) => (
                  <TableRow key={r.id} hover selected={r.id === selected} onClick={() => setSelected(r.id)} sx={{ cursor: 'pointer' }}>
                    <TableCell sx={{ fontWeight: 700, color: universityColors.navyDark }}>{r.name}</TableCell>
                    <TableCell>{r.scope}</TableCell>
                    <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>{r.users}</TableCell>
                    <TableCell><StatusChip active={r.active} /></TableCell>
                  </TableRow>
                ))}
                {!roles.length && <TableRow><TableCell colSpan={4} align="center" sx={{ color: universityColors.textSecondary, py: 3 }}>لا توجد أدوار مطابقة.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
          <Typography sx={{ mt: 1.5, fontSize: 12, color: universityColors.textSecondary }}>عرض {roles.length} من 24 دور</Typography>
        </Panel>

        <Panel title="إنشاء / تعديل دور وظيفي" icon={<AdminPanelSettingsRoundedIcon />}>
          <Stack spacing={1.5}>
            <TextField size="small" label="اسم الدور" value={role.name} slotProps={{ htmlInput: { readOnly: true } }} fullWidth />
            <TextField size="small" label="وصف الدور" value={role.description} multiline minRows={2} slotProps={{ htmlInput: { readOnly: true } }} fullWidth />
            <Typography sx={{ fontWeight: 800, fontSize: 14, color: universityColors.navyDark }}>الصلاحيات المرتبطة بالدور <Box component="span" sx={{ color: universityColors.textSecondary, fontWeight: 600 }}>({checked.size} من {total})</Box></Typography>
            <TextField size="small" placeholder="ابحث في السجل المركزي للصلاحيات..." value={permQ} onChange={(e) => setPermQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
            <Box sx={{ maxHeight: 300, overflowY: 'auto', border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
              {SAMPLE_PERMISSION_GROUPS.map((g) => {
                const items = g.items.filter((i) => !permQ.trim() || i.name.includes(permQ.trim()));
                if (!items.length) return null;
                const count = g.items.filter((i) => checked.has(i.key)).length;
                const isOpen = open === g.module || Boolean(permQ.trim());
                return (
                  <Box key={g.module} sx={{ borderBottom: `1px solid ${universityColors.border}`, '&:last-child': { borderBottom: 0 } }}>
                    <Box onClick={() => setOpen(isOpen && !permQ.trim() ? null : g.module)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1, cursor: 'pointer', '&:hover': { bgcolor: '#F7F9FC' } }}>
                      <ExpandMoreRoundedIcon sx={{ fontSize: 20, transform: isOpen ? 'none' : 'rotate(90deg)', transition: '.2s', color: universityColors.textSecondary }} />
                      <Typography sx={{ flex: 1, fontWeight: 700, fontSize: 13.5 }}>{g.module}</Typography>
                      <Chip size="small" label={`${count}/${g.items.length}`} sx={{ bgcolor: TONES.blue.soft, color: TONES.blue.main, fontWeight: 700 }} />
                    </Box>
                    <Collapse in={isOpen}>
                      <Box sx={{ px: 2, pb: 1, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
                        {items.map((i) => (
                          <FormControlLabel key={i.key} control={<Checkbox size="small" checked={checked.has(i.key)} onChange={() => toggle(i.key)} />}
                            label={<Typography sx={{ fontSize: 13 }}>{i.name}{i.sensitive && <Chip size="small" label="حساسة" sx={{ ms: 0.75, height: 18, fontSize: 10.5, bgcolor: TONES.red.soft, color: TONES.red.main, fontWeight: 700 }} />}</Typography>} />
                        ))}
                      </Box>
                    </Collapse>
                  </Box>
                );
              })}
            </Box>
            <Alert severity="warning" icon={<SwapHorizRoundedIcon />} sx={{ fontSize: 12.5 }}>قبل الحفظ تظهر قائمة المستخدمين المتأثرين ({role.users} مستخدم) لمراجعتها واعتمادها.</Alert>
            <Stack direction="row" spacing={1}><Button variant="contained" sx={{ borderRadius: '10px' }}>حفظ الدور</Button><Button variant="outlined" sx={{ borderRadius: '10px' }}>إلغاء</Button></Stack>
          </Stack>
        </Panel>

        <Panel title="إسناد الأدوار للمستخدم" icon={<PersonRoundedIcon />}>
          <Stack spacing={1.5}>
            <Alert severity="info" sx={{ fontSize: 12.5 }}>يمكن للمستخدم الواحد امتلاك أكثر من دور، وتُجمع صلاحياته الفعلية من كل أدواره مع مراعاة النطاق والتعارضات.</Alert>
            <TextField size="small" select label="المستخدم" defaultValue="u1" fullWidth><MenuItem value="u1">أحمد محمد علي</MenuItem><MenuItem value="u2">سارة أحمد</MenuItem></TextField>
            {[{ r: 'موظف التسجيل', s: 'كلية الهندسة' }, { r: 'مسؤول الامتحانات', s: 'كلية الهندسة' }].map((a) => (
              <Paper key={a.r} elevation={0} sx={{ p: 1.5, border: `1px solid ${universityColors.border}`, borderRadius: '12px', display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{a.r}</Typography><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>النطاق: {a.s}</Typography></Box>
                <StatusChip active />
              </Paper>
            ))}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField size="small" select label="الدور" defaultValue="" fullWidth>{SAMPLE_ROLES.map((r) => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}</TextField>
              <TextField size="small" select label="النطاق" defaultValue="college" fullWidth><MenuItem value="uni">الجامعة</MenuItem><MenuItem value="college">كلية</MenuItem><MenuItem value="dept">قسم</MenuItem><MenuItem value="prog">برنامج</MenuItem></TextField>
            </Stack>
            <Stack direction="row" spacing={1}><Button variant="contained" startIcon={<AddRoundedIcon />} sx={{ borderRadius: '10px' }}>حفظ الإسناد</Button><Button component={RouterLink} to="/access/profile" variant="outlined" sx={{ borderRadius: '10px' }}>عرض ملف الصلاحيات</Button></Stack>
          </Stack>
        </Panel>

        <Panel title="التفويضات المؤقتة" icon={<ScheduleRoundedIcon />}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow>{['المفوَّض له', 'الصلاحية / الدور', 'النطاق', 'المدة', 'الحالة'].map((h) => <TableCell key={h} sx={{ fontWeight: 800, color: universityColors.textSecondary, whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>{SAMPLE_DELEGATIONS.map((d) => (
                <TableRow key={d.who}>
                  <TableCell sx={{ fontWeight: 700 }}>{d.who}</TableCell><TableCell>{d.what}</TableCell><TableCell>{d.scope}</TableCell><TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12 }}>{d.period}</TableCell>
                  <TableCell><Chip size="small" label={d.state} sx={{ fontWeight: 700, bgcolor: d.state === 'سارية' ? TONES.green.soft : '#F1F3F5', color: d.state === 'سارية' ? TONES.green.main : universityColors.textSecondary }} /></TableCell>
                </TableRow>))}</TableBody>
            </Table>
          </Box>
          <Button size="small" startIcon={<AddRoundedIcon />} sx={{ mt: 1.5 }}>تفويض جديد</Button>
          <Typography sx={{ mt: 1, fontSize: 12, color: universityColors.textSecondary }}>تنتهي التفويضات المؤقتة تلقائياً عند تاريخ الانتهاء دون الحاجة لتدخل يدوي.</Typography>
        </Panel>

        <Panel title="سجل العمليات" icon={<HistoryRoundedIcon />}>
          <Stack spacing={1.25}>
            {SAMPLE_LOG.map((l) => {
              const t = TONES[l.actionTone as Tone];
              return (
                <Box key={l.note} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                  <Chip size="small" label={l.action} sx={{ bgcolor: t.soft, color: t.main, fontWeight: 700, minWidth: 96 }} />
                  <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: 13 }}>{l.note}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{l.by} · {l.at}</Typography></Box>
                </Box>
              );
            })}
          </Stack>
        </Panel>

        <Panel title="تعارضات الصلاحيات" icon={<VerifiedUserRoundedIcon />}>
          <Stack spacing={1.25}>
            {['الجمع بين إدخال الدرجات واعتمادها', 'الجمع بين اقتراح الإعدادات الأكاديمية واعتمادها', 'الجمع بين تعديل صلاحيات الأدوار وإسنادها'].map((c) => (
              <Alert key={c} severity="warning" sx={{ fontSize: 13 }} action={<Button size="small" color="inherit">مراجعة</Button>}>{c}</Alert>
            ))}
          </Stack>
        </Panel>
      </PanelGrid>
    </Box>
  );
}
