import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, MenuItem, Stack, Tab,
  Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import Alert from '../../components/FeedbackAlert';
import ReasonDialog from '../../components/ReasonDialog';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { joinList, tc, tTerm } from '../../i18n';
import { correctStudentLevels, getStudentLevels, promoteStudents, studentStatusColor, studentStatusLabel, type StudentLevelRow, type StudentLevels, type StudentLevelsMoved, type StudentLevelState } from '../../api/students';
import { tr } from './i18n';

const YEAR: Record<string, string> = { 2: tr('promotionYear2'), 3: tr('promotionYear3'), 4: tr('promotionYear4'), 5: tr('promotionYear5'), 6: tr('promotionYear6') };
const unique = (values: Array<string | null>) => [...new Set(values.filter((value): value is string => Boolean(value)))];
const selectable = (row: StudentLevelRow) => !row.blocked;

function errorText(error: unknown) {
  const message: unknown = axios.isAxiosError(error) ? error.response?.data?.message : null;
  return Array.isArray(message) ? joinList(message) : typeof message === 'string' ? message : tr('theOperationCouldNotBeCompleted');
}

// ترفيع الطلاب بين السنوات حسب ساعات النجاح. الخادم يرفّع المستحقين تلقائياً، وهنا من بقي له مانع أو من أُوقف الترفيع التلقائي لبرنامجه.
export default function StudentPromotionPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<StudentLevels | null>(null);
  const [state, setState] = useState<StudentLevelState>('READY');
  const [search, setSearch] = useState('');
  const [college, setCollege] = useState('');
  const [level, setLevel] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [semester, setSemester] = useState(1);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [skipped, setSkipped] = useState<StudentLevelsMoved['skipped']>([]);

  const load = useCallback(() => getStudentLevels().then(setData).catch((cause) => setError(errorText(cause))), []);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => (data?.rows ?? []).filter((row) => row.state === state), [data, state]);
  const shown = useMemo(() => {
    const text = search.trim().toLocaleLowerCase();
    return rows.filter((row) => (!college || row.college === college) && (!level || row.currentLevel === level) && (!text || row.universityId.includes(text) || row.name.toLocaleLowerCase().includes(text)));
  }, [rows, search, college, level]);
  // الاستثناء الموثّق بسبب لا يدخل في «تحديد الكل»، ويبقى اختياره يدوياً.
  const bulk = useMemo(() => shown.filter((row) => selectable(row) && !row.exceptionReason), [shown]);
  const chosen = shown.filter((row) => selected.has(row.id));
  const lastPage = Math.max(0, Math.ceil(shown.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);

  if (!data) return error ? <Alert severity="error" inline>{error}</Alert> : <Box sx={{ display: 'grid', minHeight: 320, placeItems: 'center' }}><CircularProgress /></Box>;

  const count = (value: StudentLevelState) => data.rows.filter((row) => row.state === value).length;
  const rules = data.rules.filter((rule) => Object.values(rule.hours).some((hours) => hours !== null));
  const allChosen = bulk.length > 0 && bulk.every((row) => selected.has(row.id));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const open = (value: StudentLevelState) => { setState(value); setSelected(new Set()); setLevel(''); setPage(0); setSkipped([]); };

  async function apply(reason?: string) {
    const ids = chosen.map((row) => row.id);
    setSaving(true); setError(''); setMessage('');
    try {
      const result = state === 'READY' ? await promoteStudents(ids, semester) : await correctStudentLevels(ids, reason ?? '');
      const left = result.skipped.length + result.outdated;
      setMessage([tr(state === 'READY' ? 'promotedCount' : 'correctedCount', { count: result.moved }), left ? tr('notMovedCount', { count: left }) : ''].filter(Boolean).join(' '));
      setSkipped(result.skipped);
      setSelected(new Set());
      await load();
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); setAsking(false); }
  }

  const filter = (label: string, value: string, options: string[], onChange: (value: string) => void, all: string) => (
    <TextField select size="small" label={label} value={value} onChange={(event) => { onChange(event.target.value); setPage(0); }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
      <MenuItem value="">{all}</MenuItem>
      {options.map((option) => <MenuItem key={option} value={option}>{tTerm(option)}</MenuItem>)}
    </TextField>
  );

  return (
    <Box>
      <PageHeader icon={<TrendingUpRoundedIcon />} tone="green">
        <Box>
          <Typography variant="h4">{tr('studentPromotion')}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>{tr('promotionIntro')}</Typography>
        </Box>
        <Box><Button variant="outlined" onClick={() => navigate('/students')}>{tr('students')}</Button></Box>
      </PageHeader>

      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {skipped.length > 0 && <Alert severity="warning" inline sx={{ mb: 2 }} onClose={() => setSkipped([])}>{skipped.slice(0, 20).map((item) => <Box key={item.universityId}>{item.universityId}: {item.reason}</Box>)}</Alert>}

      {!rules.length ? <Alert severity="info" inline>{tr('promotionNoRule')}</Alert> : <>
        <Card sx={{ mb: 2.5 }}><CardContent>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('promotionRuleTitle')}</Typography>
          <Stack spacing={1.5}>
            {rules.map((rule) => (
              <Box key={joinList(rule.programs)}>
                {data.rules.length > 1 && <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>{joinList(rule.programs.map((name) => name.split(' — ').map((part) => tTerm(part)).join(' — ')))}</Typography>}
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                  <Chip color={rule.automatic ? 'success' : 'default'} label={tr(rule.automatic ? 'automaticPromotion' : 'manualPromotion')} />
                  {Object.entries(rule.hours).map(([year, hours]) => <Chip key={year} variant="outlined" color={hours === null ? 'warning' : 'default'} label={hours === null ? tr('promotionYearNotSet', { year: YEAR[year] }) : tr('promotionYearHours', { year: YEAR[year], hours })} />)}
                </Stack>
              </Box>
            ))}
          </Stack>
        </CardContent></Card>

        <Card>
          <Tabs value={state} onChange={(_, value: StudentLevelState) => open(value)} variant="scrollable" scrollButtons="auto" sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}>
            <Tab value="READY" label={tr('readyForPromotion', { count: count('READY') })} />
            <Tab value="ABOVE" label={tr('yearAboveHours', { count: count('ABOVE') })} />
          </Tabs>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{tr(state === 'ABOVE' ? 'aboveHint' : rules.every((rule) => rule.automatic) ? 'readyHintAutomatic' : 'readyHint')}</Typography>
            {!rows.length ? <Alert severity="info" inline>{tr(state === 'READY' ? 'noOneReady' : 'noOneAbove')}</Alert> : <>
              <Box sx={{ display: 'grid', gap: 1.5, mb: 2, alignItems: 'center', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr auto' } }}>
                <TextField size="small" placeholder={tr('searchNameOrNumber')} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }}
                  slotProps={{ htmlInput: { 'aria-label': tr('searchNameOrNumber') }, input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
                {filter(tr('college'), college, unique(rows.map((row) => row.college)), setCollege, tr('allColleges'))}
                {filter(tr('currentYearColumn'), level, unique(rows.map((row) => row.currentLevel)), setLevel, tr('allYears2'))}
                <Button variant="contained" disabled={!chosen.length || saving} onClick={() => setAsking(true)}>{tr(state === 'READY' ? 'promoteSelected' : 'correctSelected', { count: chosen.length })}</Button>
              </Box>
              {!shown.length ? <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>{tr('noMatchingStudents2')}</Typography> : <>
                <TableContainer>
                  <Table size="small" sx={{ minWidth: 820 }}>
                    <TableHead><TableRow>
                      <TableCell padding="checkbox"><Checkbox checked={allChosen} indeterminate={!allChosen && chosen.length > 0} disabled={!bulk.length} onChange={() => setSelected(new Set(allChosen ? [] : bulk.map((row) => row.id)))} slotProps={{ input: { 'aria-label': tr('selectAllCourses') } }} /></TableCell>
                      <TableCell>{tc('student')}</TableCell><TableCell>{tr('college')}</TableCell><TableCell>{tr('passedOfRequired')}</TableCell><TableCell>{tr('currentYearColumn')}</TableCell><TableCell>{tr('dueYearColumn')}</TableCell><TableCell>{tr('note')}</TableCell>
                    </TableRow></TableHead>
                    <TableBody>{shown.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((row) => (
                      <TableRow key={row.id} hover selected={selected.has(row.id)}>
                        <TableCell padding="checkbox"><Checkbox checked={selected.has(row.id)} disabled={!selectable(row)} onChange={() => toggle(row.id)} slotProps={{ input: { 'aria-label': row.name } }} /></TableCell>
                        <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{row.name}</Typography><Typography variant="caption" color="text.secondary">{row.universityId}</Typography></TableCell>
                        <TableCell>{tTerm(row.college) || '—'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{tr('passedOfRequiredValue', { hours: row.hours, required: row.required })}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{tTerm(row.currentLevel)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>{tTerm(row.targetLevel)}</TableCell>
                        <TableCell>
                          {row.status !== 'CONTINUING' && <Chip size="small" color={studentStatusColor(row.status)} label={studentStatusLabel(row.status)} />}
                          {row.exceptionReason && <Typography variant="body2">{tr('exceptionNote', { reason: row.exceptionReason })}</Typography>}
                          {row.blocked && <Typography variant="body2" color="warning.dark">{row.blocked}</Typography>}
                        </TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </TableContainer>
                <TablePagination component="div" count={shown.length} page={currentPage} onPageChange={(_event, next) => setPage(next)} rowsPerPage={pageSize} rowsPerPageOptions={[25, 50, 100]} labelRowsPerPage={tr('rowsPerPage')} labelDisplayedRows={({ from, to, count: total }) => tr('of', { from, to, count: total })} onRowsPerPageChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} />
              </>}
            </>}
          </CardContent>
        </Card>
      </>}

      {asking && state === 'READY' && <Dialog open onClose={() => !saving && setAsking(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('studentPromotion')}</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>{tr('promoteDialogText', { count: chosen.length })}</Typography>
          <TextField select fullWidth label={tr('startingSemester')} value={semester} onChange={(event) => setSemester(Number(event.target.value))} sx={{ mt: 1 }}>
            <MenuItem value={1}>{tr('firstSemester')}</MenuItem><MenuItem value={2}>{tr('secondSemester')}</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setAsking(false)}>{tc('back')}</Button>
          <Button variant="contained" disabled={saving} onClick={() => void apply()}>{tr('promoteAction')}</Button>
        </DialogActions>
      </Dialog>}
      {asking && state === 'ABOVE' && <ReasonDialog title={tr('correctAction')} message={tr('correctDialogText', { count: chosen.length })} saving={saving} submitLabel={tr('correctAction')} onClose={() => setAsking(false)} onSubmit={(reason) => void apply(reason)} />}
    </Box>
  );
}
