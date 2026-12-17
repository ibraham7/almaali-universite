import { useCallback, useEffect, useState } from 'react';
import { Autocomplete, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { schedulingApi, type TeacherAvail, type TimeRange, type WorkDay } from '../../api/scheduling';

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

function DayChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{DAYS.map((d) => <Chip key={d} size="small" label={d} color={value.includes(d) ? 'primary' : 'default'} variant={value.includes(d) ? 'filled' : 'outlined'} onClick={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])} />)}</Box>;
}

function Ranges({ value, onChange }: { value: TimeRange[]; onChange: (v: TimeRange[]) => void }) {
  return (
    <Stack spacing={1}>
      {value.map((r, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField select size="small" slotProps={{ select: { native: true } }} value={r.day ?? ''} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, day: e.target.value || null } : x)))} sx={{ minWidth: 110 }}>
            <option value="">كل الأيام</option>{DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
          </TextField>
          <TextField size="small" type="time" label="من" value={r.from} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="time" label="إلى" value={r.to} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} slotProps={{ inputLabel: { shrink: true } }} />
          <IconButton size="small" onClick={() => onChange(value.filter((_, j) => j !== i))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
        </Box>
      ))}
      <Box><Button size="small" onClick={() => onChange([...value, { day: null, from: '08:00', to: '12:00' }])}>+ إضافة نطاق</Button></Box>
    </Stack>
  );
}

const EMPTY = { teacherName: '', teacherKey: '', availableDays: [] as string[], preferredDays: [] as string[], availableTimes: [] as TimeRange[], preferredTimes: [] as TimeRange[], blockedTimes: [] as TimeRange[], note: '' };

export default function SettingsTab() {
  const [days, setDays] = useState<WorkDay[]>([]);
  const [list, setList] = useState<TeacherAvail[]>([]);
  const [names, setNames] = useState<Array<{ key: string; name: string }>>([]);
  const [msg, setMsg] = useState(''); const [ok, setOk] = useState('');
  const [edit, setEdit] = useState<typeof EMPTY | null>(null);
  const reload = useCallback(() => { schedulingApi.availability().then(setList).catch((e) => setMsg(accessError(e))); }, []);
  useEffect(() => {
    schedulingApi.config().then((c) => setDays(c.workDays)).catch((e) => setMsg(accessError(e)));
    schedulingApi.availabilityTeachers().then(setNames).catch(() => setNames([]));
    schedulingApi.availability().then(setList).catch(() => setList([]));
  }, []);
  const saveDays = async () => { setMsg(''); try { setDays((await schedulingApi.saveConfig(days)).workDays); setOk('حُفظت أيام وساعات الدوام. ستُطبَّق في أي توليد جديد.'); } catch (e) { setMsg(accessError(e)); } };
  const saveTeacher = async () => { if (!edit) return; setMsg(''); try { await schedulingApi.saveAvailability(edit); setEdit(null); setOk('حُفظ توافر المحاضر.'); reload(); } catch (e) { setMsg(accessError(e)); } };
  return (
    <Stack spacing={2}>
      {msg && <Alert severity="error" onClose={() => setMsg('')}>{msg}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card>
        <Box sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800 }}>أيام وساعات الدوام</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>المولّد لا يضع أي محاضرة في يوم معطّل أو خارج ساعات الدوام، وأي تعديل يدوي خارجها يظهر كمخالفة.</Typography>
          <Table size="small">
            <TableHead><TableRow><TableCell>اليوم</TableCell><TableCell>دوام</TableCell><TableCell>من</TableCell><TableCell>إلى</TableCell></TableRow></TableHead>
            <TableBody>
              {days.map((d, i) => (
                <TableRow key={d.day}>
                  <TableCell sx={{ fontWeight: 700 }}>{d.day}</TableCell>
                  <TableCell><Switch checked={d.active} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} /></TableCell>
                  <TableCell><TextField size="small" type="time" disabled={!d.active} value={d.start} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} /></TableCell>
                  <TableCell><TextField size="small" type="time" disabled={!d.active} value={d.end} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Button variant="contained" sx={{ mt: 1.5 }} onClick={() => void saveDays()}>حفظ أيام الدوام</Button>
        </Box>
      </Card>
      <Card>
        <Box sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Typography sx={{ fontWeight: 800 }}>توافر المحاضرين وتفضيلاتهم</Typography>
            <Button variant="contained" onClick={() => setEdit({ ...EMPTY })}>إضافة/تعديل محاضر</Button>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>«متاح» قيد إلزامي (لا يوضع خارجه)، و«مفضّل» تفضيل يُراعى قدر الإمكان ويظهر مدى الالتزام به في تقييم كل سيناريو. لاحقاً يدخلها المحاضر بنفسه من حسابه.</Typography>
          <Table size="small">
            <TableHead><TableRow><TableCell>المحاضر</TableCell><TableCell>أيام متاحة</TableCell><TableCell>أيام مفضلة</TableCell><TableCell>أوقات</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {list.map((t) => (
                <TableRow key={t.id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>{t.teacherName}</TableCell>
                  <TableCell>{t.availableDays.length ? t.availableDays.join('، ') : 'كل الأيام'}</TableCell>
                  <TableCell>{t.preferredDays.join('، ') || '—'}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>
                    {t.availableTimes.length > 0 && <div>متاح: {t.availableTimes.map((r, i) => <span key={i}>{i ? '، ' : ''}{r.day ?? 'كل الأيام'} <bdi dir="ltr">{r.from}–{r.to}</bdi></span>)}</div>}
                    {t.preferredTimes.length > 0 && <div>مفضّل: {t.preferredTimes.map((r, i) => <span key={i}>{i ? '، ' : ''}{r.day ?? 'كل الأيام'} <bdi dir="ltr">{r.from}–{r.to}</bdi></span>)}</div>}
                    {t.blockedTimes.length > 0 && <div>لا يستطيع: {t.blockedTimes.map((r, i) => <span key={i}>{i ? '، ' : ''}{r.day ?? 'كل الأيام'} <bdi dir="ltr">{r.from}–{r.to}</bdi></span>)}</div>}
                  </TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => setEdit({ teacherName: t.teacherName, teacherKey: t.teacherKey, availableDays: t.availableDays, preferredDays: t.preferredDays, availableTimes: t.availableTimes, preferredTimes: t.preferredTimes, blockedTimes: t.blockedTimes, note: t.note ?? '' })}>تعديل</Button>
                    <Button size="small" color="error" onClick={() => { if (window.confirm(`حذف قيود المحاضر «${t.teacherName}»؟`)) void schedulingApi.removeAvailability(t.id).then(() => { setOk('حُذف.'); reload(); }).catch((e) => setMsg(accessError(e))); }}>حذف</Button>
                  </TableCell>
                </TableRow>
              ))}
              {!list.length && <TableRow><TableCell colSpan={5} sx={{ color: 'text.secondary' }}>لا توجد قيود محفوظة: كل المحاضرين متاحون طوال أيام الدوام.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
      </Card>
      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="sm">
        <DialogTitle>توافر محاضر</DialogTitle>
        {edit && (
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Autocomplete freeSolo options={names.map((n) => n.name)} inputValue={edit.teacherName} onInputChange={(_, v) => { const m = names.find((n) => n.name === v); setEdit({ ...edit, teacherName: v, teacherKey: m?.key ?? '' }); }} renderInput={(params) => <TextField {...params} label="المحاضر (كما في البرنامج)" />} />
              <Box><Typography variant="caption">الأيام المتاحة (فارغ = كل الأيام)</Typography><DayChips value={edit.availableDays} onChange={(v) => setEdit({ ...edit, availableDays: v })} /></Box>
              <Box><Typography variant="caption">الأيام المفضلة</Typography><DayChips value={edit.preferredDays} onChange={(v) => setEdit({ ...edit, preferredDays: v })} /></Box>
              <Box><Typography variant="caption">الأوقات المتاحة فقط (فارغ = كل الدوام)</Typography><Ranges value={edit.availableTimes} onChange={(v) => setEdit({ ...edit, availableTimes: v })} /></Box>
              <Box><Typography variant="caption">الأوقات المفضلة</Typography><Ranges value={edit.preferredTimes} onChange={(v) => setEdit({ ...edit, preferredTimes: v })} /></Box>
              <Box><Typography variant="caption">أوقات لا يستطيع التدريس فيها</Typography><Ranges value={edit.blockedTimes} onChange={(v) => setEdit({ ...edit, blockedTimes: v })} /></Box>
              <TextField label="ملاحظة" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
            </Stack>
          </DialogContent>
        )}
        <DialogActions><Button onClick={() => setEdit(null)}>إلغاء</Button><Button variant="contained" disabled={!edit?.teacherName.trim()} onClick={() => void saveTeacher()}>حفظ</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
