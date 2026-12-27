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
import { ModuleCard, ModuleGrid, Panel, PanelGrid, StatRow, StatTile, WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { AnnouncementsPanel, RecentActivityPanel } from '../../components/dashboard/DashboardPanels';

// عنوان لوحة كل دور ووصفها (البانر الترحيبي).
const HelpHome = lazy(() => import('../help/HelpHome'));
const SiteHome = lazy(() => import('../site-admin/SiteHome'));
const CentralDashboard = lazy(() => import('../central/CentralDashboard'));
const HrHome = lazy(() => import('../hr-admin/HrHome'));
const LibraryHome = lazy(() => import('../library/LibraryHome'));
const LIBRARY_HEAD = { title: 'مكتبة جامعة المعالي', description: 'تابع أهم الإحصائيات والأنشطة، وابدأ بمهماتك بسهولة.' };
const HR_HEAD = { title: 'لوحة الموارد البشرية', description: 'إحصائيات العاملين والعقود والإجازات والدوام، وما ينتظر متابعتك.' };
const ROLE_DASHBOARD: Record<string, { title: string; description: string }> = {
  STUDENT: { title: 'لوحة الطالب', description: 'تابع تسجيلك الأكاديمي ومقرراتك وجدولك الدراسي وطلباتك من مكان واحد.' },
  ADVISOR: { title: 'لوحة المرشد الأكاديمي', description: 'تابع طلبات تسجيل طلابك وخططهم الدراسية والمعاملات المحالة إليك.' },
  REGISTRAR: { title: 'لوحة مسجّل الجامعة', description: 'أدر المقررات والشعب والفترات وبيانات الطلاب، وتابع التسجيل الأكاديمي.' },
  SYSTEM_ADMIN: { title: 'لوحة إدارة النظام', description: 'تابع النظام الأكاديمي والمستخدمين والإعدادات والعمليات الإدارية.' },
  ACADEMIC_AFFAIRS: { title: 'لوحة الشؤون العلمية والأكاديمية', description: 'يمكنك من خلالها متابعة الخطط الدراسية والمقررات والتقويم الأكاديمي والتسجيل والقرارات الأكاديمية.' },
  SITE_EDITOR: { title: 'لوحة تحكم موقع الجامعة', description: 'أدر محتوى موقع الجامعة بكل سهولة واحترافية.' },
  FINANCE_STAFF: { title: 'لوحة موظف مالية', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الصلاحيات التي تمنحها لك إدارة النظام.' },
  HR_STAFF: { title: 'لوحة موارد بشرية', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الصلاحيات التي تمنحها لك إدارة النظام.' },
  LIBRARY_STAFF: { title: 'لوحة المكتبة', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الصلاحيات التي تمنحها لك إدارة النظام.' },
  QUALITY_OFFICE: { title: 'لوحة مكتب الجودة', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الصلاحيات التي تمنحها لك إدارة النظام.' },
  SECRETARIAT: { title: 'لوحة السكرتاريا', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الصلاحيات التي تمنحها لك إدارة النظام.' },
  FACULTY_STAFF: { title: 'لوحة عضو هيئة تدريسية', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الصلاحيات التي تمنحها لك إدارة النظام.' },
  SYSTEM_SUPERVISOR: { title: 'لوحة مشرف النظام', description: 'متابعة المنظومة والاطلاع على السجلات والتقارير والصلاحيات.' },
  EMPLOYEE: { title: 'لوحة الموظف', description: 'مرحبًا بك. تظهر لك الصفحات بحسب الأدوار الوظيفية والصلاحيات التي تمنحها لك إدارة النظام.' },
};

function enrollmentStatusLabel(status?: string) {
  switch (status) {
    case 'DRAFT': return 'مسودة';
    case 'PENDING': return 'بانتظار الموافقة';
    case 'APPROVED': return 'معتمد';
    case 'REJECTED': return 'مرفوض';
    case 'CONFIRMED': return 'مؤكد';
    case 'DROPPED': return 'منسحب';
    case 'CANCELLED': return 'ملغى';
    default: return status ?? 'لا يوجد طلب';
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
        <Typography sx={{ mt: 1.5, fontSize: 12, color: universityColors.textSecondary }}>جاري تحميل بيانات لوحة التحكم...</Typography>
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
        <StatTile label="المقررات الأكاديمية" value={num(stats?.courses)} loading={loading} icon={<MenuBookRoundedIcon />} tone="blue" to="/courses" />
        <StatTile label="الفصول الدراسية" value={num(stats?.semesters)} loading={loading} icon={<CalendarMonthRoundedIcon />} tone="gold" to="/supervisor/registration-periods" />
        <StatTile label="طلبات التسجيل قيد المتابعة" value={num(stats?.pendingRegistrations)} loading={loading} icon={<EventNoteRoundedIcon />} tone="green" to="/academic-affairs/registrations" />
        <StatTile label="قرارات بانتظار الاعتماد" value={num(stats?.pendingDecisions)} loading={loading} icon={<RuleRoundedIcon />} tone="blue" to="/academic-decisions" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title="إدارة المحتوى الأكاديمي" icon={<SettingsRoundedIcon />} tone="blue" allTo="/academic-settings"
          links={[
            { label: 'الإعدادات الأكاديمية', to: '/academic-settings', icon: <SettingsRoundedIcon /> },
            { label: 'المقررات والبرامج الأكاديمية', to: '/courses', icon: <MenuBookRoundedIcon /> },
            { label: 'الخطط الدراسية', to: '/supervisor/study-plan', icon: <AccountTreeRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="المتابعة الأكاديمية" icon={<BarChartRoundedIcon />} tone="green" allTo="/academic-affairs/registrations"
          links={[
            { label: 'التقويم الجامعي', to: '/academic-calendar', icon: <CalendarMonthRoundedIcon /> },
            { label: 'متابعة التسجيل الأكاديمي', to: '/academic-affairs/registrations', icon: <GroupsRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="القرارات والرقابة" icon={<BalanceRoundedIcon />} tone="gold" allTo="/academic-decisions"
          links={[
            { label: 'القرارات والاعتمادات', to: '/academic-decisions', icon: <FactCheckRoundedIcon /> },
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
        setError('تعذر تحميل بيانات التسجيل الأكاديمي.');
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

  return (
    <>
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}

      <StatRow>
        <StatTile label="المقررات المسجلة" value={num(registeredCourses)} hint="الفصل الدراسي الحالي" icon={<MenuBookRoundedIcon />} tone="blue" />
        <StatTile label="الساعات المسجلة" value={num(registeredCredits)} hint="إجمالي الساعات المعتمدة" icon={<AccessTimeRoundedIcon />} tone="gold" />
        <StatTile label="حالة التسجيل" value={<Box component="span" sx={{ fontSize: { xs: 17, md: 19 } }}>{status}</Box>} hint={registrationOpen ? 'فترة التسجيل مفتوحة' : 'فترة التسجيل مغلقة'} icon={<AssignmentTurnedInRoundedIcon />} tone="green" />
        <StatTile label="المعدل التراكمي" value="—" hint="يظهر بعد اعتماد النتائج" icon={<SchoolRoundedIcon />} tone="blue" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title="التسجيل الأكاديمي" icon={<MenuBookRoundedIcon />} tone="blue" allTo="/student/registration" allLabel="الانتقال إلى تسجيل المقررات"
          links={[
            { label: 'تسجيل المقررات', to: '/student/registration', icon: <MenuBookRoundedIcon /> },
            { label: 'جدولي الدراسي', to: '/student/schedule', icon: <CalendarMonthRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="مسيرتي الأكاديمية" icon={<SchoolRoundedIcon />} tone="green" allTo="/student/academic-status"
          links={[
            { label: 'الحالة الأكاديمية', to: '/student/academic-status', icon: <SchoolRoundedIcon /> },
            { label: 'طلباتي', to: '/student/requests', icon: <AssignmentRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="الدعم والحساب" icon={<SupportAgentRoundedIcon />} tone="gold"
          links={[
            { label: 'المشكلات والاقتراحات', to: '/support-tickets', icon: <ForumRoundedIcon /> },
            { label: 'حسابي', to: '/account', icon: <LockOutlinedIcon /> },
          ]}
        />
      </ModuleGrid>

      <PanelGrid>
        <Panel title="التسجيل الأكاديمي" icon={<HowToRegRoundedIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <CheckCircleRoundedIcon sx={{ fontSize: 20, color: universityColors.navy }} />
            <Typography sx={{ fontSize: 14, fontWeight: 700, flex: 1 }}>{status}</Typography>
            <Chip label={registrationOpen ? 'التسجيل مفتوح' : 'التسجيل مغلق'} size="small" color={registrationOpen ? 'success' : 'default'} />
          </Box>
          <Typography sx={{ mt: 1, fontSize: 12.5, color: universityColors.textSecondary }}>
            لديك {registeredCourses} مقررات مسجلة بإجمالي {registeredCredits} ساعات معتمدة.
          </Typography>
          <LinearProgress
            variant="determinate"
            value={registeredCourses > 0 ? 100 : 0}
            sx={{ mt: 2, height: 7, borderRadius: 20, bgcolor: '#E8EDF2', '& .MuiLinearProgress-bar': { borderRadius: 20, bgcolor: universityColors.gold } }}
          />
          <Button variant="contained" onClick={() => navigate('/student/registration')} sx={{ mt: 2 }}>الانتقال إلى تسجيل المقررات</Button>
        </Panel>
        <AnnouncementsPanel />
      </PanelGrid>
    </>
  );
}

/* ---------------- المرشد الأكاديمي ---------------- */

function AdvisorDashboard({ userId }: { userId?: string }) {
  const navigate = useNavigate();
  const [students, setStudents] = useState<DashboardStudent[]>([]);
  const [approvals, setApprovals] = useState<DashboardApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError('');
        const [studentsData, approvalsData] = await Promise.all([getDashboardStudents(), getMyAdvisorApprovals()]);
        setStudents(studentsData);
        setApprovals(approvalsData);
      } catch {
        setError('تعذر تحميل بعض بيانات المرشد.');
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

      <StatRow>
        <StatTile label="طلبات بانتظار المراجعة" value={num(pending)} icon={<AssignmentTurnedInRoundedIcon />} tone="blue" to="/advisor/registrations" />
        <StatTile label="الطلاب" value={num(advisorStudents.length)} hint="المرتبطون بك" icon={<GroupsRoundedIcon />} tone="gold" to="/students" />
        <StatTile label="إجمالي الطلبات" value={num(approvals.length)} icon={<AccountTreeRoundedIcon />} tone="green" />
        <StatTile label="الطلبات المعتمدة" value={num(approved)} icon={<CheckCircleRoundedIcon />} tone="blue" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title="التسجيل والإرشاد" icon={<AssignmentTurnedInRoundedIcon />} tone="blue" allTo="/advisor/registrations"
          links={[
            { label: 'طلبات التسجيل', to: '/advisor/registrations', icon: <AssignmentTurnedInRoundedIcon /> },
            { label: 'تسجيل مواد لطالب', to: '/advisor/student-registration', icon: <HowToRegRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="الطلاب والخطط" icon={<GroupsRoundedIcon />} tone="green" allTo="/students"
          links={[
            { label: 'الطلاب', to: '/students', icon: <GroupsRoundedIcon /> },
            { label: 'الخطط الدراسية', to: '/supervisor/study-plan', icon: <AccountTreeRoundedIcon /> },
            { label: 'المقررات', to: '/courses', icon: <MenuBookRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="المعاملات والدعم" icon={<SupportAgentRoundedIcon />} tone="gold" allTo="/advisor/affairs"
          links={[
            { label: 'شؤون الطلاب (المحالة إليّ)', to: '/advisor/affairs', icon: <SupportAgentRoundedIcon /> },
            { label: 'المشكلات والاقتراحات', to: '/support-tickets', icon: <ForumRoundedIcon /> },
          ]}
        />
      </ModuleGrid>

      <PanelGrid>
        <Panel title="طلبات التسجيل" icon={<AssignmentTurnedInRoundedIcon />} action={{ to: '/advisor/registrations' }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700, color: universityColors.navyDark }}>
            {pending > 0 ? `لديك ${pending} طلبات بانتظار المراجعة` : 'لا توجد طلبات معلقة حاليًا'}
          </Typography>
          <Typography sx={{ mt: 0.8, fontSize: 12.5, color: universityColors.textSecondary }}>
            إجمالي الطلبات المرتبطة بحسابك: {approvals.length}
          </Typography>
          {pending > 0 && <Button variant="contained" onClick={() => navigate('/advisor/registrations')} sx={{ mt: 2 }}>مراجعة الطلبات</Button>}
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
      setError('تعذر تحميل بعض إحصاءات النظام.');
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
        <Button size="small" startIcon={<RefreshRoundedIcon />} onClick={() => void loadData()} disabled={loading}>تحديث البيانات</Button>
      </Box>

      <StatRow>
        <StatTile label="الطلاب" value={num(students.length)} loading={loading} icon={<GroupsRoundedIcon />} tone="blue" to="/students" />
        <StatTile label="المقررات" value={num(courses.length)} loading={loading} icon={<MenuBookRoundedIcon />} tone="gold" to="/courses" />
        <StatTile label="الشعب المفتوحة" value={num(openSections)} loading={loading} hint={loading ? undefined : `من أصل ${sections.length} شعبة`} icon={<ClassRoundedIcon />} tone="green" to="/supervisor/sections" />
        <StatTile label="طلبات التسجيل" value={num(pendingEnrollments)} loading={loading} hint={loading ? undefined : `إجمالي التسجيلات: ${enrollments.length}`} icon={<AssignmentTurnedInRoundedIcon />} tone="blue" to="/academic-affairs/registrations" />
      </StatRow>

      <ModuleGrid>
        <ModuleCard
          title="الإدارة الأكاديمية" icon={<SchoolRoundedIcon />} tone="blue" allTo="/courses"
          links={[
            { label: 'المقررات', to: '/courses', icon: <MenuBookRoundedIcon /> },
            { label: 'الشعب الدراسية', to: '/supervisor/sections', icon: <ClassRoundedIcon /> },
            { label: 'الهيكل الأكاديمي', to: '/academic-structure', icon: <ApartmentRoundedIcon /> },
            { label: 'الفصول والفترات', to: '/supervisor/registration-periods', icon: <DateRangeRoundedIcon /> },
          ]}
        />
        <ModuleCard
          title="الطلاب والتسجيل" icon={<GroupsRoundedIcon />} tone="green" allTo="/students"
          links={[
            { label: 'الطلاب', to: '/students', icon: <GroupsRoundedIcon /> },
            { label: 'الخطط الدراسية', to: '/supervisor/study-plan', icon: <AccountTreeRoundedIcon /> },
            { label: 'متابعة التسجيل الأكاديمي', to: '/academic-affairs/registrations', icon: <QueryStatsRoundedIcon /> },
            { label: 'استيراد النتائج', to: '/results/import', icon: <AssessmentRoundedIcon /> },
          ]}
        />
        {isAdmin ? (
          <ModuleCard
            title="إدارة النظام" icon={<AdminPanelSettingsRoundedIcon />} tone="gold" allTo="/settings"
            links={[
              { label: 'المستخدمون والصلاحيات', to: '/users', icon: <PersonRoundedIcon /> },
              { label: 'سلم الدرجات', to: '/grade-scale', icon: <GradingRoundedIcon /> },
              { label: 'إعدادات النظام', to: '/settings', icon: <SettingsRoundedIcon /> },
              { label: 'لوحة الموقع', to: '/site-admin', icon: <PublicRoundedIcon /> },
            ]}
          />
        ) : (
          <ModuleCard
            title="المتابعة والرقابة" icon={<BalanceRoundedIcon />} tone="gold" allTo="/affairs"
            links={[
              { label: 'شؤون الطلاب', to: '/affairs', icon: <SupportAgentRoundedIcon /> },
              { label: 'الإعدادات الأكاديمية', to: '/academic-settings', icon: <TuneRoundedIcon /> },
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
  const head = (own ?? ROLE_DASHBOARD[role]) ?? { title: 'مرحبًا بك في نظام جامعة المعالي', description: 'مرحبًا بك في نظام الإدارة الجامعية.' };

  if (user?.accountType === 'SUPER_ADMIN') return <Box dir="rtl" sx={{ width: '100%' }}><Suspense fallback={<DashboardLoading />}><CentralDashboard /></Suspense></Box>;
  if (help && !hr && role !== 'SITE_EDITOR') return <Suspense fallback={<DashboardLoading />}><HelpHome><TodayReminder /></HelpHome></Suspense>;
  return (
    <Box dir="rtl" sx={{ width: '100%' }}>
      <WelcomeBanner title={own || ROLE_DASHBOARD[role] ? `مرحبًا بك في ${head.title}` : head.title} description={head.description} icon={own === LIBRARY_HEAD ? <LocalLibraryRoundedIcon /> : role === 'SITE_EDITOR' && !hr ? <PublicRoundedIcon /> : undefined} />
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
