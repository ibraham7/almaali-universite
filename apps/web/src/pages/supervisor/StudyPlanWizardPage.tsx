import { tr } from './i18n';
import { joinList, tTerm } from '../../i18n';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, ButtonBase, Chip, CircularProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import axios from 'axios';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  createStudyPlanVersion,
  approveStudyPlan, createAcademicLevel, createSemester, createStudyPlan, getColleges, getDepartments, getPrograms,
  selectableStructure, updateAcademicLevel, updateSemester, updateStudyPlan,
  type College, type Department, type Program,
} from '../../api/academicStructure';
import {
  getPlanStructure, type PlanStructure,
  cohortRangeLabel,
} from '../../api/studyPlan';
import { useAuth } from '../../auth/AuthContext';
import { QuotaBoard, QuotaEditor } from './PlanQuotas';
import { quotaDraftFrom, quotaDraftTotal, quotaInputs, type QuotaDraft } from './quotaDraft';
import PlanStructureTables from './PlanStructureTables';
import { PlanCoursesStep, PlanDistributionStep } from './PlanCoursesStep';

// كل حقول النموذج بنفس العرض والارتفاع: ثلاثة أعمدة متساوية على الشاشات الواسعة، وعمود واحد على الصغيرة.
const FIELD_GRID = { display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2, alignItems: 'start' } as const;
// المقررات أولاً ثم المستويات والفصول ثم التوزيع: الجامعة تعتمد قائمة المقررات وساعاتها قبل ترتيبها على الفصول.
const STEPS = [tr('planDetails'), tr('courses2'), tr('levelsAndSemesters'), tr('courseDistribution'), tr('reviewAndApproval')];
// i18n-data: أسماء مقترحة تُحفظ في القاعدة ويمكن تعديلها.
const LEVEL_NAMES = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس', 'المستوى السادس'];
// i18n-data: أسماء مقترحة تُحفظ في القاعدة ويمكن تعديلها.
const SEMESTER_NAMES = ['الفصل الأول', 'الفصل الثاني', 'الفصل الصيفي'];

function errorText(error: unknown, fallback = tr('theOperationCouldNotBeCompleted')) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
  } else if (error instanceof Error && error.message) return error.message;
  return fallback;
}

type Info = { collegeId: string; departmentId: string; programId: string; nameAr: string; cohortYear: string; cohortToYear: string; effectiveFrom: string; graduationCredits: string };
const EMPTY_INFO: Info = { collegeId: '', departmentId: '', programId: '', nameAr: '', cohortYear: '', cohortToYear: '', effectiveFrom: '', graduationCredits: '' };
type LevelRow = { id?: string; nameAr: string };
type SemesterRow = { id?: string; nameAr: string };

// معالج إنشاء خطة دراسية بخطوات. كل خطوة تحفظ في مسودة الخطة على الخادم، فالرجوع للخطوات السابقة وتعديلها لا يضيّع شيئًا.
export default function StudyPlanWizardPage() {
  const { planId: routePlanId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canApprove = user?.role === 'SYSTEM_ADMIN';

  const [planId, setPlanId] = useState<string | null>(routePlanId ?? null);
  // صفحة الإدارة تفتح المسودة على خطوة التوزيع مباشرة.
  const [step, setStep] = useState(() => (routePlanId ? Number((location.state as { step?: number } | null)?.step ?? 0) : 0));
  const [loading, setLoading] = useState(Boolean(routePlanId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [info, setInfo] = useState<Info>(EMPTY_INFO);
  const [quotas, setQuotas] = useState<QuotaDraft>({});
  const quotaTotal = quotaDraftTotal(quotas);
  const [structure, setStructure] = useState<PlanStructure | null>(null);
  const [levels, setLevels] = useState<LevelRow[]>([{ nameAr: LEVEL_NAMES[0] }]);
  const [semesters, setSemesters] = useState<Record<number, SemesterRow[]>>({ 0: SEMESTER_NAMES.slice(0, 2).map((nameAr) => ({ nameAr })) });

  const locked = structure !== null && structure.status !== 'DRAFT';

  const loadStructure = useCallback(async (id: string) => {
    const data = await getPlanStructure(id);
    setStructure(data);
    setQuotas(quotaDraftFrom(data.quotas));
    if (data.levels.length === 0) return data;
    setLevels(data.levels.map((level) => ({ id: level.id, nameAr: level.nameAr })));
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
  const programOptions = open.programs.filter((item) => (info.departmentId ? item.departmentId === info.departmentId : !item.departmentId && Boolean(info.collegeId) && item.collegeId === info.collegeId));
  // كلية بلا أقسام: برامجها تتبع الكلية مباشرة، فلا يُطلب القسم.
  const noDepartments = Boolean(info.collegeId) && departmentOptions.length === 0;

  async function run(work: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  const infoValid = Boolean(info.programId && info.nameAr.trim());

  async function saveInfo() {
    const cohortYear = info.cohortYear.trim() ? Number(info.cohortYear) : null;
    const cohortToYear = info.cohortToYear.trim() ? Number(info.cohortToYear) : null;
    const graduationCredits = quotaTotal || (info.graduationCredits.trim() ? Number(info.graduationCredits) : null);
    if (planId) {
      await updateStudyPlan(planId, { nameAr: info.nameAr.trim(), cohortYear, cohortToYear, effectiveFrom: info.effectiveFrom || null, graduationCredits, quotas: quotaInputs(quotas) });
      return;
    }
    const created = await createStudyPlan({ programId: info.programId, nameAr: info.nameAr.trim(), cohortYear, cohortToYear, effectiveFrom: info.effectiveFrom || null, graduationCredits, quotas: quotaInputs(quotas) });
    setPlanId(created.id);
    await loadStructure(created.id);
    navigate(`/supervisor/study-plan/${created.id}/edit`, { replace: true });
  }

  // المستويات وفصولها في خطوة واحدة. التحقق كله قبل أول حفظ حتى لا يُحفظ نصف التعديل.
  async function saveLevels() {
    if (!planId) return;
    for (const [index, level] of levels.entries()) {
      if (!level.nameAr.trim()) throw new Error(tr('enterANameForEachLevel'));
      const rows = semesters[index] ?? [];
      if (rows.length === 0) throw new Error(tr('addAtLeastOneSemesterTo', { nameAr: tTerm(level.nameAr) }));
      if (rows.some((row) => !row.nameAr.trim())) throw new Error(tr('enterANameForEachSemester'));
    }
    for (const [index, level] of levels.entries()) {
      const nameAr = level.nameAr.trim();
      const current = structure?.levels.find((item) => item.id === level.id);
      let levelId = level.id;
      if (!levelId) levelId = (await createAcademicLevel({ studyPlanId: planId, nameAr, levelNumber: index + 1 })).id;
      else if (current && current.nameAr !== nameAr) await updateAcademicLevel(levelId, { nameAr });
      for (const [position, row] of (semesters[index] ?? []).entries()) {
        const semesterName = row.nameAr.trim();
        if (!row.id) await createSemester({ academicYearId: levelId, nameAr: semesterName, semesterNumber: position + 1 });
        else if (current?.semesters.find((item) => item.id === row.id)?.nameAr !== semesterName) await updateSemester(row.id, { nameAr: semesterName });
      }
    }
    await loadStructure(planId);
  }

  async function next() {
    await run(async () => {
      if (!locked && step === 0) { await saveInfo(); if (planId) await loadStructure(planId); }
      if (!locked && step === 2) await saveLevels();
      setStep((current) => Math.min(current + 1, STEPS.length - 1));
    });
  }

  const refresh = useCallback(async () => { if (planId) await loadStructure(planId); }, [planId, loadStructure]);

  function editSemesters(index: number, change: (rows: SemesterRow[]) => SemesterRow[]) {
    setSemesters((current) => ({ ...current, [index]: change(current[index] ?? []) }));
  }

  // المستوى الجديد يأخذ فصول المستوى الذي قبله، فلا يُعاد كتابتها لكل سنة.
  function addLevel() {
    const index = levels.length;
    setLevels((current) => [...current, { nameAr: LEVEL_NAMES[index] ?? '' }]);
    setSemesters((current) => ({ ...current, [index]: (current[index - 1] ?? []).map((row) => ({ nameAr: row.nameAr })) }));
  }

  function removeLevel(index: number) {
    setLevels((current) => current.filter((_, position) => position !== index));
    setSemesters((current) => Object.fromEntries(Object.entries(current).filter(([key]) => Number(key) !== index)));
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

  // الخطة المعتمدة تُعدَّل بنسخة جديدة منها، من مكانها نفسه.
  async function newVersion() {
    if (!planId || !structure || !window.confirm(tr('createANewVersionOfThe2', { nameAr: tTerm(structure.nameAr) }))) return;
    await run(async () => {
      const created = await createStudyPlanVersion(planId);
      await loadStructure(created.id);
      setPlanId(created.id);
      setStep(1);
      navigate(`/supervisor/study-plan/${created.id}/edit`);
    });
  }

  const nextDisabled = busy || loading || (step === 0 && !infoValid) || (step === 2 && levels.length === 0);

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

      {locked && <Alert severity="warning" sx={{ mb: 2 }} action={canApprove && structure?.status === 'APPROVED' ? <Button color="inherit" size="small" disabled={busy} onClick={() => void newVersion()}>{tr('newVersionToEdit')}</Button> : undefined}>{tr('thisPlanIsLockedForEditing2', { v0: structure?.status === 'APPROVED' ? tr('approved3') : tr('oldVersion') })}</Alert>}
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
                <TextField fullWidth select required={!noDepartments} label={tr('departmentSpecialty')} value={info.departmentId} disabled={Boolean(planId) || !info.collegeId || noDepartments}
                  onChange={(event) => setInfo({ ...info, departmentId: event.target.value, programId: '' })}>
                  {departmentOptions.map((item) => <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>)}
                </TextField>
                <TextField fullWidth select required label={tr('programBachelorsDiploma')} value={info.programId} disabled={Boolean(planId) || programOptions.length === 0}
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
                <TextField fullWidth label={tr('graduationHoursOptional')} value={quotaTotal || info.graduationCredits} disabled={locked || quotaTotal > 0} helperText={quotaTotal > 0 ? tr('graduationFromHours') : undefined}
                  onChange={(event) => setInfo({ ...info, graduationCredits: event.target.value.replace(/\D/g, '').slice(0, 3) })} />
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('newVersionsAreCreatedFromThe')}</Typography>
            </Box>

            <Box>
              <Typography sx={{ fontWeight: 800, mb: 0.25 }}>{tr('requirementHours')}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.75 }}>{tr('requirementHoursHint')}</Typography>
              <QuotaEditor draft={quotas} onChange={setQuotas} disabled={locked} />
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

        {step === 1 && structure && planId && (
          <Stack spacing={2}>
            <QuotaBoard quotas={structure.quotas} />
            <PlanCoursesStep planId={planId} structure={structure} locked={locked} onChanged={refresh} onError={setError} />
            <DistributionNotice structure={structure} />
          </Stack>
        )}

        {step === 2 && (
          <Stack spacing={2.5}>
            <Typography color="text.secondary">{tr('levelsAndSemestersHint')}</Typography>
            {levels.map((level, index) => (
              <Paper key={level.id ?? `new-${index}`} variant="outlined" sx={{ p: 2 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
                  <Chip color="primary" label={tr('level4', { v0: index + 1 })} />
                  <TextField size="small" label={tr('levelName')} value={level.nameAr} disabled={locked} sx={{ flex: 1, maxWidth: 420 }}
                    onChange={(event) => setLevels((current) => current.map((row, position) => (position === index ? { ...row, nameAr: event.target.value } : row)))} />
                  {!level.id && !locked && index === levels.length - 1 && levels.length > 1 && <Button color="warning" size="small" onClick={() => removeLevel(index)}>{tr('remove')}</Button>}
                </Stack>
                <Box sx={FIELD_GRID}>
                  {(semesters[index] ?? []).map((row, position) => (
                    <Stack key={row.id ?? `n-${position}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <TextField fullWidth size="small" label={tr('semester5', { v0: position + 1 })} value={row.nameAr} disabled={locked}
                        onChange={(event) => editSemesters(index, (rows) => rows.map((item, at) => (at === position ? { ...item, nameAr: event.target.value } : item)))} />
                      {!row.id && !locked && position === (semesters[index] ?? []).length - 1 && <Button color="warning" size="small" onClick={() => editSemesters(index, (rows) => rows.slice(0, -1))}>{tr('remove')}</Button>}
                    </Stack>
                  ))}
                  {!locked && <Box><Button variant="outlined" onClick={() => editSemesters(index, (rows) => [...rows, { nameAr: SEMESTER_NAMES[rows.length] ?? '' }])}>{tr('addASemester')}</Button></Box>}
                </Box>
              </Paper>
            ))}
            {!locked && <Box><Button variant="outlined" onClick={addLevel}>{tr('addALevel')}</Button></Box>}
            <Typography variant="caption" color="text.secondary">{tr('aSavedLevelCannotBeDeleted')}</Typography>
          </Stack>
        )}

        {step === 3 && structure && planId && <PlanDistributionStep planId={planId} structure={structure} locked={locked} onChanged={refresh} onError={setError} />}

        {step === 4 && structure && <ReviewStep structure={structure} />}
      </Paper>

      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Button onClick={back} disabled={step === 0 || busy}>{tr('previous')}</Button>
        <Stack direction="row" spacing={1}>
          {step < STEPS.length - 1 && <Button variant="contained" onClick={() => void next()} disabled={Boolean(nextDisabled)}>{busy ? <CircularProgress size={20} color="inherit" /> : step === 0 && !planId ? tr('saveAsADraftAndContinue') : tr('next')}</Button>}
          {step === STEPS.length - 1 && (<>
            {planId && <Button variant="outlined" onClick={() => navigate(`/supervisor/study-plan/${planId}/sheets`)}>{tr('planSheets')}</Button>}
            <Button variant="outlined" onClick={() => navigate('/supervisor/study-plan')}>{tr('saveAsADraftAndExit')}</Button>
            {canApprove && !locked && <Button variant="contained" color="success" disabled={busy || Boolean(structure?.checks.blocking.length)} onClick={() => void approve()}>{tr('approveThePlan')}</Button>}
          </>)}
        </Stack>
      </Stack>
    </Box>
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
  const warnings = [...structure.checks.warnings];
  if (structure.totals.byCategory.UNSPECIFIED > 0) warnings.push(tr('someCoursesHaveNoRequirementType'));
  // i18n-data: تنبيه الخادم نفسه باللغتين.
  for (const warning of structure.distribution?.warnings ?? []) if (!/بلا نوع متطلب|with no requirement type/.test(warning)) warnings.push(warning);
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
      <QuotaBoard quotas={structure.quotas} />
      <DistributionNotice structure={structure} hideWarnings />
      {structure.checks.blocking.length > 0 && <Alert inline severity="error"><strong>{tr('fixBeforeApproval')}</strong>{structure.checks.blocking.map((item) => <div key={item}>{item}</div>)}</Alert>}
      {warnings.length > 0 && <Alert severity="warning">{warnings.map((item) => <div key={item}>{item}</div>)}</Alert>}
      {structure.checks.blocking.length === 0 && warnings.length === 0 && <Alert inline severity="success">{tr('thePlanIsCompleteAndReady')}</Alert>}
      <PlanStructureTables structure={structure} />
    </Stack>
  );
}
