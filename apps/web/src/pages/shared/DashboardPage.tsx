import { dir } from '../../i18n';
import { tr } from './i18n';
import { HELP_PERMS, useHelpPerms } from '../help/helpApi';
import TodayReminder from '../reminders/TodayReminder';
import { Box, Button, Chip, CircularProgress, LinearProgress, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import ClassRoundedIcon from '@mui/icons-material/ClassRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import GradingRoundedIcon from '@mui/icons-material/GradingRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import BalanceRoundedIcon from '@mui/icons-material/BalanceRounded';
import RuleRoundedIcon from '@mui/icons-material/RuleRounded';
import ApartmentRoundedIcon from '@mui/icons-material/ApartmentRounded';
import DateRangeRoundedIcon from '@mui/icons-material/DateRangeRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';

import { useAuth } from '../../auth/AuthContext';
import { hrOnHome, useHrAccess } from '../hr-admin/useHrAccess';
import { LIBRARY_KEYS } from '../library/librarySections';
import { universityColors } from '../../theme/theme';
import {
  getDashboardCourses,
  getDashboardEnrollments,
  getDashboardSections,
  getDashboardStudents,
  getMyAdvisorApprovals,
  getStudentDashboardRegistration,
  type DashboardApproval,
  type DashboardEnrollment,
  type DashboardSection,
  type DashboardStudent,
  type StudentRegistrationContext,
} from '../../api/dashboard';
import { getSemesters } from '../../api/academicStructure';
import { getRegistrationMonitor } from '../../api/academicAffairs';
import { getAcademicProposals } from '../../api/academicSettings';
import { paymentExceptionsApi } from '../../api/paymentExceptions';
import { ModuleCard, ModuleGrid, Panel, PanelGrid, StatRow, StatTile, WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { AnnouncementsPanel, RecentActivityPanel } from '../../components/dashboard/DashboardPanels';

// عنوان لوحة كل دور ووصفها (البانر الترحيبي).
const HelpHome = lazy(() => import('../help/HelpHome'));
const SiteHome = lazy(() => import('../site-admin/SiteHome'));
const CentralDashboard = lazy(() => import('../central/CentralDashboard'));
const HrHome = lazy(() => import('../hr-admin/HrHome'));
const LibraryHome = lazy(() => import('../library/LibraryHome'));
const LIBRARY_HEAD = { title: tr('almaaliUniversityLibrary'), description: tr('followTheMainStatisticsAndActivity') };
const HR_HEAD = { title: tr('humanResourcesDashboard'), description: tr('statisticsOnStaffContractsLeaveAnd') };
const ROLE_DASHBOARD: Record<string, { title: string; description: string }> = {
  STUDENT: { title: tr('studentDashboard'), description: tr('followYourAcademicRegistrationCoursesClass') },
  ADVISOR: { title: tr('academicAdvisorDashboard'), description: tr('followYourStudentsRegistrationRequestsTheir') },
  REGISTRAR: { title: tr('universityRegistrarDashboard'), description: tr('manageCoursesSectionsPeriodsAndStudent') },
  SYSTEM_ADMIN: { title: tr('systemAdministrationDashboard'), description: tr('followTheAcademicSystemUsersSettings') },
  ACADEMIC_AFFAIRS: { title: tr('scientificAndAcademicAffairsDashboard'), description: tr('followStudyPlansCoursesTheAcademic') },
  SITE_EDITOR: { title: tr('universityWebsiteDashboard'), description: tr('manageTheUniversityWebsiteContentEasily') },
  FINANCE_STAFF: { title: tr('financeOfficerDashboard'), description: tr('welcomeThePagesYouSeeDepend') },
  HR_STAFF: { title: tr('humanResourcesDashboard2'), description: tr('welcomeThePagesYouSeeDepend') },
  LIBRARY_STAFF: { title: tr('libraryDashboard'), description: tr('welcomeThePagesYouSeeDepend') },
  QUALITY_OFFICE: { title: tr('qualityOfficeDashboard'), description: tr('welcomeThePagesYouSeeDepend') },
  SECRETARIAT: { title: tr('secretariatDashboard'), description: tr('welcomeThePagesYouSeeDepend') },
  FACULTY_STAFF: { title: tr('facultyMemberDashboard'), description: tr('welcomeThePagesYouSeeDepend') },
  SYSTEM_SUPERVISOR: { title: tr('systemSupervisorDashboard'), description: tr('followTheSystemAndViewRecords') },
  EMPLOYEE: { title: tr('employeeDashboard'), description: tr('welcomeThePagesYouSeeDepend2') },
};

function enrollmentStatusLabel(status?: string) {
  switch (status) {
    case 'DRAFT': return tr('draft');
    case 'PENDING': return tr('waitingForApproval');
    case 'APPROVED': return tr('approved');
    case 'REJECTED': return tr('rejected');
    case 'CONFIRMED': return tr('confirmed');
    case 'DROPPED': return tr('withdrawn');
    case 'CANCELLED': return tr('cancelled');
    default: return status ?? tr('noRequest');
  }
}

// رقم متحرّك: يعدّ من الرقم السابق إلى الجديد حين يظهر على الشاشة.
// القيم غير الرقمية (مثل حالة التسجيل) تُعرض كما هي، ومع «تقليل الحركة» يظهر الرقم النهائي مباشرة.
function AnimatedNumber({ value }: { value: string }) {
  const target = /^\d+(\.\d+)?$/.test(value) ? Number(value) : null;
  const decimals = value.includes('.') ? value.split('.')[1].length : 0;
  const reduceMotion = typeof window !== 'undefined'
    && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const ref = useRef<HTMLSpanElement>(null);
  const shownRef = useRef(0);
  const [shown, setShown] = useState(0);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const node = ref.current;
    if (!node || target === null || visible) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [target, visible]);

  useEffect(() => {
    if (target === null || !visible || reduceMotion) return;
    const from = shownRef.current;
    if (from === target) return;
    const duration = 1400;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = progress === 1 ? target : from + (target - from) * eased;
      shownRef.current = current;
      setShown(current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, visible, reduceMotion]);

  if (target === null) return <span ref={ref}>{value}</span>;
  const number = reduceMotion ? target : shown;
  return (
    <span ref={ref}>
      {number.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
    </span>
  );
}

// قيمة مؤشر: رقم متحرك، أو «—» حين لا تتوفر البيانات.
const num = (value: number | null | undefined): ReactNode => (value === null || value === undefined ? '—' : <AnimatedNumber value={String(value)} />);

function DashboardLoading() {
  return (
    <Box sx={{ minHeight: 280, display: 'grid', placeItems: 'center' }}>
      <Box sx={{ textAlign: 'center' }}>
        <CircularProgress />
        <Typography sx={{ mt: 1.5, fontSize: 12, color: universityColors.textSecondary }}>{tr('loadingTheDashboardData')}</Typography>
      </Box>
    </Box>
  );
}

/* ---------------- الشؤون العلمية والأكاديمية ---------------- */

function AcademicAffairsDashboard() {
  const [stats, setStats] = useState<{ courses: number | null; semesters: number | null; pendingRegistrations: number | null; pendingDecisions: number | null } | null>(null);

  useEffect(() => {
    let active = true;
    // كل مؤشر مستقل: إذا فشل مصدر واحد يظهر «—» له فقط.
    const safe = <T,>(promise: Promise<T>) => promise.catch(() => null);
    Promise.all([
      safe(getDashboardCourses()),
      safe(getSemesters()),
      safe(getRegistrationMonitor()),
      safe(getAcademicProposals('PENDING')),
    ]).then(([courses, semesters, monitor, proposals]) => {
      if (!active) return;
      setStats({
        courses: courses ? courses.length : null,
        semesters: semesters ? semesters.length : null,
        pendingRegistrations: monitor ? (monitor.byStatus.PENDING ?? 0) : null,
        pendingDecisions: proposals ? proposals.length : null,
      });
    });
    return () => { active = false; };
  }, []);

  const loading = !stats;
  return (
    <>
      <StatRow>
        <StatTile label={tr('academicCourses')} value={num(stats?.courses)} loading={loading} icon={<MenuBookRoundedIcon />} tone="blue" to="/courses" />
        <StatTile label={tr('semesters')} value={num(stats?.semesters)} loading={loading} icon={<CalendarMonthRoundedIcon />} tone="gold" to="/supervisor/registration-periods" />
        <StatTile label={tr('registrationRequestsInProgress')} value={num(stats?.pendingRegistrations)} loading={loading} icon={<EventNoteRoundedIcon />} tone="green" to="/academic-affairs/registrations" />
        <StatTile label={tr('decisionsWaitingForApproval')} value={num(stats?.pendingDecisions)} loading={loading} icon={<RuleRoundedIcon />} tone="blue" to="/academic-decisions" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title={tr('academicContentManagement')} icon={<SettingsRoundedIcon />} tone="blue" allTo="/academic-settings"
          links={[
            { label: tr('academicSettings'), to: '/academic-settings', icon: <SettingsRoundedIcon /> },
            { label: tr('coursesAndAcademicPrograms'), to: '/courses', icon: <MenuBookRoundedIcon /> },
            { label: tr('studyPlans'), to: '/supervisor/study-plan', icon: <AccountTreeRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title={tr('academicFollowUp')} icon={<BarChartRoundedIcon />} tone="green" allTo="/academic-affairs/registrations"
          links={[
            { label: tr('universityCalendar'), to: '/academic-calendar', icon: <CalendarMonthRoundedIcon /> },
            { label: tr('academicRegistrationFollowUp'), to: '/academic-affairs/registrations', icon: <GroupsRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title={tr('decisionsAndOversight')} icon={<BalanceRoundedIcon />} tone="gold" allTo="/academic-decisions"
          links={[
            { label: tr('decisionsAndApprovals'), to: '/academic-decisions', icon: <FactCheckRoundedIcon /> },
          ]}
        />
      </ModuleGrid>

      <PanelGrid>
        <AnnouncementsPanel />
      </PanelGrid>
    </>
  );
}

/* ---------------- الطالب ---------------- */

function StudentDashboard() {
  const navigate = useNavigate();
  const [registration, setRegistration] = useState<StudentRegistrationContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError('');
        setRegistration(await getStudentDashboardRegistration());
      } catch {
        setError(tr('theAcademicRegistrationDataCouldNot'));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  if (loading) return <DashboardLoading />;

  const items = registration?.enrollment?.items ?? [];
  const registeredCourses = items.length;
  const registeredCredits = items.reduce((sum, item) => sum + (item.course?.credits ?? 0), 0);
  const status = enrollmentStatusLabel(registration?.enrollment?.status);
  const registrationOpen = registration?.registrationOpen === true;
  const blocked = registration?.registrationBlocked ?? null;

  return (
    <>
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}

      {!blocked && <StatRow>
        <StatTile label={tr('registeredCourses')} value={num(registeredCourses)} hint={tr('currentSemester')} icon={<MenuBookRoundedIcon />} tone="blue" />
        <StatTile label={tr('registeredHours')} value={num(registeredCredits)} hint={tr('totalCreditHours')} icon={<AccessTimeRoundedIcon />} tone="gold" />
        <StatTile label={tr('registrationStatus')} value={<Box component="span" sx={{ fontSize: { xs: 17, md: 19 } }}>{status}</Box>} hint={registrationOpen ? tr('theRegistrationPeriodIsOpen') : tr('theRegistrationPeriodIsClosed')} icon={<AssignmentTurnedInRoundedIcon />} tone="green" />
        <StatTile label={tr('cumulativeGpa')} value="—" hint={tr('shownAfterTheResultsAreApproved')} icon={<SchoolRoundedIcon />} tone="blue" />
      </StatRow>}

      <ModuleGrid>
        {!blocked && <ModuleCard
          title={tr('academicRegistration')} icon={<MenuBookRoundedIcon />} tone="blue" allTo="/student/registration" allLabel={tr('goToCourseRegistration')}
          links={[
            { label: tr('courseRegistration'), to: '/student/registration', icon: <MenuBookRoundedIcon /> },
            { label: tr('myClassSchedule'), to: '/student/schedule', icon: <CalendarMonthRoundedIcon /> },
          ]}
        />}
        <ModuleCard
          title={tr('myAcademicProgress')} icon={<SchoolRoundedIcon />} tone="green" allTo="/student/academic-status"
          links={[
            { label: tr('academicStatus'), to: '/student/academic-status', icon: <SchoolRoundedIcon /> },
            { label: tr('myRequests'), to: '/student/requests', icon: <AssignmentRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title={tr('supportAndAccount')} icon={<SupportAgentRoundedIcon />} tone="gold"
          links={[
            { label: tr('issuesAndSuggestions'), to: '/support-tickets', icon: <ForumRoundedIcon /> },
            { label: tr('myAccount'), to: '/account', icon: <LockOutlinedIcon /> },
          ]}
        />
      </ModuleGrid>

      <PanelGrid>
        <Panel title={tr('academicRegistration')} icon={<HowToRegRoundedIcon />}>
          {!blocked && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <CheckCircleRoundedIcon sx={{ fontSize: 20, color: universityColors.navy }} />
            <Typography sx={{ fontSize: 14, fontWeight: 700, flex: 1 }}>{status}</Typography>
            <Chip label={registrationOpen ? tr('registrationIsOpen') : tr('registrationIsClosed')} size="small" color={registrationOpen ? 'success' : 'default'} />
          </Box>}
          <Typography sx={{ mt: 1, fontSize: 12.5, color: universityColors.textSecondary }}>
            {blocked ?? tr('youHaveRegisteredCourseCreditHours', { count: registeredCourses, registeredCredits })}
          </Typography>
          {!blocked && <LinearProgress
            variant="determinate"
            value={registeredCourses > 0 ? 100 : 0}
            sx={{ mt: 2, height: 7, borderRadius: 20, bgcolor: '#E8EDF2', '& .MuiLinearProgress-bar': { borderRadius: 20, bgcolor: universityColors.gold } }}
          />}
          <Button variant="contained" onClick={() => navigate(blocked ? '/student/academic-status' : '/student/registration')} sx={{ mt: 2 }}>{blocked ? tr('openMyAcademicRecord') : tr('goToCourseRegistration')}</Button>
        </Panel>
        <AnnouncementsPanel />
      </PanelGrid>
    </>
  );
}

/* ---------------- المشرف الأكاديمي ---------------- */

function AdvisorDashboard({ userId }: { userId?: string }) {
  const navigate = useNavigate();
  const [students, setStudents] = useState<DashboardStudent[]>([]);
  const [approvals, setApprovals] = useState<DashboardApproval[]>([]);
  const [unpaid, setUnpaid] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError('');
        const [studentsData, approvalsData, unpaidData] = await Promise.all([getDashboardStudents(), getMyAdvisorApprovals(), paymentExceptionsApi.unpaid()]);
        setStudents(studentsData);
        setApprovals(approvalsData);
        setUnpaid(unpaidData.total);
      } catch {
        setError(tr('someOfTheAdvisorDataCould'));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const advisorStudents = useMemo(() => (userId ? students.filter((student) => student.advisorId === userId) : []), [students, userId]);
  const pending = approvals.filter((approval) => approval.status === 'PENDING').length;
  const approved = approvals.filter((approval) => approval.status === 'APPROVED').length;

  if (loading) return <DashboardLoading />;

  return (
    <>
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      {unpaid > 0 && <Alert inline severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => navigate('/advisor/student-registration')}>{tr('showUnpaidStudents')}</Button>}>{tr('unpaidStudentsOnHome', { count: unpaid })}</Alert>}

      <StatRow>
        <StatTile label={tr('requestsWaitingForReview')} value={num(pending)} icon={<AssignmentTurnedInRoundedIcon />} tone="blue" to="/advisor/registrations" />
        <StatTile label={tr('students')} value={num(advisorStudents.length)} hint={tr('assignedToYou')} icon={<GroupsRoundedIcon />} tone="gold" to="/students" />
        <StatTile label={tr('totalRequests')} value={num(approvals.length)} icon={<AccountTreeRoundedIcon />} tone="green" />
        <StatTile label={tr('approvedRequests')} value={num(approved)} icon={<CheckCircleRoundedIcon />} tone="blue" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title={tr('registrationAndAdvising')} icon={<AssignmentTurnedInRoundedIcon />} tone="blue" allTo="/advisor/registrations"
          links={[
            { label: tr('registrationRequests'), to: '/advisor/registrations', icon: <AssignmentTurnedInRoundedIcon /> },
            { label: tr('registerCoursesForAStudent'), to: '/advisor/student-registration', icon: <HowToRegRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title={tr('studentsAndPlans')} icon={<GroupsRoundedIcon />} tone="green" allTo="/students"
          links={[
            { label: tr('students'), to: '/students', icon: <GroupsRoundedIcon /> },
            { label: tr('studyPlans'), to: '/supervisor/study-plan', icon: <AccountTreeRoundedIcon /> },
            { label: tr('courses'), to: '/courses', icon: <MenuBookRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title={tr('transactionsAndSupport')} icon={<SupportAgentRoundedIcon />} tone="gold" allTo="/advisor/affairs"
          links={[
            { label: tr('studentAffairsReferredToMe'), to: '/advisor/affairs', icon: <SupportAgentRoundedIcon /> },
            { label: tr('issuesAndSuggestions'), to: '/support-tickets', icon: <ForumRoundedIcon /> },
          ]}
        />
      </ModuleGrid>

      <PanelGrid>
        <Panel title={tr('registrationRequests')} icon={<AssignmentTurnedInRoundedIcon />} action={{ to: '/advisor/registrations' }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700, color: universityColors.navyDark }}>
            {pending > 0 ? tr('youHaveRequestWaitingForReview', { count: pending }) : tr('thereAreNoPendingRequestsAt')}
          </Typography>
          <Typography sx={{ mt: 0.8, fontSize: 12.5, color: universityColors.textSecondary }}>
            {tr('totalRequestsLinkedToYourAccount', { count: approvals.length })}
          </Typography>
          {pending > 0 && <Button variant="contained" onClick={() => navigate('/advisor/registrations')} sx={{ mt: 2 }}>{tr('reviewTheRequests')}</Button>}
        </Panel>
        <AnnouncementsPanel />
      </PanelGrid>
    </>
  );
}

/* ---------------- المسجّل ومدير النظام ---------------- */

function AdministrationDashboard({ role }: { role: string }) {
  const [students, setStudents] = useState<DashboardStudent[]>([]);
  const [courses, setCourses] = useState<unknown[]>([]);
  const [sections, setSections] = useState<DashboardSection[]>([]);
  const [enrollments, setEnrollments] = useState<DashboardEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadData() {
    try {
      setLoading(true);
      setError('');
      const [studentsData, coursesData, sectionsData, enrollmentsData] = await Promise.all([
        getDashboardStudents(),
        getDashboardCourses(),
        getDashboardSections(),
        getDashboardEnrollments(),
      ]);
      setStudents(studentsData);
      setCourses(coursesData);
      setSections(sectionsData);
      setEnrollments(enrollmentsData);
    } catch {
      setError(tr('someOfTheSystemStatisticsCould'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const openSections = sections.filter((section) => section.status === 'OPEN').length;
  const pendingEnrollments = enrollments.filter((enrollment) => enrollment.status === 'PENDING' || enrollment.status === 'DRAFT').length;
  const isAdmin = role === 'SYSTEM_ADMIN';

  return (
    <>
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: -1, mb: 1 }}>
        <Button size="small" startIcon={<RefreshRoundedIcon />} onClick={() => void loadData()} disabled={loading}>{tr('refreshTheData')}</Button>
      </Box>

      <StatRow>
        <StatTile label={tr('students')} value={num(students.length)} loading={loading} icon={<GroupsRoundedIcon />} tone="blue" to="/students" />
        <StatTile label={tr('courses')} value={num(courses.length)} loading={loading} icon={<MenuBookRoundedIcon />} tone="gold" to="/courses" />
        <StatTile label={tr('openSections')} value={num(openSections)} loading={loading} hint={loading ? undefined : tr('outOfSection', { count: sections.length })} icon={<ClassRoundedIcon />} tone="green" to="/supervisor/sections" />
        <StatTile label={tr('registrationRequests')} value={num(pendingEnrollments)} loading={loading} hint={loading ? undefined : tr('totalRegistrations', { count: enrollments.length })} icon={<AssignmentTurnedInRoundedIcon />} tone="blue" to="/academic-affairs/registrations" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title={tr('academicAdministration')} icon={<SchoolRoundedIcon />} tone="blue" allTo="/courses"
          links={[
            { label: tr('courses'), to: '/courses', icon: <MenuBookRoundedIcon /> },
            { label: tr('courseSections'), to: '/supervisor/sections', icon: <ClassRoundedIcon /> },
            { label: tr('academicStructure'), to: '/academic-structure', icon: <ApartmentRoundedIcon /> },
            { label: tr('semestersAndPeriods'), to: '/supervisor/registration-periods', icon: <DateRangeRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title={tr('studentsAndRegistration')} icon={<GroupsRoundedIcon />} tone="green" allTo="/students"
          links={[
            { label: tr('students'), to: '/students', icon: <GroupsRoundedIcon /> },
            { label: tr('studyPlans'), to: '/supervisor/study-plan', icon: <AccountTreeRoundedIcon /> },
            { label: tr('academicRegistrationFollowUp'), to: '/academic-affairs/registrations', icon: <QueryStatsRoundedIcon /> },
            { label: tr('resultsImport'), to: '/results/import', icon: <AssessmentRoundedIcon /> },
          ]}
        />
        {isAdmin ? (
          <ModuleCard
            title={tr('systemAdministration')} icon={<AdminPanelSettingsRoundedIcon />} tone="gold" allTo="/settings"
            links={[
              { label: tr('usersAndPermissions'), to: '/users', icon: <PersonRoundedIcon /> },
              { label: tr('gradingScale'), to: '/grade-scale', icon: <GradingRoundedIcon /> },
              { label: tr('systemSettings'), to: '/settings', icon: <SettingsRoundedIcon /> },
              { label: tr('websiteDashboard'), to: '/site-admin', icon: <PublicRoundedIcon /> },
            ]}
          />
        ) : (
          <ModuleCard
            title={tr('monitoringAndOversight')} icon={<BalanceRoundedIcon />} tone="gold" allTo="/affairs"
            links={[
              { label: tr('studentAffairs'), to: '/affairs', icon: <SupportAgentRoundedIcon /> },
              { label: tr('academicSettings'), to: '/academic-settings', icon: <TuneRoundedIcon /> },
            ]}
          />
        )}
      </ModuleGrid>

      <PanelGrid>
        {isAdmin && <RecentActivityPanel />}
        <AnnouncementsPanel />
      </PanelGrid>
    </>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const hrKeys = useHrAccess(hrOnHome(role))?.keys; const hr = !!hrKeys?.has('hr.reports.view');
  // مسؤول التوثيق: رئيسيته هي مركز التوثيق.
  const perms = useHelpPerms(hrOnHome(role)); const help = Boolean(perms?.has(HELP_PERMS.edit));
  // موظف المكتبة: لوحة المكتبة في رئيسيته.
  const library = LIBRARY_KEYS.some((k) => perms?.has(k));
  const own = hr ? HR_HEAD : library && role !== 'SITE_EDITOR' ? LIBRARY_HEAD : null;
  const head = (own ?? ROLE_DASHBOARD[role]) ?? { title: tr('welcomeToTheAlmaaliUniversitySystem'), description: tr('welcomeToTheUniversityManagementSystem') };

  if (user?.accountType === 'SUPER_ADMIN') return <Box dir={dir} sx={{ width: '100%' }}><Suspense fallback={<DashboardLoading />}><CentralDashboard /></Suspense></Box>;
  if (help && !hr && role !== 'SITE_EDITOR') return <Suspense fallback={<DashboardLoading />}><HelpHome><TodayReminder /></HelpHome></Suspense>;
  return (
    <Box dir={dir} sx={{ width: '100%' }}>
      <WelcomeBanner title={own || ROLE_DASHBOARD[role] ? tr('welcomeTo', { title: head.title }) : head.title} description={head.description} icon={own === LIBRARY_HEAD ? <LocalLibraryRoundedIcon /> : role === 'SITE_EDITOR' && !hr ? <PublicRoundedIcon /> : undefined} />
      <TodayReminder />
      {role === 'SITE_EDITOR' && <Suspense fallback={<DashboardLoading />}><SiteHome /></Suspense>}
      {role === 'STUDENT' && <StudentDashboard />}
      {role === 'ADVISOR' && <AdvisorDashboard userId={user?.id} />}
      {role === 'ACADEMIC_AFFAIRS' && <AcademicAffairsDashboard />}
      {(role === 'REGISTRAR' || role === 'SYSTEM_ADMIN') && <AdministrationDashboard role={role} />}
      {hr && <Suspense fallback={<DashboardLoading />}><HrHome keys={hrKeys!} /></Suspense>}
      {library && <Suspense fallback={<DashboardLoading />}><LibraryHome can={(...keys) => keys.some((k) => perms?.has(k))} /></Suspense>}
    </Box>
  );
}
