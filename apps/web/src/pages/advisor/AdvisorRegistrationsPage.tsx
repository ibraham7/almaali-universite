import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';

import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useLiveRefresh } from '../../api/liveNotifications';

import {
  advisorAddRegistrationCourse,
  advisorCancelRegistration,
  advisorRemoveRegistrationCourse,
  getAdvisorAvailableCourses,
  getMyAdvisorApprovals,
  updateAdvisorApproval,
  type AdvisorApproval,
  type AdvisorAvailableCourse,
} from '../../api/advisorApprovals';
import { courseLabel } from '../../api/courseCode';

type Decision = 'APPROVED' | 'REJECTED';

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string | string[]; errors?: string[] }
      | undefined;

    if (data?.errors?.length) return joinList(data.errors);
    if (Array.isArray(data?.message)) return joinList(data.message);
    if (typeof data?.message === 'string') return data.message;
  }

  return tc('anUnexpectedErrorOccurred');
}

function studentName(approval: AdvisorApproval) {
  const student = approval.enrollment.student;
  return [student.firstName, student.middleName, student.familyName]
    .filter(Boolean)
    .join(' ');
}

function statusLabel(status: AdvisorApproval['status']) {
  switch (status) {
    case 'PENDING': return tr('pending');
    case 'APPROVED': return tr('accepted');
    case 'REJECTED': return tr('rejected');
  }
}

export default function AdvisorRegistrationsPage() {
  const [approvals, setApprovals] = useState<AdvisorApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selected, setSelected] = useState<AdvisorApproval | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState('');
  const [cancelTarget, setCancelTarget] = useState<AdvisorApproval | null>(null);

  const [addTarget, setAddTarget] = useState<AdvisorApproval | null>(null);
  const [availableCourses, setAvailableCourses] = useState<AdvisorAvailableCourse[]>([]);
  const [availableLoading, setAvailableLoading] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setApprovals(await getMyAdvisorApprovals());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useLiveRefresh(loadData, (kind) => kind === 'REGISTRATION_PENDING');

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pendingCount = useMemo(
    () => approvals.filter((item) => item.status === 'PENDING').length,
    [approvals],
  );

  const selectedAvailableCourse = useMemo(
    () => availableCourses.find((course) => course.id === selectedCourseId) ?? null,
    [availableCourses, selectedCourseId],
  );

  const openDecision = (approval: AdvisorApproval, value: Decision) => {
    setSelected(approval);
    setDecision(value);
    setNote('');
  };

  const openAddCourse = async (approval: AdvisorApproval) => {
    setAddTarget(approval);
    setAvailableCourses([]);
    setSelectedCourseId('');
    setSelectedSectionId('');
    setAvailableLoading(true);
    setError('');

    try {
      setAvailableCourses(await getAdvisorAvailableCourses(approval.id));
    } catch (err) {
      setError(getErrorMessage(err));
      setAddTarget(null);
    } finally {
      setAvailableLoading(false);
    }
  };

  const addCourse = async () => {
    if (!addTarget || !selectedCourseId || !selectedSectionId) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await advisorAddRegistrationCourse(addTarget.id, {
        courseId: selectedCourseId,
        sectionId: selectedSectionId,
      });
      setSuccess(tr('theCourseWasAddedToThe'));
      setAddTarget(null);
      setSelectedCourseId('');
      setSelectedSectionId('');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    if (!selected || !decision) return;

    if (decision === 'REJECTED' && !note.trim()) {
      setError(tr('aRejectionReasonIsRequired'));
      return;
    }

    setSaving(true);
    setError('');

    try {
      await updateAdvisorApproval(selected.id, {
        status: decision,
        note: note.trim() || undefined,
      });

      setSuccess(
        decision === 'APPROVED'
          ? tr('theRegistrationWasApproved')
          : tr('theRegistrationWasRejected'),
      );

      setSelected(null);
      setDecision(null);
      setNote('');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const removeCourse = async (
    approval: AdvisorApproval,
    enrollmentItemId: string,
  ) => {
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await advisorRemoveRegistrationCourse(approval.id, enrollmentItemId);
      setSuccess(tr('theCourseWasDroppedFromThe'));
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancelRegistration = async () => {
    if (!cancelTarget) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await advisorCancelRegistration(cancelTarget.id, note.trim() || undefined);
      setSuccess(tr('theStudentsRegistrationWasCancelled'));
      setCancelTarget(null);
      setNote('');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box>
      <PageHeader icon={<AssignmentTurnedInRoundedIcon />} tone="blue">
        <Box>
          <Typography variant="h4">{tr('studentRegistrationRequests')}</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {tr('reviewAndEditRegistrationsAndApprove')}
          </Typography>
        </Box>

        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, alignItems: { xs: 'stretch', sm: 'center' } }}>
          <Chip color="warning" label={tr('pendingRequest', { count: pendingCount })} />
          <Button
            variant="outlined"
            startIcon={<RefreshRoundedIcon />}
            onClick={() => void loadData()}
          >
            {tr('refresh')}
          </Button>
        </Stack>
      </PageHeader>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

      {loading ? (
        <Box sx={{ minHeight: 300, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      ) : approvals.length === 0 ? (
        <Card>
          <CardContent sx={{ minHeight: 230, display: 'grid', placeItems: 'center' }}>
            {tr('thereAreNoRegistrationRequests')}
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={2}>
          {approvals.map((approval) => {
            const student = approval.enrollment.student;
            const load = approval.creditLoad;

            const academicDetails = [
              { label: tr('college'), value: student.college?.nameAr },
              { label: tr('specialization'), value: tTerm(student.program?.nameAr ?? student.department?.nameAr) },
              { label: tr('studyPlan'), value: tTerm(student.studyPlan?.nameAr) },
              { label: tr('yearLevel'), value: tTerm(student.academicYear?.nameAr) },
              { label: tr('semester'), value: tTerm(student.semester?.nameAr) },
            ].filter((item) => Boolean(item.value));

            return (
              <Card key={approval.id}>
                <CardContent>
                  <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    sx={{ justifyContent: 'space-between', gap: 2 }}
                  >
                    <Box>
                      <Typography variant="h6">{studentName(approval)}</Typography>
                      <Typography color="text.secondary">
                      </Typography>
                    </Box>

                    <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                      <Chip label={tr('course', { count: approval.enrollment.items.length })} />
                      <Chip label={tr('hour', { count: load.registered })} />
                      {load.below && <Chip color="warning" variant="outlined" label={tr('belowTheMinimum')} />}
                      <Chip
                        color={
                          approval.status === 'PENDING'
                            ? 'warning'
                            : approval.status === 'APPROVED'
                              ? 'success'
                              : 'error'
                        }
                        label={statusLabel(approval.status)}
                      />
                    </Stack>
                  </Stack>

                  {academicDetails.length > 0 && (
                    <Box
                      sx={{
                        mt: 2,
                        display: 'grid',
                        gridTemplateColumns: {
                          xs: '1fr',
                          sm: 'repeat(2, minmax(0, 1fr))',
                          lg: 'repeat(5, minmax(0, 1fr))',
                        },
                        gap: 1.2,
                      }}
                    >
                      {academicDetails.map((item) => (
                        <Box
                          key={item.label}
                          sx={{ p: 1.4, borderRadius: 2, bgcolor: 'action.hover' }}
                        >
                          <Typography variant="caption" color="text.secondary">
                            {item.label}
                          </Typography>
                          <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>
                            {item.value}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  )}

                  {load.below && approval.status !== 'REJECTED' && (
                    <Alert inline severity="warning" sx={{ mt: 2 }}>
                      <Typography sx={{ fontWeight: 700 }}>{tr('hoursOfMinimum', { registered: load.registered, min: load.min, missing: load.min - load.registered })}</Typography>
                      <Typography variant="body2">{approval.enrollment.belowMinReason ? tr('studentReason', { reason: approval.enrollment.belowMinReason }) : tr('noReasonWritten')}</Typography>
                    </Alert>
                  )}

                  <Divider sx={{ my: 2 }} />

                  <Stack spacing={1}>
                    {approval.enrollment.items.map((item) => (
                      <Box
                        key={item.id}
                        sx={{
                          p: 1.5,
                          bgcolor: 'action.hover',
                          borderRadius: 2,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 2,
                        }}
                      >
                        <Box>
                          <Typography sx={{ fontWeight: 700 }}>
                            {courseLabel(item.course.code, item.course.nameAr)}
                          </Typography>
                          <Typography color="text.secondary" sx={{ fontSize: 13 }}>
                            {tr('sectionHour', { sectionNumber: item.section.sectionNumber, count: item.course.credits, v2: item.section.teacher?.name ?? tr('noInstructor') })}
                          </Typography>
                        </Box>

                        {approval.status === 'PENDING' && (
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            disabled={saving}
                            startIcon={<DeleteOutlineRoundedIcon />}
                            onClick={() => void removeCourse(approval, item.id)}
                          >
                            {tr('drop')}
                          </Button>
                        )}
                      </Box>
                    ))}
                  </Stack>

                  {approval.note && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      {approval.note}
                    </Alert>
                  )}

                  {approval.status === 'PENDING' && (
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      sx={{ justifyContent: 'flex-end', gap: 1, mt: 2 }}
                    >
                      <Button
                        variant="outlined"
                        startIcon={<AddRoundedIcon />}
                        disabled={saving}
                        onClick={() => void openAddCourse(approval)}
                      >
                        {tr('addACourse')}
                      </Button>

                      <Button
                        color="error"
                        variant="text"
                        startIcon={<CancelOutlinedIcon />}
                        onClick={() => {
                          setCancelTarget(approval);
                          setNote('');
                        }}
                      >
                        {tr('cancelTheRegistration')}
                      </Button>

                      <Button
                        color="error"
                        variant="outlined"
                        startIcon={<CloseRoundedIcon />}
                        onClick={() => openDecision(approval, 'REJECTED')}
                      >
                        {tr('reject')}
                      </Button>

                      <Button
                        color="success"
                        variant="contained"
                        startIcon={<CheckCircleOutlineRoundedIcon />}
                        onClick={() => openDecision(approval, 'APPROVED')}
                      >
                        {tr('approve')}
                      </Button>
                    </Stack>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}

      <Dialog
        open={Boolean(addTarget)}
        onClose={() => !saving && setAddTarget(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{tr('addACourseToTheStudents')}</DialogTitle>
        <DialogContent dividers>
          {availableLoading ? (
            <Box sx={{ py: 5, display: 'grid', placeItems: 'center' }}>
              <CircularProgress />
            </Box>
          ) : availableCourses.length === 0 ? (
            <Alert severity="info">
              {tr('thereAreNoAdditionalCoursesAvailable')}
            </Alert>
          ) : (
            <Stack spacing={2}>
              <FormControl fullWidth>
                <InputLabel>{tr('course2')}</InputLabel>
                <Select
                  label={tr('course2')}
                  value={selectedCourseId}
                  onChange={(event) => {
                    setSelectedCourseId(event.target.value);
                    setSelectedSectionId('');
                  }}
                >
                  {availableCourses.map((course) => (
                    <MenuItem key={course.id} value={course.id}>
                      {courseLabel(course.code, course.nameAr)} — {tTerm(course.academicYear.nameAr)} — {tTerm(course.semester.nameAr)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl fullWidth disabled={!selectedAvailableCourse}>
                <InputLabel>{tr('section')}</InputLabel>
                <Select
                  label={tr('section')}
                  value={selectedSectionId}
                  onChange={(event) => setSelectedSectionId(event.target.value)}
                >
                  {selectedAvailableCourse?.sections.map((section) => (
                    <MenuItem key={section.id} value={section.id}>
                      {tr('section2', { sectionNumber: section.sectionNumber, enrolledCount: section.enrolledCount, maxCapacity: section.maxCapacity, v3: section.teacher?.name ? ` — ${section.teacher.name}` : '' })}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {selectedAvailableCourse?.blockedReason && (
                <Alert inline severity="warning">{selectedAvailableCourse.blockedReason}</Alert>
              )}

              {selectedAvailableCourse && (
                <Alert severity="info">
                  {tr('hour2', { nameAr: tTerm(selectedAvailableCourse.academicYear.nameAr), nameAr1: tTerm(selectedAvailableCourse.semester.nameAr), count: selectedAvailableCourse.credits })}
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setAddTarget(null)}>
            {tc('cancel')}
          </Button>
          <Button
            variant="contained"
            disabled={
              saving ||
              availableLoading ||
              !selectedCourseId ||
              !selectedSectionId ||
              Boolean(selectedAvailableCourse?.blockedReason)
            }
            onClick={() => void addCourse()}
          >
            {tr('addTheCourse')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(selected)}
        onClose={() => !saving && setSelected(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {decision === 'APPROVED' ? tr('confirmTheApproval') : tr('rejectTheRegistration')}
        </DialogTitle>
        <DialogContent>
          {decision === 'APPROVED' && selected?.creditLoad.below && (
            <Alert inline severity="warning" sx={{ mb: 1 }}>{tr('approvingBelowMinimum', { registered: selected.creditLoad.registered, min: selected.creditLoad.min })}</Alert>
          )}
          <TextField
            fullWidth
            multiline
            minRows={3}
            sx={{ mt: 1 }}
            label={decision === 'REJECTED' ? tr('rejectionReason') : tr('optionalNote')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setSelected(null)}>
            {tc('cancel')}
          </Button>
          <Button
            variant="contained"
            color={decision === 'APPROVED' ? 'success' : 'error'}
            disabled={saving}
            onClick={() => void submit()}
          >
            {tc('confirm')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(cancelTarget)}
        onClose={() => !saving && setCancelTarget(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{tr('cancelTheStudentsRegistration')}</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            {tr('allCoursesWillBeDroppedFrom')}
          </Alert>
          <TextField
            fullWidth
            multiline
            minRows={3}
            label={tr('cancellationReasonOrNote')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setCancelTarget(null)}>
            {tc('back')}
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={saving}
            onClick={() => void cancelRegistration()}
          >
            {tr('confirmTheCancellation')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
