import { tc } from './i18n';
import { lazy, Suspense } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';

import ProtectedRoute from './routes/ProtectedRoute';
import StaffPageGate from './routes/StaffPageGate';
import { STAFF_ROLES } from './auth/staffPages';
import { useAuth } from './auth/AuthContext';
import { isAffairsOnly } from './auth/affairsStaff';
import DashboardLayout from './layouts/DashboardLayout';
import { ToastHost } from './components/FeedbackAlert';
import RegistrationCountdown from './components/RegistrationCountdown';
import EnrollmentMessagesPanel from './components/EnrollmentMessagesPanel';
import AdvisorEnrollmentMessagesDock from './components/AdvisorEnrollmentMessagesDock';

const CentralModulesPage = lazy(() => import('./pages/central/ModulesPage'));
const CentralModulePage = lazy(() => import('./pages/central/ModulePage'));
const CentralReportsPage = lazy(() => import('./pages/central/ReportsPage'));
const CentralQualityPage = lazy(() => import('./pages/central/DataQualityPage'));
const CentralSystemPage = lazy(() => import('./pages/central/SystemPage'));
const CentralBackupPage = lazy(() => import('./pages/central/BackupPage'));
const SettingsHubPage = lazy(() => import('./pages/central/CentralHubs').then((m) => ({ default: m.SettingsHubPage })));
const SupportHubPage = lazy(() => import('./pages/central/CentralHubs').then((m) => ({ default: m.SupportHubPage })));
const LandingPage = lazy(() => import('./pages/landing/LandingPage'));
const AboutPage = lazy(() => import('./pages/site/AboutPage'));
const CollegesPage = lazy(() => import('./pages/site/CollegesPage'));
const CollegeDetailPage = lazy(() => import('./pages/site/CollegesPage').then((m) => ({ default: m.CollegeDetailPage })));
const AdmissionPage = lazy(() => import('./pages/site/AdmissionPage'));
const NewsListPage = lazy(() => import('./pages/site/NewsPages').then((m) => ({ default: m.NewsListPage })));
const NewsDetailPage = lazy(() => import('./pages/site/NewsPages').then((m) => ({ default: m.NewsDetailPage })));
const EventsPage = lazy(() => import('./pages/site/EntriesPages').then((m) => ({ default: () => <m.EntriesListPage section="events" /> })));
const ResearchPage = lazy(() => import('./pages/site/EntriesPages').then((m) => ({ default: () => <m.EntriesListPage section="research" /> })));
const CampusPage = lazy(() => import('./pages/site/EntriesPages').then((m) => ({ default: () => <m.EntriesListPage section="campus" /> })));
const GraduatesPage = lazy(() => import('./pages/site/EntriesPages').then((m) => ({ default: m.GraduatesPage })));
const EntryDetailPage = lazy(() => import('./pages/site/EntriesPages').then((m) => ({ default: m.EntryDetailPage })));
const TestimonialsPage = lazy(() => import('./pages/site/TestimonialsPage'));
const ContactPage = lazy(() => import('./pages/site/ContactPage'));
const SitemapPage = lazy(() => import('./pages/site/SitemapPage'));
const SiteAdminPage = lazy(() => import('./pages/site-admin/SiteAdminPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const StudentSignupPage = lazy(() => import('./pages/auth/StudentSignupPage'));
const DashboardPage = lazy(() => import('./pages/shared/DashboardPage'));
const SupportTicketsPage = lazy(() => import('./pages/shared/SupportTicketsPage'));
const NotificationsLogPage = lazy(() => import('./pages/shared/NotificationsLogPage'));
const StudentRegistrationPage = lazy(() => import('./pages/student/StudentRegistrationPage'));
const WeeklyTimetablePage = lazy(() => import('./pages/timetable/WeeklyTimetablePage'));
const SchedulingPage = lazy(() => import('./pages/scheduling/SchedulingPage'));
const FinancePage = lazy(() => import('./pages/finance/FinancePage'));
const StudentFormsPage = lazy(() => import('./pages/requests/StudentRequestsPage'));
const RequestsQueuePage = lazy(() => import('./pages/requests/RequestsQueuePage'));
const HrPage = lazy(() => import('./pages/hr-admin/HrPage'));
const MyFilePage = lazy(() => import('./pages/hr-admin/MyFilePage'));
const MyHrRequestsPage = lazy(() => import('./pages/hr/MyHrRequestsPage'));
const AcademicCalendarPage = lazy(() => import('./pages/calendar/AcademicCalendarPage'));
const TermDetailPage = lazy(() => import('./pages/calendar/TermDetailPage'));
const HrQueuePage = lazy(() => import('./pages/hr/HrQueuePage'));
const StudentPaymentsPage = lazy(() => import('./pages/finance/StudentPaymentsPage'));
const StudentSchedulePage = lazy(() => import('./pages/student/StudentSchedulePage'));
const StudentPromotionPage = lazy(() => import('./pages/supervisor/StudentPromotionPage'));
const StudentAcademicStatusPage = lazy(() => import('./pages/student/StudentAcademicStatusPage'));
const StudentRequestsPage = lazy(() => import('./pages/student/StudentRequestsPage'));
const PlanSheetsPage = lazy(() => import('./pages/supervisor/plan-sheets/PlanSheetsPage'));
const DocumentPrintPage = lazy(() => import('./pages/documents/DocumentPrintPage'));
const VerifyDocumentPage = lazy(() => import('./pages/documents/VerifyDocumentPage'));
const AffairsPage = lazy(() => import('./pages/affairs/AffairsPage'));
const AdvisorAffairsPage = lazy(() => import('./pages/advisor/AdvisorAffairsPage'));
const AdvisorRegistrationsPage = lazy(() => import('./pages/advisor/AdvisorRegistrationsPage'));
const AdvisorStudentRegistrationPage = lazy(() => import('./pages/advisor/AdvisorStudentRegistrationPage'));
const StudyPlanPage = lazy(() => import('./pages/supervisor/StudyPlanPage'));
const StudyPlanWizardPage = lazy(() => import('./pages/supervisor/StudyPlanWizardPage'));
const StudyPlansListPage = lazy(() => import('./pages/supervisor/StudyPlansListPage'));
const SectionsPage = lazy(() => import('./pages/supervisor/SectionsPage'));
const RegistrationPeriodsPage = lazy(() => import('./pages/supervisor/RegistrationPeriodsPage'));
const StudentsPage = lazy(() => import('./pages/supervisor/StudentsPage'));
const AcademicStructurePage = lazy(() => import('./pages/supervisor/AcademicStructurePage'));
const CoursesPage = lazy(() => import('./pages/supervisor/CoursesPage'));
const UsersPage = lazy(() => import('./pages/supervisor/UsersPage'));
const SettingsPage = lazy(() => import('./pages/supervisor/SettingsPage'));
const AccessRolesPage = lazy(() => import('./pages/access/AccessRolesPage'));
const AccessUserProfilePage = lazy(() => import('./pages/access/AccessUserProfilePage'));
const AcademicSettingsPage = lazy(() => import('./pages/supervisor/AcademicSettingsPage'));
const RegistrationMonitorPage = lazy(() => import('./pages/supervisor/RegistrationMonitorPage'));
const GradeScalePage = lazy(() => import('./pages/supervisor/GradeScalePage'));
const ResultsImportPage = lazy(() => import('./pages/supervisor/ResultsImportPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const MyTimetablePage = lazy(() => import('./pages/teaching/TeachingPages').then((m) => ({ default: m.MyTimetablePage })));
const LibraryPage = lazy(() => import('./pages/library/LibraryPage'));
const MyLibraryPage = lazy(() => import('./pages/library/MyLibraryPage'));
const StoresPage = lazy(() => import('./pages/stores/StoresPage'));
const StoreRequestsPage = lazy(() => import('./pages/stores/StoreRequestsPage'));
const LettersPage = lazy(() => import('./pages/letters/LettersPage'));
const QualityOfficePage = lazy(() => import('./pages/quality/QualityOfficePage'));
const MyQualityPage = lazy(() => import('./pages/quality/MyQualityPage'));
const ComplaintsPage = lazy(() => import('./pages/quality/ComplaintsPage'));
const MySurveysPage = lazy(() => import('./pages/surveys/MySurveysPage'));
const RemindersPage = lazy(() => import('./pages/reminders/RemindersPage'));
const InsightsPage = lazy(() => import('./pages/insights/InsightsPage'));
const TeachingSectionsPage = lazy(() => import('./pages/teaching/TeachingPages').then((m) => ({ default: m.TeachingSectionsPage })));
const MyAvailabilityPage = lazy(() => import('./pages/teaching/TeachingPages').then((m) => ({ default: m.MyAvailabilityPage })));
const StudentAttendancePage = lazy(() => import('./pages/teaching/TeachingPages').then((m) => ({ default: m.StudentAttendancePage })));
const ExamGradesPage = lazy(() => import('./pages/exams/ExamGradesPage'));
const ExamSheetPage = lazy(() => import('./pages/exams/ExamSheetPage'));
const ExamEligibilityPage = lazy(() => import('./pages/exams/ExamEligibilityPage'));
const ExamLettersPage = lazy(() => import('./pages/exams/ExamLettersPage'));
const ExamTrackingPage = lazy(() => import('./pages/exams/ExamTrackingPage'));
const ExamTrackPage = lazy(() => import('./pages/exams/ExamTrackPage'));
const ExamTeachersPage = lazy(() => import('./pages/exams/ExamTeachersPage'));
const ExamReportsPage = lazy(() => import('./pages/exams/ExamReportsPage'));
const StaffTranscriptPage = lazy(() => import('./pages/exams/TranscriptPages'));
const StudentTranscriptPage = lazy(() => import('./pages/exams/TranscriptPages').then((m) => ({ default: m.StudentTranscriptPage })));
const StudentExamCardPage = lazy(() => import('./pages/exams/StudentExamCardPage'));
const ExamSchedulePage = lazy(() => import('./pages/exams/ExamSchedulePage'));
const ExamInvigilationPage = lazy(() => import('./pages/exams/ExamInvigilationPage'));
const ExamDayRoomPage = lazy(() => import('./pages/exams/ExamDayPage'));
const ExamDayMinePage = lazy(() => import('./pages/exams/ExamDayPage').then((m) => ({ default: m.ExamDayMinePage })));
const ExamAppealsPage = lazy(() => import('./pages/exams/ExamAppealsPage'));
const StudentAppealsPage = lazy(() => import('./pages/exams/StudentAppealsPage'));
const GuidePage = lazy(() => import('./pages/help/GuidePage'));
const HelpCenterPage = lazy(() => import('./pages/help/HelpCenterPage'));
const AuditLogsPage = lazy(() => import('./pages/supervisor/AuditLogsPage'));

function DashboardHome() {
  const { user } = useAuth();
  if (isAffairsOnly(user)) return <Navigate to="/affairs" replace />;
  if (user?.role === 'FINANCE_STAFF') return <Navigate to="/finance" replace />;
  return <DashboardPage />;
}

function App() {
  const location = useLocation();
  const studentRegistrationOpen =
    location.pathname === '/student/registration';
  const advisorRegistrationsOpen =
    location.pathname === '/advisor/registrations';

  return (
    <>
      <Suspense fallback={<div role="status" aria-live="polite" style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: '#60758a' }}>{tc('loadingThePage')}</div>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/colleges" element={<CollegesPage />} />
        <Route path="/colleges/:id" element={<CollegeDetailPage />} />
        <Route path="/admission" element={<AdmissionPage />} />
        <Route path="/news" element={<NewsListPage />} />
        <Route path="/news/:id" element={<NewsDetailPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/research" element={<ResearchPage />} />
        <Route path="/campus" element={<CampusPage />} />
        <Route path="/graduates" element={<GraduatesPage />} />
        <Route path="/events/:id" element={<EntryDetailPage />} />
        <Route path="/research/:id" element={<EntryDetailPage />} />
        <Route path="/campus/:id" element={<EntryDetailPage />} />
        <Route path="/graduates/:id" element={<EntryDetailPage />} />
        <Route path="/testimonials" element={<TestimonialsPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/sitemap" element={<SitemapPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<StudentSignupPage />} />
        <Route path="/verify/:code?" element={<VerifyDocumentPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/documents/:id" element={<DocumentPrintPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardHome />} />
            <Route path="/support-tickets" element={<SupportTicketsPage />} />
            <Route path="/notifications" element={<NotificationsLogPage />} />
            <Route path="/my-library" element={<MyLibraryPage />} />
            <Route path="/surveys" element={<MySurveysPage />} />
            <Route path="/complaints" element={<ComplaintsPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/security" element={<Navigate to="/account?tab=security" replace />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={STAFF_ROLES} />}>
          <Route element={<DashboardLayout />}><Route element={<StaffPageGate />}>
            <Route path="/teaching/timetable" element={<MyTimetablePage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/stores" element={<StoresPage />} />
            <Route path="/store-requests" element={<StoreRequestsPage />} />
            <Route path="/correspondence" element={<LettersPage />} />
            <Route path="/quality" element={<QualityOfficePage />} />
            <Route path="/my-quality" element={<MyQualityPage />} />
            <Route path="/help-center" element={<HelpCenterPage />} />
            <Route path="/reminders" element={<RemindersPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/central/modules" element={<CentralModulesPage />} />
            <Route path="/central/modules/:key" element={<CentralModulePage />} />
            <Route path="/central/reports" element={<CentralReportsPage />} />
            <Route path="/central/quality" element={<CentralQualityPage />} />
            <Route path="/central/system" element={<CentralSystemPage />} />
            <Route path="/central/backup" element={<CentralBackupPage />} />
            <Route path="/central/settings" element={<SettingsHubPage />} />
            <Route path="/central/support" element={<SupportHubPage />} />
            <Route path="/teaching/sections" element={<TeachingSectionsPage />} />
            <Route path="/teaching/availability" element={<MyAvailabilityPage />} />
            <Route path="/exams/grades" element={<ExamGradesPage />} />
            <Route path="/exams/grades/:sheetId" element={<ExamSheetPage />} />
            <Route path="/exams/appeals" element={<ExamAppealsPage />} />
            <Route path="/exams/schedule" element={<ExamSchedulePage />} />
            <Route path="/exams/invigilation" element={<ExamInvigilationPage />} />
            <Route path="/exams/letters" element={<ExamLettersPage />} />
            <Route path="/exams/tracking" element={<ExamTrackingPage />} />
            <Route path="/exams/tracking/:id" element={<ExamTrackPage />} />
            <Route path="/exams/teachers" element={<ExamTeachersPage />} />
            <Route path="/exams/reports" element={<ExamReportsPage />} />
            <Route path="/exams/transcript" element={<StaffTranscriptPage />} />
            <Route path="/exams/exam-day" element={<ExamDayMinePage />} />
            <Route path="/exams/exam-day/:sessionId/:classroomId" element={<ExamDayRoomPage />} />
            <Route path="/exams/eligibility" element={<ExamEligibilityPage />} />
          </Route></Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/timetable" element={<WeeklyTimetablePage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/scheduling" element={<SchedulingPage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'FACULTY_STAFF', 'FINANCE_STAFF']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/finance" element={<FinancePage />} />
            <Route path="/finance/dashboard" element={<Navigate to="/finance" replace />} />
          </Route>
        </Route>
        {/* الموارد البشرية: الصفحة تعرض لكل موظف ما تسمح به صلاحياته فقط (يفحصها الخادم) */}
        <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'FACULTY_STAFF', 'ADVISOR', 'REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF', 'SITE_EDITOR', 'FINANCE_STAFF', 'HR_STAFF', 'LIBRARY_STAFF', 'QUALITY_OFFICE', 'SECRETARIAT']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/human-resources" element={<HrPage />} />
            <Route path="/my-file" element={<MyFilePage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute allowedRoles={STAFF_ROLES} />}>
          <Route element={<DashboardLayout />}><Route element={<StaffPageGate />}>
            <Route path="/student-requests" element={<RequestsQueuePage />} />
            <Route path="/my-hr-requests" element={<MyHrRequestsPage />} />
            <Route path="/hr-requests" element={<HrQueuePage />} />
            <Route path="/academic-calendar" element={<AcademicCalendarPage />} />
            <Route path="/academic-calendar/:id" element={<TermDetailPage />} />
          </Route></Route>
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/student/attendance" element={<StudentAttendancePage />} />
            <Route path="/student/payments" element={<StudentPaymentsPage />} />
            <Route path="/student/forms" element={<StudentFormsPage />} />
            <Route path="/student/appeals" element={<StudentAppealsPage />} />
            <Route path="/student/transcript" element={<StudentTranscriptPage />} />
            <Route path="/student/exam-card" element={<StudentExamCardPage />} />
            <Route
              path="/student/registration"
              element={<StudentRegistrationPage />}
            />
            <Route
              path="/student/schedule"
              element={<StudentSchedulePage />}
            />
            <Route path="/student/timetable" element={<WeeklyTimetablePage />} />
            <Route
              path="/student/academic-status"
              element={<StudentAcademicStatusPage />}
            />
            <Route
              path="/student/requests"
              element={<StudentRequestsPage />}
            />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN', 'SITE_EDITOR']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/site-admin" element={<SiteAdminPage />} />
          </Route>
        </Route>

        {/* واجهات للمسجّل ومدير النظام فقط (مطابقة لصلاحيات الـ API) */}
        <Route element={<ProtectedRoute allowedRoles={['REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/academic-settings" element={<AcademicSettingsPage />} />
          </Route>
        </Route>

        {/* سجل العمليات الكامل: مدير النظام فقط */}
        <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/audit-logs" element={<AuditLogsPage />} />
          </Route>
        </Route>

        {/* الشؤون العلمية والأكاديمية: القرارات والاعتمادات ومتابعة التسجيل (المسجّل لا يرى القرارات) */}
        <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/academic-decisions" element={<AcademicSettingsPage section="decisions" />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute allowedRoles={['REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/academic-affairs/registrations" element={<RegistrationMonitorPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['REGISTRAR', 'SYSTEM_ADMIN']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/results/import" element={<ResultsImportPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['REGISTRAR', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/affairs" element={<AffairsPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['ADVISOR']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/advisor/affairs" element={<AdvisorAffairsPage />} />
            <Route
              path="/advisor/registrations"
              element={<AdvisorRegistrationsPage />}
            />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN']} />}>
          <Route element={<DashboardLayout />}>
            <Route
              path="/advisor/student-registration"
              element={<AdvisorStudentRegistrationPage />}
            />
          </Route>
        </Route>

        <Route
          element={
            <ProtectedRoute
              allowedRoles={['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']}
            />
          }
        >
          <Route element={<DashboardLayout />}>
            {/* الشؤون العلمية والأكاديمية ترى قائمة الخطط فقط (اطلاع)؛ التعديل حسب التفويض */}
            <Route
              path="/supervisor/study-plan"
              element={<StudyPlansListPage />}
            />
            <Route path="/supervisor/study-plan/:planId/sheets" element={<PlanSheetsPage />} />
            <Route element={<ProtectedRoute allowedRoles={['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN']} />}>
              <Route path="/students" element={<StudentsPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['REGISTRAR', 'SYSTEM_ADMIN']} />}>
              <Route path="/students/promotion" element={<StudentPromotionPage />} />
            </Route>
            {/* إنشاء الخطط وتعديلها وإدارة مقرراتها: المسجّل اطلاع فقط (يرى القائمة وتفاصيل الخطة) */}
            <Route element={<ProtectedRoute allowedRoles={['ADVISOR', 'SYSTEM_ADMIN']} />}>
              <Route
                path="/supervisor/study-plan/manage"
                element={<StudyPlanPage />}
              />
              <Route
                path="/supervisor/study-plan/new"
                element={<StudyPlanWizardPage />}
              />
              <Route
                path="/supervisor/study-plan/:planId/edit"
                element={<StudyPlanWizardPage />}
              />
            </Route>
          </Route>
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS']} />
          }
        >
          <Route element={<DashboardLayout />}>
            <Route path="/courses" element={<CoursesPage />} />
            <Route
              path="/supervisor/registration-periods"
              element={<RegistrationPeriodsPage />}
            />
            <Route element={<ProtectedRoute allowedRoles={['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN']} />}>
            <Route
              path="/supervisor/sections"
              element={<SectionsPage />}
            />
            <Route
              path="/academic-structure"
              element={<AcademicStructurePage />}
            />
            </Route>
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/users" element={<UsersPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/access" element={<AccessRolesPage />} />
            <Route path="/access/users/:id" element={<AccessUserProfilePage />} />
            <Route path="/grade-scale" element={<GradeScalePage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      </Suspense>

      <RegistrationCountdown />

      {studentRegistrationOpen && (
        <EnrollmentMessagesPanel
          mode="student"
          floating
        />
      )}

      {advisorRegistrationsOpen && (
        <AdvisorEnrollmentMessagesDock />
      )}

      <ToastHost />
    </>
  );
}

export default App;
