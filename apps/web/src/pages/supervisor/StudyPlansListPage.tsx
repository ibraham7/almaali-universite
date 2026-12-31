import { tr } from './i18n';
import { isDeleteWord } from '../../components/deleteWord';
import { joinList, tc, tTerm } from '../../i18n';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import RowActions from '../../components/RowActions';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { STUDY_PLAN_STATUS_LABEL, approveStudyPlan, createStudyPlanVersion, type StudyPlanStatus } from '../../api/academicStructure';
import { apiClient } from '../../api/client';
import { cohortRangeLabel, cohortShortLabel, getPlanStructure, type PlanStructure } from '../../api/studyPlan';
import { useAuth } from '../../auth/AuthContext';
import { isAcademicReadOnly } from '../../auth/academicAccess';
import PlanStructureTables from './PlanStructureTables';

interface PlanRow {
  id: string; nameAr: string; status: StudyPlanStatus; versionNumber: number; planKey: string; cohortYear: number | null; cohortToYear: number | null;
  effectiveFrom: string | null; approvedAt: string | null; coursesCount: number; studentsCount: number; totalCredits: number; graduationCredits: number | null;
  program?: { nameAr: string; college?: { nameAr: string } | null; department?: { nameAr: string; college?: { nameAr: string } | null } | null } | null;
}

interface VersionRow {
  id: string; versionNumber: number; status: StudyPlanStatus; cohortYear: number | null; cohortToYear: number | null; effectiveFrom: string | null; approvedAt: string | null;
  approvedByName: string | null; studentsCount: number; createdAt: string;
}

const STATUS_COLOR: Record<StudyPlanStatus, 'default' | 'success' | 'warning'> = { DRAFT: 'warning', APPROVED: 'success', SUPERSEDED: 'default' };
const date = (value?: string | null) => (value ? value.slice(0, 10) : '—');

function errorText(error: unknown, fallback = tr('theOperationCouldNotBeCompleted')) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
  }
  return fallback;
}

// عرض الخطط الدراسية بجداول: بيانات الخطة الأساسية، وعرض هيكل كل خطة وسجل إصداراتها. الإنشاء بشاشة مستقلة (معالج بخطوات).
export default function StudyPlansListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const viewOnly = user?.role === 'ACADEMIC_AFFAIRS' || isAcademicReadOnly(user);
  const canApprove = user?.role === 'SYSTEM_ADMIN';

  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice ?? '');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState<PlanRow | null>(null);
  const [structure, setStructure] = useState<PlanStructure | null>(null);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [viewLoading, setViewLoading] = useState(false);
  // حذف الخطط (مرحلة التجريب): يظهر لمدير النظام فقط عند تفعيله من السيرفر
  const [canDelete, setCanDelete] = useState(false);
  const [deleting, setDeleting] = useState<PlanRow | null>(null);
  const [deleteWord, setDeleteWord] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  useEffect(() => { apiClient.get<{ deletePlans: boolean }>('/study-plans/capabilities').then((response) => setCanDelete(response.data.deletePlans)).catch(() => setCanDelete(false)); }, []);

  const load = useCallback(async () => {
    try { setPlans((await apiClient.get<PlanRow[]>('/study-plans')).data); setError(''); } catch (cause) { setError(errorText(cause, tr('thePlansCouldNotBeLoaded'))); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true); setDeleteError('');
    try {
      const result = await apiClient.delete<{ unlinkedStudents: number }>(`/study-plans/${deleting.id}`, { data: { confirm: deleteWord } });
      setNotice(tr('thePlanWasDeleted', { nameAr: tTerm(deleting.nameAr), v1: result.data.unlinkedStudents ? ` ${tr('andStudentWasUnlinkedFromIt', { count: result.data.unlinkedStudents })}` : '' }));
      setDeleting(null); setDeleteWord(''); await load();
    } catch (cause) { setDeleteError(errorText(cause)); } finally { setDeleteBusy(false); }
  }

  const rows = useMemo(() => plans
    .filter((plan) => !status || plan.status === status)
    .filter((plan) => !search.trim() || [plan.nameAr, plan.program?.nameAr, plan.program?.department?.nameAr, plan.program?.college?.nameAr, plan.program?.department?.college?.nameAr, plan.cohortYear].filter(Boolean).join(' ').includes(search.trim()))
    .sort((a, b) => (a.program?.nameAr ?? '').localeCompare(b.program?.nameAr ?? '') || a.nameAr.localeCompare(b.nameAr) || b.versionNumber - a.versionNumber), [plans, status, search]);

  async function open(plan: PlanRow) {
    setViewing(plan); setStructure(null); setVersions([]); setViewLoading(true);
    try {
      const [tree, history] = await Promise.all([getPlanStructure(plan.id), apiClient.get<VersionRow[]>(`/study-plans/${plan.id}/versions`)]);
      setStructure(tree); setVersions(history.data);
    } catch (cause) { setError(errorText(cause, tr('thePlanCouldNotBeLoaded'))); setViewing(null); } finally { setViewLoading(false); }
  }

  async function act(kind: 'approve' | 'version', plan: PlanRow) {
    const ask = kind === 'approve'
      ? tr('approveThePlanVersionItBecomes', { nameAr: tTerm(plan.nameAr), versionNumber: plan.versionNumber })
      : tr('createANewVersionOfThe2', { nameAr: tTerm(plan.nameAr) });
    if (!window.confirm(ask)) return;
    try {
      setError('');
      if (kind === 'approve') await approveStudyPlan(plan.id);
      else { const created = await createStudyPlanVersion(plan.id); navigate(`/supervisor/study-plan/${created.id}/edit`); return; }
      setNotice(tr('thePlanWasApproved3', { nameAr: tTerm(plan.nameAr) }));
      await load();
    } catch (cause) { setError(errorText(cause)); }
  }

  return (
    <Box>
      <PageHeader icon={<AccountTreeRoundedIcon />} tone="green">
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800 }}>{tr('studyPlans')}</Typography>
          <Typography color="text.secondary">{tr('eachPlanWithItsVersionsCohort')}</Typography>
        </Box>
        {!viewOnly && <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={() => navigate('/supervisor/study-plan/manage')}>{tr('manageCoursesAndRequirements')}</Button>
          <Button variant="contained" onClick={() => navigate('/supervisor/study-plan/new')}>{tr('createANewPlan')}</Button>
        </Stack>}
      </PageHeader>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField size="small" label={tr('searchPlanProgramDepartmentCollegeCohort')} value={search} onChange={(event) => setSearch(event.target.value)} sx={{ flex: 1 }} />
        <TextField select size="small" label={tr('status')} value={status} onChange={(event) => setStatus(event.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="">{tr('allStatuses2')}</MenuItem>
          {(Object.keys(STUDY_PLAN_STATUS_LABEL) as StudyPlanStatus[]).map((key) => <MenuItem key={key} value={key}>{STUDY_PLAN_STATUS_LABEL[key]}</MenuItem>)}
        </TextField>
      </Stack>

      {loading ? <Box sx={{ p: 6, textAlign: 'center' }}><CircularProgress /></Box> : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label={tr('studyPlans')} sx={{ '& th, & td': { px: 1 } }}>
            <TableHead>
              <TableRow>
                <TableCell>{tr('plan')}</TableCell><TableCell>{tr('program')}</TableCell><TableCell>{tr('cohort')}</TableCell><TableCell>{tr('version4')}</TableCell>
                <TableCell>{tr('status')}</TableCell><TableCell>{tr('approvalDate')}</TableCell><TableCell>{tr('courses2')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('students')}</TableCell><TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((plan) => (
                <TableRow key={plan.id} hover sx={{ opacity: plan.status === 'SUPERSEDED' ? 0.65 : 1 }}>
                  <TableCell sx={{ fontWeight: 700 }}>{tTerm(plan.nameAr)}</TableCell>
                  <TableCell>{[plan.program?.college?.nameAr ?? plan.program?.department?.college?.nameAr, plan.program?.department?.nameAr, plan.program?.nameAr].filter(Boolean).map((name) => <Box key={name}>{tTerm(name)}</Box>)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{cohortShortLabel(plan.cohortYear, plan.cohortToYear)}</TableCell>
                  <TableCell>{plan.versionNumber}</TableCell>
                  <TableCell><Chip size="small" color={STATUS_COLOR[plan.status]} label={STUDY_PLAN_STATUS_LABEL[plan.status]} /></TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{date(plan.approvedAt)}</TableCell>
                  <TableCell>{plan.coursesCount}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{plan.totalCredits}{plan.graduationCredits ? ` / ${plan.graduationCredits}` : ''}</TableCell>
                  <TableCell>{plan.studentsCount}</TableCell>
                  <TableCell>
                    <RowActions slots={[
                      { key: 'view', label: tc('view'), width: 44, onClick: () => void open(plan) },
                      { key: 'sheets', label: tr('sheets'), width: 56, show: plan.coursesCount > 0, onClick: () => navigate(`/supervisor/study-plan/${plan.id}/sheets`) },
                      { key: 'continue', label: tr('continueCreating'), width: 98, show: plan.status === 'DRAFT' && !viewOnly, onClick: () => navigate(`/supervisor/study-plan/${plan.id}/edit`) },
                      { key: 'approve', label: tr('approve'), width: 50, color: 'success', show: plan.status === 'DRAFT' && canApprove, onClick: () => void act('approve', plan) },
                      { key: 'version', label: tr('newVersion'), width: 80, color: 'warning', show: plan.status === 'APPROVED' && canApprove, onClick: () => void act('version', plan) },
                      ...(canDelete && !viewOnly ? [{ key: 'delete', label: tc('delete'), width: 44, color: 'error' as const, onClick: () => { setDeleting(plan); setDeleteWord(''); setDeleteError(''); } }] : []),
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={10} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoMatchingPlans')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={Boolean(deleting)} onClose={deleteBusy ? undefined : () => setDeleting(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('deleteThePlanTrialStage')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Alert severity="warning">{tr('versionWillBePermanentlyDeletedWith', { nameAr: tTerm(deleting?.nameAr), versionNumber: deleting?.versionNumber, v2: deleting?.studentsCount ?? 0 })}</Alert>
            {deleteError && <Alert severity="error">{deleteError}</Alert>}
            <TextField label={tr('typeTheWordDeleteToConfirm')} value={deleteWord} onChange={(event) => setDeleteWord(event.target.value)} autoFocus />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setDeleting(null)} disabled={deleteBusy}>{tc('cancel')}</Button><Button color="error" variant="contained" disabled={deleteBusy || !isDeleteWord(deleteWord)} onClick={() => void confirmDelete()}>{tr('deletePermanently3')}</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} fullWidth maxWidth="lg">
        <DialogTitle>{viewing ? tr('version5', { nameAr: tTerm(viewing.nameAr), versionNumber: viewing.versionNumber }) : ''}</DialogTitle>
        <DialogContent dividers>
          {viewLoading && <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress /></Box>}
          {structure && (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
                <Chip color={STATUS_COLOR[structure.status]} label={STUDY_PLAN_STATUS_LABEL[structure.status]} />
                <Chip variant="outlined" label={cohortRangeLabel(structure.cohortYear, structure.cohortToYear)} />
                {structure.effectiveFrom && <Chip variant="outlined" label={tr('starts2', { effectiveFrom: date(structure.effectiveFrom) })} />}
                <Chip color="primary" label={tr('coursesHours', { courses: structure.totals.courses, credits: structure.totals.credits })} />
                <Chip variant="outlined" label={tr('universityCollegeDepartment', { UNIVERSITY: structure.totals.byCategory.UNIVERSITY, COLLEGE: structure.totals.byCategory.COLLEGE, PROGRAM: structure.totals.byCategory.PROGRAM })} />
              </Stack>
              {versions.length > 1 && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{tr('versionHistory')}</Typography>
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableHead><TableRow><TableCell>{tr('version4')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('cohort')}</TableCell><TableCell>{tr('startDate2')}</TableCell><TableCell>{tr('approvalDate')}</TableCell><TableCell>{tr('approvedBy2')}</TableCell><TableCell>{tr('students')}</TableCell></TableRow></TableHead>
                      <TableBody>
                        {versions.map((item) => (
                          <TableRow key={item.id} selected={item.id === viewing?.id}>
                            <TableCell>{item.versionNumber}</TableCell>
                            <TableCell><Chip size="small" color={STATUS_COLOR[item.status]} label={STUDY_PLAN_STATUS_LABEL[item.status]} /></TableCell>
                            <TableCell>{cohortRangeLabel(item.cohortYear, item.cohortToYear)}</TableCell>
                            <TableCell>{date(item.effectiveFrom)}</TableCell>
                            <TableCell>{date(item.approvedAt)}</TableCell>
                            <TableCell>{item.approvedByName ?? '—'}</TableCell>
                            <TableCell>{item.studentsCount}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}
              <PlanStructureTables structure={structure} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>{viewing && viewing.coursesCount > 0 && <Button variant="contained" onClick={() => navigate(`/supervisor/study-plan/${viewing.id}/sheets`)}>{tr('planSheets')}</Button>}<Button onClick={() => setViewing(null)}>{tc('close')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
