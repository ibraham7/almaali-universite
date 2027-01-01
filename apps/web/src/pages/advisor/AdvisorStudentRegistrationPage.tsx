import { tr } from './i18n';
import { LIST_SEPARATOR, joinList, locale, tc, tTerm } from '../../i18n';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Card, CardContent, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import ReasonDialog from '../../components/ReasonDialog';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { apiClient } from '../../api/client';
import { courseLabel } from '../../api/courseCode';

type Section = { id: string; sectionNumber: string; status: string; enrolledCount: number; maxCapacity: number; teacher?: { name: string } | null };
type Catalog = {
  student: { id: string; universityId: string; name: string; programId: string | null };
  plan: { nameAr: string; programName: string; departmentName: string; collegeName: string };
  semesterLimits?: Record<string, { minCredits: number; maxCredits: number | null; registeredCredits: number }>;
  registrationBlocked?: string | null;
  unpaidInstallments?: Array<{ number: number; dueDate: string; overdue: boolean }>;
  courses: Array<{
    missingPrerequisites?: string[];
    id: string; courseId: string; academicYear: { nameAr: string; levelNumber: number }; semester: { id: string; nameAr: string };
    course: { id: string; code: string; nameAr: string; credits: number; sections: Section[] };
  }>;
};

export default function AdvisorStudentRegistrationPage() {
  const [searchParams] = useSearchParams();
  const initialUniversityId = searchParams.get('universityId')?.trim() ?? '';
  const [universityId, setUniversityId] = useState(initialUniversityId);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(Boolean(initialUniversityId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [popup, setPopup] = useState('');
  const [belowMin, setBelowMin] = useState('');

  const fetchCatalog = (id: string) => apiClient.get<Catalog>(`/student-enrollments/advisor/${encodeURIComponent(id.trim())}/catalog`);
  const describeError = (requestError: unknown) => {
    const data = (requestError as { response?: { data?: { message?: string | string[] } } }).response?.data;
    return Array.isArray(data?.message) ? joinList(data.message) : data?.message ?? tr('theStudentWasNotFoundOr');
  };

  function searchStudent(event: FormEvent) {
    event.preventDefault();
    setLoading(true); setError(''); setSuccess(''); setCatalog(null); setSelected({});
    fetchCatalog(universityId)
      .then((response) => setCatalog(response.data))
      .catch((requestError) => setError(describeError(requestError)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (!initialUniversityId) return;
    let active = true;
    apiClient.get<Catalog>(`/student-enrollments/advisor/${encodeURIComponent(initialUniversityId)}/catalog`)
      .then((response) => { if (active) setCatalog(response.data); })
      .catch((requestError) => { if (active) setError(describeError(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialUniversityId]);

  function checkSelection(placement: Catalog['courses'][number]) {
    if (!catalog) return '';
    const missing = placement.missingPrerequisites ?? [];
    if (missing.length) return tr('thisCourseCannotBeRegisteredBefore', { missing: joinList(missing) });
    const limit = catalog.semesterLimits?.[placement.semester.id];
    if (limit?.maxCredits) {
      const selectedCredits = catalog.courses.filter((item) => selected[item.course.id]).reduce((sum, item) => sum + item.course.credits, 0);
      const current = limit.registeredCredits + selectedCredits;
      if (current + placement.course.credits > limit.maxCredits) {
        return tr('thisCourseCannotBeAddedBecause', { maxCredits: limit.maxCredits, current, credits: placement.course.credits });
      }
    }
    return '';
  }

  // ساعات المقررات المختارة مقابل حدود الفصل (يُسجَّل فصل واحد في كل مرة).
  const chosen = (catalog?.courses ?? []).filter((item) => selected[item.course.id]);
  const chosenLimit = chosen.length ? catalog?.semesterLimits?.[chosen[0].semester.id] : undefined;
  const chosenHours = (chosenLimit?.registeredCredits ?? 0) + chosen.reduce((sum, item) => sum + item.course.credits, 0);

  async function register(reason?: string) {
    if (!catalog) return;
    const items = Object.entries(selected).map(([courseId, sectionId]) => ({ courseId, sectionId }));
    if (!items.length) { setError(tr('chooseAtLeastOneCourse')); return; }
    setSaving(true); setError(''); setSuccess('');
    try {
      const response = await apiClient.post('/student-enrollments/advisor/direct-register', { universityId: catalog.student.universityId, items, reason });
      const result = response.data as { success?: boolean; errors?: string[]; status?: string; code?: string };
      if (result.code === 'BELOW_MIN') { setBelowMin(result.errors?.[0] ?? ''); return; }
      if (result.success === false) { setPopup(result.errors?.join(LIST_SEPARATOR) ?? tr('theCoursesCouldNotBeRegistered')); return; }
      setSuccess(tr('theCoursesWereRegisteredDirectlyFor')); setSelected({}); setBelowMin('');
    } catch (requestError) {
      const data = (requestError as { response?: { data?: { message?: string | string[] } } }).response?.data;
      setPopup(Array.isArray(data?.message) ? joinList(data.message) : data?.message ?? tr('theCoursesCouldNotBeRegistered2'));
    } finally { setSaving(false); }
  }

  return <Box>
    <PageHeader icon={<HowToRegRoundedIcon />} tone="blue"><Box>
      <Typography variant="h4">{tr('registerCoursesForAStudent')}</Typography>
      <Typography color="text.secondary">{tr('searchByUniversityIdThenChoose')}</Typography>
    </Box></PageHeader>
    <Card sx={{ mb: 3 }}><CardContent component="form" onSubmit={searchStudent}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField fullWidth label={tr('universityId')} value={universityId} onChange={(event) => setUniversityId(event.target.value)} required />
        <Button type="submit" variant="contained" disabled={loading || !universityId.trim()}>{loading ? <CircularProgress size={20} color="inherit" /> : tr('findTheStudent')}</Button>
      </Stack>
    </CardContent></Card>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
    {catalog && <>
      <Card sx={{ mb: 2 }}><CardContent>
        <Typography variant="h6">{catalog.student.name}</Typography>
        <Typography color="text.secondary">{catalog.student.universityId} · {catalog.plan.collegeName} · {catalog.plan.departmentName} · {tTerm(catalog.plan.programName)} · {tTerm(catalog.plan.nameAr)}</Typography>
      </CardContent></Card>
      {catalog.registrationBlocked && <Alert inline severity="info" sx={{ mb: 2 }}>{catalog.registrationBlocked}</Alert>}
      {!catalog.registrationBlocked && (catalog.unpaidInstallments ?? []).length > 0 && <Alert severity="warning" sx={{ mb: 2 }}>
        {catalog.unpaidInstallments!.map((item) => <Box key={item.number}>{tr(item.overdue ? 'studentInstallmentOverdue' : 'studentInstallmentNeeded', { number: item.number, date: new Date(item.dueDate).toLocaleDateString(locale(), { timeZone: 'UTC' }) })}</Box>)}
      </Alert>}
      {!catalog.registrationBlocked && catalog.courses.map((placement) => {
        const availableSections = placement.course.sections.filter((section) => section.status === 'OPEN' && section.enrolledCount < section.maxCapacity);
        const checked = Boolean(selected[placement.course.id]);
        return <Card key={placement.id} sx={{ mb: 1.5, opacity: availableSections.length ? 1 : 0.65 }}><CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
            <Checkbox checked={checked} disabled={!availableSections.length} onChange={(event) => {
              if (event.target.checked) {
                const problem = checkSelection(placement);
                if (problem) { setPopup(problem); return; }
              }
              setSelected((current) => {
                const next = { ...current };
                if (event.target.checked) next[placement.course.id] = availableSections[0].id;
                else delete next[placement.course.id];
                return next;
              });
            }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700 }}>{courseLabel(placement.course.code, placement.course.nameAr, ' · ')}</Typography>
              <Typography variant="caption" color="text.secondary">{tr('hour3', { nameAr: tTerm(placement.academicYear.nameAr), nameAr1: tTerm(placement.semester.nameAr), count: placement.course.credits })}</Typography>
            </Box>
            <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 220 } }} disabled={!checked}>
              <InputLabel>{tr('section')}</InputLabel>
              <Select label={tr('section')} value={selected[placement.course.id] ?? ''} onChange={(event) => setSelected((current) => ({ ...current, [placement.course.id]: event.target.value }))}>
                {availableSections.map((section) => <MenuItem key={section.id} value={section.id}>{tr('available', { sectionNumber: section.sectionNumber, v1: section.maxCapacity - section.enrolledCount, v2: section.teacher?.name ? ` · ${section.teacher.name}` : '' })}</MenuItem>)}
              </Select>
            </FormControl>
            {!availableSections.length && <Typography variant="caption" color="error">{tr('thereIsNoOpenSection')}</Typography>}
          </Stack>
        </CardContent></Card>;
      })}
      {chosenLimit && <Alert inline severity={chosenHours < chosenLimit.minCredits ? 'warning' : 'info'} sx={{ mb: 2 }}>{tr(chosenLimit.maxCredits ? 'chosenHoursOfLimits' : 'chosenHoursOfMin', { hours: chosenHours, min: chosenLimit.minCredits, max: chosenLimit.maxCredits })}</Alert>}
      <Button variant="contained" onClick={() => void register()} disabled={saving || Object.keys(selected).length === 0}>{saving ? <CircularProgress size={20} color="inherit" /> : tr('registerCourseDirectly', { count: Object.keys(selected).length })}</Button>
    </>}
    {belowMin && <ReasonDialog title={tc('belowMinTitle')} message={belowMin} saving={saving} submitLabel={tr('registerWithTheReason')} onClose={() => setBelowMin('')} onSubmit={(reason) => void register(reason)} />}
    <Dialog open={Boolean(popup)} onClose={() => setPopup('')} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><WarningAmberRoundedIcon color="warning" />{tc('notice')}</DialogTitle>
      <DialogContent><Typography>{popup}</Typography></DialogContent>
      <DialogActions><Button variant="contained" onClick={() => setPopup('')}>{tr('ok')}</Button></DialogActions>
    </Dialog>
  </Box>;
}
