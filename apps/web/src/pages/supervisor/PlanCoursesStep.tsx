import { tr } from './i18n';
import { ARROW, joinList, tc, tTerm } from '../../i18n';
import { useEffect, useMemo, useState } from 'react';
import { Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import axios from 'axios';
import Alert from '../../components/FeedbackAlert';
import { PLAN_CATEGORY_LABEL, addCoursesToPlan, getCourses, placePlanCourses, planRows, removePlanCourse, updatePlanCourse, type Course, type PlanCategory, type PlanRow, type PlanStructure } from '../../api/studyPlan';
import { CategoryChip, RequirementChip } from './planColors';
import { courseLabel, shownCode } from '../../api/courseCode';

function errorText(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
  }
  return tr('theOperationCouldNotBeCompleted');
}

const placeLabel = (row: PlanRow) => (row.level && row.semester ? `${tTerm(row.level.nameAr)} ${ARROW} ${tTerm(row.semester.nameAr)}` : tr('notPlacedYet'));
const matches = (row: PlanRow, search: string) => !search.trim() || `${row.course.code} ${row.course.nameAr} ${tTerm(row.course.nameAr)}`.toLowerCase().includes(search.trim().toLowerCase());

type StepProps = { planId: string; structure: PlanStructure; locked: boolean; onChanged: () => Promise<void>; onError: (message: string) => void };
type Requirement = 'MANDATORY' | 'ELECTIVE';

// مجموع ساعات الخطة مقابل ساعات التخرج.
function HoursProgress({ structure }: { structure: PlanStructure }) {
  const { credits, courses } = structure.totals;
  const goal = structure.graduationCredits;
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography sx={{ fontWeight: 700 }}>{goal ? tr('planHoursOfGraduation', { credits, goal }) : tr('creditHour', { count: credits })}</Typography>
        <Typography color="text.secondary">{tr('course', { count: courses })}</Typography>
      </Stack>
      {goal ? <LinearProgress variant="determinate" value={Math.min(100, (credits / goal) * 100)} color={credits >= goal ? 'success' : 'primary'} sx={{ mt: 1, height: 8, borderRadius: 4 }} aria-label={tr('planHoursOfGraduation', { credits, goal })} /> : <Typography variant="body2" color="text.secondary">{tr('setGraduationHoursHint')}</Typography>}
    </Paper>
  );
}

// الخطوة 2: كل مقررات الخطة بخصائصها ومتطلباتها السابقة، قبل توزيعها على الفصول.
export function PlanCoursesStep({ planId, structure, locked, onChanged, onError }: StepProps) {
  const [catalog, setCatalog] = useState<Course[]>([]);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState<{ courses: Course[]; category: PlanCategory | ''; requirement: Requirement | '' } | null>(null);
  const [editing, setEditing] = useState<{ row: PlanRow; requirement: Requirement; category: PlanCategory | ''; credits: string; prerequisiteIds: string[] } | null>(null);
  const [removing, setRemoving] = useState<PlanRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');

  useEffect(() => { getCourses().then(setCatalog).catch(() => onError(tr('theCoursesCouldNotBeLoaded'))); }, [onError]);

  const rows = useMemo(() => planRows(structure), [structure]);
  const used = new Set(rows.map((row) => row.course.courseId));
  const shown = rows.filter((row) => matches(row, search));

  async function run(work: () => Promise<unknown>, close: () => void) {
    setBusy(true); setDialogError('');
    try { await work(); close(); await onChanged(); } catch (cause) { setDialogError(errorText(cause)); } finally { setBusy(false); }
  }

  function saveNew() {
    if (!adding) return;
    if (!adding.category) { setDialogError(tr('chooseTheRequirementTypeUniversityCollege')); return; }
    const { courses, category, requirement } = adding;
    void run(() => addCoursesToPlan({ studyPlanId: planId, courseIds: courses.map((course) => course.id), category, ...(requirement ? { requirement } : {}) }), () => setAdding(null));
  }

  function saveEdit() {
    if (!editing) return;
    if (!editing.category) { setDialogError(tr('chooseTheRequirementTypeUniversityCollege')); return; }
    const { row, requirement, category, credits, prerequisiteIds } = editing;
    // المتطلبات تُرسل عند تغييرها فقط: ما لم تتغير يبقى المقرر على متطلباته العامة.
    const before = row.course.prerequisites.map((item) => item.courseId).sort().join();
    const changed = before !== [...prerequisiteIds].sort().join();
    void run(() => updatePlanCourse(row.course.id, { requirement, category, creditsInPlan: credits.trim() ? Number(credits) : null, ...(changed ? { prerequisiteCourseIds: prerequisiteIds } : {}) }), () => setEditing(null));
  }

  const others = editing ? rows.filter((row) => row.course.courseId !== editing.row.course.courseId).map((row) => row.course) : [];

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">{tr('planCoursesStepHint')}</Typography>
      <HoursProgress structure={structure} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField size="small" label={tr('searchTheCourses')} value={search} onChange={(event) => setSearch(event.target.value)} sx={{ flex: 1 }} />
        {!locked && <Button variant="contained" onClick={() => { setDialogError(''); setAdding({ courses: [], category: '', requirement: '' }); }}>{tr('addCourses')}</Button>}
      </Stack>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('planCourses2')}>
          <TableHead><TableRow><TableCell>{tr('code')}</TableCell><TableCell>{tr('course2')}</TableCell><TableCell>{tr('requirementType')}</TableCell><TableCell>{tr('mandatoryElective')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('prerequisites2')}</TableCell><TableCell>{tr('levelSemester')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {shown.map((row) => {
              const { course } = row;
              return (
                <TableRow key={course.id}>
                  <TableCell>{shownCode(course.code) || '—'}</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{tTerm(course.nameAr)}</TableCell>
                  <TableCell><CategoryChip category={course.category} /></TableCell>
                  <TableCell><RequirementChip requirement={course.requirement} /></TableCell>
                  <TableCell>{course.credits}{course.creditsInPlan !== null && course.creditsInPlan !== course.courseCredits ? ` ${tr('course4', { courseCredits: course.courseCredits })}` : ''}</TableCell>
                  <TableCell>{course.prerequisites.length ? joinList(course.prerequisites.map((item) => tTerm(item.nameAr))) : '—'}</TableCell>
                  <TableCell sx={{ color: row.semester ? 'text.primary' : 'text.secondary' }}>{placeLabel(row)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {!locked && <Button size="small" onClick={() => { setDialogError(''); setEditing({ row, requirement: course.requirement as Requirement, category: course.category ?? '', credits: course.creditsInPlan !== null ? String(course.creditsInPlan) : '', prerequisiteIds: course.prerequisites.map((item) => item.courseId) }); }}>{tr('edit')}</Button>}
                    {!locked && <Button size="small" color="warning" onClick={() => { setDialogError(''); setReason(''); setRemoving(row); }}>{tr('remove')}</Button>}
                  </TableCell>
                </TableRow>
              );
            })}
            {shown.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>{rows.length ? tr('noMatchingCourses') : tr('noCoursesInThePlanYet')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(adding)} onClose={busy ? undefined : () => setAdding(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('addCoursesToThePlan')}</DialogTitle>
        <DialogContent>
          {adding && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              {dialogError && <Alert severity="error">{dialogError}</Alert>}
              <Autocomplete
                multiple disableCloseOnSelect
                options={catalog.filter((course) => course.status === 'ACTIVE' && !used.has(course.id))}
                getOptionLabel={(course) => courseLabel(course.code, course.nameAr)}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                value={adding.courses}
                onChange={(_, value) => setAdding({ ...adding, courses: value })}
                renderInput={(params) => <TextField {...params} required label={tr('courses2')} helperText={tr('chooseManyCoursesHint', { count: adding.courses.length })} />}
                noOptionsText={tr('noCoursesAvailable')}
              />
              <TextField select required label={tr('requirementType')} value={adding.category} onChange={(event) => setAdding({ ...adding, category: event.target.value as PlanCategory })} helperText={tr('appliesToAllSelected')}>
                {(Object.keys(PLAN_CATEGORY_LABEL) as PlanCategory[]).map((key) => <MenuItem key={key} value={key}>{PLAN_CATEGORY_LABEL[key]}</MenuItem>)}
              </TextField>
              <TextField select label={tr('mandatoryElective2')} value={adding.requirement || 'COURSE'} onChange={(event) => setAdding({ ...adding, requirement: event.target.value === 'COURSE' ? '' : event.target.value as Requirement })}>
                <MenuItem value="COURSE">{tr('asInTheCourseRecord')}</MenuItem><MenuItem value="MANDATORY">{tr('mandatory')}</MenuItem><MenuItem value="ELECTIVE">{tr('elective')}</MenuItem>
              </TextField>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAdding(null)} disabled={busy}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={saveNew} disabled={busy || !adding?.courses.length}>{tr('addToThePlan')}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(editing)} onClose={busy ? undefined : () => setEditing(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('editACourseInThePlan')}</DialogTitle>
        <DialogContent>
          {editing && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              {dialogError && <Alert severity="error">{dialogError}</Alert>}
              <Typography sx={{ fontWeight: 700 }}>{courseLabel(editing.row.course.code, editing.row.course.nameAr)}</Typography>
              <TextField select required label={tr('requirementType')} value={editing.category} onChange={(event) => setEditing({ ...editing, category: event.target.value as PlanCategory })}>
                {(Object.keys(PLAN_CATEGORY_LABEL) as PlanCategory[]).map((key) => <MenuItem key={key} value={key}>{PLAN_CATEGORY_LABEL[key]}</MenuItem>)}
              </TextField>
              <TextField select label={tr('mandatoryElective2')} value={editing.requirement} onChange={(event) => setEditing({ ...editing, requirement: event.target.value as Requirement })}>
                <MenuItem value="MANDATORY">{tr('mandatory')}</MenuItem><MenuItem value="ELECTIVE">{tr('elective')}</MenuItem>
              </TextField>
              <TextField label={tr('creditHoursInThePlan')} value={editing.credits} onChange={(event) => setEditing({ ...editing, credits: event.target.value.replace(/\D/g, '').slice(0, 2) })} helperText={tr('leaveItEmptyToUseThe', { v0: editing.row.course.courseCredits })} />
              <Autocomplete
                multiple
                options={others}
                getOptionLabel={(course) => courseLabel(course.code, course.nameAr)}
                isOptionEqualToValue={(a, b) => a.courseId === b.courseId}
                value={others.filter((course) => editing.prerequisiteIds.includes(course.courseId))}
                onChange={(_, value) => setEditing({ ...editing, prerequisiteIds: value.map((course) => course.courseId) })}
                renderInput={(params) => <TextField {...params} label={tr('prerequisitesOptional')} helperText={tr('anyCourseOfThisPlan')} />}
                noOptionsText={tr('noCoursesAvailable')}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={busy}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={saveEdit} disabled={busy}>{tc('save')}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(removing)} onClose={busy ? undefined : () => setRemoving(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('removeACourseFromThePlan')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {dialogError && <Alert severity="error">{dialogError}</Alert>}
            <Typography>{removing && courseLabel(removing.course.code, removing.course.nameAr)}</Typography>
            <TextField required label={tr('removalReason')} value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoving(null)} disabled={busy}>{tc('cancel')}</Button>
          <Button color="warning" variant="contained" onClick={() => void run(() => removePlanCourse(removing!.course.id, reason.trim()), () => setRemoving(null))} disabled={busy || !reason.trim()}>{tr('remove')}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

const UNPLACED = 'UNPLACED';

// الخطوة 4: اختيار مقررات ونقلها دفعة واحدة إلى فصل، مع التنبيه إن كان المتطلب ليس في فصل أبكر.
export function PlanDistributionStep({ planId, structure, locked, onChanged, onError }: StepProps) {
  const rows = useMemo(() => planRows(structure), [structure]);
  const semesters = structure.levels.flatMap((level) => level.semesters.map((semester) => ({ level, semester })));
  const [view, setView] = useState(structure.unplaced.length || !semesters.length ? UNPLACED : semesters[0].semester.id);
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  if (semesters.length === 0) return <Alert severity="info">{tr('addLevelsAndSemestersFirst')}</Alert>;

  const inView = rows.filter((row) => (view === UNPLACED ? !row.semester : row.semester?.id === view));
  const shown = inView.filter((row) => matches(row, search));
  const chosen = shown.filter((row) => picked.includes(row.course.id));
  const conflicts = structure.checks.conflicts;

  function open(next: string) { setView(next); setPicked([]); setSearch(''); if (target === next) setTarget(''); }

  async function move() {
    if (!target || chosen.length === 0) return;
    setBusy(true); onError('');
    try {
      await placePlanCourses({ studyPlanId: planId, planCourseIds: chosen.map((row) => row.course.id), semesterId: target === UNPLACED ? null : target });
      setPicked([]);
      await onChanged();
    } catch (cause) { onError(errorText(cause)); } finally { setBusy(false); }
  }

  const tile = (id: string, title: string, courses: number, credits: number, warn: boolean, min: number | null = null) => (
    <Paper
      key={id} component="button" type="button" variant="outlined" aria-pressed={view === id} onClick={() => open(id)}
      sx={{ p: 1.25, textAlign: 'start', cursor: 'pointer', font: 'inherit', color: 'text.primary', borderWidth: 2, borderColor: view === id ? 'primary.main' : warn ? 'warning.main' : 'divider', bgcolor: view === id ? '#e6eefa' : 'background.paper' }}
    >
      <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{title}</Typography>
      <Typography variant="body2" color="text.secondary">{tr('coursesCreditHours', { courses, credits })}</Typography>
      {!!min && <Typography variant="caption" color={courses > 0 && credits < min ? 'error' : 'text.secondary'}>{tr('minimumOfSemester', { min })}</Typography>}
    </Paper>
  );
  const conflictAt = (semesterId: string) => rows.some((row) => row.semester?.id === semesterId && conflicts.some((item) => item.courseId === row.course.courseId));

  return (
    <Stack spacing={2.5}>
      <Typography color="text.secondary">{tr('planDistributionHint')}</Typography>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        {tile(UNPLACED, tr('notPlacedCourses'), structure.unplaced.length, structure.unplaced.reduce((sum, course) => sum + course.credits, 0), structure.unplaced.length > 0)}
      </Box>
      {structure.levels.map((level) => (
        <Box key={level.id}>
          <Typography sx={{ fontWeight: 700, mb: 0.75 }}>{tTerm(level.nameAr)}</Typography>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' } }}>
            {level.semesters.map((semester) => tile(semester.id, tTerm(semester.nameAr), semester.courses.length, semester.credits, conflictAt(semester.id) || (semester.courses.length > 0 && semester.credits < (semester.minCredits ?? 0)), semester.minCredits))}
          </Box>
        </Box>
      ))}
      {conflicts.length > 0 && <Alert severity="warning">{conflicts.map((item) => <div key={`${item.courseId}-${item.prerequisiteId}`}>{tr('prerequisiteMustBeEarlier', { course: tTerm(item.nameAr), prerequisite: tTerm(item.prerequisiteNameAr) })}</div>)}</Alert>}

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' } }}>
        <TextField size="small" label={tr('searchTheCourses')} value={search} onChange={(event) => setSearch(event.target.value)} sx={{ flex: 1 }} />
        {!locked && (
          <TextField select size="small" label={tr('moveSelectedTo')} value={target} onChange={(event) => setTarget(event.target.value)} sx={{ minWidth: 260 }}>
            {semesters.filter(({ semester }) => semester.id !== view).map(({ level, semester }) => <MenuItem key={semester.id} value={semester.id}>{tTerm(level.nameAr)} {ARROW} {tTerm(semester.nameAr)}</MenuItem>)}
            {view !== UNPLACED && <MenuItem value={UNPLACED}>{tr('notPlacedCourses')}</MenuItem>}
          </TextField>
        )}
        {!locked && <Button variant="contained" onClick={() => void move()} disabled={busy || !target || chosen.length === 0}>{tr('moveCourses', { count: chosen.length })}</Button>}
      </Stack>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('semesterCourses')}>
          <TableHead><TableRow>
            {!locked && <TableCell padding="checkbox"><Checkbox slotProps={{ input: { 'aria-label': tr('selectAllCourses') } }} disabled={shown.length === 0} checked={shown.length > 0 && chosen.length === shown.length} indeterminate={chosen.length > 0 && chosen.length < shown.length} onChange={(event) => setPicked(event.target.checked ? shown.map((row) => row.course.id) : [])} /></TableCell>}
            <TableCell>{tr('code')}</TableCell><TableCell>{tr('course2')}</TableCell><TableCell>{tr('requirementType')}</TableCell><TableCell>{tr('mandatoryElective')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('prerequisites2')}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {shown.map(({ course }) => (
              <TableRow key={course.id} hover selected={picked.includes(course.id)}>
                {!locked && <TableCell padding="checkbox"><Checkbox slotProps={{ input: { 'aria-label': tTerm(course.nameAr) } }} checked={picked.includes(course.id)} onChange={(event) => setPicked((current) => (event.target.checked ? [...current, course.id] : current.filter((id) => id !== course.id)))} /></TableCell>}
                <TableCell>{shownCode(course.code) || '—'}</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>{tTerm(course.nameAr)}</TableCell>
                <TableCell><CategoryChip category={course.category} /></TableCell>
                <TableCell><RequirementChip requirement={course.requirement} /></TableCell>
                <TableCell>{course.credits}</TableCell>
                <TableCell>{course.prerequisites.length ? joinList(course.prerequisites.map((item) => tTerm(item.nameAr))) : '—'}</TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>{inView.length ? tr('noMatchingCourses') : view === UNPLACED ? (rows.length ? tr('allCoursesArePlaced') : tr('noCoursesInThePlanYet')) : tr('thereAreNoCoursesInThis2')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
