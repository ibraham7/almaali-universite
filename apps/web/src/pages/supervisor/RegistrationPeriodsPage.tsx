import { tr } from './i18n';
import { joinList, locale, tc, tTerm } from '../../i18n';
import { Link as RouterLink } from 'react-router-dom';
import DateRangeRoundedIcon from '@mui/icons-material/DateRangeRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useAuth } from '../../auth/AuthContext';
import { isAcademicReadOnly } from '../../auth/academicAccess';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, IconButton, InputLabel, MenuItem, Select, Stack, Switch, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import axios from 'axios';

import {
  createRegistrationPeriod,
  getRegistrationPeriodsBySemester,
  getSemesterMinCredits,
  updateRegistrationPeriod,
  type RegistrationPeriod,
} from '../../api/registrationPeriods';

import {
  getAcademicLevels,
  getSemesters,
  getStudyPlans,
  studyPlanLabel,
  type AcademicLevel,
  type Semester,
  type StudyPlan,
} from '../../api/studyPlan';


const GROUP_LABEL: Record<'ALL' | 'NEW' | 'CONTINUING', string> = { ALL: tr('allStudents'), NEW: tr('newStudents'), CONTINUING: tr('existingStudents') };

type PeriodForm = {
  startDateTime: string;
  endDateTime: string;
  minCredits: string;
  maxCredits: string;
  advisorApprovalRequired: boolean;
  dropAllowed: boolean;
  addDropDeadline: string;
  reason: string;
  studentGroup: 'ALL' | 'NEW' | 'CONTINUING';
};

const emptyForm: PeriodForm = {
  startDateTime: '',
  endDateTime: '',
  minCredits: '0',
  maxCredits: '18',
  advisorApprovalRequired: true,
  dropAllowed: true,
  addDropDeadline: '',
  reason: '',
  studentGroup: 'ALL',
};

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return joinList(message);
    }

    if (typeof message === 'string') {
      return message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return tc('anUnexpectedErrorOccurred');
}

function toLocalInputValue(value?: string | null) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const pad = (number: number) =>
    String(number).padStart(2, '0');

  return `${date.getFullYear()}-${pad(
    date.getMonth() + 1,
  )}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function formatDateTime(value?: string | null) {
  if (!value) return tr('notSpecified');

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(locale('ar'), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function RegistrationPeriodsPage() {
  const { user } = useAuth();
  const readOnly = isAcademicReadOnly(user);
  const [studyPlans, setStudyPlans] =
    useState<StudyPlan[]>([]);
  const [levels, setLevels] =
    useState<AcademicLevel[]>([]);
  const [semesters, setSemesters] =
    useState<Semester[]>([]);
  const [periods, setPeriods] =
    useState<RegistrationPeriod[]>([]);

  const [studyPlanId, setStudyPlanId] =
    useState('');
  const [academicYearId, setAcademicYearId] =
    useState('');
  const [semesterId, setSemesterId] =
    useState('');

  const [loading, setLoading] =
    useState(true);
  const [periodsLoading, setPeriodsLoading] =
    useState(false);
  const [actionLoading, setActionLoading] =
    useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [dialogOpen, setDialogOpen] =
    useState(false);
  const [editingPeriod, setEditingPeriod] =
    useState<RegistrationPeriod | null>(null);
  const [form, setForm] =
    useState<PeriodForm>(emptyForm);
  // الحد الأدنى المعتمد في الإعدادات الأكاديمية لهذا الفصل، ويغلب ما يُكتب هنا.
  const [minSetting, setMinSetting] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        const plans = await getStudyPlans();

        if (!active) return;

        setStudyPlans(plans);
        setStudyPlanId(plans[0]?.id ?? '');
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!studyPlanId) {
      setLevels([]);
      setAcademicYearId('');
      return;
    }

    let active = true;

    const load = async () => {
      try {
        const data =
          await getAcademicLevels(studyPlanId);

        if (!active) return;

        setLevels(data);
        setAcademicYearId(data[0]?.id ?? '');
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err));
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [studyPlanId]);

  useEffect(() => {
    if (!academicYearId) {
      setSemesters([]);
      setSemesterId('');
      return;
    }

    let active = true;

    const load = async () => {
      try {
        const data =
          await getSemesters(academicYearId);

        if (!active) return;

        setSemesters(data);
        setSemesterId(data[0]?.id ?? '');
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err));
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [academicYearId]);

  const loadPeriods = useCallback(async () => {
    if (!semesterId) {
      setPeriods([]);
      return;
    }

    setPeriodsLoading(true);
    setError('');

    try {
      const [data, min] = await Promise.all([
        getRegistrationPeriodsBySemester(semesterId),
        getSemesterMinCredits(semesterId),
      ]);

      setPeriods(data);
      setMinSetting(min);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPeriodsLoading(false);
    }
  }, [semesterId]);

  useEffect(() => {
    void loadPeriods();
  }, [loadPeriods]);

  const openCreateDialog = () => {
    setEditingPeriod(null);
    setForm({ ...emptyForm, minCredits: String(minSetting ?? emptyForm.minCredits) });
    setError('');
    setSuccess('');
    setDialogOpen(true);
  };

  const openEditDialog = (
    period: RegistrationPeriod,
  ) => {
    setEditingPeriod(period);
    setForm({
      startDateTime: toLocalInputValue(
        period.startDateTime,
      ),
      endDateTime: toLocalInputValue(
        period.endDateTime,
      ),
      minCredits: String(period.minCredits),
      maxCredits: String(period.maxCredits),
      advisorApprovalRequired:
        period.advisorApprovalRequired,
      dropAllowed: period.dropAllowed,
      addDropDeadline: toLocalInputValue(
        period.addDropDeadline,
      ),
      reason: period.reason ?? '',
      studentGroup: period.studentGroup ?? 'ALL',
    });
    setError('');
    setSuccess('');
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!semesterId) {
      setError(tr('chooseTheSemesterFirst'));
      return;
    }

    if (!form.startDateTime || !form.endDateTime) {
      setError(
        tr('theStartAndEndOfThe'),
      );
      return;
    }

    const minCredits = Number(form.minCredits);
    const maxCredits = Number(form.maxCredits);

    if (
      !Number.isInteger(minCredits) ||
      minCredits < 0 ||
      !Number.isInteger(maxCredits) ||
      maxCredits < 1
    ) {
      setError(tr('checkTheHourLimits'));
      return;
    }

    if (minCredits > maxCredits) {
      setError(
        tr('theMinimumHoursCannotBeGreater'),
      );
      return;
    }

    const start = new Date(form.startDateTime);
    const end = new Date(form.endDateTime);

    if (end <= start) {
      setError(
        tr('theRegistrationEndMustBeAfter'),
      );
      return;
    }

    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        semesterId,
        startDateTime: start.toISOString(),
        endDateTime: end.toISOString(),
        minCredits,
        maxCredits,
        advisorApprovalRequired:
          form.advisorApprovalRequired,
        dropAllowed: form.dropAllowed,
        addDropDeadline: form.addDropDeadline
          ? new Date(
              form.addDropDeadline,
            ).toISOString()
          : null,
        reason: form.reason.trim() || null,
        studentGroup: form.studentGroup,
      };

      if (editingPeriod) {
        await updateRegistrationPeriod(
          editingPeriod.id,
          payload,
        );
        setSuccess(
          tr('theRegistrationPeriodWasUpdatedSuccessfully'),
        );
      } else {
        await createRegistrationPeriod(payload);
        setSuccess(
          tr('theRegistrationPeriodWasCreatedSuccessfully'),
        );
      }

      setDialogOpen(false);
      setEditingPeriod(null);
      await loadPeriods();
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
      <PageHeader icon={<DateRangeRoundedIcon />} tone="gold">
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
            {tr('registrationPeriods')}
          </Typography>

          <Typography
            color="text.secondary"
            sx={{ fontSize: 14 }}
          >
            {tr('setTheRegistrationDatesHourLimits')}
          </Typography>
        </Box>

        <Button variant="outlined" component={RouterLink} to="/academic-calendar" sx={{ mx: 1 }}>
          {tr('universityCalendar')}
        </Button>
        {!readOnly && <Button
          variant="contained"
          startIcon={<AddRoundedIcon />}
          disabled={!semesterId || actionLoading}
          onClick={openCreateDialog}
        >
          {tr('addARegistrationPeriod')}
        </Button>}
      </PageHeader>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {success}
        </Alert>
      )}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography
            variant="h6"
            sx={{ mb: 2.5 }}
          >
            {tr('chooseTheSemester')}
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
                {studyPlans.map((plan) => (
                  <MenuItem
                    key={plan.id}
                    value={plan.id}
                  >
                    {studyPlanLabel(plan)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl
              fullWidth
              disabled={!studyPlanId}
            >
              <InputLabel>{tr('level3')}</InputLabel>
              <Select
                value={academicYearId}
                label={tr('level3')}
                onChange={(event) =>
                  setAcademicYearId(
                    event.target.value,
                  )
                }
              >
                {levels.map((level) => (
                  <MenuItem
                    key={level.id}
                    value={level.id}
                  >
                    {tTerm(level.nameAr)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl
              fullWidth
              disabled={!academicYearId}
            >
              <InputLabel>{tr('semester')}</InputLabel>
              <Select
                value={semesterId}
                label={tr('semester')}
                onChange={(event) =>
                  setSemesterId(
                    event.target.value,
                  )
                }
              >
                {semesters.map((semester) => (
                  <MenuItem
                    key={semester.id}
                    value={semester.id}
                  >
                    {tTerm(semester.nameAr)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 2,
              mb: 3,
            }}
          >
            <Typography variant="h6">
              {tr('periods')}
            </Typography>

            <Chip
              variant="outlined"
              label={tr('period', { count: periods.length })}
            />
          </Box>

          {periodsLoading ? (
            <Box
              sx={{
                minHeight: 220,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <CircularProgress />
            </Box>
          ) : periods.length === 0 ? (
            <Box
              sx={{
                minHeight: 220,
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
              }}
            >
              <Box>
                <Typography variant="h6">
                  {tr('noRegistrationPeriod')}
                </Typography>
                <Typography
                  color="text.secondary"
                  sx={{ mt: 0.5, fontSize: 13 }}
                >
                  {tr('addARegistrationPeriodForThis')}
                </Typography>
              </Box>
            </Box>
          ) : (
            <Stack spacing={1.5}>
              {periods.some((period) => period.paymentRequired === false) && (
                <Alert severity="warning">{tr('noRequiredPaymentForThisSemester')}</Alert>
              )}
              {periods.some((period) => period.minCredits > period.maxCredits) && (
                <Alert severity="warning">{tr('minimumAboveMaximumOfPeriod')}</Alert>
              )}
              {periods.map((period) => (
                <Box
                  key={period.id}
                  sx={{
                    p: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 2.5,
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: {
                        xs: 'column',
                        md: 'row',
                      },
                      justifyContent: 'space-between',
                      gap: 2,
                    }}
                  >
                    <Box>
                      <Typography
                        sx={{ fontWeight: 700 }}
                      >
                        {formatDateTime(
                          period.startDateTime,
                        )}
                        {' — '}
                        {formatDateTime(
                          period.endDateTime,
                        )}
                      </Typography>

                      <Stack
                        direction="row"
                        sx={{
                          gap: 1,
                          flexWrap: 'wrap',
                          mt: 1.3,
                        }}
                      >
                        <Chip
                          size="small"
                          color={period.studentGroup && period.studentGroup !== 'ALL' ? 'primary' : 'default'}
                          label={GROUP_LABEL[period.studentGroup ?? 'ALL']}
                        />

                        <Chip
                          size="small"
                          label={tr('hours2', { minCredits: period.minCredits, maxCredits: period.maxCredits })}
                        />

                        <Chip
                          size="small"
                          variant="outlined"
                          label={
                            period.advisorApprovalRequired
                              ? tr('advisorApprovalRequired')
                              : tr('noAdvisorApprovalNeeded')
                          }
                        />

                        <Chip
                          size="small"
                          variant="outlined"
                          label={
                            period.dropAllowed
                              ? tr('droppingAllowed')
                              : tr('droppingNotAllowed')
                          }
                        />

                        {period.addDropDeadline && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={tr('addDropEnd', { addDropDeadline: formatDateTime(
                              period.addDropDeadline,
                            ) })}
                          />
                        )}
                      </Stack>

                      {period.reason && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 1 }}
                        >
                          {tr('editReason', { reason: period.reason })}
                        </Typography>
                      )}
                    </Box>

                    <Stack
                      direction="row"
                      sx={{
                        gap: 0.5,
                        alignSelf: {
                          xs: 'flex-end',
                          md: 'center',
                        },
                      }}
                    >
                      {!readOnly && <IconButton
                        disabled={actionLoading}
                        onClick={() =>
                          openEditDialog(period)
                        }
                      >
                        <EditOutlinedIcon />
                      </IconButton>}

                    </Stack>
                  </Box>
                </Box>
              ))}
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
          {editingPeriod
            ? tr('editTheRegistrationPeriod')
            : tr('addARegistrationPeriod')}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2.2} sx={{ pt: 1 }}>
            <TextField
              type="datetime-local"
              label={tr('registrationStart')}
              value={form.startDateTime}
              slotProps={{
                inputLabel: { shrink: true },
              }}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  startDateTime:
                    event.target.value,
                }))
              }
            />

            <TextField
              type="datetime-local"
              label={tr('registrationEnd')}
              value={form.endDateTime}
              slotProps={{
                inputLabel: { shrink: true },
              }}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  endDateTime:
                    event.target.value,
                }))
              }
            />

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: '1fr 1fr',
                },
                gap: 2,
              }}
            >
              <TextField
                type="number"
                label={tr('minimumHours')}
                value={form.minCredits}
                disabled={minSetting !== null}
                helperText={minSetting !== null ? tr('minimumFromAcademicSettings') : undefined}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    minCredits:
                      event.target.value,
                  }))
                }
              />

              <TextField
                type="number"
                label={tr('maximumHours')}
                value={form.maxCredits}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    maxCredits:
                      event.target.value,
                  }))
                }
              />
            </Box>

            <TextField
              select
              label={tr('studentsThisPeriodAppliesTo')}
              value={form.studentGroup}
              helperText={tr('newStudentAStudentWithNo')}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  studentGroup: event.target.value as PeriodForm['studentGroup'],
                }))
              }
            >
              {Object.entries(GROUP_LABEL).map(([id, label]) => <MenuItem key={id} value={id}>{label}</MenuItem>)}
            </TextField>

            <TextField
              type="datetime-local"
              label={tr('addDropDeadline')}
              value={form.addDropDeadline}
              slotProps={{
                inputLabel: { shrink: true },
              }}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  addDropDeadline:
                    event.target.value,
                }))
              }
            />

            <TextField
              multiline
              minRows={2}
              label={tr('editReasonOptional')}
              value={form.reason}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  reason: event.target.value,
                }))
              }
            />

            <FormControlLabel
              control={
                <Switch
                  checked={
                    form.advisorApprovalRequired
                  }
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      advisorApprovalRequired:
                        event.target.checked,
                    }))
                  }
                />
              }
              label={tr('requiresTheAcademicAdvisorsApproval')}
            />

            <FormControlLabel
              control={
                <Switch
                  checked={form.dropAllowed}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      dropAllowed:
                        event.target.checked,
                    }))
                  }
                />
              }
              label={tr('allowDroppingCourses')}
            />
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{ px: 3, pb: 2.5 }}
        >
          <Button
            disabled={actionLoading}
            onClick={() =>
              setDialogOpen(false)
            }
          >
            {tc('cancel')}
          </Button>

          <Button
            variant="contained"
            disabled={actionLoading}
            onClick={() =>
              void handleSave()
            }
          >
            {actionLoading
              ? tr('saving2')
              : editingPeriod
                ? tr('saveTheChanges')
                : tr('addThePeriod')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
