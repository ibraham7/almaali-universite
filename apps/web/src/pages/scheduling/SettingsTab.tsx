import { tr } from './i18n';
import { joinList, tTerm, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Autocomplete, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import AvailabilityFields from './AvailabilityFields';
import { schedulingApi, type TeacherAvail, type TimeRange, type WorkDay } from '../../api/scheduling';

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
  const saveDays = async () => { setMsg(''); try { setDays((await schedulingApi.saveConfig(days)).workDays); setOk(tr('theWorkingDaysAndHoursWere')); } catch (e) { setMsg(accessError(e)); } };
  const saveTeacher = async () => { if (!edit) return; setMsg(''); try { await schedulingApi.saveAvailability(edit); setEdit(null); setOk(tr('theInstructorAvailabilityWasSaved')); reload(); } catch (e) { setMsg(accessError(e)); } };
  return (
    <Stack spacing={2}>
      {msg && <Alert severity="error" onClose={() => setMsg('')}>{msg}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card>
        <Box sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800 }}>{tr('workingDaysAndHours')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{tr('theGeneratorDoesNotPlaceAny')}</Typography>
          <Table size="small">
            <TableHead><TableRow><TableCell>{tr('day')}</TableCell><TableCell>{tr('working')}</TableCell><TableCell>{tr('from')}</TableCell><TableCell>{tr('to')}</TableCell></TableRow></TableHead>
            <TableBody>
              {days.map((d, i) => (
                <TableRow key={d.day}>
                  <TableCell sx={{ fontWeight: 700 }}>{tTerm(d.day)}</TableCell>
                  <TableCell><Switch checked={d.active} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} /></TableCell>
                  <TableCell><TextField size="small" type="time" disabled={!d.active} value={d.start} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} /></TableCell>
                  <TableCell><TextField size="small" type="time" disabled={!d.active} value={d.end} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Button variant="contained" sx={{ mt: 1.5 }} onClick={() => void saveDays()}>{tr('saveTheWorkingDays')}</Button>
        </Box>
      </Card>
      <Card>
        <Box sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Typography sx={{ fontWeight: 800 }}>{tr('instructorAvailabilityAndPreferences')}</Typography>
            <Button variant="contained" onClick={() => setEdit({ ...EMPTY })}>{tr('addEditAnInstructor')}</Button>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{tr('availableIsAMandatoryRuleNothing')}</Typography>
          <Table size="small">
            <TableHead><TableRow><TableCell>{tr('instructor')}</TableCell><TableCell>{tr('availableDays')}</TableCell><TableCell>{tr('preferredDays3')}</TableCell><TableCell>{tr('times')}</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {list.map((t) => (
                <TableRow key={t.id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>{t.teacherName}{t.source === 'TEACHER' && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{tr('enteredByTheInstructor')}</Typography>}</TableCell>
                  <TableCell>{t.availableDays.length ? joinList(t.availableDays) : tr('allDays')}</TableCell>
                  <TableCell>{joinList(t.preferredDays) || '—'}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>
                    {t.availableTimes.length > 0 && <div>{tr('available')} {t.availableTimes.map((r, i) => <span key={i}>{i ? `${tr('text')} ` : ''}{r.day ?? tr('allDays')} <bdi dir="ltr">{r.from}–{r.to}</bdi></span>)}</div>}
                    {t.preferredTimes.length > 0 && <div>{tr('preferred')} {t.preferredTimes.map((r, i) => <span key={i}>{i ? `${tr('text')} ` : ''}{r.day ?? tr('allDays')} <bdi dir="ltr">{r.from}–{r.to}</bdi></span>)}</div>}
                    {t.blockedTimes.length > 0 && <div>{tr('cannot')} {t.blockedTimes.map((r, i) => <span key={i}>{i ? `${tr('text')} ` : ''}{r.day ?? tr('allDays')} <bdi dir="ltr">{r.from}–{r.to}</bdi></span>)}</div>}
                  </TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => setEdit({ teacherName: t.teacherName, teacherKey: t.teacherKey, availableDays: t.availableDays, preferredDays: t.preferredDays, availableTimes: t.availableTimes, preferredTimes: t.preferredTimes, blockedTimes: t.blockedTimes, note: t.note ?? '' })}>{tr('edit')}</Button>
                    <Button size="small" color="error" onClick={() => { if (window.confirm(tr('deleteTheRulesOfInstructor', { teacherName: t.teacherName }))) void schedulingApi.removeAvailability(t.id).then(() => { setOk(tr('deleted')); reload(); }).catch((e) => setMsg(accessError(e))); }}>{tc('delete')}</Button>
                  </TableCell>
                </TableRow>
              ))}
              {!list.length && <TableRow><TableCell colSpan={5} sx={{ color: 'text.secondary' }}>{tr('thereAreNoSavedRulesAll')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
      </Card>
      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('instructorAvailability')}</DialogTitle>
        {edit && (
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Autocomplete freeSolo options={names.map((n) => n.name)} inputValue={edit.teacherName} onInputChange={(_, v) => { const m = names.find((n) => n.name === v); setEdit({ ...edit, teacherName: v, teacherKey: m?.key ?? '' }); }} renderInput={(params) => <TextField {...params} label={tr('instructorAsInTheSchedule')} />} />
              <AvailabilityFields value={edit} onChange={(v) => setEdit({ ...edit, ...v })} />
              <TextField label={tr('note')} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
            </Stack>
          </DialogContent>
        )}
        <DialogActions><Button onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!edit?.teacherName.trim()} onClick={() => void saveTeacher()}>{tc('save')}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
