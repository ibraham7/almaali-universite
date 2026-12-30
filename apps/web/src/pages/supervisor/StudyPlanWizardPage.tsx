import { tr } from './i18n';
import { ARROW, LIST_SEPARATOR, joinList, tc, tTerm } from '../../i18n';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Autocomplete, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, ButtonBase, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import {
  approveStudyPlan, createAcademicLevel, createSemester, createStudyPlan, getColleges, getDepartments, getPrograms,
  selectableStructure, updateAcademicLevel, updateSemester, updateStudyPlan,
  type College, type Department, type Program,
} from '../../api/academicStructure';
import {
  PLAN_CATEGORY_LABEL, addCourseToPlan, getCourses, getPlanStructure, removePlanCourse, updatePlanCourse,
  type Course, type PlanCategory, type PlanStructure, type PlanStructureCourse,
  cohortRangeLabel,
} from '../../api/studyPlan';
import { useAuth } from '../../auth/AuthContext';
import PlanStructureTables from './PlanStructureTables';
import { courseLabel, shownCode } from '../../api/courseCode';

// كل حقول النموذج بنفس العرض والارتفاع: ثلاثة أعمدة متساوية على الشاشات الواسعة، وعمود واحد على الصغيرة.
const FIELD_GRID = { display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2, alignItems: 'start' } as const;
const STEPS = [tr('planDetails'), tr('levels'), tr('semesters'), tr('courses2'), tr('reviewAndApproval')];

function errorText(error: unknown, fallback = tr('theOperationCouldNotBeCompleted')) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
  }
  return fallback;
}

type Info = { collegeId: string; departmentId: string; programId: string; nameAr: string; cohortYear: string; cohortToYear: string; effectiveFrom: string; graduationCredits: string };
const EMPTY_INFO: Info = { collegeId: '', departmentId: '', programId: '', nameAr: '', cohortYear: '', cohortToYear: '', effectiveFrom: '', graduationCredits: '' };
type LevelRow = { id?: string; nameAr: string };
type SemesterRow = { id?: string; nameAr: string };

// معالج إنشاء خطة دراسية بخطوات. كل خطوة تحفظ في مسودة الخطة على الخادم، فالرجوع للخطوات السابقة وتعديلها لا يضيّع شيئًا.
export default function StudyPlanWizardPage() {
  const { planId: routePlanId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canApprove = user?.role === 'SYSTEM_ADMIN';

  const [planId, setPlanId] = useState<string | null>(routePlanId ?? null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(Boolean(routePlanId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [info, setInfo] = useState<Info>(EMPTY_INFO);
  const [structure, setStructure] = useState<PlanStructure | null>(null);
  // i18n-data: اسم يُحفظ في القاعدة.
  const [levels, setLevels] = useState<LevelRow[]>([{ nameAr: 'المستوى الأول' }]);
  const [semesters, setSemesters] = useState<Record<number, SemesterRow[]>>({});

  const locked = structure !== null && structure.status !== 'DRAFT';

  const loadStructure = useCallback(async (id: string) => {
    const data = await getPlanStructure(id);
    setStructure(data);
    if (data.levels.length) setLevels(data.levels.map((level) => ({ id: level.id, nameAr: level.nameAr })));
    setSemesters(Object.fromEntries(data.levels.map((level, index) => [index, level.semesters.map((semester) => ({ id: semester.id, nameAr: semester.nameAr }))])));
    return data;
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getColleges(), getDepartments(), getPrograms()])
      .then(([collegeList, departmentList, programList]) => { if (active) { setColleges(collegeList); setDepartments(departmentList); setPrograms(programList); } })
      .catch(() => { if (active) setError(tr('theCollegesDepartmentsAndProgramsCould')); });
    return () => { active = false; };
  }, []);

  // متابعة مسودة موجودة: تحميل بياناتها
  useEffect(() => {
    if (!routePlanId || programs.length === 0) return;
    let active = true;
    loadStructure(routePlanId).then((data) => {
      if (!active) return;
      const program = programs.find((item) => item.id === data.programId);
      const department = departments.find((item) => item.id === program?.departmentId);
      setInfo({
        collegeId: program?.collegeId ?? department?.collegeId ?? '', departmentId: program?.departmentId ?? '', programId: data.programId,
        nameAr: data.nameAr, cohortYear: data.cohortYear ? String(data.cohortYear) : '', cohortToYear: data.cohortToYear ? String(data.cohortToYear) : '', effectiveFrom: data.effectiveFrom ? data.effectiveFrom.slice(0, 10) : '',
        graduationCredits: data.graduationCredits ? String(data.graduationCredits) : '',
      });
    }).catch((cause) => { if (active) setError(errorText(cause, tr('thePlanCouldNotBeLoaded'))); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [routePlanId, programs, departments, loadStructure]);

  const open = useMemo(() => selectableStructure(colleges, departments, programs, [info.collegeId, info.departmentId, info.programId]), [colleges, departments, programs, info.collegeId, info.departmentId, info.programId]);
  const departmentOptions = open.departments.filter((item) => item.collegeId === info.collegeId);
  const programOptions = open.programs.filter((item) => (info.departmentId ? item.departmentId === info.departmentId : false));

  async function run(work: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  const infoValid = Boolean(info.programId && info.nameAr.trim());

  async function saveInfo() {
    const cohortYear = info.cohortYear.trim() ? Number(info.cohortYear) : null;
    const cohortToYear = info.cohortToYear.trim() ? Number(info.cohortToYear) : null;
    const graduationCredits = info.graduationCredits.trim() ? Number(info.graduationCredits) : null;
    if (planId) {
      await updateStudyPlan(planId, { nameAr: info.nameAr.trim(), cohortYear, cohortToYear, effectiveFrom: info.effectiveFrom || null, graduationCredits });
      return;
    }
    const created = await createStudyPlan({ programId: info.programId, nameAr: info.nameAr.trim(), cohortYear, cohortToYear, effectiveFrom: info.effectiveFrom || null, graduationCredits });
    setPlanId(created.id);
    await loadStructure(created.id);
    navigate(`/supervisor/study-plan/${created.id}/edit`, { replace: true });
  }

  async function saveLevels() {
    if (!planId) return;
    if (levels.some((level) => !level.nameAr.trim())) throw new Error(tr('enterANameForEachLevel'));
    for (const [index, level] of levels.entries()) {
      const nameAr = level.nameAr.trim();
      if (level.id) {
        const current = structure?.levels.find((item) => item.id === level.id);
        if (current && current.nameAr !== nameAr) await updateAcademicLevel(level.id, { nameAr });
      } else {
        await createAcademicLevel({ studyPlanId: planId, nameAr, levelNumber: index + 1 });
      }
    }
    await loadStructure(planId);
  }

  async function saveSemesters() {
    if (!planId || !structure) return;
    for (const [index, level] of structure.levels.entries()) {
      const rows = semesters[index] ?? [];
      if (rows.length === 0) throw new Error(tr('addAtLeastOneSemesterTo', { nameAr: tTerm(level.nameAr) }));
      if (rows.some((row) => !row.nameAr.trim())) throw new Error(tr('enterANameForEachSemester'));
      for (const [position, row] of rows.entries()) {
        const nameAr = row.nameAr.trim();
        if (row.id) {
          const current = level.semesters.find((item) => item.id === row.id);
          if (current && current.nameAr !== nameAr) await updateSemester(row.id, { nameAr });
        } else {
          await createSemester({ academicYearId: level.id, nameAr, semesterNumber: position + 1 });
        }
      }
    }
    await loadStructure(planId);
  }

  async function next() {
    await run(async () => {
      if (step === 0) await saveInfo();
      if (step === 1) {
        await saveLevels();
        // المستويات الجديدة تحتاج صفوف فصول فارغة في الخطوة التالية
        setSemesters((current) => Object.fromEntries(Array.from({ length: levels.length }, (_, index) => [index, current[index] ?? []])));
      }
      if (step === 2) await saveSemesters();
      setStep((current) => Math.min(current + 1, STEPS.length - 1));
    });
  }

  function back() { setError(''); setStep((current) => Math.max(current - 1, 0)); }

  function goTo(index: number) {
    if (!planId && index > 0) return;
    setError('');
    setStep(index);
  }

  async function approve() {
    if (!planId) return;
    if (!window.confirm(tr('approveThePlanItBecomesLocked2'))) return;
    await run(async () => {
      await approveStudyPlan(planId);
      navigate('/supervisor/study-plan', { replace: true, state: { notice: tr('thePlanWasApproved2') } });
    });
  }

  const nextDisabled = busy || loading || locked && step < 3 || (step === 0 && !infoValid) || (step === 1 && levels.length === 0);

  if (loading) return <Box sx={{ p: 6, textAlign: 'center' }}><CircularProgress /></Box>;

  return (
    <Box>
      <PageHeader icon={<AccountTreeRoundedIcon />} tone="green">
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800 }}>{planId ? tr('continueCreatingTheStudyPlan') : tr('createANewStudyPlan')}</Typography>
          <Typography color="text.secondary">
            {structure ? tr('version3', { nameAr: tTerm(structure.nameAr), versionNumber: structure.versionNumber, v2: structure.status === 'DRAFT' ? tr('draft') : structure.status === 'APPROVED' ? tr('approved3') : tr('oldVersion') }) : tr('eachStepIsSavedInA')}
          </Typography>
        </Box>
        <Button onClick={() => navigate('/supervisor/study-plan')}>{tr('exit')}</Button>
      </PageHeader>

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        {/* شريط الخطوات: خطوط الوصل بخصائص منطقية (تعمل صحيحًا مع الاتجاه من اليمين لليسار) وبلا خط زائد بعد الخطوة الأخيرة */}
        <Box component="ol" aria-label={tr('stepsToCreateThePlan')} sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex' }}>
          {STEPS.map((label, index) => {
            const active = index === step;
            const done = index < step;
            const disabled = !planId && index > 0;
            return (
              <Box
                component="li" key={label} aria-current={active ? 'step' : undefined}
                sx={{ flex: 1, minWidth: 0, position: 'relative', textAlign: 'center', ...(index > 0 ? { '&::before': { content: '""', position: 'absolute', top: 14, insetInlineStart: 'calc(-50% + 24px)', insetInlineEnd: 'calc(50% + 24px)', height: 2, borderRadius: 2, bgcolor: done || active ? 'primary.main' : 'divider' } } : {}) }}
              >
                <ButtonBase onClick={() => goTo(index)} disabled={disabled} sx={{ flexDirection: 'column', gap: 0.75, px: 0.5, py: 0.25, borderRadius: 2, width: '100%', opacity: disabled ? 0.55 : 1 }}>
                  <Box sx={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 700, color: '#fff', position: 'relative', zIndex: 1, bgcolor: active || done ? 'primary.main' : 'grey.500', boxShadow: active ? '0 0 0 4px rgba(6,45,86,.15)' : 'none' }}>{done ? '✓' : index + 1}</Box>
                  <Typography sx={{ fontSize: { xs: 11.5, md: 14 }, fontWeight: active ? 800 : 500, color: active ? 'text.primary' : 'text.secondary', lineHeight: 1.4 }}>{label}</Typography>
                </ButtonBase>
              </Box>
            );
          })}
        </Box>
      </Paper>

      {locked && <Alert severity="warning" sx={{ mb: 2 }}>{tr('thisPlanIsLockedForEditing2', { v0: structure?.status === 'APPROVED' ? tr('approved3') : tr('oldVersion') })}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, mb: 2 }}>
        {step === 0 && (
          <Stack spacing={3.5}>
            <Box>
              <Typography sx={{ fontWeight: 800, mb: 0.25 }}>{tr('academicProgram')}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.75 }}>{tr('theCollegeDepartmentAndDegreeBachelors')}</Typography>
              <Box sx={FIELD_GRID}>
                <TextField fullWidth select required label={tr('college')} value={info.collegeId} disabled={Boolean(planId)}
                  onChange={(event) => setInfo({ ...info, collegeId: event.target.value, departmentId: '', programId: '' })}>
                  {open.colleges.map((item) => <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>)}
                </TextField>
                <TextField fullWidth select required label={tr('departmentSpecialty')} value={info.departmentId} disabled={Boolean(planId) || !info.collegeId}
                  onChange={(event) => setInfo({ ...info, departmentId: event.target.value, programId: '' })}>
                  {departmentOptions.map((item) => <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>)}
                </TextField>
                <TextField fullWidth select required label={tr('programBachelorsDiploma')} value={info.programId} disabled={Boolean(planId) || !info.departmentId}
                  onChange={(event) => setInfo({ ...info, programId: event.target.value })}>
                  {programOptions.map((item) => <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>)}
                </TextField>
              </Box>
            </Box>

            <Box>
              <Typography sx={{ fontWeight: 800, mb: 1.75 }}>{tr('plan')}</Typography>
              <Box sx={FIELD_GRID}>
                <TextField fullWidth required label={tr('planName')} value={info.nameAr} onChange={(event) => setInfo({ ...info, nameAr: event.target.value })} disabled={locked} />
                <TextField fullWidth label={tr('versionNumber')} value={structure?.versionNumber ?? 1} disabled />
                <TextField fullWidth label={tr('graduationHoursOptional')} value={info.graduationCredits} disabled={locked}
                  onChange={(event) => setInfo({ ...info, graduationCredits: event.target.value.replace(/\D/g, '').slice(0, 3) })} />
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('newVersionsAreCreatedFromThe')}</Typography>
            </Box>

            <Box>
              <Typography sx={{ fontWeight: 800, mb: 1.75 }}>{tr('cohortsAndApplication')}</Typography>
              <Box sx={FIELD_GRID}>
                <TextField fullWidth label={tr('fromCohortAdmissionYear')} value={info.cohortYear} disabled={locked}
                  onChange={(event) => setInfo({ ...info, cohortYear: event.target.value.replace(/\D/g, '').slice(0, 4) })} />
                <TextField fullWidth label={tr('toCohortOptional')} value={info.cohortToYear} disabled={locked || !info.cohortYear}
                  onChange={(event) => setInfo({ ...info, cohortToYear: event.target.value.replace(/\D/g, '').slice(0, 4) })} />
                <TextField fullWidth type="date" label={tr('startDate')} value={info.effectiveFrom} disabled={locked}
                  onChange={(event) => setInfo({ ...info, effectiveFrom: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('theCohortIsTheStudentsAdmission')}</Typography>
            </Box>
          </Stack>
        )}

        {step === 1 && (
          <Stack spacing={1.5} sx={{ maxWidth: 560 }}>
            <Typography color="text.secondary">{tr('addThePlanLevelsAndName')}</Typography>
            {levels.map((level, index) => (
              <Stack key={level.id ?? `new-${index}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Chip label={tr('level4', { v0: index + 1 })} />
                <TextField fullWidth size="small" label={tr('levelName')} value={level.nameAr} disabled={locked}
                  onChange={(event) => setLevels((current) => current.map((row, position) => (position === index ? { ...row, nameAr: event.target.value } : row)))} />
                {!level.id && !locked && <Button color="warning" size="small" onClick={() => setLevels((current) => current.filter((_, position) => position !== index))}>{tr('remove')}</Button>}
              </Stack>
            ))}
            {!locked && <Box><Button variant="outlined" onClick={() => setLevels((current) => [...current, { nameAr: '' }])}>{tr('addALevel')}</Button></Box>}
            <Typography variant="caption" color="text.secondary">{tr('aSavedLevelCannotBeDeleted')}</Typography>
          </Stack>
        )}

        {step === 2 && structure && (
          <Stack spacing={3}>
            <Typography color="text.secondary">{tr('setTheSemestersOfEachLevel')}</Typography>
            {structure.levels.map((level, index) => (
              <Box key={level.id}>
                <Typography sx={{ fontWeight: 700, mb: 1 }}>{tTerm(level.nameAr)}</Typography>
                <Stack spacing={1} sx={{ maxWidth: 560 }}>
                  {(semesters[index] ?? []).map((row, position) => (
                    <Stack key={row.id ?? `n-${position}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip size="small" label={tr('semester5', { v0: position + 1 })} />
                      <TextField fullWidth size="small" label={tr('semesterName')} value={row.nameAr} disabled={locked}
                        onChange={(event) => setSemesters((current) => ({ ...current, [index]: (current[index] ?? []).map((item, at) => (at === position ? { ...item, nameAr: event.target.value } : item)) }))} />
                      {!row.id && !locked && <Button color="warning" size="small" onClick={() => setSemesters((current) => ({ ...current, [index]: (current[index] ?? []).filter((_, at) => at !== position) }))}>{tr('remove')}</Button>}
                    </Stack>
                  ))}
                  {!locked && <Box><Button size="small" variant="outlined" onClick={() => setSemesters((current) => ({ ...current, [index]: [...(current[index] ?? []), { nameAr: '' }] }))}>{tr('addASemester')}</Button></Box>}
                </Stack>
              </Box>
            ))}
          </Stack>
        )}

        {step === 3 && structure && planId && (
          <Stack spacing={2}>
            <DistributionNotice structure={structure} />
            <CoursesStep planId={planId} structure={structure} locked={locked} onChanged={() => loadStructure(planId).then(() => undefined)} onError={setError} />
          </Stack>
        )}

        {step === 4 && structure && <ReviewStep structure={structure} />}
      </Paper>

      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Button onClick={back} disabled={step === 0 || busy}>{tr('previous')}</Button>
        <Stack direction="row" spacing={1}>
          {step < STEPS.length - 1 && <Button variant="contained" onClick={() => void next()} disabled={Boolean(nextDisabled)}>{busy ? <CircularProgress size={20} color="inherit" /> : step === 0 && !planId ? tr('saveAsADraftAndContinue') : tr('next')}</Button>}
          {step === STEPS.length - 1 && (<>
            <Button variant="outlined" onClick={() => navigate('/supervisor/study-plan')}>{tr('saveAsADraftAndExit')}</Button>
            {canApprove && !locked && <Button variant="contained" color="success" disabled={busy} onClick={() => void approve()}>{tr('approveThePlan')}</Button>}
          </>)}
        </Stack>
      </Stack>
    </Box>
  );
}

type CourseForm = { courseId: string; requirement: 'MANDATORY' | 'ELECTIVE'; category: PlanCategory | ''; credits: string; prerequisiteIds: string[] };

function CoursesStep({ planId, structure, locked, onChanged, onError }: {
  planId: string; structure: PlanStructure; locked: boolean; onChanged: () => Promise<void>; onError: (message: string) => void;
}) {
  const semesterOptions = structure.levels.flatMap((level) => level.semesters.map((semester) => ({ level, semester })));
  const [semesterId, setSemesterId] = useState(semesterOptions[0]?.semester.id ?? '');
  const [catalog, setCatalog] = useState<Course[]>([]);
  const [dialog, setDialog] = useState<{ editing: PlanStructureCourse | null; form: CourseForm } | null>(null);
  const [removing, setRemoving] = useState<PlanStructureCourse | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');

  useEffect(() => { getCourses().then(setCatalog).catch(() => onError(tr('theCoursesCouldNotBeLoaded'))); }, [onError]);

  const current = semesterOptions.find((item) => item.semester.id === semesterId);
  const used = new Set(structure.levels.flatMap((level) => level.semesters.flatMap((semester) => semester.courses.map((course) => course.courseId))));

  // المتطلب السابق: مقرر من الخطة في فصل أبكر (نفس شرط الخادم)
  const earlier = (courseId: string | undefined) => {
    if (!current) return [] as PlanStructureCourse[];
    return structure.levels.flatMap((level) => level.semesters.filter((semester) => level.levelNumber < current.level.levelNumber
      || (level.levelNumber === current.level.levelNumber && semester.semesterNumber < current.semester.semesterNumber)).flatMap((semester) => semester.courses))
      .filter((course) => course.courseId !== courseId);
  };

  function openAdd() {
    setDialogError('');
    setDialog({ editing: null, form: { courseId: '', requirement: 'MANDATORY', category: '', credits: '', prerequisiteIds: [] } });
  }

  function openEdit(course: PlanStructureCourse) {
    setDialogError('');
    setDialog({ editing: course, form: { courseId: course.courseId, requirement: course.requirement as 'MANDATORY' | 'ELECTIVE', category: course.category ?? '', credits: course.creditsInPlan !== null ? String(course.creditsInPlan) : '', prerequisiteIds: course.prerequisites.map((item) => item.courseId) } });
  }

  async function save() {
    if (!dialog || !current) return;
    const { form, editing } = dialog;
    if (!form.category) { setDialogError(tr('chooseTheRequirementTypeUniversityCollege')); return; }
    setBusy(true); setDialogError('');
    try {
      const creditsInPlan = form.credits.trim() ? Number(form.credits) : undefined;
      if (editing) {
        await updatePlanCourse(editing.id, { requirement: form.requirement, category: form.category, creditsInPlan: creditsInPlan ?? null, prerequisiteCourseIds: form.prerequisiteIds });
      } else {
        const priority = Math.max(0, ...current.semester.courses.map((course) => course.priority)) + 1;
        const result = await addCourseToPlan({ studyPlanId: planId, academicYearId: current.level.id, semesterId: current.semester.id, courseId: form.courseId, priority, requirement: form.requirement, category: form.category, creditsInPlan, prerequisiteCourseIds: form.prerequisiteIds });
        if (!result.success) throw new Error((result as { errors?: string[] }).errors?.join(LIST_SEPARATOR) ?? tr('theCourseCouldNotBeAdded'));
      }
      setDialog(null);
      await onChanged();
    } catch (cause) { setDialogError(cause instanceof Error && !axios.isAxiosError(cause) ? cause.message : errorText(cause)); } finally { setBusy(false); }
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try { await removePlanCourse(removing.id, reason.trim()); setRemoving(null); setReason(''); await onChanged(); } catch (cause) { onError(errorText(cause)); } finally { setBusy(false); }
  }

  if (semesterOptions.length === 0) return <Alert severity="info">{tr('addSemestersToTheLevelsFirst')}</Alert>;

  const selectedCourse = catalog.find((course) => course.id === dialog?.form.courseId);

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <TextField select size="small" label={tr('levelSemester')} value={semesterId} onChange={(event) => setSemesterId(event.target.value)} sx={{ minWidth: 280 }}>
          {semesterOptions.map(({ level, semester }) => <MenuItem key={semester.id} value={semester.id}>{tTerm(level.nameAr)} {ARROW} {tTerm(semester.nameAr)}</MenuItem>)}
        </TextField>
        {current && <Typography color="text.secondary">{tr('coursesCreditHours', { courses: current.semester.courses.length, credits: current.semester.credits })}</Typography>}
        <Box sx={{ flex: 1 }} />
        {!locked && <Button variant="contained" onClick={openAdd}>{tr('addACourse')}</Button>}
      </Stack>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('semesterCourses')}>
          <TableHead><TableRow><TableCell>{tr('code')}</TableCell><TableCell>{tr('course2')}</TableCell><TableCell>{tr('requirementType')}</TableCell><TableCell>{tr('mandatoryElective')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('prerequisites2')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {current?.semester.courses.map((course) => (
              <TableRow key={course.id}>
                <TableCell>{shownCode(course.code) || '—'}</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>{tTerm(course.nameAr)}</TableCell>
                <TableCell>{course.category ? PLAN_CATEGORY_LABEL[course.category] : <Chip size="small" color="warning" label={tr('notSpecified')} />}</TableCell>
                <TableCell>{course.requirement === 'MANDATORY' ? tr('mandatory') : tr('elective')}</TableCell>
                <TableCell>{course.credits}{course.creditsInPlan !== null && course.creditsInPlan !== course.courseCredits ? ` ${tr('course4', { courseCredits: course.courseCredits })}` : ''}</TableCell>
                <TableCell>{course.prerequisites.length ? joinList(course.prerequisites.map((item) => item.nameAr)) : '—'}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {!locked && <Button size="small" onClick={() => openEdit(course)}>{tr('edit')}</Button>}
                  {!locked && <Button size="small" color="warning" onClick={() => { setReason(''); setRemoving(course); }}>{tr('remove')}</Button>}
                </TableCell>
              </TableRow>
            ))}
            {current && current.semester.courses.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoCoursesInThis2')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(dialog)} onClose={busy ? undefined : () => setDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dialog?.editing ? tr('editACourseInThePlan') : tr('addACourseToTheSemester')}</DialogTitle>
        <DialogContent>
          {dialog && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              {dialogError && <Alert severity="error">{dialogError}</Alert>}
              {dialog.editing ? <Typography sx={{ fontWeight: 700 }}>{courseLabel(dialog.editing.code, dialog.editing.nameAr)}</Typography> : (
                <Autocomplete
                  options={catalog.filter((course) => course.status === 'ACTIVE' && !used.has(course.id))}
                  getOptionLabel={(course) => courseLabel(course.code, course.nameAr)}
                  value={selectedCourse ?? null}
                  onChange={(_, value) => setDialog({ ...dialog, form: { ...dialog.form, courseId: value?.id ?? '', credits: '' } })}
                  renderInput={(params) => <TextField {...params} required label={tr('course2')} helperText={tr('coursesAlreadyAddedToAnySemester')} />}
                  noOptionsText={tr('noCoursesAvailable')}
                />
              )}
              <TextField select required label={tr('requirementType')} value={dialog.form.category} onChange={(event) => setDialog({ ...dialog, form: { ...dialog.form, category: event.target.value as PlanCategory } })}>
                {(Object.keys(PLAN_CATEGORY_LABEL) as PlanCategory[]).map((key) => <MenuItem key={key} value={key}>{PLAN_CATEGORY_LABEL[key]}</MenuItem>)}
              </TextField>
              <TextField select label={tr('mandatoryElective2')} value={dialog.form.requirement} onChange={(event) => setDialog({ ...dialog, form: { ...dialog.form, requirement: event.target.value as 'MANDATORY' | 'ELECTIVE' } })}>
                <MenuItem value="MANDATORY">{tr('mandatory')}</MenuItem><MenuItem value="ELECTIVE">{tr('elective')}</MenuItem>
              </TextField>
              <TextField label={tr('creditHoursInThePlan')} value={dialog.form.credits} onChange={(event) => setDialog({ ...dialog, form: { ...dialog.form, credits: event.target.value.replace(/\D/g, '').slice(0, 2) } })}
                helperText={(dialog.editing ? dialog.editing.courseCredits : selectedCourse?.credits) !== undefined ? tr('leaveItEmptyToUseThe', { v0: dialog.editing ? dialog.editing.courseCredits : selectedCourse?.credits }) : tr('leaveItEmptyToUseThe2')} />
              <Autocomplete
                multiple
                options={earlier(dialog.editing?.courseId ?? dialog.form.courseId)}
                getOptionLabel={(course) => courseLabel(course.code, course.nameAr)}
                value={earlier(dialog.editing?.courseId ?? dialog.form.courseId).filter((course) => dialog.form.prerequisiteIds.includes(course.courseId))}
                onChange={(_, value) => setDialog({ ...dialog, form: { ...dialog.form, prerequisiteIds: value.map((course) => course.courseId) } })}
                renderInput={(params) => <TextField {...params} label={tr('prerequisitesOptional')} helperText={tr('coursesOfThisPlanInEarlier')} />}
                noOptionsText={tr('thereAreNoCoursesInEarlier')}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={busy}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={() => void save()} disabled={busy || (!dialog?.editing && !dialog?.form.courseId)}>{tc('save')}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(removing)} onClose={busy ? undefined : () => setRemoving(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('removeACourseFromThePlan')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography>{removing && courseLabel(removing.code, removing.nameAr)}</Typography>
            <TextField required label={tr('removalReason')} value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoving(null)} disabled={busy}>{tc('cancel')}</Button>
          <Button color="warning" variant="contained" onClick={() => void remove()} disabled={busy || !reason.trim()}>{tr('remove')}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

// نسب توزيع الساعات مقابل الضوابط المعتمدة: تحذير فقط ولا يمنع الحفظ.
function DistributionNotice({ structure, hideWarnings }: { structure: PlanStructure; hideWarnings?: boolean }) {
  const d = structure.distribution;
  if (!d || d.total === 0) return null;
  const range = d.majorRange.min !== null || d.majorRange.max !== null ? ` ${tr('expectedTo', { v0: d.majorRange.min ?? 0, v1: d.majorRange.max ?? 100 })}` : '';
  return (
    <Stack spacing={1}>
      <Typography variant="body2" color="text.secondary">
        {tr('hourDistributionUniversityCollegeMajor', { UNIVERSITY: d.percent.UNIVERSITY, COLLEGE: d.percent.COLLEGE, PROGRAM: d.percent.PROGRAM, range })}
        {!d.configured && ` ${tr('theDistributionLimitsHaveNotBeen')}`}
      </Typography>
      {!hideWarnings && d.warnings.length > 0 && <Alert severity="warning">{d.warnings.map((item) => <div key={item}>{item}</div>)}</Alert>}
    </Stack>
  );
}

function ReviewStep({ structure }: { structure: PlanStructure }) {
  const problems: string[] = [];
  if (structure.levels.length === 0) problems.push(tr('thereAreNoLevels'));
  for (const level of structure.levels) {
    if (level.semesters.length === 0) problems.push(tr('theLevelHasNoSemesters', { nameAr: tTerm(level.nameAr) }));
    for (const semester of level.semesters) if (semester.courses.length === 0) problems.push(tr('theSemesterHasNoCourses', { nameAr: tTerm(semester.nameAr), nameAr1: tTerm(level.nameAr) }));
  }
  if (structure.totals.byCategory.UNSPECIFIED > 0) problems.push(tr('someCoursesHaveNoRequirementType'));
  if (structure.graduationCredits && structure.totals.credits !== structure.graduationCredits) problems.push(tr('theTotalPlanHoursAreDifferent', { credits: structure.totals.credits, graduationCredits: structure.graduationCredits }));
  // i18n-data: تنبيه الخادم نفسه باللغتين.
  for (const warning of structure.distribution?.warnings ?? []) if (!/بلا نوع متطلب|with no requirement type/.test(warning)) problems.push(warning);
  const category = structure.totals.byCategory;
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ flexWrap: 'wrap' }}>
        <Chip label={tr('course', { count: structure.totals.courses })} />
        <Chip color="primary" label={tr('creditHour', { count: structure.totals.credits })} />
        <Chip variant="outlined" label={tr('university', { UNIVERSITY: category.UNIVERSITY })} />
        <Chip variant="outlined" label={tr('college3', { COLLEGE: category.COLLEGE })} />
        <Chip variant="outlined" label={tr('department3', { PROGRAM: category.PROGRAM })} />
        {category.UNSPECIFIED > 0 && <Chip color="warning" label={tr('notSpecified2', { UNSPECIFIED: category.UNSPECIFIED })} />}
        <Chip variant="outlined" label={cohortRangeLabel(structure.cohortYear, structure.cohortToYear)} />
        {structure.effectiveFrom && <Chip variant="outlined" label={tr('starts', { v0: structure.effectiveFrom.slice(0, 10) })} />}
      </Stack>
      <DistributionNotice structure={structure} hideWarnings />
      {problems.length > 0 ? <Alert severity="warning">{problems.map((item) => <div key={item}>{item}</div>)}</Alert> : <Alert severity="success">{tr('thePlanIsCompleteAndReady')}</Alert>}
      <PlanStructureTables structure={structure} />
    </Stack>
  );
}
