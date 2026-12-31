import { tr } from './i18n';
import { LIST_SEPARATOR, joinList, tc, tTerm } from '../../i18n';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputAdornment, InputLabel, MenuItem, Select, Stack, TablePagination, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import axios from 'axios';

import {
  addCoursePrerequisites,
  createCourse,
  getCourses,
  updateCourse,
  type Course,
  type CoursePayload,
  type CourseRequirement,
  type CourseStatus,
  type CourseType,
} from '../../api/courses';

import {
  getAcademicLevels,
  getColleges,
  getDepartments,
  getPrograms,
  getSemesters,
  getStudyPlans,
  type AcademicLevel,
  type College,
  type Department,
  type Program,
  type Semester,
  type StudyPlan,
} from '../../api/academicStructure';

import CourseImportDialog from './CourseImportDialog';
import { useAuth } from '../../auth/AuthContext';
import { isAcademicReadOnly } from '../../auth/academicAccess';
import { courseLabel, shownCode } from '../../api/courseCode';

interface CourseForm {
  code: string;
  nameAr: string;
  nameEn: string;
  credits: string;
  ects: string;
  type: CourseType;
  requirement: CourseRequirement;
  description: string;
  status: CourseStatus;
  collegeId: string;
  departmentId: string;
  programId: string;
  studyPlanId: string;
  academicYearId: string;
  semesterId: string;
}

const emptyForm: CourseForm = {
  code: '',
  nameAr: '',
  nameEn: '',
  credits: '3',
  ects: '0',
  type: 'THEORY',
  requirement: 'MANDATORY',
  description: '',
  status: 'ACTIVE',
  collegeId: '',
  departmentId: '',
  programId: '',
  studyPlanId: '',
  academicYearId: '',
  semesterId: '',
};

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string | string[]; errors?: string[] }
      | undefined;

    if (data?.errors?.length) return joinList(data.errors);
    if (Array.isArray(data?.message)) return joinList(data.message);
    if (typeof data?.message === 'string') return data.message;
  }

  if (error instanceof Error) return error.message;
  return tc('anUnexpectedErrorOccurred');
}

function typeLabel(type: CourseType) {
  return type === 'THEORY' ? tr('theory') : tr('practical');
}

function requirementLabel(requirement: CourseRequirement) {
  return requirement === 'MANDATORY' ? tr('mandatory') : tr('elective');
}

function statusLabel(status: CourseStatus) {
  return status === 'ACTIVE' ? tr('active') : tr('notActive2');
}

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [levels, setLevels] = useState<AcademicLevel[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [requirementFilter, setRequirementFilter] = useState('');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [prerequisiteDialogOpen, setPrerequisiteDialogOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [prerequisiteCourse, setPrerequisiteCourse] = useState<Course | null>(null);
  const [selectedPrerequisiteIds, setSelectedPrerequisiteIds] = useState<string[]>([]);
  const { user } = useAuth();
  const readOnly = isAcademicReadOnly(user);
  const canImport = user?.role === 'SYSTEM_ADMIN';
  const [importOpen, setImportOpen] = useState(false);
  const [form, setForm] = useState<CourseForm>(emptyForm);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const [
        coursesData,
        collegesData,
        departmentsData,
        programsData,
        plansData,
        levelsData,
        semestersData,
      ] = await Promise.all([
        getCourses(),
        getColleges(),
        getDepartments(),
        getPrograms(),
        getStudyPlans(),
        getAcademicLevels(),
        getSemesters(),
      ]);

      setCourses(coursesData.courses);
      setColleges(collegesData);
      setDepartments(departmentsData);
      setPrograms(programsData);
      setStudyPlans(plansData);
      setLevels(levelsData);
      setSemesters(semestersData);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredCourses = useMemo(() => {
    const normalized = search.trim().toLowerCase();

    return courses.filter((course) => {
      if (statusFilter && course.status !== statusFilter) return false;
      if (requirementFilter && course.requirement !== requirementFilter) return false;
      if (collegeFilter && !(course.planCourses ?? []).some((pc) => {
        const program = pc.studyPlan.program;
        return (program.college?.id ?? program.department?.college.id) === collegeFilter;
      })) return false;
      if (!normalized) return true;

      return [course.code, course.nameAr, course.nameEn ?? ''].some((value) =>
        value.toLowerCase().includes(normalized),
      );
    });
  }, [courses, search, statusFilter, requirementFilter, collegeFilter]);

  const currentPage = Math.min(page, Math.max(0, Math.ceil(filteredCourses.length / rowsPerPage) - 1));
  const visibleCourses = useMemo(
    () => filteredCourses.slice(currentPage * rowsPerPage, currentPage * rowsPerPage + rowsPerPage),
    [filteredCourses, currentPage, rowsPerPage],
  );

  // A course must be attached to a study plan, and advisors only receive the
  // plans of their assigned programs, so offer only paths that lead to a plan.
  const plannedPrograms = useMemo(() => {
    const planProgramIds = new Set(studyPlans.map((plan) => plan.programId));
    return programs.filter((item) => planProgramIds.has(item.id));
  }, [programs, studyPlans]);

  const selectableColleges = useMemo(() => {
    const collegeIds = new Set(plannedPrograms.map((item) =>
      item.collegeId ?? departments.find((department) => department.id === item.departmentId)?.collegeId,
    ));
    return colleges.filter((item) => collegeIds.has(item.id));
  }, [colleges, departments, plannedPrograms]);

  const visibleDepartments = useMemo(() => {
    const departmentIds = new Set(plannedPrograms.map((item) => item.departmentId));
    return departments.filter((item) => item.collegeId === form.collegeId && departmentIds.has(item.id));
  }, [departments, plannedPrograms, form.collegeId]);

  const visiblePrograms = useMemo(
    () => plannedPrograms.filter((item) => form.departmentId
      ? item.departmentId === form.departmentId
      : !item.departmentId && item.collegeId === form.collegeId),
    [plannedPrograms, form.departmentId, form.collegeId],
  );

  const visiblePlans = useMemo(
    () => studyPlans.filter((item) => item.programId === form.programId),
    [studyPlans, form.programId],
  );

  const visibleLevels = useMemo(
    () =>
      levels
        .filter((item) => item.studyPlanId === form.studyPlanId)
        .sort((a, b) => a.levelNumber - b.levelNumber),
    [levels, form.studyPlanId],
  );

  const visibleSemesters = useMemo(
    () =>
      semesters
        .filter((item) => item.academicYearId === form.academicYearId)
        .sort((a, b) => a.semesterNumber - b.semesterNumber),
    [semesters, form.academicYearId],
  );

  const prerequisiteOptions = useMemo(() => {
    if (!prerequisiteCourse) return [];

    const existingIds = new Set(
      prerequisiteCourse.prerequisites.map((relation) => relation.prerequisiteId),
    );

    return courses.filter(
      (course) => course.id !== prerequisiteCourse.id && !existingIds.has(course.id),
    );
  }, [courses, prerequisiteCourse]);

  function openCreate() {
    setEditingCourse(null);
    setForm(emptyForm);
    setError('');
    setSuccess('');
    setDialogOpen(true);
  }

  function openEdit(course: Course) {
    setEditingCourse(course);
    setForm({
      code: shownCode(course.code),
      nameAr: course.nameAr,
      nameEn: course.nameEn ?? '',
      credits: String(course.credits),
      ects: String(course.ects ?? 0),
      type: course.type,
      requirement: course.requirement,
      description: course.description ?? '',
      status: course.status,
      collegeId: '',
      departmentId: '',
      programId: '',
      studyPlanId: '',
      academicYearId: '',
      semesterId: '',
    });
    setError('');
    setSuccess('');
    setDialogOpen(true);
  }

  function openPrerequisites(course: Course) {
    setPrerequisiteCourse(course);
    setSelectedPrerequisiteIds([]);
    setError('');
    setSuccess('');
    setPrerequisiteDialogOpen(true);
  }

  async function handleSave() {
    const credits = Number(form.credits);
    const ects = Number(form.ects);

    const keepsCode = Boolean(editingCourse && !shownCode(editingCourse.code));
    if ((!form.code.trim() && !keepsCode) || !form.nameAr.trim()) {
      setError(tr('theCourseCodeAndArabicName'));
      return;
    }

    if (!Number.isInteger(credits) || credits < 1) {
      setError(tr('theHoursMustBeAWhole'));
      return;
    }

    if (!Number.isInteger(ects) || ects < 0) {
      setError(tr('ectsMustBeAWholeNumber'));
      return;
    }

    if (
      !editingCourse &&
      (!form.collegeId ||
        !form.programId ||
        !form.studyPlanId ||
        !form.academicYearId ||
        !form.semesterId)
    ) {
      setError(tr('chooseTheCollegeDepartmentProgramPlan'));
      return;
    }

    const payload: CoursePayload = {
      code: form.code.trim() || editingCourse?.code || '',
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim() || undefined,
      credits,
      ects,
      type: form.type,
      requirement: form.requirement,
      description: form.description.trim() || undefined,
      status: form.status,
      ...(!editingCourse
        ? {
            studyPlanId: form.studyPlanId,
            academicYearId: form.academicYearId,
            semesterId: form.semesterId,
          }
        : {}),
    };

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');

      if (editingCourse) {
        await updateCourse(editingCourse.id, payload);
        setSuccess(tr('theCourseWasUpdatedSuccessfully'));
      } else {
        await createCourse(payload);
        setSuccess(tr('theCourseWasCreatedAndLinked'));
      }

      setDialogOpen(false);
      await loadData();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setActionLoading(false);
    }
  }

  async function toggleStatus(course: Course) {
    try {
      setError('');
      setSuccess('');

      await updateCourse(course.id, {
        status: course.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });

      setSuccess(course.status === 'ACTIVE' ? tr('theCourseWasDeactivated') : tr('theCourseWasActivated'));
      await loadData();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }


  async function handleAddPrerequisite() {
    if (!prerequisiteCourse || !selectedPrerequisiteIds.length) return;

    try {
      setActionLoading(true);
      setError('');

      const response = await addCoursePrerequisites(
        prerequisiteCourse.id,
        selectedPrerequisiteIds,
      );

      if (response.success === false) {
        setError(response.errors?.join(LIST_SEPARATOR) ?? tr('thePrerequisiteCouldNotBeAdded'));
        return;
      }

      setSuccess(tr('prerequisiteWasAdded', { count: selectedPrerequisiteIds.length }));
      setSelectedPrerequisiteIds([]);

      const responseCourses = await getCourses();
      setCourses(responseCourses.courses);

      const refreshed = responseCourses.courses.find(
        (course) => course.id === prerequisiteCourse.id,
      );
      if (refreshed) setPrerequisiteCourse(refreshed);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setActionLoading(false);
    }
  }


  // إعادة التحميل بعد الاستيراد لا تُخفي الصفحة (فيبقى الحوار ورسالة النجاح ظاهرين).
  if (loading && courses.length === 0) {
    return (
      <Box sx={{ minHeight: 420, display: 'grid', placeItems: 'center' }}>
        <Stack spacing={2} sx={{ alignItems: 'center' }}>
          <CircularProgress />
          <Typography color="text.secondary">{tr('loadingTheCourses')}</Typography>
        </Stack>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader icon={<MenuBookRoundedIcon />} tone="blue">
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>
            {tr('courses')}
          </Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>
            {tr('manageTheCoursesAndLinkThem')}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap' }}>
          {canImport && <Button variant="outlined" startIcon={<UploadFileRoundedIcon />} onClick={() => setImportOpen(true)}>{tr('importFromExcel')}</Button>}
          {!readOnly && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreate}>
            {tr('addACourse')}
          </Button>}
        </Stack>
      </PageHeader>

      {importOpen && <CourseImportDialog onClose={() => setImportOpen(false)} onImported={() => void loadData()} />}

      {error && !dialogOpen && !prerequisiteDialogOpen && (
        <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>
          {success}
        </Alert>
      )}

      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: '20px !important' }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 200px 180px 180px' },
              gap: 2,
              alignItems: 'center',
            }}
          >
            <TextField
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(0); }}
              placeholder={tr('searchByCodeOrCourseName')}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRoundedIcon />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <FormControl fullWidth>
              <Select
                value={collegeFilter}
                displayEmpty
                onChange={(event) => { setCollegeFilter(event.target.value); setPage(0); }}
              >
                <MenuItem value="">{tr('allColleges')}</MenuItem>
                {colleges.map((college) => <MenuItem key={college.id} value={college.id}>{tTerm(college.nameAr)}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <Select
                value={requirementFilter}
                displayEmpty
                onChange={(event) => { setRequirementFilter(event.target.value); setPage(0); }}
              >
                <MenuItem value="">{tr('allRequirementTypes')}</MenuItem>
                <MenuItem value="MANDATORY">{tr('mandatory')}</MenuItem>
                <MenuItem value="ELECTIVE">{tr('elective')}</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <Select
                value={statusFilter}
                displayEmpty
                onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}
              >
                <MenuItem value="">{tr('allStatuses')}</MenuItem>
                <MenuItem value="ACTIVE">{tr('active')}</MenuItem>
                <MenuItem value="INACTIVE">{tr('notActive2')}</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </CardContent>
      </Card>

      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1, mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>
          {tr('courseList')}
        </Typography>
        <Chip label={tr('course', { count: filteredCourses.length })} />
      </Stack>

      {filteredCourses.length === 0 ? (
        <Card>
          <CardContent sx={{ minHeight: 220, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <Box>
              <MenuBookOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
              <Typography variant="h6">{tr('noCourses')}</Typography>
            </Box>
          </CardContent>
        </Card>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
          {visibleCourses.map((course) => {
            const placements = course.planCourses ?? [];

            return (
              <Card key={course.id}>
                <CardContent sx={{ p: '22px !important' }}>
                  <Stack direction="row" useFlexGap sx={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2, mb: 2 }}>
                    <Box>
                      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.7 }}>
                        {shownCode(course.code) && <Chip label={course.code} size="small" />}
                        <Chip label={statusLabel(course.status)} size="small" color={course.status === 'ACTIVE' ? 'success' : 'default'} />
                      </Stack>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>{tTerm(course.nameAr)}</Typography>
                      {course.nameEn && <Typography color="text.secondary" sx={{ fontSize: 12 }}>{course.nameEn}</Typography>}
                    </Box>

                    {!readOnly && <Stack direction="row" spacing={0.5}>
                      <Button size="small" startIcon={<EditOutlinedIcon />} onClick={() => openEdit(course)}>
                        {tr('edit')}
                      </Button>
                    </Stack>}
                  </Stack>

                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mb: 2 }}>
                    <Chip variant="outlined" size="small" label={tr('hour', { count: course.credits })} />
                    <Chip variant="outlined" size="small" label={`ECTS ${course.ects ?? 0}`} />
                    <Chip variant="outlined" size="small" label={typeLabel(course.type)} />
                    <Chip variant="outlined" size="small" label={requirementLabel(course.requirement)} />
                  </Stack>

                  {placements.length > 0 && (
                    <Box sx={{ mb: 2 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 1 }}>{tr('academicPath')}</Typography>
                      <Stack spacing={0.75}>
                        {placements.map((placement) => (
                          <Typography key={placement.id} color="text.secondary" sx={{ fontSize: 12.5 }}>
                            {tTerm(placement.studyPlan.program.college?.nameAr) ?? tTerm(placement.studyPlan.program.department?.college.nameAr) ?? tr('collegeNotSpecified')}
                            {placement.studyPlan.program.department?.nameAr ? ` • ${tTerm(placement.studyPlan.program.department.nameAr)}` : ''}
                            {' • '}
                            {tTerm(placement.studyPlan.program.nameAr)}
                            {' • '}
                            {placement.academicYear && placement.semester ? `${tTerm(placement.academicYear.nameAr)} • ${tTerm(placement.semester.nameAr)}` : tr('notPlacedYet')}
                          </Typography>
                        ))}
                      </Stack>
                    </Box>
                  )}

                  {course.description && (
                    <Typography color="text.secondary" sx={{ fontSize: 13, mb: 2 }}>
                      {course.description}
                    </Typography>
                  )}

                  <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 1 }}>{tr('prerequisites2')}</Typography>

                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mb: 2 }}>
                      {course.prerequisites.length === 0 ? (
                        <Typography color="text.secondary" sx={{ fontSize: 12 }}>{tr('none')}</Typography>
                      ) : (
                        course.prerequisites.map((relation) => (
                          <Chip key={relation.id} size="small" label={courseLabel(relation.prerequisite.code, relation.prerequisite.nameAr)} />
                        ))
                      )}
                    </Stack>

                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      <Button size="small" variant="outlined" onClick={() => openPrerequisites(course)}>
                        {readOnly ? tr('viewThePrerequisites') : tr('manageThePrerequisites')}
                      </Button>
                      {!readOnly && <Button size="small" onClick={() => void toggleStatus(course)}>
                        {course.status === 'ACTIVE' ? tr('deactivate') : tr('activate')}
                      </Button>}
                    </Stack>
                  </Box>
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      {filteredCourses.length > 0 && (
        <TablePagination
          component="div"
          count={filteredCourses.length}
          page={currentPage}
          onPageChange={(_event, nextPage) => setPage(nextPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(Number(event.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50]}
          labelRowsPerPage={tr('coursesPerPage')}
          labelDisplayedRows={({ from, to, count }) => tr('of', { from, to, count })}
          getItemAriaLabel={(type) => type === 'first' ? tr('firstPage') : type === 'last' ? tr('lastPage') : type === 'next' ? tr('nextPage') : tr('previousPage')}
          sx={{ borderTop: 1, borderColor: 'divider', mt: 1 }}
        />
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => !actionLoading && setDialogOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>{editingCourse ? tr('editTheCourse') : tr('addANewCourse')}</DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2}>
            {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
            {!editingCourse && (
              <Box>
                <Typography sx={{ fontWeight: 700, mb: 1.5 }}>{tr('academicPath')}</Typography>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 2 }}>
                  <FormControl fullWidth required>
                    <InputLabel>{tr('college')}</InputLabel>
                    <Select
                      label={tr('college')}
                      value={form.collegeId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          collegeId: event.target.value,
                          departmentId: '',
                          programId: '',
                          studyPlanId: '',
                          academicYearId: '',
                          semesterId: '',
                        }))
                      }
                    >
                      {selectableColleges.map((item) => (
                        <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl fullWidth disabled={!form.collegeId}>
                    <InputLabel>{tr('departmentMajor')}</InputLabel>
                    <Select
                      label={tr('departmentMajor')}
                      value={form.departmentId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          departmentId: event.target.value,
                          programId: '',
                          studyPlanId: '',
                          academicYearId: '',
                          semesterId: '',
                        }))
                      }
                    >
                      <MenuItem value="">{tr('noDepartment')}</MenuItem>
                      {visibleDepartments.map((item) => (
                        <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl fullWidth required disabled={!form.collegeId}>
                    <InputLabel>{tr('programBachelorsDiploma')}</InputLabel>
                    <Select
                      label={tr('programBachelorsDiploma')}
                      value={form.programId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          programId: event.target.value,
                          studyPlanId: '',
                          academicYearId: '',
                          semesterId: '',
                        }))
                      }
                    >
                      {visiblePrograms.map((item) => (
                        <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl fullWidth required disabled={!form.programId}>
                    <InputLabel>{tr('academicYear')}</InputLabel>
                    <Select
                      label={tr('academicYear')}
                      value={form.studyPlanId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          studyPlanId: event.target.value,
                          academicYearId: '',
                          semesterId: '',
                        }))
                      }
                    >
                      {visiblePlans.map((item) => (
                        <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl fullWidth required disabled={!form.studyPlanId}>
                    <InputLabel>{tr('yearLevel')}</InputLabel>
                    <Select
                      label={tr('yearLevel')}
                      value={form.academicYearId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          academicYearId: event.target.value,
                          semesterId: '',
                        }))
                      }
                    >
                      {visibleLevels.map((item) => (
                        <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl fullWidth required disabled={!form.academicYearId}>
                    <InputLabel>{tr('semester')}</InputLabel>
                    <Select
                      label={tr('semester')}
                      value={form.semesterId}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, semesterId: event.target.value }))
                      }
                    >
                      {visibleSemesters.map((item) => (
                        <MenuItem key={item.id} value={item.id}>{tTerm(item.nameAr)}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Box>
              </Box>
            )}

            <TextField
              label={tr('courseCode')}
              value={form.code}
              onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))}
              fullWidth
              required={!editingCourse || Boolean(shownCode(editingCourse.code))}
              helperText={editingCourse && !shownCode(editingCourse.code) ? tr('thisCourseHasNoApprovedCode') : undefined}
            />

            <TextField
              label={tr('courseNameInArabic')}
              value={form.nameAr}
              onChange={(event) => setForm((current) => ({ ...current, nameAr: event.target.value }))}
              fullWidth
              required
            />

            <TextField
              label={tr('courseNameInEnglish')}
              value={form.nameEn}
              onChange={(event) => setForm((current) => ({ ...current, nameEn: event.target.value }))}
              fullWidth
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <TextField
                label={tr('creditHours')}
                type="number"
                value={form.credits}
                onChange={(event) => setForm((current) => ({ ...current, credits: event.target.value }))}
              />
              <TextField
                label="ECTS"
                type="number"
                value={form.ects}
                onChange={(event) => setForm((current) => ({ ...current, ects: event.target.value }))}
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <FormControl fullWidth>
                <InputLabel>{tr('courseType')}</InputLabel>
                <Select
                  value={form.type}
                  label={tr('courseType')}
                  onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as CourseType }))}
                >
                  <MenuItem value="THEORY">{tr('theory')}</MenuItem>
                  <MenuItem value="PRACTICAL">{tr('practical')}</MenuItem>
                </Select>
              </FormControl>

              <FormControl fullWidth>
                <InputLabel>{tr('classification')}</InputLabel>
                <Select
                  value={form.requirement}
                  label={tr('classification')}
                  onChange={(event) => setForm((current) => ({ ...current, requirement: event.target.value as CourseRequirement }))}
                >
                  <MenuItem value="MANDATORY">{tr('mandatory')}</MenuItem>
                  <MenuItem value="ELECTIVE">{tr('elective')}</MenuItem>
                </Select>
              </FormControl>
            </Box>

            <FormControl fullWidth>
              <InputLabel>{tr('status')}</InputLabel>
              <Select
                value={form.status}
                label={tr('status')}
                onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as CourseStatus }))}
              >
                <MenuItem value="ACTIVE">{tr('active')}</MenuItem>
                <MenuItem value="INACTIVE">{tr('notActive2')}</MenuItem>
              </Select>
            </FormControl>

            <TextField
              label={tr('description')}
              multiline
              minRows={3}
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              fullWidth
            />
          </Stack>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} disabled={actionLoading}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={() => void handleSave()} disabled={actionLoading}>
            {actionLoading ? tr('saving') : tc('save')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={prerequisiteDialogOpen}
        onClose={() => {
          if (!actionLoading) {
            setPrerequisiteDialogOpen(false);
            setSelectedPrerequisiteIds([]);
          }
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{tr('managePrerequisites')}</DialogTitle>

        <DialogContent dividers>
          {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
          {prerequisiteCourse && (
            <Stack spacing={3}>
              <Typography sx={{ fontWeight: 700 }}>
                {courseLabel(prerequisiteCourse.code, prerequisiteCourse.nameAr)}
              </Typography>

              {!readOnly && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <FormControl fullWidth>
                  <InputLabel>{tr('course2')}</InputLabel>
                  <Select
                    label={tr('course2')}
                    multiple
                    value={selectedPrerequisiteIds}
                    renderValue={(selected) => (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {(selected as string[]).map((id) => {
                          const course = prerequisiteOptions.find((item) => item.id === id);
                          return <Chip key={id} size="small" label={course ? courseLabel(course.code, course.nameAr) : id} />;
                        })}
                      </Box>
                    )}
                    onChange={(event) => setSelectedPrerequisiteIds(typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value)}
                  >
                    {prerequisiteOptions.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {courseLabel(course.code, course.nameAr)}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <Button
                  variant="contained"
                  onClick={() => void handleAddPrerequisite()}
                  disabled={!selectedPrerequisiteIds.length || actionLoading}
                  sx={{ minWidth: 110 }}
                >
                  {tr('addTheSelected')}
                </Button>
              </Stack>}

              <Box>
                <Typography sx={{ fontWeight: 600, mb: 1.5 }}>{tr('currentPrerequisites')}</Typography>

                {prerequisiteCourse.prerequisites.length === 0 ? (
                  <Alert severity="info">{tr('thisCourseHasNoPrerequisites')}</Alert>
                ) : (
                  <Stack spacing={1}>
                    {prerequisiteCourse.prerequisites.map((relation) => (
                      <Box
                        key={relation.id}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 2,
                          p: 1.5,
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 2,
                        }}
                      >
                        <Box>
                          {shownCode(relation.prerequisite.code) && <Typography sx={{ fontWeight: 700 }}>{relation.prerequisite.code}</Typography>}
                          <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                            {tTerm(relation.prerequisite.nameAr)}
                          </Typography>
                        </Box>

                      </Box>
                    ))}
                  </Stack>
                )}
              </Box>
            </Stack>
          )}
        </DialogContent>

        <DialogActions>
          <Button onClick={() => { setPrerequisiteDialogOpen(false); setSelectedPrerequisiteIds([]); }}>{tc('close')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
