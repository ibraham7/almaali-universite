import { tr } from './i18n';
import { LIST_SEPARATOR, joinList, tc, tTerm } from '../../i18n';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ViewListOutlinedIcon from '@mui/icons-material/ViewListOutlined';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import axios from 'axios';

import {
  addCoursePrerequisites,
  addCourseToPlan,
  getAcademicLevels,
  getCourses,
  getPlanCourses,
  getSemesters,
  getStudyPlans,
  studyPlanProgramLabel,
  removePlanCourse,
  reorderPlanCourses,
  type AcademicLevel,
  type Course,
  type CourseRequirement,
  type PlanCourse,
  type Semester,
  type StudyPlan,
} from '../../api/studyPlan';
import { useNavigate } from 'react-router-dom';
import { createStudyPlanVersion } from '../../api/academicStructure';
import { courseLabel, shownCode } from '../../api/courseCode';
import { useAuth } from '../../auth/AuthContext';

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          message?: string | string[];
          errors?: string[];
        }
      | undefined;

    if (Array.isArray(data?.errors)) {
      return joinList(data.errors);
    }

    if (Array.isArray(data?.message)) {
      return joinList(data.message);
    }

    if (typeof data?.message === 'string') {
      return data.message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return tc('anUnexpectedErrorOccurred');
}

function requirementLabel(
  requirement: CourseRequirement,
) {
  return requirement === 'MANDATORY'
    ? tr('required')
    : tr('elective');
}

export default function StudyPlanPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [studyPlans, setStudyPlans] =
    useState<StudyPlan[]>([]);

  const [levels, setLevels] =
    useState<AcademicLevel[]>([]);

  const [semesters, setSemesters] =
    useState<Semester[]>([]);

  const [courses, setCourses] =
    useState<Course[]>([]);

  const [planCourses, setPlanCourses] =
    useState<PlanCourse[]>([]);

  const [programId, setProgramId] =
    useState('');

  const [studyPlanId, setStudyPlanId] =
    useState('');

  const [academicYearId, setAcademicYearId] =
    useState('');

  const [semesterId, setSemesterId] =
    useState('');

  const [loading, setLoading] =
    useState(true);

  const [coursesLoading, setCoursesLoading] =
    useState(false);

  const [actionLoading, setActionLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const [dialogOpen, setDialogOpen] =
    useState(false);

  const [selectedCourseId, setSelectedCourseId] =
    useState('');

  const [requirement, setRequirement] =
    useState<CourseRequirement>('MANDATORY');

  const [prerequisiteDialogCourse, setPrerequisiteDialogCourse] =
    useState<PlanCourse | null>(null);

  const [removeTarget, setRemoveTarget] =
    useState<PlanCourse | null>(null);

  const [removeReason, setRemoveReason] =
    useState('');

  const [selectedPrerequisiteIds, setSelectedPrerequisiteIds] =
    useState<string[]>([]);

  // البرامج المتاحة (واحد لكل برنامج) مع كليتها وقسمها، لاختيار متتابع: الكلية ← القسم ← البرنامج (بكالوريوس، دبلوم...).
  const programOptions = useMemo(() => {
    const seen = new Map<string, { id: string; college: string; department: string; label: string }>();
    for (const plan of studyPlans) {
      if (!seen.has(plan.programId)) {
        seen.set(plan.programId, {
          id: plan.programId,
          college: plan.program?.college?.nameAr ?? plan.program?.department?.college?.nameAr ?? '—',
          department: plan.program?.department?.nameAr ?? '—',
          label: tTerm(plan.program?.nameAr) || studyPlanProgramLabel(plan) || tTerm(plan.nameAr),
        });
      }
    }
    return [...seen.values()];
  }, [studyPlans]);
  const currentProgram = programOptions.find((item) => item.id === programId);
  const collegeNames = useMemo(() => [...new Set(programOptions.map((item) => item.college))], [programOptions]);
  const departmentNames = useMemo(() => [...new Set(programOptions.filter((item) => item.college === currentProgram?.college).map((item) => item.department))], [programOptions, currentProgram]);
  const levelPrograms = useMemo(() => programOptions.filter((item) => item.college === currentProgram?.college && item.department === currentProgram?.department), [programOptions, currentProgram]);

  const chooseProgram = (nextProgramId: string) => {
    setProgramId(nextProgramId);
    setStudyPlanId(studyPlans.find((plan) => plan.programId === nextProgramId)?.id ?? '');
  };

  const programPlans = useMemo(
    () => studyPlans.filter((plan) => plan.programId === programId),
    [studyPlans, programId],
  );

  const selectedPlan = useMemo(
    () =>
      studyPlans.find(
        (plan) => plan.id === studyPlanId,
      ),
    [studyPlans, studyPlanId],
  );

  const selectedLevel = useMemo(
    () =>
      levels.find(
        (level) =>
          level.id === academicYearId,
      ),
    [levels, academicYearId],
  );

  const selectedSemester = useMemo(
    () =>
      semesters.find(
        (semester) =>
          semester.id === semesterId,
      ),
    [semesters, semesterId],
  );

  const availableCourses = useMemo(() => {
    const existingIds = new Set(
      planCourses.map(
        (item) => item.courseId,
      ),
    );

    return courses.filter(
      (course) =>
        course.status === 'ACTIVE' &&
        !existingIds.has(course.id),
    );
  }, [courses, planCourses]);

  const totalCredits = useMemo(
    () =>
      planCourses.reduce(
        (sum, item) =>
          sum + item.course.credits,
        0,
      ),
    [planCourses],
  );

  const loadInitialData =
    useCallback(async () => {
      setLoading(true);
      setError('');

      try {
        const [plansData, coursesData] =
          await Promise.all([
            getStudyPlans(),
            getCourses(),
          ]);

        setStudyPlans(plansData);
        setCourses(coursesData);

        if (plansData.length > 0) {
          setStudyPlanId(
            (current) =>
              current || plansData[0].id,
          );
          setProgramId(
            (current) =>
              current || plansData[0].programId,
          );
        }
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    if (!studyPlanId) {
      setLevels([]);
      setAcademicYearId('');
      setSemesters([]);
      setSemesterId('');
      setPlanCourses([]);
      return;
    }

    let active = true;

    const loadLevels = async () => {
      setCoursesLoading(true);
      setError('');
      setSuccess('');

      try {
        const data =
          await getAcademicLevels(
            studyPlanId,
          );

        if (!active) return;

        setLevels(data);

        setAcademicYearId(
          data[0]?.id ?? '',
        );

        setSemesters([]);
        setSemesterId('');
        setPlanCourses([]);
      } catch (err) {
        if (active) {
          setError(
            getErrorMessage(err),
          );
        }
      } finally {
        if (active) {
          setCoursesLoading(false);
        }
      }
    };

    void loadLevels();

    return () => {
      active = false;
    };
  }, [studyPlanId]);

  useEffect(() => {
    if (!academicYearId) {
      setSemesters([]);
      setSemesterId('');
      setPlanCourses([]);
      return;
    }

    let active = true;

    const loadSemesters = async () => {
      setCoursesLoading(true);
      setError('');
      setSuccess('');

      try {
        const data =
          await getSemesters(
            academicYearId,
          );

        if (!active) return;

        setSemesters(data);
        setSemesterId(
          data[0]?.id ?? '',
        );
        setPlanCourses([]);
      } catch (err) {
        if (active) {
          setError(
            getErrorMessage(err),
          );
        }
      } finally {
        if (active) {
          setCoursesLoading(false);
        }
      }
    };

    void loadSemesters();

    return () => {
      active = false;
    };
  }, [academicYearId]);

  const loadPlanCourses =
    useCallback(async () => {
      if (
        !studyPlanId ||
        !academicYearId ||
        !semesterId
      ) {
        setPlanCourses([]);
        return;
      }

      setCoursesLoading(true);
      setError('');

      try {
        const response =
          await getPlanCourses(
            studyPlanId,
            academicYearId,
            semesterId,
          );

        if (!response.success) {
          setError(
            response.errors?.join(LIST_SEPARATOR) ??
              tr('thePlanCoursesCouldNotBe'),
          );

          setPlanCourses([]);
          return;
        }

        setPlanCourses(
          response.courses,
        );
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setCoursesLoading(false);
      }
    }, [
      studyPlanId,
      academicYearId,
      semesterId,
    ]);

  useEffect(() => {
    void loadPlanCourses();
  }, [loadPlanCourses]);

  // الخطة المعتمدة أو القديمة مقفلة: لا تُعرض أزرار لا تعمل، بل زر نسخة جديدة للتعديل.
  const locked = selectedPlan?.status !== undefined && selectedPlan.status !== 'DRAFT';
  const canVersion = selectedPlan?.status === 'APPROVED' && user?.role === 'SYSTEM_ADMIN';

  async function newVersion() {
    if (!selectedPlan || !window.confirm(tr('createANewVersionOfThe2', { nameAr: tTerm(selectedPlan.nameAr) }))) return;
    try {
      setActionLoading(true); setError('');
      const created = await createStudyPlanVersion(selectedPlan.id);
      navigate(`/supervisor/study-plan/${created.id}/edit`, { state: { step: 1 } });
    } catch (cause) { setError(getErrorMessage(cause)); } finally { setActionLoading(false); }
  }

  const handleOpenAddDialog = () => {
    setSelectedCourseId(
      availableCourses[0]?.id ?? '',
    );

    setRequirement('MANDATORY');
    setDialogOpen(true);
    setError('');
    setSuccess('');
  };

  const handleAddCourse = async () => {
    if (
      !studyPlanId ||
      !academicYearId ||
      !semesterId ||
      !selectedCourseId
    ) {
      setError(
        tr('chooseThePlanLevelSemesterAnd'),
      );
      return;
    }

    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await addCourseToPlan({
          studyPlanId,
          academicYearId,
          semesterId,
          courseId:
            selectedCourseId,
          priority:
            planCourses.length + 1,
          requirement,
        });

      if (!response.success) {
        setError(
          response.errors?.join(LIST_SEPARATOR) ??
            tr('theCourseCouldNotBeAdded'),
        );
        return;
      }

      setDialogOpen(false);
      setSelectedCourseId('');

      setSuccess(
        tr('theCourseWasAddedToThe'),
      );

      await loadPlanCourses();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  // إزالة المقرر من الخطة بسبب إلزامي (لا حذف نهائي: يبقى بالسجل بحالة «مُزال»)
  const handleRemoveFromPlan = async () => {
    if (!removeTarget || !removeReason.trim()) return;

    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await removePlanCourse(
        removeTarget.id,
        removeReason.trim(),
      );

      setRemoveTarget(null);
      setRemoveReason('');
      setSuccess(response.message);
      await loadPlanCourses();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const openPrerequisiteDialog = (
    item: PlanCourse,
  ) => {
    setPrerequisiteDialogCourse(item);
    setSelectedPrerequisiteIds([]);
    setError('');
    setSuccess('');
  };

  const handleAddPrerequisite = async () => {
    if (
      !prerequisiteDialogCourse ||
      !selectedPrerequisiteIds.length
    ) {
      setError(
        tr('chooseThePrerequisiteCourseFirst'),
      );
      return;
    }

    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await addCoursePrerequisites({
          courseId:
            prerequisiteDialogCourse.courseId,
          prerequisiteIds:
            selectedPrerequisiteIds,
        });

      if (!response.success) {
        setError(
          response.errors?.join(LIST_SEPARATOR) ??
            tr('thePrerequisiteCouldNotBeAdded'),
        );
        return;
      }

      setPrerequisiteDialogCourse(null);
      setSelectedPrerequisiteIds([]);

      setSuccess(
        tr('prerequisiteWasAdded', { count: selectedPrerequisiteIds.length }),
      );

      const [coursesData] =
        await Promise.all([
          getCourses(),
          loadPlanCourses(),
        ]);

      setCourses(coursesData);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleMove = async (
    index: number,
    direction: 'up' | 'down',
  ) => {
    const targetIndex =
      direction === 'up'
        ? index - 1
        : index + 1;

    if (
      targetIndex < 0 ||
      targetIndex >= planCourses.length
    ) {
      return;
    }

    const reordered = [
      ...planCourses,
    ];

    [
      reordered[index],
      reordered[targetIndex],
    ] = [
      reordered[targetIndex],
      reordered[index],
    ];

    const items = reordered.map(
      (item, itemIndex) => ({
        id: item.id,
        priority: itemIndex + 1,
      }),
    );

    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await reorderPlanCourses({
          studyPlanId,
          academicYearId,
          items,
        });

      if (!response.success) {
        setError(
          response.errors?.join(LIST_SEPARATOR) ??
            tr('theCoursesCouldNotBeReordered'),
        );
        return;
      }

      setPlanCourses(
        response.courses,
      );

      setSuccess(
        tr('thePriorityOrderWasUpdated'),
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: 350,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader icon={<AccountTreeRoundedIcon />} tone="green">
        <Box>
          <Typography
            variant="h4"
            sx={{
              fontSize: {
                xs: 25,
                md: 30,
              },
              mb: 0.8,
            }}
          >
            {tr('studyPlanManagement')}
          </Typography>

          <Typography
            color="text.secondary"
            sx={{ fontSize: 14 }}
          >
            {tr('manageThePlanCoursesByLevel')}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="outlined" onClick={() => navigate('/supervisor/study-plan/new')}>
            {tr('createANewPlan')}
          </Button>

          <Button
            variant="contained"
            startIcon={
              <AddRoundedIcon />
            }
            disabled={
              !semesterId ||
              actionLoading ||
              availableCourses.length ===
                0 ||
              locked
            }
            onClick={
              handleOpenAddDialog
            }
          >
            {tr('addACourse')}
          </Button>
        </Stack>
      </PageHeader>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert
          severity="success"
          sx={{ mb: 2 }}
        >
          {success}
        </Alert>
      )}

      {locked && (
        <Alert severity="warning" sx={{ mb: 2 }} action={canVersion ? <Button color="inherit" size="small" disabled={actionLoading} onClick={() => void newVersion()}>{tr('newVersionToEdit')}</Button> : undefined}>
          {tr('thisPlanIsLockedForEditing2', { v0: selectedPlan?.status === 'APPROVED' ? tr('approved3') : tr('oldVersion') })}
        </Alert>
      )}

      {selectedPlan && !locked && (
        <Alert severity="info" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => navigate(`/supervisor/study-plan/${selectedPlan.id}/edit`, { state: { step: 3 } })}>{tr('distributeTheCourses')}</Button>}>
          {tr('moveCoursesBetweenSemestersHint')}
        </Alert>
      )}

      <Alert
        severity="info"
        sx={{
          mb: 3,
          border:
            '1px solid #D6E7F5',
        }}
      >
        {tr('thePriorityHereOnlyOrdersThe')}
      </Alert>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography
            variant="h6"
            sx={{ mb: 2.5 }}
          >
            {tr('chooseThePlanAndSemester')}
          </Typography>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                md: 'repeat(3, 1fr)',
              },
              gap: 2,
            }}
          >
            <FormControl fullWidth>
              <InputLabel>{tr('college')}</InputLabel>
              <Select value={currentProgram?.college ?? ''} label={tr('college')} onChange={(event) => { const first = programOptions.find((item) => item.college === event.target.value); if (first) chooseProgram(first.id); }}>
                {collegeNames.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel>{tr('departmentSpecialty')}</InputLabel>
              <Select value={currentProgram?.department ?? ''} label={tr('departmentSpecialty')} onChange={(event) => { const first = programOptions.find((item) => item.college === currentProgram?.college && item.department === event.target.value); if (first) chooseProgram(first.id); }}>
                {departmentNames.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel>{tr('program')}</InputLabel>
              <Select value={programId} label={tr('program')} onChange={(event) => chooseProgram(event.target.value)}>
                {levelPrograms.map((program) => <MenuItem key={program.id} value={program.id}>{program.label}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl
              fullWidth
              disabled={!programId}
            >
              <InputLabel>
                {tr('studyPlan2')}
              </InputLabel>

              <Select
                value={studyPlanId}
                label={tr('studyPlan2')}
                onChange={(event) =>
                  setStudyPlanId(
                    event.target.value,
                  )
                }
              >
                {programPlans.map(
                  (plan) => (
                    <MenuItem
                      key={plan.id}
                      value={plan.id}
                    >
                      {plan.status ? tr('version3', { nameAr: tTerm(plan.nameAr), versionNumber: plan.versionNumber ?? 1, v2: plan.status === 'DRAFT' ? tr('draft') : plan.status === 'APPROVED' ? tr('approved3') : tr('oldVersion') }) : tTerm(plan.nameAr)}
                    </MenuItem>
                  ),
                )}
              </Select>
            </FormControl>

            <FormControl
              fullWidth
              disabled={!studyPlanId}
            >
              <InputLabel>
                {tr('level3')}
              </InputLabel>

              <Select
                value={
                  academicYearId
                }
                label={tr('level3')}
                onChange={(event) =>
                  setAcademicYearId(
                    event.target.value,
                  )
                }
              >
                {levels.map(
                  (level) => (
                    <MenuItem
                      key={level.id}
                      value={level.id}
                    >
                      {tTerm(level.nameAr)}
                    </MenuItem>
                  ),
                )}
              </Select>
            </FormControl>

            <FormControl
              fullWidth
              disabled={
                !academicYearId
              }
            >
              <InputLabel>
                {tr('semester')}
              </InputLabel>

              <Select
                value={semesterId}
                label={tr('semester')}
                onChange={(event) =>
                  setSemesterId(
                    event.target.value,
                  )
                }
              >
                {semesters.map(
                  (semester) => (
                    <MenuItem
                      key={semester.id}
                      value={
                        semester.id
                      }
                    >
                      {
                        tTerm(semester.nameAr)
                      }
                    </MenuItem>
                  ),
                )}
              </Select>
            </FormControl>
          </Box>

          {(selectedPlan ||
            selectedLevel ||
            selectedSemester) && (
            <Stack
              direction="row"
              sx={{
                mt: 2.5,
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              {selectedPlan && (
                <Chip
                  label={
                    tTerm(selectedPlan.nameAr)
                  }
                  variant="outlined"
                />
              )}

              {selectedLevel && (
                <Chip
                  label={
                    tTerm(selectedLevel.nameAr)
                  }
                  variant="outlined"
                />
              )}

              {selectedSemester && (
                <Chip
                  label={
                    tTerm(selectedSemester.nameAr)
                  }
                  variant="outlined"
                />
              )}
            </Stack>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent
          sx={{
            p: {
              xs: '22px !important',
              md: '28px !important',
            },
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexDirection: {
                xs: 'column',
                sm: 'row',
              },
              justifyContent:
                'space-between',
              alignItems: {
                xs: 'flex-start',
                sm: 'center',
              },
              gap: 2,
              pb: 2.5,
              mb: 3,
              borderBottom:
                '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box>
              <Typography variant="h6">
                {tr('planCourses')}
              </Typography>

              <Typography
                color="text.secondary"
                sx={{
                  fontSize: 12,
                  mt: 0.4,
                }}
              >
                {tr('thePriorityOrderIsForThe')}
              </Typography>
            </Box>

            <Stack
              direction="row"
              sx={{
                gap: 1,
                flexWrap: 'wrap',
              }}
            >
              <Chip
                label={tr('course', { count: planCourses.length })}
                variant="outlined"
              />

              <Chip
                label={tr('hour3', { count: totalCredits })}
                variant="outlined"
              />
            </Stack>
          </Box>

          {coursesLoading ? (
            <Box
              sx={{
                minHeight: 220,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <CircularProgress />
            </Box>
          ) : !semesterId ? (
            <Box
              sx={{
                minHeight: 260,
                display: 'flex',
                flexDirection:
                  'column',
                alignItems: 'center',
                justifyContent:
                  'center',
                textAlign: 'center',
              }}
            >
              <ViewListOutlinedIcon
                sx={{
                  fontSize: 42,
                  mb: 2,
                  color:
                    'text.secondary',
                }}
              />

              <Typography variant="h6">
                {tr('chooseTheSemester2')}
              </Typography>
            </Box>
          ) : planCourses.length ===
            0 ? (
            <Box
              sx={{
                minHeight: 260,
                display: 'flex',
                flexDirection:
                  'column',
                alignItems: 'center',
                justifyContent:
                  'center',
                textAlign: 'center',
              }}
            >
              <Box
                sx={{
                  width: 64,
                  height: 64,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: 3,
                  bgcolor:
                    'rgba(6,45,86,0.07)',
                  color: '#062D56',
                  mb: 2,
                }}
              >
                <ViewListOutlinedIcon
                  sx={{
                    fontSize: 30,
                  }}
                />
              </Box>

              <Typography
                variant="h6"
                sx={{ mb: 0.7 }}
              >
                {tr('noCourses')}
              </Typography>

              <Typography
                color="text.secondary"
                sx={{
                  maxWidth: 430,
                  fontSize: 13,
                }}
              >
                {tr('noCoursesHaveBeenAddedTo')}
              </Typography>
            </Box>
          ) : (
            <Stack spacing={1.5}>
              {planCourses.map(
                (item, index) => (
                  <Box
                    key={item.id}
                    sx={{
                      display: 'flex',
                      flexDirection: {
                        xs: 'column',
                        md: 'row',
                      },
                      alignItems: {
                        xs: 'stretch',
                        md: 'center',
                      },
                      justifyContent:
                        'space-between',
                      gap: 2,
                      p: 2,
                      border:
                        '1px solid',
                      borderColor:
                        'divider',
                      borderRadius: 2.5,
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={2}
                      sx={{ alignItems: 'center' }}
                    >
                      <Box
                        sx={{
                          width: 44,
                          height: 44,
                          borderRadius: 2,
                          display: 'grid',
                          placeItems:
                            'center',
                          bgcolor:
                            'rgba(6,45,86,0.07)',
                          color:
                            '#062D56',
                          flexShrink: 0,
                        }}
                      >
                        <MenuBookOutlinedIcon />
                      </Box>

                      <Box>
                        <Stack
                          direction="row"
                          sx={{
                            gap: 1,
                            alignItems: 'center',
                            flexWrap: 'wrap',
                          }}
                        >
                          {shownCode(item.course.code) && <Typography
                            sx={{
                              fontWeight:
                                700,
                            }}
                          >
                            {item.course.code}
                          </Typography>}

                          <Chip
                            size="small"
                            label={tr('priority', { priority: item.priority })}
                          />

                          <Chip
                            size="small"
                            variant="outlined"
                            label={requirementLabel(
                              item.requirement,
                            )}
                          />
                        </Stack>

                        <Typography
                          sx={{
                            mt: 0.5,
                            fontWeight:
                              600,
                          }}
                        >
                          {
                            tTerm(item.course
                              .nameAr)
                          }
                        </Typography>

                        <Typography
                          color="text.secondary"
                          sx={{
                            mt: 0.3,
                            fontSize: 12,
                          }}
                        >
                          {tr('creditHour', { count: item.course
                              .credits })}
                        </Typography>

                        <Box
                          sx={{
                            mt: 1.2,
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 0.7,
                          }}
                        >
                          <Typography
                            color="text.secondary"
                            sx={{
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          >
                            {tr('prerequisites3')}
                          </Typography>

                          {(item.course.prerequisites ?? [])
                            .length === 0 ? (
                            <Typography
                              color="text.secondary"
                              sx={{ fontSize: 12 }}
                            >
                              {tr('none')}
                            </Typography>
                          ) : (
                            (item.course.prerequisites ?? []).map(
                              (entry) => (
                                <Chip
                                  key={entry.prerequisiteId}
                                  size="small"
                                  variant="outlined"
                                  label={courseLabel(entry.prerequisite.code, tTerm(entry.prerequisite.nameAr))}
                                />
                              ),
                            )
                          )}
                        </Box>
                      </Box>
                    </Stack>

                    {!locked && <Stack
                      direction="row"
                      sx={{
                        gap: 1,
                        flexWrap: 'wrap',
                        justifyContent: {
                          xs: 'flex-end',
                          md: 'initial',
                        },
                      }}
                    >
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={
                          index === 0 ||
                          actionLoading
                        }
                        onClick={() =>
                          void handleMove(
                            index,
                            'up',
                          )
                        }
                        startIcon={
                          <ArrowUpwardRoundedIcon />
                        }
                      >
                        {tr('up')}
                      </Button>

                      <Button
                        size="small"
                        variant="outlined"
                        disabled={
                          index ===
                            planCourses.length -
                              1 ||
                          actionLoading
                        }
                        onClick={() =>
                          void handleMove(
                            index,
                            'down',
                          )
                        }
                        startIcon={
                          <ArrowDownwardRoundedIcon />
                        }
                      >
                        {tr('down')}
                      </Button>

                      <Button
                        size="small"
                        variant="outlined"
                        disabled={actionLoading}
                        onClick={() =>
                          openPrerequisiteDialog(
                            item,
                          )
                        }
                      >
                        {tr('prerequisites2')}
                      </Button>

                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        disabled={actionLoading}
                        onClick={() => {
                          setRemoveTarget(item);
                          setRemoveReason('');
                          setError('');
                          setSuccess('');
                        }}
                      >
                        {tr('removeFromThePlan')}
                      </Button>

                    </Stack>}
                  </Box>
                ),
              )}
            </Stack>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => {
          if (!actionLoading) {
            setDialogOpen(false);
          }
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {tr('addACourseToThePlan')}
        </DialogTitle>

        <DialogContent>
          <Stack
            spacing={2.5}
            sx={{ pt: 1 }}
          >
            <FormControl fullWidth>
              <InputLabel>
                {tr('course2')}
              </InputLabel>

              <Select
                value={
                  selectedCourseId
                }
                label={tr('course2')}
                onChange={(event) =>
                  setSelectedCourseId(
                    event.target.value,
                  )
                }
              >
                {availableCourses.map(
                  (course) => (
                    <MenuItem
                      key={course.id}
                      value={course.id}
                    >
                      {tr('hours3', { v0: courseLabel(course.code, course.nameAr), credits: course.credits })}
                    </MenuItem>
                  ),
                )}
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel>
                {tr('courseTypeInThePlan')}
              </InputLabel>

              <Select
                value={requirement}
                label={tr('courseTypeInThePlan')}
                onChange={(event) =>
                  setRequirement(
                    event.target
                      .value as CourseRequirement,
                  )
                }
              >
                <MenuItem value="MANDATORY">
                  {tr('required')}
                </MenuItem>

                <MenuItem value="ELECTIVE">
                  {tr('elective')}
                </MenuItem>
              </Select>
            </FormControl>

            <Alert severity="info">
              {tr('theCourseWillBePlacedAt', { v0: planCourses.length + 1 })}
            </Alert>
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{ px: 3, pb: 2.5 }}
        >
          <Button
            onClick={() =>
              setDialogOpen(false)
            }
            disabled={actionLoading}
          >
            {tc('cancel')}
          </Button>

          <Button
            variant="contained"
            disabled={
              !selectedCourseId ||
              actionLoading
            }
            onClick={() =>
              void handleAddCourse()
            }
          >
            {actionLoading
              ? tr('adding')
              : tr('addTheCourse')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => {
          if (!actionLoading) {
            setRemoveTarget(null);
            setRemoveReason('');
          }
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{tr('removeACourseFromThePlan')}</DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {removeTarget && (
              <Typography>
                {tr('course3', { v0: courseLabel(removeTarget.course.code, removeTarget.course.nameAr) })}
              </Typography>
            )}

            <Alert severity="info">
              {tr('theCourseIsNotPermanentlyDeleted')}
            </Alert>

            <TextField
              label={tr('removalReasonRequired')}
              value={removeReason}
              onChange={(event) => setRemoveReason(event.target.value)}
              multiline
              minRows={2}
              fullWidth
              required
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>

        <DialogActions>
          <Button
            disabled={actionLoading}
            onClick={() => {
              setRemoveTarget(null);
              setRemoveReason('');
            }}
          >
            {tc('cancel')}
          </Button>

          <Button
            variant="contained"
            color="error"
            disabled={!removeReason.trim() || actionLoading}
            onClick={() => void handleRemoveFromPlan()}
          >
            {actionLoading ? tr('removing') : tr('removeFromThePlan')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(prerequisiteDialogCourse)}
        onClose={() => {
          if (!actionLoading) {
            setPrerequisiteDialogCourse(null);
            setSelectedPrerequisiteIds([]);
          }
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{tr('managePrerequisites')}</DialogTitle>

        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {prerequisiteDialogCourse && (
              <Alert severity="info">
                {tr('course3', { v0: courseLabel(prerequisiteDialogCourse.course.code, prerequisiteDialogCourse.course.nameAr) })}
              </Alert>
            )}

            <FormControl fullWidth>
              <InputLabel>{tr('prerequisite')}</InputLabel>
              <Select
                multiple
                value={selectedPrerequisiteIds}
                renderValue={(selected) => (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {(selected as string[]).map((id) => {
                      const course = courses.find((item) => item.id === id);
                      return <Chip key={id} size="small" label={course ? courseLabel(course.code, course.nameAr) : id} />;
                    })}
                  </Box>
                )}
                label={tr('prerequisite')}
                onChange={(event) =>
                  setSelectedPrerequisiteIds(typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value)
                }
              >
                {courses
                  .filter((course) => {
                    if (!prerequisiteDialogCourse) return false;

                    const existingIds = new Set(
                      (prerequisiteDialogCourse.course.prerequisites ?? []).map(
                        (entry) => entry.prerequisiteId,
                      ),
                    );

                    return (
                      course.status === 'ACTIVE' &&
                      course.id !== prerequisiteDialogCourse.courseId &&
                      !existingIds.has(course.id)
                    );
                  })
                  .map((course) => (
                    <MenuItem key={course.id} value={course.id}>
                      {courseLabel(course.code, course.nameAr)}
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>

            {prerequisiteDialogCourse &&
              (prerequisiteDialogCourse.course.prerequisites ?? []).length > 0 && (
                <Box>
                  <Typography sx={{ mb: 1, fontWeight: 600, fontSize: 13 }}>
                    {tr('currentPrerequisites')}
                  </Typography>
                  <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                    {(prerequisiteDialogCourse.course.prerequisites ?? []).map(
                      (entry) => (
                        <Chip
                          key={entry.prerequisiteId}
                          label={courseLabel(entry.prerequisite.code, tTerm(entry.prerequisite.nameAr))}
                          variant="outlined"
                        />
                      ),
                    )}
                  </Stack>
                </Box>
              )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button
            disabled={actionLoading}
            onClick={() => {
              setPrerequisiteDialogCourse(null);
              setSelectedPrerequisiteIds([]);
            }}
          >
            {tc('cancel')}
          </Button>

          <Button
            variant="contained"
            disabled={!selectedPrerequisiteIds.length || actionLoading}
            onClick={() => void handleAddPrerequisite()}
          >
            {actionLoading ? tr('saving2') : tr('addTheSelected')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
