import { tr } from './i18n';
import { end, tc, tTerm } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { universityColors } from '../../theme/theme';
import { accessError, type UserHit } from '../../api/access';
import { examsApi, type ExamType, type SemesterOption, type SheetList, type TeacherRow } from '../../api/exams';
import { UserPicker } from '../access/accessParts';
import { fmtDate } from '../access/accessFormat';
import { StatusChip } from './examParts';
import { shownCode } from '../../api/courseCode';

function ExamTypesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<ExamType[]>([]);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ code: '', nameAr: '', defaultMax: '' });
  useEffect(() => {
    if (!open) return;
    examsApi.types().then(setRows).catch((e) => setErr(accessError(e)));
  }, [open, tick]);
  const total = rows.filter((r) => r.isActive && r.defaultMax != null).reduce((a, r) => a + (r.defaultMax ?? 0), 0);
  const run = (p: Promise<unknown>) => { setErr(''); p.then(() => setTick((n) => n + 1)).catch((e) => setErr(accessError(e))); };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{tr('examTypesDefaultDistribution')}</DialogTitle>
      <DialogContent>
        <Alert severity={total === 100 ? 'success' : 'info'} sx={{ mb: 2 }}>
          {tr('totalOfTheDefaultMarksFor', { total })}
        </Alert>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Table size="small">
          <TableHead><TableRow><TableCell>{tr('type')}</TableCell><TableCell>{tr('marks')}</TableCell><TableCell>{tr('active')}</TableCell></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{tTerm(r.nameAr)}</TableCell>
                <TableCell>
                  <TextField size="small" type="number" sx={{ width: 90 }} defaultValue={r.defaultMax ?? ''} onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== r.defaultMax) run(examsApi.updateType(r.id, { defaultMax: v })); }} />
                </TableCell>
                <TableCell><Switch size="small" checked={r.isActive} onChange={(_, v) => run(examsApi.updateType(r.id, { isActive: v }))} /></TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={3} sx={{ color: universityColors.textSecondary }}>{tr('thereAreNoTypesYet')}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <TextField size="small" label={tr('codeEn')} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} sx={{ width: 120 }} />
          <TextField size="small" label={tr('name')} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} sx={{ flex: 1 }} />
          <TextField size="small" label={tr('marks')} type="number" value={form.defaultMax} onChange={(e) => setForm({ ...form, defaultMax: e.target.value })} sx={{ width: 90 }} />
          <Button variant="outlined" disabled={!form.code || !form.nameAr} onClick={() => { run(examsApi.createType({ code: form.code, nameAr: form.nameAr, defaultMax: form.defaultMax === '' ? null : Number(form.defaultMax) })); setForm({ code: '', nameAr: '', defaultMax: '' }); }}>{tr('add')}</Button>
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
    </Dialog>
  );
}

function TeachersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<TeacherRow[]>([]);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState<Record<string, UserHit | null>>({});
  useEffect(() => {
    if (!open) return;
    examsApi.teachers().then(setRows).catch((e) => setErr(accessError(e)));
  }, [open, tick]);
  const run = (p: Promise<unknown>) => { setErr(''); p.then(() => setTick((n) => n + 1)).catch((e) => setErr(accessError(e))); };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{tr('linkInstructorsToLoginAccounts')}</DialogTitle>
      <DialogContent>
        <Alert severity="info" sx={{ mb: 2 }}>{tr('anInstructorLinkedToAnAccount')}</Alert>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Table size="small">
          <TableHead><TableRow><TableCell>{tr('instructor')}</TableCell><TableCell>{tr('linkedAccount')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((t) => (
              <TableRow key={t.id}>
                <TableCell>{t.name}</TableCell>
                <TableCell sx={{ minWidth: 260 }}>
                  {t.user ? t.user.name : <UserPicker search={examsApi.teacherAccounts} label={tr('chooseTheAccount')} value={picked[t.id] ?? null} onChange={(u) => setPicked((p) => ({ ...p, [t.id]: u }))} />}
                </TableCell>
                <TableCell>
                  {t.user
                    ? <Button size="small" color="error" onClick={() => run(examsApi.linkTeacher(t.id, null))}>{tr('unlink')}</Button>
                    : <Button size="small" variant="outlined" disabled={!picked[t.id]} onClick={() => run(examsApi.linkTeacher(t.id, picked[t.id]?.id ?? null))}>{tr('link')}</Button>}
                </TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={3} sx={{ color: universityColors.textSecondary }}>{tr('thereAreNoRegisteredInstructors')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
    </Dialog>
  );
}

export default function ExamGradesPage() {
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [semesterId, setSemesterId] = useState('');
  const [data, setData] = useState<SheetList | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [tick, setTick] = useState(0);
  const [typesOpen, setTypesOpen] = useState(false);
  const [teachersOpen, setTeachersOpen] = useState(false);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    examsApi.semesters('grades').then((s) => { setSemesters(s); setSemesterId((cur) => cur || s[0]?.id || ''); if (!s.length) setLoading(false); }).catch((e) => { setErr(accessError(e)); setLoading(false); });
  }, []);

  useEffect(() => {
    if (!semesterId) return;
    let alive = true;
    examsApi.list(semesterId)
      .then((d) => { if (alive) { setData(d); setErr(''); setLoading(false); } })
      .catch((e) => { if (alive) { setErr(accessError(e)); setLoading(false); } });
    return () => { alive = false; };
  }, [semesterId, tick]);

  const act = (p: Promise<unknown>, ok: string) => { setErr(''); setMsg(''); p.then(() => { setMsg(ok); reload(); }).catch((e) => setErr(accessError(e))); };
  const missing = data?.rows.filter((r) => !r.sheetId).length ?? 0;

  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">{tr('gradeSheetsAndResults')}</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('gradeEntryHeadOfDepartmentDean')}</Typography>
        </Box>
        {data?.canManage && (
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" onClick={() => setTypesOpen(true)}>{tr('examTypes')}</Button>
            <Button variant="outlined" onClick={() => setTeachersOpen(true)}>{tr('linkInstructors')}</Button>
          </Stack>
        )}
      </PageHeader>

      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}

      <Panel title={tr('courseSections')} action={undefined}>
        <Box sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
            <TextField select size="small" label={tr('semester')} value={semesterId} onChange={(e) => { setLoading(true); setData(null); setSemesterId(e.target.value); }} sx={{ minWidth: { sm: 360 } }}>
              {semesters.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.label)}</MenuItem>)}
            </TextField>
            {data?.canManage && missing > 0 && (
              <Button variant="contained" onClick={() => { setErr(''); examsApi.bulk(semesterId).then((r) => { setMsg(tr('i0SheetCreated', { count: r.created, v1: r.skipped ? ` ${tr('couldNotBeCreated', { skipped: r.skipped })}` : '' })); reload(); }).catch((e) => setErr(accessError(e))); }}>{tr('createSheetsForAllSections', { missing })}</Button>
            )}
          </Stack>
          {loading ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : !semesters.length ? (
            <Alert severity="info">{tr('thereAreNoSemestersWithCourse')}</Alert>
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>{tr('course')}</TableCell><TableCell>{tr('section')}</TableCell><TableCell>{tr('instructor')}</TableCell><TableCell>{tr('entry')}</TableCell><TableCell>{tr('deadline')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow>
                </TableHead>
                <TableBody>
                  {data?.rows.map((r) => (
                    <TableRow key={r.sectionId} hover>
                      <TableCell>{r.courseName} {shownCode(r.courseCode) && <Typography component="span" sx={{ color: universityColors.textSecondary, fontSize: 12 }}>({r.courseCode})</Typography>}</TableCell>
                      <TableCell>{r.sectionNumber}</TableCell>
                      <TableCell>{r.teacherName ?? '—'}{r.isMine && <Chip size="small" label={tr('mySection')} sx={{ ms: 1, marginInlineStart: 1 }} />}</TableCell>
                      <TableCell sx={{ minWidth: 120 }}>
                        {r.sheetId ? (
                          <Box>
                            <Typography sx={{ fontSize: 12 }}>{r.entered} / {r.students}</Typography>
                            <LinearProgress variant="determinate" value={r.students ? (r.entered / r.students) * 100 : 0} sx={{ height: 5, borderRadius: 3 }} />
                          </Box>
                        ) : '—'}
                      </TableCell>
                      <TableCell>{fmtDate(r.entryDeadline)}</TableCell>
                      <TableCell><StatusChip status={r.status} /></TableCell>
                      <TableCell align={end}>
                        {r.sheetId
                          ? <Button size="small" component={RouterLink} to={`/exams/grades/${r.sheetId}`}>{tr('open')}</Button>
                          : data.canManage && <Button size="small" onClick={() => act(examsApi.create(r.sectionId), tr('theSheetWasCreated'))}>{tr('createASheet')}</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!data?.rows.length && <TableRow><TableCell colSpan={7} sx={{ color: universityColors.textSecondary, py: 3, textAlign: 'center' }}>{tr('thereAreNoSectionsWithinYour')}</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Box>
          )}
        </Box>
      </Panel>
      <ExamTypesDialog open={typesOpen} onClose={() => setTypesOpen(false)} />
      <TeachersDialog open={teachersOpen} onClose={() => setTeachersOpen(false)} />
    </Box>
  );
}
