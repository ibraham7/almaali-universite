import { tr } from './i18n';
import { Link } from 'react-router-dom';
import { LIST_SEPARATOR, joinList, locale, tc, tTerm } from '../../i18n';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControl, InputAdornment, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import ReasonDialog from '../../components/ReasonDialog';

import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import MeetingRoomOutlinedIcon from '@mui/icons-material/MeetingRoomOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import axios from 'axios';
import { useLiveRefresh } from '../../api/liveNotifications';

import {
  addMyEnrollmentItem,
  confirmMyEnrollment,
  dropMyEnrollmentItem,
  getMyRegistration,
  reopenMyEnrollment,
  type CourseSection,
  type PlanCourse,
  type RegistrationContext,
} from '../../api/studentRegistration';
import { courseLabel, shownCode } from '../../api/courseCode';

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          message?: string | string[];
          errors?: string[];
        }
      | undefined;

    if (data?.errors?.length) {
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

function getResponseError(response: unknown) {
  if (
    typeof response !== 'object' ||
    response === null
  ) {
    return null;
  }

  const candidate = response as {
    success?: boolean;
    errors?: string[];
  };

  if (
    candidate.success === false &&
    candidate.errors?.length
  ) {
    return joinList(candidate.errors);
  }

  return null;
}

function formatDate(date?: string | null) {
  if (!date) {
    return '—';
  }

  return new Intl.DateTimeFormat(locale('ar'), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}

function requirementLabel(
  requirement: 'MANDATORY' | 'ELECTIVE',
) {
  return requirement === 'MANDATORY'
    ? tr('mandatory')
    : tr('elective');
}

function enrollmentStatusLabel(
  status?: string,
) {
  switch (status) {
    case 'DRAFT':
      return tr('draft');

    case 'PENDING':
      return tr('waitingForTheAdvisorsApproval');

    case 'APPROVED':
      return tr('approved');

    case 'CONFIRMED':
      return tr('confirmed');

    case 'REJECTED':
      return tr('rejected');

    case 'DROPPED':
      return tr('withdrawn');

    case 'CANCELLED':
      return tr('cancelled');

    default:
      return tr('registrationHasNotStarted');
  }
}

function scheduleText(
  schedules: CourseSection['schedules'],
) {
  if (!schedules.length) {
    return tr('noDateSet');
  }

  return schedules
    .map(
      (schedule) =>
        `${tTerm(schedule.day)} ${schedule.startTime} - ${schedule.endTime}`,
    )
    .join(' • ');
}

export default function StudentRegistrationPage() {
  const [
    registration,
    setRegistration,
  ] = useState<RegistrationContext | null>(
    null,
  );

  const [loading, setLoading] =
    useState(true);

  const [actionLoading, setActionLoading] =
    useState<string | null>(null);

  const [search, setSearch] =
    useState('');
  const [selectedLevelNumber, setSelectedLevelNumber] = useState<number | null>(null);

  const [
    selectedSections,
    setSelectedSections,
  ] = useState<Record<string, string>>({});

  const [error, setError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  const [belowMin, setBelowMin] = useState('');

  const [actionError, setActionError] =
    useState<string | null>(null);

  const loadRegistration =
    useCallback(async () => {
      try {
        setError(null);

        const data =
          await getMyRegistration();

        if (
          data.success === false
        ) {
          setRegistration(data);

          setError(
            data.errors?.join(LIST_SEPARATOR) ??
              tr('theRegistrationDataCouldNotBe'),
          );

          return;
        }

        setRegistration(data);

        const initialSections: Record<
          string,
          string
        > = {};

        for (
          const planCourse of
            data.planCourses ?? []
        ) {
          const firstOpenSection =
            planCourse.course.sections.find(
              (section) =>
                section.status === 'OPEN' &&
                section.enrolledCount <
                  section.maxCapacity,
            );

          if (firstOpenSection) {
            initialSections[
              planCourse.id
            ] = firstOpenSection.id;
          }
        }

        setSelectedSections(
          initialSections,
        );
      } catch (requestError) {
        setError(
          getErrorMessage(requestError),
        );
      } finally {
        setLoading(false);
      }
    }, []);

  useLiveRefresh(loadRegistration, (kind) => kind.startsWith('REGISTRATION_'));

  useEffect(() => {
    void loadRegistration();
  }, [loadRegistration]);

  const planCourses =
    registration?.planCourses ?? [];

  const availableLevels = useMemo(() => {
    const byNumber = new Map<number, PlanCourse['academicYear']>();
    for (const item of planCourses) byNumber.set(item.academicYear.levelNumber, item.academicYear);
    return [...byNumber.values()].sort((a, b) => a.levelNumber - b.levelNumber);
  }, [planCourses]);

  const enrollment =
    registration?.enrollment ?? null;

  const registeredCourseIds =
    useMemo(
      () =>
        new Set(
          enrollment?.items.map(
            (item) => item.courseId,
          ) ?? [],
        ),
      [enrollment],
    );

  const filteredCourses =
    useMemo(() => {
      const normalizedSearch =
        search.trim().toLowerCase();

      return planCourses.filter(
        (planCourse) => {
          if (selectedLevelNumber !== null && planCourse.academicYear.levelNumber !== selectedLevelNumber) return false;
          if (!normalizedSearch) return true;
          const course =
            planCourse.course;

          return (
            course.nameAr
              .toLowerCase()
              .includes(
                normalizedSearch,
              ) ||
            course.nameEn
              ?.toLowerCase()
              .includes(
                normalizedSearch,
              ) ||
            shownCode(course.code)
              .toLowerCase()
              .includes(
                normalizedSearch,
              )
          );
        },
      );
    }, [planCourses, search, selectedLevelNumber]);

  const groupedCourses =
    useMemo(() => {
      const groups = new Map<
        string,
        {
          key: string;
          academicYear: PlanCourse['academicYear'];
          semester: PlanCourse['semester'];
          courses: PlanCourse[];
        }
      >();

      for (const planCourse of filteredCourses) {
        const key =
          `${planCourse.academicYearId}:${planCourse.semesterId}`;

        const existing = groups.get(key);

        if (existing) {
          existing.courses.push(planCourse);
          continue;
        }

        groups.set(key, {
          key,
          academicYear: planCourse.academicYear,
          semester: planCourse.semester,
          courses: [planCourse],
        });
      }

      return Array.from(groups.values()).sort(
        (a, b) =>
          a.academicYear.levelNumber -
            b.academicYear.levelNumber ||
          a.semester.semesterNumber -
            b.semester.semesterNumber,
      );
    }, [filteredCourses]);

  const currentLevelNumber =
    registration?.registrationSettings
      ?.currentLevelNumber ??
    registration?.academicYear?.levelNumber ??
    0;

  const canEdit =
    registration?.registrationOpen ===
      true &&
    (!enrollment ||
      enrollment.status === 'DRAFT');

  // الدفعة المطلوبة أولاً: بلا سدادها لا إضافة ولا تثبيت (الحذف يبقى متاحاً).
  const unpaid = registration?.unpaidInstallments ?? [];
  const canRegister = canEdit && unpaid.length === 0;

  // الحد الأدنى من الإعدادات الأكاديمية: دونه يُكتب السبب ويُحال الطلب إلى المشرف.
  const minHours = registration?.registrationPeriod?.minCredits ?? 0;
  const missingHours = minHours - (registration?.totalRegisteredCredits ?? 0);

  const canReopen =
    registration?.registrationOpen === true &&
    !!enrollment &&
    (enrollment.revisionCount ?? 0) < 2 &&
    ['PENDING', 'APPROVED', 'REJECTED', 'CONFIRMED'].includes(enrollment.status) &&
    (!registration.registrationPeriod?.addDropDeadline ||
      new Date() <= new Date(registration.registrationPeriod.addDropDeadline));

  async function handleReopen() {
    if (!window.confirm(tr('theRegistrationWillReturnToDraft'))) {
      return;
    }

    try {
      setActionLoading('reopen');
      setActionError(null);
      setSuccess(null);

      const response = await reopenMyEnrollment();
      const responseError = getResponseError(response);

      if (responseError) {
        setActionError(responseError);
        return;
      }

      setSuccess(tr('youCanNowEditTheRegistration'));
      await loadRegistration();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setActionLoading(null);
    }
  }

  async function handleAdd(
    planCourse: PlanCourse,
  ) {
    const course =
      planCourse.course;

    const sectionId =
      selectedSections[planCourse.id];

    if (!sectionId) {
      setActionError(
        tr('chooseASectionForTheCourse'),
      );

      return;
    }

    try {
      setActionLoading(
        `add-${planCourse.id}`,
      );

      setActionError(null);
      setSuccess(null);

      const response =
        await addMyEnrollmentItem(
          course.id,
          sectionId,
        );

      const responseError =
        getResponseError(response);

      if (responseError) {
        setActionError(responseError);
        return;
      }

      setSuccess(tr('wasAddedToYourRegistrationRequest', { nameAr: tTerm(course.nameAr) }));

      await loadRegistration();
    } catch (requestError) {
      setActionError(
        getErrorMessage(requestError),
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleDrop(
    enrollmentItemId: string,
  ) {
    try {
      setActionLoading(
        `drop-${enrollmentItemId}`,
      );

      setActionError(null);
      setSuccess(null);

      const response =
        await dropMyEnrollmentItem(
          enrollmentItemId,
        );

      const responseError =
        getResponseError(response);

      if (responseError) {
        setActionError(responseError);
        return;
      }

      setSuccess(tr('theCourseWasDroppedFromYour'));

      await loadRegistration();
    } catch (requestError) {
      setActionError(
        getErrorMessage(requestError),
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleConfirm(reason?: string) {
    if (!enrollment?.items.length) {
      setActionError(
        tr('theRegistrationListIsEmpty'),
      );

      return;
    }

    try {
      setActionLoading('confirm');

      setActionError(null);
      setSuccess(null);

      const response =
        await confirmMyEnrollment(reason);

      if ('code' in response && response.code === 'BELOW_MIN') {
        setBelowMin(response.errors[0]);
        return;
      }

      const responseError =
        getResponseError(response);

      if (responseError) {
        setActionError(responseError);
        return;
      }

      setBelowMin('');
      setSuccess(
        'status' in response &&
          response.status === 'PENDING'
          ? tr('theRegistrationWasSentToThe')
          : tr('theRegistrationWasConfirmed'),
      );

      await loadRegistration();
    } catch (requestError) {
      setActionError(
        getErrorMessage(requestError),
      );
    } finally {
      setActionLoading(null);
    }
  }

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: 420,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <Stack
          spacing={2}
          sx={{ alignItems: 'center' }}
        >
          <CircularProgress />

          <Typography
            color="text.secondary"
          >
            {tr('loadingTheRegistrationData')}
          </Typography>
        </Stack>
      </Box>
    );
  }

  if (
    !registration ||
    registration.success === false
  ) {
    return (
      <Box>
        <Typography
          variant="h4"
          sx={{ mb: 3 }}
        >
          {tr('courseRegistration')}
        </Typography>

        <Alert severity="error">
          {error ??
            tr('theRegistrationDataCouldNotBe')}
        </Alert>
      </Box>
    );
  }

  if (registration.registrationBlocked) {
    return (
      <Box>
        <PageHeader icon={<MenuBookRoundedIcon />} tone="blue">
          <Typography variant="h4">{tr('courseRegistration')}</Typography>
        </PageHeader>
        <Alert inline severity="info" sx={{ mb: 2 }}>{registration.registrationBlocked}</Alert>
        <Button component={Link} to="/student/academic-status" variant="contained">{tr('openMyAcademicRecord')}</Button>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader icon={<MenuBookRoundedIcon />} tone="blue" sx={{ gridTemplateColumns: { md: 'auto minmax(240px, 1fr) auto' } }}>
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
            {tr('courseRegistration')}
          </Typography>

          <Typography
            color="text.secondary"
            sx={{ fontSize: 14 }}
          >
            {tTerm(registration.studyPlan
              ?.nameAr) ??
              tr('studyPlan')}
            {' • '}
            {tTerm(registration.academicYear
              ?.nameAr) ??
              tr('level')}
            {' • '}
            {tTerm(registration.semester
              ?.nameAr) ??
              tr('semester')}
          </Typography>
        </Box>

        <Stack
          direction={{
            xs: 'column',
            sm: 'row',
          }}
          spacing={1}
          useFlexGap
          sx={{ flexWrap: 'wrap', alignItems: { sm: 'center' }, justifyContent: { md: 'flex-end' } }}
        >
          <Chip
            label={enrollmentStatusLabel(
              enrollment?.status,
            )}
            sx={{
              minHeight: 36,
              bgcolor:
                'rgba(6,45,86,0.08)',
              color: '#062D56',
              fontWeight: 700,
            }}
          />

          {enrollment && (
            <Chip
              label={tr('editsLeft', { v0: Math.max(0, 2 - (enrollment.revisionCount ?? 0)) })}
              sx={{ minHeight: 36, fontWeight: 700 }}
            />
          )}

          {canReopen && (
            <Button
              variant="outlined"
              disabled={actionLoading !== null}
              onClick={() => void handleReopen()}
            >
              {tr('editTheRegistration')}
            </Button>
          )}

          <Button
            variant="contained"
            startIcon={
              actionLoading ===
              'confirm' ? (
                <CircularProgress
                  size={18}
                  color="inherit"
                />
              ) : (
                <CheckCircleOutlineRoundedIcon />
              )
            }
            disabled={
              !canRegister ||
              !enrollment?.items.length ||
              actionLoading !== null
            }
            onClick={() =>
              void handleConfirm()
            }
          >
            {tr('confirmTheRegistration')}
          </Button>
        </Stack>
      </PageHeader>

      {error && (
        <Alert
          severity="error"
          onClose={() =>
            setError(null)
          }
          sx={{ mb: 2 }}
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert
          severity="success"
          onClose={() =>
            setSuccess(null)
          }
          sx={{ mb: 2 }}
        >
          {success}
        </Alert>
      )}

      {planCourses.length > 0 && <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ py: '16px !important' }}>
          <Typography variant="subtitle2" sx={{ mb: 1.25, fontWeight: 700 }}>{tr('showTheCoursesOfAnyStudy')}</Typography>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button size="small" variant={selectedLevelNumber === null ? 'contained' : 'outlined'} onClick={() => setSelectedLevelNumber(null)}>{tr('allYears')}</Button>
            {availableLevels.map((level) => (
              <Button key={level.id} size="small" variant={selectedLevelNumber === level.levelNumber ? 'contained' : 'outlined'} onClick={() => setSelectedLevelNumber(level.levelNumber)}>
                {tTerm(level.nameAr)}
              </Button>
            ))}
          </Stack>
        </CardContent>
      </Card>}

      {!registration.registrationOpen && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
        >
          {tr('theRegistrationPeriodIsClosedAt')}
        </Alert>
      )}

      {unpaid.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {unpaid.map((item) => (
            <Box key={item.number}>
              {tr(item.overdue ? 'installmentOverdueForRegistration' : 'installmentNeededForRegistration', {
                number: item.number,
                date: new Date(item.dueDate).toLocaleDateString(locale(), { timeZone: 'UTC' }),
              })}
            </Box>
          ))}
        </Alert>
      )}

      {registration.registrationPeriod && (
        <Card sx={{ mb: 2.5 }}>
          <CardContent>
            <Typography
              variant="h6"
              sx={{ mb: 2 }}
            >
              {tr('registrationPeriod')}
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, 1fr)',
                  lg: 'repeat(4, 1fr)',
                },
                gap: 2,
              }}
            >
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('registrationStart')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {formatDate(
                    registration
                      .registrationPeriod
                      .startDateTime,
                  )}
                </Typography>
              </Box>

              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('registrationEnd')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {formatDate(
                    registration
                      .registrationPeriod
                      .endDateTime,
                  )}
                </Typography>
              </Box>

              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('minimumHours')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {registration
                    .registrationPeriod
                    .minCredits ??
                    tr('notSpecified')}
                </Typography>
              </Box>

              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('maximumHours')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {registration
                    .registrationPeriod
                    .maxCredits ??
                    tr('notSpecified')}
                </Typography>
              </Box>
            </Box>
          </CardContent>
        </Card>
      )}

      {registration.registrationSettings && (
        <Card sx={{ mb: 2.5 }}>
          <CardContent>
            <Typography
              variant="h6"
              sx={{ mb: 2 }}
            >
              {tr('rangeOfAvailableCourses')}
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, 1fr)',
                  lg: 'repeat(3, 1fr)',
                },
                gap: 2,
              }}
            >
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('currentLevel')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {tTerm(registration.academicYear
                    ?.nameAr) ??
                    tr('level2', { currentLevelNumber: registration.registrationSettings.currentLevelNumber })}
                </Typography>
              </Box>

              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('futureLevelsAllowed')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {
                    registration
                      .registrationSettings
                      .allowedFutureYears
                  }
                </Typography>
              </Box>

              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                >
                  {tr('highestLevelAvailableNow')}
                </Typography>

                <Typography
                  sx={{ fontWeight: 600 }}
                >
                  {tr('level3', { maxAllowedLevelNumber: registration
                      .registrationSettings
                      .maxAllowedLevelNumber })}
                </Typography>
              </Box>
            </Box>
          </CardContent>
        </Card>
      )}

      <Card sx={{ mb: 2.5 }}>
        <CardContent
          sx={{
            p: '20px !important',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexDirection: {
                xs: 'column',
                md: 'row',
              },
              alignItems: {
                md: 'center',
              },
              gap: 2,
            }}
          >
            <TextField
              fullWidth
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
              placeholder={tr('searchByCourseNameOrCode')}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRoundedIcon
                        sx={{
                          color:
                            'text.secondary',
                        }}
                      />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Chip
              label={tr('course', { count: filteredCourses.length })}
              sx={{
                bgcolor:
                  'rgba(216,170,75,0.15)',
                color: '#8C671D',
                minWidth: 120,
              }}
            />
          </Box>
        </CardContent>
      </Card>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            xl: 'minmax(0, 1fr) 360px',
          },
          gap: 2.5,
          alignItems: 'start',
        }}
      >
        <Stack spacing={2}>
          {filteredCourses.length ===
          0 ? (
            <Card>
              <CardContent>
                <Box
                  sx={{
                    minHeight: 240,
                    display: 'flex',
                    flexDirection:
                      'column',
                    alignItems:
                      'center',
                    justifyContent:
                      'center',
                    textAlign:
                      'center',
                  }}
                >
                  <MenuBookOutlinedIcon
                    sx={{
                      fontSize: 38,
                      color:
                        'text.secondary',
                      mb: 1.5,
                    }}
                  />

                  <Typography
                    variant="h6"
                    sx={{ mb: 0.5 }}
                  >
                    {tr('noCourses')}
                  </Typography>

                  <Typography
                    color="text.secondary"
                    sx={{ fontSize: 13 }}
                  >
                    {tr(unpaid.length > 0 ? 'planHiddenUntilPaid' : 'noCoursesMatchYourSearchWithin')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          ) : (
            groupedCourses.map(
              (group) => {
                const isFutureGroup =
                  group.academicYear.levelNumber >
                  currentLevelNumber;

                return (
                  <Box key={group.key}>
                    <Box
                      sx={{
                        position: 'sticky',
                        top: { xs: 58, sm: 66, md: 70 },
                        zIndex: 5,
                        bgcolor: 'background.default',
                        py: 1,
                        mb: 0.5,
                        display: 'flex',
                        flexDirection: {
                          xs: 'column',
                          sm: 'row',
                        },
                        alignItems: {
                          xs: 'flex-start',
                          sm: 'center',
                        },
                        justifyContent:
                          'space-between',
                        gap: 1,
                      }}
                    >
                      <Box>
                        <Typography
                          sx={{
                            fontSize: 16,
                            fontWeight: 700,
                          }}
                        >
                          {tTerm(group.academicYear.nameAr)}
                          {' • '}
                          {tTerm(group.semester.nameAr)}
                        </Typography>

                        <Typography
                          color="text.secondary"
                          sx={{ fontSize: 12 }}
                        >
                          {tr('courseInThisLevelAndSemester', { count: group.courses.length })}
                        </Typography>
                      </Box>

                      {isFutureGroup && (
                        <Chip
                          size="small"
                          label={tr('futureLevel')}
                          sx={{
                            bgcolor:
                              'rgba(216,170,75,0.15)',
                            color: '#8C671D',
                            fontWeight: 700,
                          }}
                        />
                      )}
                    </Box>

                    <Stack spacing={2}>
                      {group.courses.map(
                        (planCourse) => {
                          const course =
                            planCourse.course;

                          const isRegistered =
                            registeredCourseIds.has(
                              course.id,
                            );

                          const isFutureCourse =
                            planCourse.academicYear
                              .levelNumber >
                            currentLevelNumber;
                          const isPriorCourse =
                            planCourse.academicYear.levelNumber < currentLevelNumber;
                          const priorCourseBlocked =
                            isPriorCourse && planCourse.retakeAllowed !== true;

                          const selectedSectionId =
                            selectedSections[
                              planCourse.id
                            ] ?? '';

                          return (
                            <Card
                              key={planCourse.id}
                              sx={{
                                border:
                                  isFutureCourse
                                    ? '1px solid rgba(216,170,75,0.38)'
                                    : undefined,
                              }}
                            >
                              <CardContent
                                sx={{
                                  p: {
                                    xs: '20px !important',
                                    md: '24px !important',
                                  },
                                }}
                              >
                                <Box
                                  sx={{
                                    display: 'flex',
                                    flexDirection: {
                                      xs: 'column',
                                      md: 'row',
                                    },
                                    justifyContent:
                                      'space-between',
                                    gap: 2,
                                  }}
                                >
                                  <Box
                                    sx={{
                                      flex: 1,
                                      minWidth: 0,
                                    }}
                                  >
                                    <Stack
                                      direction="row"
                                      spacing={1}
                                      useFlexGap
                                      sx={{
                                        mb: 1,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      {shownCode(course.code) && <Chip size="small" label={course.code} />}

                                      <Chip
                                        size="small"
                                        label={
                                          tTerm(planCourse
                                            .academicYear
                                            .nameAr)
                                        }
                                        variant="outlined"
                                      />

                                      <Chip
                                        size="small"
                                        label={
                                          tTerm(planCourse
                                            .semester
                                            .nameAr)
                                        }
                                        variant="outlined"
                                      />

                                      <Chip
                                        size="small"
                                        label={requirementLabel(
                                          planCourse.requirement,
                                        )}
                                        sx={{
                                          bgcolor:
                                            planCourse.requirement ===
                                            'MANDATORY'
                                              ? 'rgba(6,45,86,0.08)'
                                              : 'rgba(216,170,75,0.15)',
                                          color:
                                            planCourse.requirement ===
                                            'MANDATORY'
                                              ? '#062D56'
                                              : '#8C671D',
                                        }}
                                      />

                                      {isFutureCourse && (
                                        <Chip
                                          size="small"
                                          label={planCourse.viewOnly ? tr('viewOnly') : tr('future')}
                                          sx={{
                                            bgcolor:
                                              'rgba(216,170,75,0.15)',
                                            color:
                                              '#8C671D',
                                            fontWeight: 700,
                                          }}
                                        />
                                      )}

                                      {isPriorCourse && (
                                        <Chip
                                          size="small"
                                          label={planCourse.retakeStatus === 'PASSED' ? tr('passedNotAvailableForRegistration') : planCourse.retakeStatus === 'FAILED' ? tr('failedCanBeRepeated') : tr('fromAnEarlierYearNotRegistered')}
                                          color={planCourse.retakeStatus === 'FAILED' ? 'warning' : planCourse.retakeStatus === 'PASSED' ? 'success' : 'default'}
                                        />
                                      )}

                                      <Chip
                                        size="small"
                                        variant="outlined"
                                        label={tr('hour', { count: course.credits })}
                                      />

                                      <Chip
                                        size="small"
                                        variant="outlined"
                                        label={tr('priority', { priority: planCourse.priority })}
                                      />
                                    </Stack>

                                    <Typography
                                      variant="h6"
                                      sx={{ mb: 0.5 }}
                                    >
                                      {tTerm(course.nameAr)}
                                    </Typography>

                                    {course.nameEn && (
                                      <Typography
                                        color="text.secondary"
                                        sx={{
                                          mb: 1.5,
                                          fontSize: 13,
                                        }}
                                      >
                                        {course.nameEn}
                                      </Typography>
                                    )}

                                    {course.description && (
                                      <Typography
                                        color="text.secondary"
                                        sx={{
                                          mb: 1.5,
                                          fontSize: 13,
                                        }}
                                      >
                                        {course.description}
                                      </Typography>
                                    )}

                                    {course.prerequisites
                                      .length > 0 && (
                                      <Typography
                                        color="text.secondary"
                                        sx={{ fontSize: 13 }}
                                      >
                                        {tr('prerequisites', { v0: joinList(course.prerequisites
                                          .map(
                                            (
                                              prerequisite,
                                            ) =>
                                              courseLabel(prerequisite.prerequisite.code, prerequisite.prerequisite.nameAr),
                                          )) })}
                                      </Typography>
                                    )}
                                  </Box>

                                  <Box
                                    sx={{
                                      width: {
                                        xs: '100%',
                                        md: 280,
                                      },
                                      flexShrink: 0,
                                    }}
                                  >
                                    {planCourse.viewOnly ? (
                                      <Typography color="text.secondary" sx={{ fontSize: 13 }}>
                                        {tr('viewOnlyHigherLevel')}
                                      </Typography>
                                    ) : course.sections
                                      .length === 0 ? (
                                      <Alert severity="warning">
                                        {tr('thereAreNoSectionsAvailableFor', { nameAr: tTerm(planCourse
                                            .semester
                                            .nameAr) })}
                                      </Alert>
                                    ) : (
                                      <Stack spacing={1.5}>
                                        <FormControl
                                          fullWidth
                                          size="small"
                                        >
                                          <Select
                                            value={
                                              selectedSectionId
                                            }
                                            displayEmpty
                                            disabled={
                                              isRegistered ||
                                              priorCourseBlocked ||
                                              !canRegister
                                            }
                                            onChange={(
                                              event,
                                            ) =>
                                              setSelectedSections(
                                                (
                                                  current,
                                                ) => ({
                                                  ...current,
                                                  [planCourse.id]:
                                                    event
                                                      .target
                                                      .value,
                                                }),
                                              )
                                            }
                                          >
                                            <MenuItem
                                              value=""
                                              disabled
                                            >
                                              {tr('chooseTheSection')}
                                            </MenuItem>

                                            {course.sections.map(
                                              (
                                                section,
                                              ) => (
                                                <MenuItem
                                                  key={
                                                    section.id
                                                  }
                                                  value={
                                                    section.id
                                                  }
                                                  disabled={
                                                    section.status !==
                                                      'OPEN' ||
                                                    section.enrolledCount >=
                                                      section.maxCapacity
                                                  }
                                                >
                                                  {tr('section', { sectionNumber: section.sectionNumber, enrolledCount: section.enrolledCount, maxCapacity: section.maxCapacity })}
                                                </MenuItem>
                                              ),
                                            )}
                                          </Select>
                                        </FormControl>

                                        {selectedSectionId &&
                                          (() => {
                                            const section =
                                              course.sections.find(
                                                (
                                                  item,
                                                ) =>
                                                  item.id ===
                                                  selectedSectionId,
                                              );

                                            if (!section) {
                                              return null;
                                            }

                                            return (
                                              <Stack
                                                spacing={0.7}
                                              >
                                                <Stack
                                                  direction="row"
                                                  spacing={0.7}
                                                  sx={{
                                                    alignItems:
                                                      'center',
                                                  }}
                                                >
                                                  <AccessTimeRoundedIcon
                                                    sx={{
                                                      fontSize:
                                                        17,
                                                      color:
                                                        'text.secondary',
                                                    }}
                                                  />

                                                  <Typography
                                                    color="text.secondary"
                                                    sx={{
                                                      fontSize:
                                                        12,
                                                    }}
                                                  >
                                                    {scheduleText(
                                                      section.schedules,
                                                    )}
                                                  </Typography>
                                                </Stack>

                                                <Stack
                                                  direction="row"
                                                  spacing={0.7}
                                                  sx={{
                                                    alignItems:
                                                      'center',
                                                  }}
                                                >
                                                  <PersonOutlineRoundedIcon
                                                    sx={{
                                                      fontSize:
                                                        17,
                                                      color:
                                                        'text.secondary',
                                                    }}
                                                  />

                                                  <Typography
                                                    color="text.secondary"
                                                    sx={{
                                                      fontSize:
                                                        12,
                                                    }}
                                                  >
                                                    {section
                                                      .teacher
                                                      ?.name ??
                                                      tr('instructorNotSet')}
                                                  </Typography>
                                                </Stack>

                                                <Stack
                                                  direction="row"
                                                  spacing={0.7}
                                                  sx={{
                                                    alignItems:
                                                      'center',
                                                  }}
                                                >
                                                  <MeetingRoomOutlinedIcon
                                                    sx={{
                                                      fontSize:
                                                        17,
                                                      color:
                                                        'text.secondary',
                                                    }}
                                                  />

                                                  <Typography
                                                    color="text.secondary"
                                                    sx={{
                                                      fontSize:
                                                        12,
                                                    }}
                                                  >
                                                    {section
                                                      .classroom
                                                      ?.name ??
                                                      tr('roomNotSet')}
                                                  </Typography>
                                                </Stack>
                                              </Stack>
                                            );
                                          })()}

                                        <Button
                                          fullWidth
                                          variant={
                                            isRegistered
                                              ? 'outlined'
                                              : 'contained'
                                          }
                                          disabled={
                                            isRegistered ||
                                            priorCourseBlocked ||
                                            !selectedSectionId ||
                                            !canRegister ||
                                            actionLoading !==
                                              null
                                          }
                                          onClick={() =>
                                            void handleAdd(
                                              planCourse,
                                            )
                                          }
                                        >
                                          {actionLoading ===
                                          `add-${planCourse.id}` ? (
                                            <CircularProgress
                                              size={20}
                                              color="inherit"
                                            />
                                          ) : isRegistered ? (
                                            tr('registered2')
                                          ) : priorCourseBlocked ? (
                                            tr('repeatRegistrationIsNotAvailable')
                                          ) : (
                                            tr('registerTheCourse')
                                          )}
                                        </Button>
                                      </Stack>
                                    )}
                                  </Box>
                                </Box>
                              </CardContent>
                            </Card>
                          );
                        },
                      )}
                    </Stack>
                  </Box>
                );
              },
            )
          )}
        </Stack>

        <Card
          sx={{
            position: {
              xl: 'sticky',
            },
            top: {
              xl: 86,
            },
            display: 'flex',
            flexDirection: 'column',
            maxHeight: {
              xl: 'calc(100vh - 102px)',
            },
          }}
        >
          <CardContent
            sx={{
              p: '22px !important',
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
            }}
          >
            <Stack
              direction="row"
              sx={{
                mb: 2,
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center' }}
              >
                <ShoppingBagOutlinedIcon />

                <Typography variant="h6">
                  {tr('registrationCourses')}
                </Typography>
              </Stack>

              <Chip
                size="small"
                label={
                  enrollment?.items
                    .length ?? 0
                }
              />
            </Stack>

            <Divider sx={{ mb: 2 }} />

            {!enrollment?.items
              .length ? (
              <Box
                sx={{
                  py: 4,
                  textAlign: 'center',
                }}
              >
                <Typography
                  color="text.secondary"
                  sx={{ fontSize: 13 }}
                >
                  {tr('youHaveNotRegisteredAnyCourses')}
                </Typography>
              </Box>
            ) : (
              <Stack
                spacing={1.5}
                sx={{
                  flex: '1 1 auto',
                  minHeight: 0,
                  maxHeight: { xs: '60vh', xl: 'none' },
                  overflowY: 'auto',
                  paddingInlineStart: 0.5,
                }}
              >
                {enrollment.items.map(
                  (item) => (
                    <Box
                      key={item.id}
                      sx={{
                        p: 1.5,
                        border:
                          '1px solid',
                        borderColor:
                          'divider',
                        borderRadius: 2,
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{
                          justifyContent: 'space-between',
                          gap: 1,
                        }}
                      >
                        <Box
                          sx={{
                            minWidth: 0,
                          }}
                        >
                          <Typography
                            sx={{
                              fontWeight: 700,
                              fontSize: 14,
                            }}
                          >
                            {
                              tTerm(item
                                .course
                                .nameAr)
                            }
                          </Typography>

                          <Typography
                            color="text.secondary"
                            sx={{ fontSize: 12 }}
                          >
                            {tr('section2', { v0: shownCode(item.course.code) && `${item.course.code} • `, sectionNumber: item
                                .section
                                .sectionNumber })}
                          </Typography>
                        </Box>

                        <Button
                          color="error"
                          size="small"
                          disabled={
                            !canEdit ||
                            actionLoading !==
                              null
                          }
                          onClick={() =>
                            void handleDrop(
                              item.id,
                            )
                          }
                          sx={{
                            minWidth: 38,
                          }}
                        >
                          {actionLoading ===
                          `drop-${item.id}` ? (
                            <CircularProgress
                              size={17}
                              color="inherit"
                            />
                          ) : (
                            <DeleteOutlineRoundedIcon
                              fontSize="small"
                            />
                          )}
                        </Button>
                      </Stack>
                    </Box>
                  ),
                )}
              </Stack>
            )}

            <Divider sx={{ my: 2 }} />

            <Stack
              direction="row"
              sx={{
                mb: 2,
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Typography
                color="text.secondary"
              >
                {tr('totalHours')}
              </Typography>

              <Typography
                variant="h6"
                color="primary"
              >
                {registration.totalRegisteredCredits ??
                  0}
              </Typography>
            </Stack>

            {!!enrollment?.items.length && missingHours > 0 && (
              <Alert inline severity="warning" sx={{ mb: 2 }}>
                {tr('belowMinHours', { min: minHours, missing: missingHours })}
              </Alert>
            )}

            <Button
              fullWidth
              variant="contained"
              startIcon={
                actionLoading ===
                'confirm' ? (
                  <CircularProgress
                    size={18}
                    color="inherit"
                  />
                ) : (
                  <CheckCircleOutlineRoundedIcon />
                )
              }
              disabled={
                !canRegister ||
                !enrollment?.items
                  .length ||
                actionLoading !== null
              }
              onClick={() =>
                void handleConfirm()
              }
            >
              {tr('confirmTheRegistration')}
            </Button>

            {registration
              .registrationPeriod
              ?.advisorApprovalRequired && (
              <Typography
                color="text.secondary"
                sx={{
                  mt: 1.2,
                  textAlign: 'center',
                  fontSize: 11,
                }}
              >
                {tr('afterConfirmationTheRegistrationIsSent')}
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>

      {belowMin && <ReasonDialog title={tc('belowMinTitle')} message={belowMin} saving={actionLoading === 'confirm'} submitLabel={tr('sendToTheAdvisor')} onClose={() => setBelowMin('')} onSubmit={(reason) => void handleConfirm(reason)} />}

      <Dialog
        open={Boolean(actionError)}
        onClose={() => setActionError(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <WarningAmberRoundedIcon color="warning" />
          {tr('theOperationCannotBeCompleted')}
        </DialogTitle>

        <DialogContent>
          <Typography>{actionError}</Typography>
        </DialogContent>

        <DialogActions sx={{ p: 2 }}>
          <Button variant="contained" onClick={() => setActionError(null)}>
            {tr('ok')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
