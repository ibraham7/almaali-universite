import { dir, end, isRtl, start, tNav, tc } from '../i18n';
import { HELP_PERMS } from '../pages/help/helpApi';
import { HELP_PATH, helpSectionsFor } from '../pages/help/helpSections';
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded';
import { canSeeAffairs, isAffairsOnly, isPathAllowedForAffairsOnly } from '../auth/affairsStaff';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  useLocation,
  useNavigate,
} from 'react-router-dom';

import {
  AppBar,
  Avatar,
  Box,
  Collapse,
  ButtonBase,
  Divider,
  Popover,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';

import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import RuleRoundedIcon from '@mui/icons-material/RuleRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import TodayRoundedIcon from '@mui/icons-material/TodayRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import { accessApi } from '../api/access';
import { alpha } from '@mui/material/styles';
import { accountApi, AVATAR_CHANGED, squareAvatar } from '../api/account';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ClassRoundedIcon from '@mui/icons-material/ClassRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import DateRangeRoundedIcon from '@mui/icons-material/DateRangeRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import TextFieldsRoundedIcon from '@mui/icons-material/TextFieldsRounded';
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded';
import ApartmentRoundedIcon from '@mui/icons-material/ApartmentRounded';
import NewspaperRoundedIcon from '@mui/icons-material/NewspaperRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import BiotechRoundedIcon from '@mui/icons-material/BiotechRounded';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import FormatQuoteRoundedIcon from '@mui/icons-material/FormatQuoteRounded';
import PermMediaRoundedIcon from '@mui/icons-material/PermMediaRounded';
import MarkEmailUnreadRoundedIcon from '@mui/icons-material/MarkEmailUnreadRounded';
import FolderSharedRoundedIcon from '@mui/icons-material/FolderSharedRounded';
import MiscellaneousServicesRoundedIcon from '@mui/icons-material/MiscellaneousServicesRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import BookmarksRoundedIcon from '@mui/icons-material/BookmarksRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import InventoryRoundedIcon from '@mui/icons-material/InventoryRounded';
import HandshakeRoundedIcon from '@mui/icons-material/HandshakeRounded';
import SavingsRoundedIcon from '@mui/icons-material/SavingsRounded';
import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import SupervisorAccountRoundedIcon from '@mui/icons-material/SupervisorAccountRounded';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import LibraryBooksRoundedIcon from '@mui/icons-material/LibraryBooksRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import WarehouseRoundedIcon from '@mui/icons-material/WarehouseRounded';
import MarkunreadMailboxRoundedIcon from '@mui/icons-material/MarkunreadMailboxRounded';
import RecordVoiceOverRoundedIcon from '@mui/icons-material/RecordVoiceOverRounded';
import PollRoundedIcon from '@mui/icons-material/PollRounded';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';

import NotificationsBell from '../components/NotificationsBell';
import PageSearch from './PageSearch';
import SuperGate from '../routes/SuperGate';
import { inSuperSearch } from '../auth/superPages';
import BuildRoundedIcon from '@mui/icons-material/BuildRounded';
import BackupRoundedIcon from '@mui/icons-material/BackupRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import MonitorHeartRoundedIcon from '@mui/icons-material/MonitorHeartRounded';
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded';
import { getAffairsMe } from '../api/affairs';
import { AFFAIRS_SECTION_GROUPS, affairsSectionsFor } from '../pages/affairs/affairsSections';
import { SITE_ADMIN_GROUP_LABEL, SITE_ADMIN_SECTIONS, resolveSiteAdminPath } from '../pages/site-admin/siteAdminSections';
import { financeHref, financeSectionsFor, resolveFinancePath } from '../pages/finance/financeSections';
import { HR_PATH, hrHref, hrSectionsFor, resolveHrPath } from '../pages/hr-admin/hrSections';
import { LIBRARY_KEYS, LIBRARY_PATH, libraryHref, librarySectionsFor } from '../pages/library/librarySections';
import { hrOnHome, useHrAccess } from '../pages/hr-admin/useHrAccess';
import { useQualityAccess } from '../pages/quality/useQualityAccess';
import { canOpenDashboard, useFinanceAccess } from '../pages/finance/useFinanceAccess';

import { STAFF_PAGES, STAFF_ROLES, canOpenStaffPage } from '../auth/staffPages';
import {
  useAuth,
} from '../auth/AuthContext';

import {
  universityColors,
} from '../theme/theme';

const DRAWER_WIDTH = 280;

interface NavigationItem {
  label: string;
  path: string;
  icon: ReactNode;
  roles: string[];
}

const COMMON_BOTTOM = ['/guide', '/account'];

// مجموعات القائمة الجانبية (قابلة للفتح والإغلاق). العناصر خارج أي مجموعة تظهر أولاً.
const NAV_GROUPS: Array<{ key: string; label: string; paths: string[] }> = [
  { key: 'study', label: tNav('study'), paths: ['/student/registration', '/student/schedule', '/student/timetable', '/student/attendance', '/student/academic-status', '/student/transcript'] },
  { key: 'sexams', label: tNav('exams'), paths: ['/student/exam-card', '/student/appeals'] },
  { key: 'saffairs', label: tNav('studentAffairs'), paths: ['/student/requests', '/student/forms'] },
  { key: 'advising', label: tNav('academicAdvising'), paths: ['/advisor/registrations', '/advisor/student-registration'] },
  { key: 'students', label: tNav('studentAffairsAdministration'), paths: ['/students', '/affairs', '/advisor/affairs'] },
  { key: 'academic', label: tNav('academicAdministration'), paths: ['/timetable', '/scheduling', '/academic-structure', '/supervisor/study-plan', '/courses', '/supervisor/sections', '/supervisor/registration-periods', '/academic-settings', '/academic-affairs/registrations', '/academic-decisions', '/student-requests', '/academic-calendar'] },
  { key: 'finance', label: tNav('financialAffairs'), paths: ['/finance'] },
  { key: 'hr', label: tNav('humanResources'), paths: ['/human-resources'] },
  // طلبات الموظف (موارد بشرية ومالية) وملفه: تبويبان مستقلان لكل موظف.
  { key: 'requests', label: tNav('requests'), paths: ['/my-hr-requests', '/hr-requests'] },
  { key: 'myfile', label: tNav('myEmploymentFile'), paths: ['/my-file'] },
  { key: 'teaching', label: tNav('teaching'), paths: ['/teaching/timetable', '/teaching/sections', '/teaching/availability'] },
  { key: 'exams', label: tNav('examsAndResults'), paths: ['/exams/grades', '/exams/eligibility', '/exams/schedule', '/exams/teachers', '/exams/letters', '/exams/tracking', '/exams/invigilation', '/exams/exam-day', '/exams/appeals', '/exams/reports', '/exams/transcript'] },
  { key: 'services', label: tNav('universityServices'), paths: ['/correspondence', '/surveys', '/complaints', '/my-library', '/library', '/store-requests', '/stores', '/reminders'] },
  { key: 'help', label: tNav('documentationCenter'), paths: ['/help-center'] },
  { key: 'system', label: tNav('systemAdministration'), paths: ['/users', '/access', '/settings', '/site-admin'] },
  { key: 'support', label: tNav('communicationAndSupport'), paths: ['/support-tickets'] },
  { key: 'audit', label: tNav('monitoringAndOversight'), paths: ['/insights', '/quality', '/my-quality', '/audit-logs', '/central/modules', '/central/reports', '/central/quality', '/central/system', '/central/backup'] },
];
// قائمة مدير النظام الأعلى: متابعة ورقابة وإدارة فقط. اللوحات التشغيلية للوحدات لا تفتح له (انظر auth/superPages).
const SUPER_GROUPS: typeof NAV_GROUPS = [
  { key: 'cwatch', label: tNav('monitoringAndAnalysis'), paths: ['/dashboard', '/central/reports', '/central/modules'] },
  { key: 'caudit', label: tNav('oversightAndAuditing'), paths: ['/central/system', '/audit-logs', '/central/quality'] },
  { key: 'csystem', label: tNav('systemAdministration'), paths: ['/users', '/access', '/central/settings'] },
  { key: 'csupport', label: tNav('maintenanceAndSupport'), paths: ['/central/backup', '/central/support'] },
];
const SUPER_LABELS: Record<string, string> = { '/users': tNav('users'), '/audit-logs': tNav('auditLog') };

// أيقونات المجموعات والأقسام الفرعية (حجم موحّد، وتبقى على اليمين قبل النص).
// لون مميّز لكل مجموعة: عناصر المجموعة الواحدة مترابطة ببطاقة بلونها، والمجموعات متباينة فيما بينها.
const AFFAIRS_GROUP_ACCENT: Record<string, string> = { students: '#5B9BF0', work: '#F29B6B', oversight: '#3FBF9B', config: '#A78BFA' };
const NAV_GROUP_ACCENT: Record<string, string> = {
  cwatch: '#5B9BF0', caudit: '#3FBF9B', csystem: '#A78BFA', csupport: '#F29B6B',
  advising: '#E0B25A', study: '#E0B25A', sexams: '#3FBF9B', saffairs: '#5B9BF0',
  students: '#5B9BF0', academic: '#E0B25A', finance: '#2EC4B6', hr: '#F472B6', requests: '#F29B6B', myfile: '#7DD3FC', teaching: '#E0B25A', exams: '#3FBF9B', services: '#5B9BF0', help: '#3FBF9B', system: '#A78BFA', support: '#F29B6B', audit: '#7DD3FC',
};
const NAV_GROUP_ICON: Record<string, ReactNode> = {
  cwatch: <QueryStatsRoundedIcon />, caudit: <FactCheckRoundedIcon />, csystem: <AdminPanelSettingsRoundedIcon />, csupport: <BuildRoundedIcon />,
  help: <AutoStoriesRoundedIcon />, advising: <AssignmentTurnedInRoundedIcon />, study: <SchoolRoundedIcon />, sexams: <AssessmentRoundedIcon />, saffairs: <GroupsRoundedIcon />,
  students: <GroupsRoundedIcon />, academic: <SchoolRoundedIcon />, finance: <PaymentsRoundedIcon />, hr: <BadgeRoundedIcon />, requests: <AssignmentRoundedIcon />, myfile: <FolderSharedRoundedIcon />, teaching: <SchoolRoundedIcon />, exams: <AssessmentRoundedIcon />, services: <LocalLibraryRoundedIcon />, system: <AdminPanelSettingsRoundedIcon />, support: <SupportAgentRoundedIcon />, audit: <FactCheckRoundedIcon />,
};
const AFFAIRS_GROUP_ICON: Record<string, ReactNode> = {
  students: <GroupsRoundedIcon />, work: <AssignmentTurnedInRoundedIcon />, oversight: <FactCheckRoundedIcon />, config: <AdminPanelSettingsRoundedIcon />,
};
const AFFAIRS_SECTION_ICON: Record<string, ReactNode> = {
  home: <DashboardRoundedIcon />, files: <FolderSharedRoundedIcon />, requests: <AssignmentRoundedIcon />, services: <MiscellaneousServicesRoundedIcon />,
  documents: <DescriptionRoundedIcon />, referrals: <SwapHorizRoundedIcon />, stuck: <ReportProblemRoundedIcon />, staff: <BadgeRoundedIcon />,
  reports: <QueryStatsRoundedIcon />, operations: <HistoryRoundedIcon />, settings: <TuneRoundedIcon />,
};

// ثلاثة مستويات بصرية موحّدة: مجموعة (١) ← صفحة (٢) ← قسم فرعي (٣). التمييز بخلفية هادئة ولون الأيقونة، بلا خطوط جانبية.
// البند النشط بالمستوى الرئيسي: خلفية ذهبية ممتلئة ونص أبيض (حسب النموذج المعتمد).
const NAV_ACTIVE_FILL = `linear-gradient(${isRtl ? 270 : 90}deg, ${universityColors.gold} 0%, #B8914A 100%)`;
// سهم القسم المغلق يشير نحو نهاية السطر.
const CLOSED_ARROW = isRtl ? 'rotate(90deg)' : 'rotate(-90deg)';
const NAV_HOVER_BG = 'rgba(255,255,255,0.06)';
// عمود أيقونات موحّد لكل المستويات: الأيقونات والعناوين تبدأ من نفس الحافة اليمنى.
const NAV_ICON_COL = 36;
const NAV_ROW_PX = '10px';
// رأس البطاقة: إطارها اليميني 4px وأيقونتها 34px، فتقع أيقونتها ونصها على نفس عمود البنود العادية.
const CARD_HEAD_PAD = { paddingInlineStart: '7px', paddingInlineEnd: NAV_ROW_PX };
const navIconSx = (size: number, color: string) => ({ minWidth: NAV_ICON_COL, width: NAV_ICON_COL, justifyContent: 'center', marginInlineStart: 0, marginInlineEnd: 1, color, '& svg': { fontSize: size } });
// مستوى ٣: صف فرعي (أقسام شؤون الطلاب ولوحة الموقع).
const subRowSx = (active: boolean) => ({
  minHeight: 40, mb: 0.3, px: NAV_ROW_PX, borderRadius: '10px',
  color: active ? '#FFFFFF' : 'rgba(255,255,255,0.74)',
  // البند النشط (أعمق مستوى فقط): نفس التعبئة الذهبية للمستوى الرئيسي حتى يتميز عن كل ما حوله.
  '&.Mui-selected': { background: NAV_ACTIVE_FILL, boxShadow: '0 4px 14px rgba(0,0,0,0.18)' },
  '&.Mui-selected:hover': { background: NAV_ACTIVE_FILL, filter: 'brightness(1.05)' },
  '&:hover': { bgcolor: NAV_HOVER_BG, color: '#FFFFFF' },
});
const subTextSx = (active: boolean) => ({ '& .MuiListItemText-primary': { fontSize: 13, fontWeight: active ? 700 : 400, color: active ? '#FFFFFF' : 'inherit', lineHeight: 1.5 } });
const subIconColor = (active: boolean) => (active ? '#FFFFFF' : 'rgba(255,255,255,0.55)');
// أب يحوي البند النشط (مجموعة أو قسم له فروع): نص وأيقونة ذهبية بلا تعبئة.
const parentActiveColor = universityColors.gold;
const SubDot = ({ active }: { active: boolean }) => <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: subIconColor(active), mx: 'auto' }} />;

const HR_ROLES = STAFF_ROLES;
const navigationItems: NavigationItem[] = [
  {
    label: tNav('home'),
    path: '/dashboard',
    icon: <DashboardRoundedIcon />,
    roles: [
      'STUDENT',
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
      'ACADEMIC_AFFAIRS',
      'FINANCE_STAFF',
      'HR_STAFF',
      'LIBRARY_STAFF',
      'QUALITY_OFFICE',
      'SECRETARIAT',
      'FACULTY_STAFF',
      'SYSTEM_SUPERVISOR',
      'EMPLOYEE',
      'SITE_EDITOR',
    ],
  },
  { label: tNav('documentationCenter'), path: '/help-center', icon: <AutoStoriesRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('userGuide'), path: '/guide', icon: <MenuBookRoundedIcon />, roles: [...STAFF_ROLES, 'STUDENT'] },

  {
    label: tNav('courseRegistration'),
    path: '/student/registration',
    icon: <MenuBookRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('weeklySchedule'),
    path: '/student/timetable',
    icon: <CalendarMonthRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('weeklySchedule'),
    path: '/timetable',
    icon: <CalendarMonthRoundedIcon />,
    roles: ['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'],
  },

  {
    label: tNav('myAttendance'),
    path: '/student/attendance',
    icon: <FactCheckRoundedIcon />,
    roles: ['STUDENT'],
  },

  { label: tNav('library'), path: '/my-library', icon: <LocalLibraryRoundedIcon />, roles: [...STAFF_ROLES, 'STUDENT'] },
  { label: tNav('libraryAdministration'), path: '/library', icon: <LibraryBooksRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('supplyRequest'), path: '/store-requests', icon: <Inventory2RoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('warehouses'), path: '/stores', icon: <WarehouseRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('correspondence'), path: '/correspondence', icon: <MarkunreadMailboxRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('surveys'), path: '/surveys', icon: <PollRoundedIcon />, roles: [...STAFF_ROLES, 'STUDENT'] },
  { label: tNav('complaintsAndSuggestions'), path: '/complaints', icon: <RecordVoiceOverRoundedIcon />, roles: [...STAFF_ROLES, 'STUDENT'] },
  { label: tNav('myUnitsQuality'), path: '/my-quality', icon: <FactCheckRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('qualityAssuranceOffice'), path: '/quality', icon: <VerifiedRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('adhkarAndReminders'), path: '/reminders', icon: <NotificationsActiveRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('reports'), path: '/central/reports', icon: <AssessmentRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('units'), path: '/central/modules', icon: <ViewInArRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('systemMonitoring'), path: '/central/system', icon: <MonitorHeartRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('dataQuality'), path: '/central/quality', icon: <VerifiedUserRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('unitsAndSettings'), path: '/central/settings', icon: <TuneRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('backup'), path: '/central/backup', icon: <BackupRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('supportAndHelp'), path: '/central/support', icon: <SupportAgentRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('performanceIndicatorsAndAlerts'), path: '/insights', icon: <QueryStatsRoundedIcon />, roles: STAFF_ROLES },
  {
    label: tNav('myWeeklySchedule'),
    path: '/teaching/timetable',
    icon: <CalendarMonthRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('sectionsAndLectureAttendance'),
    path: '/teaching/sections',
    icon: <FactCheckRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('myAvailability'),
    path: '/teaching/availability',
    icon: <EventNoteRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('timetableGenerator'),
    path: '/scheduling',
    icon: <CalendarMonthRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'],
  },

  {
    label: tNav('financialAffairs'),
    path: '/finance',
    icon: <PaymentsRoundedIcon />,
    // يظهر لمن يملك شيئاً من الشؤون المالية فعلاً (انظر financeAccess أدناه).
    roles: ['SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'FACULTY_STAFF', 'FINANCE_STAFF'],
  },

  {
    label: tNav('humanResources'),
    path: '/human-resources',
    icon: <BadgeRoundedIcon />,
    // تظهر لمن يملك شيئاً من صلاحيات الموارد البشرية فعلاً (انظر hrAccess أدناه).
    roles: HR_ROLES,
  },

  {
    label: tNav('myEmploymentFile'),
    path: '/my-file',
    icon: <FolderSharedRoundedIcon />,
    roles: HR_ROLES,
  },

  {
    label: tNav('universityCalendar'),
    path: '/academic-calendar',
    icon: <EventNoteRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('selfService'),
    path: '/my-hr-requests',
    icon: <AssignmentRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('employeeRequests'),
    path: '/hr-requests',
    icon: <FactCheckRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('studentRequests'),
    path: '/student-requests',
    icon: <PaymentsRoundedIcon />,
    roles: STAFF_ROLES,
  },

  {
    label: tNav('myFormsAndRequests'),
    path: '/student/forms',
    icon: <PaymentsRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('myPayments'),
    path: '/student/payments',
    icon: <PaymentsRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('myClassSchedule'),
    path: '/student/schedule',
    icon: <CalendarMonthRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('academicStatus'),
    path: '/student/academic-status',
    icon: <SchoolRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('myPersonalAndAcademicFile'),
    path: '/student/transcript',
    icon: <ReceiptLongRoundedIcon />,
    roles: ['STUDENT'],
  },
  {
    label: tNav('examCard'),
    path: '/student/exam-card',
    icon: <BadgeRoundedIcon />,
    roles: ['STUDENT'],
  },
  {
    label: tNav('gradeAppeals'),
    path: '/student/appeals',
    icon: <GavelRoundedIcon />,
    roles: ['STUDENT'],
  },
  {
    label: tNav('myRequests'),
    path: '/student/requests',
    icon: <AssignmentRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: tNav('studentAffairs2'),
    path: '/affairs',
    icon: <SupportAgentRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF'],
  },

  {
    label: tNav('studentAffairsReferredToMe'),
    path: '/advisor/affairs',
    icon: <SupportAgentRoundedIcon />,
    roles: ['ADVISOR'],
  },

  {
    label: tNav('registrationRequests'),
    path: '/advisor/registrations',
    icon: (
      <AssignmentTurnedInRoundedIcon />
    ),
    roles: ['ADVISOR'],
  },

  {
    label: tNav('registerCoursesForAStudent'),
    path: '/advisor/student-registration',
    icon: <AssignmentTurnedInRoundedIcon />,
    roles: ['ADVISOR'],
  },

  {
    label: tNav('studyPlans'),
    path: '/supervisor/study-plan',
    icon: <AccountTreeRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
      'ACADEMIC_AFFAIRS',
    ],
  },

  {
    label: tNav('students'),
    path: '/students',
    icon: <GroupsRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: tNav('courses'),
    path: '/courses',
    icon: <MenuBookRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
      'ACADEMIC_AFFAIRS',
    ],
  },

  {
    label: tNav('courseSections'),
    path: '/supervisor/sections',
    icon: <ClassRoundedIcon />,
    roles: [
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: tNav('academicStructure'),
    path: '/academic-structure',
    icon: <SchoolRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: tNav('semestersAndPeriods'),
    path:
      '/supervisor/registration-periods',
    icon: <DateRangeRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
      'ACADEMIC_AFFAIRS',
    ],
  },

  {
    label: tNav('academicSettings'),
    path: '/academic-settings',
    icon: <TuneRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'],
  },
  {
    label: tNav('academicRegistrationFollowUp'),
    path: '/academic-affairs/registrations',
    icon: <QueryStatsRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'],
  },
  {
    label: tNav('decisionsAndApprovals'),
    path: '/academic-decisions',
    icon: <AssignmentTurnedInRoundedIcon />,
    roles: ['SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'],
  },

  {
    label: tNav('operationsLog'),
    path: '/audit-logs',
    icon: <HistoryRoundedIcon />,
    roles: ['SYSTEM_ADMIN'],
  },

  {
    label:
      tNav('usersAndPermissions'),
    path: '/users',
    icon: <PersonRoundedIcon />,
    roles: ['SYSTEM_ADMIN'],
  },

  {
    label: tNav('examSchedule'),
    path: '/exams/schedule',
    icon: <EventNoteRoundedIcon />,
    roles: STAFF_ROLES,
  },
  { label: tNav('instructorsAndCourses'), path: '/exams/teachers', icon: <GroupsRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('assignmentLetters'), path: '/exams/letters', icon: <DescriptionRoundedIcon />, roles: STAFF_ROLES },
  { label: tNav('operationsFollowUpLog'), path: '/exams/tracking', icon: <FactCheckRoundedIcon />, roles: STAFF_ROLES },
  {
    label: tNav('resultReports'),
    path: '/exams/reports',
    icon: <AssessmentRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('studentFile'),
    path: '/exams/transcript',
    icon: <ReceiptLongRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('invigilators'),
    path: '/exams/invigilation',
    icon: <SupervisorAccountRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('myInvigilation'),
    path: '/exams/exam-day',
    icon: <FactCheckRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('examEligibility'),
    path: '/exams/eligibility',
    icon: <HowToRegRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('studentAppeals'),
    path: '/exams/appeals',
    icon: <GavelRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('gradeSheets'),
    path: '/exams/grades',
    icon: <FactCheckRoundedIcon />,
    roles: STAFF_ROLES,
  },
  {
    label: tNav('websiteDashboard'),
    path: '/site-admin',
    icon: <PublicRoundedIcon />,
    roles: ['SYSTEM_ADMIN', 'SITE_EDITOR'],
  },
  {
    label: tNav('rolesAndPermissions'),
    path: '/access',
    icon: <AdminPanelSettingsRoundedIcon />,
    roles: ['SYSTEM_ADMIN'],
  },
  {
    label: tNav('systemSettings'),
    path: '/settings',
    icon: <SettingsRoundedIcon />,
    roles: ['SYSTEM_ADMIN'],
  },
  {
    label: tNav('issuesAndSuggestions'),
    path: '/support-tickets',
    icon: <ForumRoundedIcon />,
    roles: ['STUDENT', 'ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN'],
  },
  {
    label: tNav('myAccount'),
    path: '/account',
    icon: <LockOutlinedIcon />,
    roles: ['STUDENT', 'ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF', 'SITE_EDITOR', 'ACADEMIC_AFFAIRS', 'FINANCE_STAFF', 'HR_STAFF', 'LIBRARY_STAFF', 'QUALITY_OFFICE', 'SECRETARIAT', 'FACULTY_STAFF', 'SYSTEM_SUPERVISOR', 'EMPLOYEE'],
  },
];

function getRoleLabel(
  role?: string,
) {
  switch (role) {
    case 'SUPER_ADMIN':
      return tNav('superAdministrator');

    case 'SYSTEM_SUPERVISOR':
      return tNav('systemSupervisor');

    case 'EMPLOYEE':
      return tNav('employee');

    case 'STUDENT':
      return tNav('student');

    case 'ADVISOR':
      return tc('academicAdvisor');

    case 'REGISTRAR':
      return tNav('universityRegistrar');

    case 'SYSTEM_ADMIN':
      return tNav('systemAdministrator');

    case 'AFFAIRS_STAFF':
      return tNav('studentAffairsOfficer');

    case 'SITE_EDITOR':
      return tNav('websiteEditor');

    case 'ACADEMIC_AFFAIRS':
      return tNav('scientificAndAcademicAffairs');

    case 'FINANCE_STAFF':
      return tNav('financeOfficer');

    case 'HR_STAFF':
      return tNav('humanResourcesOfficer');

    case 'LIBRARY_STAFF':
      return tNav('library');

    case 'QUALITY_OFFICE':
      return tNav('qualityOffice');

    case 'SECRETARIAT':
      return tNav('secretariat');

    case 'FACULTY_STAFF':
      return tNav('facultyMember');

    default:
      return tNav('user');
  }
}

// عنوان الشريط العلوي في الصفحة الرئيسية لكل دور.
const DASHBOARD_TITLES: Record<string, string> = {
  STUDENT: tNav('studentDashboard'),
  ADVISOR: tNav('academicAdvisorDashboard'),
  REGISTRAR: tNav('universityRegistrarDashboard'),
  SYSTEM_ADMIN: tNav('systemAdministrationDashboard'),
  ACADEMIC_AFFAIRS: tNav('scientificAndAcademicAffairsDashboard'),
  FINANCE_STAFF: tNav('financeOfficerDashboard'),
  HR_STAFF: tNav('humanResourcesDashboard'),
  LIBRARY_STAFF: tNav('libraryDashboard'),
  QUALITY_OFFICE: tNav('qualityOfficeDashboard'),
  SECRETARIAT: tNav('secretariatDashboard'),
  FACULTY_STAFF: tNav('facultyMemberDashboard'),
  SYSTEM_SUPERVISOR: tNav('systemSupervisorDashboard'),
  EMPLOYEE: tNav('employeeDashboard'),
  SITE_EDITOR: tNav('websiteDashboard'),
};

// صفحات خارج القائمة الجانبية (تُفتح من الرئيسية أو من صفحات أخرى).
const OFF_MENU_TITLES: Array<[string, string]> = [
  ['/grade-scale', tNav('gradingScale')],
  ['/results/import', tNav('resultsImport')],
];

function getPageTitle(
  pathname: string,
) {
  const item =
    navigationItems.find(
      (navItem) => {
        if (
          navItem.path ===
          '/dashboard'
        ) {
          return (
            pathname ===
            '/dashboard'
          );
        }

        return pathname.startsWith(
          navItem.path,
        );
      },
    );

  return (
    item?.label ??
    OFF_MENU_TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ??
    tNav('universityManagementSystem')
  );
}

export default function DashboardLayout() {
  const theme = useTheme();

  const navigate =
    useNavigate();

  const location =
    useLocation();

  const {
    user,
    logout,
  } = useAuth();

  const isMobile =
    useMediaQuery(
      theme.breakpoints.down('md'),
    );

  const [
    mobileOpen,
    setMobileOpen,
  ] = useState(false);

  const userRole =
    user?.role ?? '';
  // كل أدوار المستخدم (نوع الحساب + الأدوار الوظيفية): يرى صفحات أيٍّ منها.
  const userRoles = useMemo(() => (user?.roles?.length ? user.roles : [userRole]), [user, userRole]);
  // مدير النظام الأعلى يظهر باسمه، وبقية الحسابات بدورها الأساسي.

  // موظف شؤون الطلاب: قائمته بنود الشؤون فقط (بلا بنود المسجّل أو الأكاديمية أو إدارة النظام)، بلا مجموعات.
  const staffOnly = isAffairsOnly(user);

  // صلاحيات المستخدم الفعلية (لإخفاء البنود التي لا يملك صلاحيتها). null = قيد التحميل.
  const [myPerms, setMyPerms] = useState<Set<string> | null>(null);
  const [isTeacher, setIsTeacher] = useState(false);
  useEffect(() => {
    let alive = true;
    accessApi.me().then((p) => { if (alive) { setIsTeacher(Boolean(p.isTeacher)); setMyPerms(new Set(p.effective.filter((e) => !e.denied).map((e) => e.key))); } }).catch(() => { if (alive) setMyPerms(new Set()); });
    return () => { alive = false; };
  }, []);

  const roleTitle = userRole === 'EMPLOYEE' && [HELP_PERMS.edit, HELP_PERMS.publish, HELP_PERMS.requests].every((k) => myPerms?.has(k)) ? tNav('documentationOfficer') : getRoleLabel(user?.accountType === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : user?.role);

  // الشؤون المالية: موظف المالية بصلاحياته، وغيره بالمنح أو التفويض الصريح، ومدير النظام للمؤشرات العامة.
  const financeAccess = useFinanceAccess(userRole !== 'STUDENT');
  const hrAccess = useHrAccess(userRole !== 'STUDENT');
  const qualityAccess = useQualityAccess(userRole !== 'STUDENT');
  const hrSections = useMemo(() => hrSectionsFor(hrAccess?.keys ?? new Set()), [hrAccess]);
  const visibleItems =
    useMemo(
      () =>
        navigationItems.filter(
          (item) =>
            item.roles.some((r) => userRoles.includes(r)) && (!STAFF_PAGES[item.path] || canOpenStaffPage(user, STAFF_PAGES[item.path], myPerms, isTeacher)) && (!staffOnly || (item.path !== '/dashboard' && isPathAllowedForAffairsOnly(item.path))) && (item.path !== '/affairs' || canSeeAffairs(user)) && (item.path !== '/finance' || Boolean(financeAccess?.keys.size))
            && (item.path !== '/human-resources' || hrSections.length > 0 || Boolean(hrAccess?.keys.has('hr.reports.view'))) && (item.path !== '/my-file' || Boolean(hrAccess?.mine)) && (item.path !== '/my-quality' || Boolean(qualityAccess && (qualityAccess.units || qualityAccess.actions))),
        ),
      [userRoles, staffOnly, user, myPerms, isTeacher, financeAccess, hrAccess, hrSections, qualityAccess],
    );

  // أقسام شؤون الطلاب بالقائمة الجانبية (المتعثرة لمدير النظام ومدير الوحدة فقط)
  const [headerPhoto, setHeaderPhoto] = useState('');
  // اسم الشخص برأس الصفحة؛ وحتى يصل (أو إن لم يُسجَّل له اسم) يظهر اسم الدخول.
  const [headerName, setHeaderName] = useState('');
  const shownName = headerName || user?.email || tNav('user2');
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true;
    let current = '';
    const load = () => {
      accountApi.me().then((c) => { if (alive) setHeaderName(c.name ?? ''); return (c.hasAvatar ? accountApi.avatarBlob() : null); }).then((b) => {
        if (!alive) return;
        if (current) URL.revokeObjectURL(current);
        current = b ? URL.createObjectURL(b) : '';
        setHeaderPhoto(current);
      }).catch(() => undefined);
    };
    load();
    window.addEventListener(AVATAR_CHANGED, load);
    return () => { alive = false; window.removeEventListener(AVATAR_CHANGED, load); if (current) URL.revokeObjectURL(current); };
  }, []);
  const [canManageAffairs, setCanManageAffairs] = useState(userRole === 'SYSTEM_ADMIN');
  const [isAffairsMember, setIsAffairsMember] = useState(userRole !== 'REGISTRAR');
  useEffect(() => {
    if (!canSeeAffairs(user)) return;
    getAffairsMe().then((me) => { setCanManageAffairs(me.canManage); setIsAffairsMember(me.isStaff || userRole === 'SYSTEM_ADMIN'); }).catch(() => undefined);
  }, [user, userRole]);
  // أقسام الشؤون المالية التي يملك المستخدم صلاحية عرضها (مدير النظام: الكل).
  const financeSections = useMemo(() => financeSectionsFor(financeAccess?.keys ?? new Set()), [financeAccess]);
  // بنود القائمة التي تتفرع لأقسام (بدل الشريط الأفقي العلوي بصفحاتها): شؤون الطلاب ولوحة الموقع والشؤون المالية
  const subSectionsOf = (path: string): ReadonlyArray<{ id: string; label: string }> | null => {
    if (path === '/affairs') return affairsSectionsFor(canManageAffairs, userRole, isAffairsMember);
    if (path === '/site-admin') return SITE_ADMIN_SECTIONS;
    if (path === '/finance') return financeSections.length ? financeSections : null;
    return null;
  };
  const currentTab = new URLSearchParams(location.search).get('tab');

  // الضغط على القسم المفتوح يسكّره (وفتح قسم آخر أو الضغط عليه من جديد يعيد فتحه).
  const [siteToggles, setSiteToggles] = useState<Record<string, boolean>>({});
  // محرر الموقع لا يرى من «إدارة النظام» إلا لوحة الموقع: تُعرض أقسامه كبطاقات ملوّنة مثل باقي المجموعات.
  const siteStandalone = !visibleItems.some((item) => ['/users', '/access', '/settings'].includes(item.path));
  // أيقونة دلالية لكل قسم رئيسي في لوحة الموقع.
  const siteSectionIcon: Record<string, ReactNode> = {
    settings: <TextFieldsRoundedIcon />, items: <ViewListRoundedIcon />, academic: <ApartmentRoundedIcon />, news: <NewspaperRoundedIcon />,
    events: <EventRoundedIcon />, research: <BiotechRoundedIcon />, graduates: <WorkspacePremiumRoundedIcon />, campus: <LocalLibraryRoundedIcon />,
    testimonials: <FormatQuoteRoundedIcon />, media: <PermMediaRoundedIcon />, messages: <MarkEmailUnreadRoundedIcon />,
  };
  // لوحة الموقع: أقسام رئيسية (أول ثلاثة تحت عنوان «إدارة المحتوى») يتفرع كل منها لأقسام فرعية تظهر للقسم الحالي.
  const SITE_ACCENTS = ['#5B9BF0', '#3FBF9B', '#E0B25A', '#F29B6B', '#A78BFA', '#7DD3FC'];
  type NestedSection = { id: string; label: string; group?: string; subs: ReadonlyArray<{ id: string; label: string }> };
  interface NestedConfig {
    key: string;
    sections: ReadonlyArray<NestedSection>;
    icons: Record<string, ReactNode>;
    subIcons?: Record<string, ReactNode>;
    current: { sectionId: string; subId: string } | null;
    standalone: boolean;
    groupLabel?: string;
    sectionHref: (section: NestedSection) => string;
    subHref: (section: NestedSection, subId: string) => string;
  }
  function renderSiteAdminSections(onPath: boolean) {
    const params = new URLSearchParams(location.search);
    const { section, sub } = resolveSiteAdminPath(params.get('tab'), params.get('sub'));
    return renderNestedSections(onPath, {
      key: 'site', sections: SITE_ADMIN_SECTIONS, icons: siteSectionIcon, current: { sectionId: section.id, subId: sub.id }, standalone: siteStandalone, groupLabel: SITE_ADMIN_GROUP_LABEL,
      sectionHref: (s) => `/site-admin?tab=${s.id}`, subHref: (s, subId) => `/site-admin?tab=${s.id}&sub=${subId}`,
    });
  }
  // الشؤون المالية: نفس شكل لوحة الموقع؛ القسم ذو الصفحة الواحدة يفتحها مباشرة.
  const financeSectionIcon: Record<string, ReactNode> = {
    students: <SchoolRoundedIcon />, treasury: <ReceiptLongRoundedIcon />, staff: <BadgeRoundedIcon />, assets: <InventoryRoundedIcon />,
    purchasing: <HandshakeRoundedIcon />, spending: <SavingsRoundedIcon />, reports: <AssessmentRoundedIcon />,
  };
  // موظف المالية (لا يرى غير الرئيسية والمالية وحسابه): أقسامها كبطاقات ملوّنة مثل محرر الموقع.
  const financeStandalone = !visibleItems.some((item) => !['/dashboard', '/finance', ...COMMON_BOTTOM].includes(item.path));
  function renderFinanceSections(onPath: boolean) {
    const found = resolveFinancePath(currentTab);
    return renderNestedSections(onPath, {
      key: 'finance', sections: financeSections, icons: financeSectionIcon, current: found ? { sectionId: found.section.id, subId: found.sub.id } : null, standalone: financeStandalone,
      sectionHref: (s) => financeHref(s.subs[0]?.id ?? ''), subHref: (_s, subId) => financeHref(subId),
    });
  }
  // مجموعة «الشؤون المالية» بشكل باقي المجموعات: لوحة التحكم ثم الأقسام (كلها مسكّرة افتراضيًا).
  function renderFinanceGroup() {
    const onPath = location.pathname.startsWith('/finance');
    const dashActive = onPath && !resolveFinancePath(currentTab);
    return (
      <>
        {canOpenDashboard(financeAccess) && (
          <ListItemButton selected={dashActive} aria-current={dashActive ? 'page' : undefined} onClick={() => handleNavigate('/finance')} sx={subRowSx(dashActive)}>
            <ListItemIcon sx={navIconSx(19, subIconColor(dashActive))}><DashboardRoundedIcon /></ListItemIcon>
            <ListItemText primary={tNav('financeDashboard')} sx={subTextSx(dashActive)} />
            <Box sx={{ width: 18, flexShrink: 0 }} />
          </ListItemButton>
        )}
        {renderFinanceSections(onPath)}
      </>
    );
  }
  // مجموعة «الموارد البشرية»: لوحة وأقسام بحسب صلاحيات المستخدم، لمن يعمل بها فقط.
  const hrSectionIcon: Record<string, ReactNode> = {
    staff: <GroupsRoundedIcon />, load: <MenuBookRoundedIcon />, leaves: <EventNoteRoundedIcon />, attendance: <HowToRegRoundedIcon />, payroll: <PaymentsRoundedIcon />, settings: <TuneRoundedIcon />, audit: <HistoryRoundedIcon />,
  };
  const hrSubIcon: Record<string, ReactNode> = {
    employees: <FolderSharedRoundedIcon />, decisions: <GavelRoundedIcon />, contracts: <DescriptionRoundedIcon />, load: <MenuBookRoundedIcon />, leaves: <AssignmentRoundedIcon />, balances: <EventAvailableRoundedIcon />,
    attendance: <TodayRoundedIcon />, 'attendance-month': <CalendarMonthRoundedIcon />, salaries: <AccountBalanceWalletRoundedIcon />, 'pay-month': <CalculateRoundedIcon />, 'pay-rules': <RuleRoundedIcon />,
    lists: <ViewListRoundedIcon />, 'leave-types': <EventNoteRoundedIcon />, schedules: <ScheduleRoundedIcon />, audit: <HistoryRoundedIcon />,
  };
  // مسؤول التوثيق: أقسام مركزه مباشرة في قائمته ولوحته في الرئيسية. ومدير النظام: مجموعة واحدة مع لوحتها.
  const isHelpAdmin = visibleItems.some((item) => ['/users', '/access'].includes(item.path));
  const helpSections = useMemo(() => helpSectionsFor(isHelpAdmin ? new Set(Object.values(HELP_PERMS)) : myPerms), [isHelpAdmin, myPerms]);
  const helpStandalone = hrOnHome(userRole) && !isHelpAdmin && Boolean(myPerms?.has(HELP_PERMS.edit));
  const helpFound = location.pathname === HELP_PATH ? helpSections.find((s) => s.id === currentTab) : undefined;
  const helpIcon: Record<string, ReactNode> = {
    guides: <MenuBookRoundedIcon />, categories: <ViewListRoundedIcon />, topics: <LibraryBooksRoundedIcon />, media: <PermMediaRoundedIcon />, panels: <ApartmentRoundedIcon />, requests: <ForumRoundedIcon />, versions: <HistoryRoundedIcon />,
  };
  function renderHelpSections() {
    return renderNestedSections(location.pathname === HELP_PATH, {
      key: 'help', sections: helpSections.map((s) => ({ id: s.id, label: s.label, subs: [s] })), icons: helpIcon, current: helpFound ? { sectionId: helpFound.id, subId: helpFound.id } : null, standalone: helpStandalone,
      sectionHref: (s) => `${HELP_PATH}?tab=${s.id}`, subHref: (_s, subId) => `${HELP_PATH}?tab=${subId}`,
    });
  }
  function renderHelpGroup() {
    const homeActive = location.pathname === HELP_PATH && !helpFound;
    return (
      <Box key={HELP_PATH}>
        <ListItemButton selected={homeActive} aria-current={homeActive ? 'page' : undefined} onClick={() => handleNavigate(HELP_PATH)} sx={subRowSx(homeActive)}>
          <ListItemIcon sx={navIconSx(19, subIconColor(homeActive))}><DashboardRoundedIcon /></ListItemIcon>
          <ListItemText primary={tNav('documentationCenterDashboard')} sx={subTextSx(homeActive)} />
          <Box sx={{ width: 18, flexShrink: 0 }} />
        </ListItemButton>
        {renderHelpSections()}
      </Box>
    );
  }
  // موظف المكتبة: أقسامها مباشرة في قائمته ولوحتها في الرئيسية. ومدير النظام: بند واحد والأقسام تبويبات داخل الصفحة.
  const libraryStandalone = hrOnHome(userRole) && !isHelpAdmin && LIBRARY_KEYS.some((k) => myPerms?.has(k));
  const librarySections = useMemo(() => (libraryStandalone ? librarySectionsFor((k) => Boolean(myPerms?.has(k))) : []), [libraryStandalone, myPerms]);
  const libraryFound = libraryStandalone && location.pathname === LIBRARY_PATH ? librarySections.find((s) => s.id === currentTab) : undefined;
  const libraryIcon: Record<string, ReactNode> = {
    holdings: <LibraryBooksRoundedIcon />, classify: <ViewListRoundedIcon />, search: <SearchRoundedIcon />, loans: <SwapHorizRoundedIcon />, requests: <BookmarksRoundedIcon />,
    members: <GroupsRoundedIcon />, inventory: <InventoryRoundedIcon />, reports: <AssessmentRoundedIcon />, settings: <TuneRoundedIcon />,
  };
  function renderLibrarySections() {
    return renderNestedSections(location.pathname === LIBRARY_PATH, {
      key: 'library', sections: librarySections.map((s) => ({ id: s.id, label: s.label, subs: [s] })), icons: libraryIcon, current: libraryFound ? { sectionId: libraryFound.id, subId: libraryFound.id } : null, standalone: true,
      sectionHref: (s) => libraryHref(s.id), subHref: (_s, subId) => libraryHref(subId),
    });
  }
  // العامل بالموارد البشرية: أقسامها مباشرة في قائمته بلا عنوان وسيط، وإحصائياتها في الرئيسية. ومدير النظام: مجموعة واحدة مع لوحتها.
  const hrStandalone = hrOnHome(userRole) && !visibleItems.some((item) => ['/users', '/access'].includes(item.path));
  const hrFound = location.pathname.startsWith(HR_PATH) ? resolveHrPath(currentTab) : null;
  function renderHrSections() {
    return renderNestedSections(location.pathname.startsWith(HR_PATH), {
      key: 'hr', sections: hrStandalone ? hrSections.map((s) => (s.id === 'settings' ? { ...s, label: tNav('settings') } : s)) : hrSections, icons: hrSectionIcon, subIcons: hrSubIcon,
      current: hrFound ? { sectionId: hrFound.section.id, subId: hrFound.sub.id } : null, standalone: hrStandalone,
      sectionHref: (s) => hrHref(s.subs[0]?.id ?? ''), subHref: (_s, subId) => hrHref(subId),
    });
  }
  function renderHrGroup() {
    const dashActive = location.pathname.startsWith(HR_PATH) && !hrFound;
    return (
      <Box key={HR_PATH}>
        {hrAccess?.keys.has('hr.reports.view') && (
          <ListItemButton selected={dashActive} aria-current={dashActive ? 'page' : undefined} onClick={() => handleNavigate(HR_PATH)} sx={subRowSx(dashActive)}>
            <ListItemIcon sx={navIconSx(19, subIconColor(dashActive))}><DashboardRoundedIcon /></ListItemIcon>
            <ListItemText primary={tNav('humanResourcesDashboard2')} sx={subTextSx(dashActive)} />
            <Box sx={{ width: 18, flexShrink: 0 }} />
          </ListItemButton>
        )}
        {renderHrSections()}
      </Box>
    );
  }
  function renderNestedSections(onPath: boolean, cfg: NestedConfig) {
    const { sections, standalone: siteStandalone } = cfg;
    return sections.map((section, index) => {
      const active = onPath && cfg.current?.sectionId === section.id;
      const toggleKey = `${cfg.key}:${section.id}`;
      const expanded = siteToggles[toggleKey] ?? false;
      const firstOfGroup = Boolean(section.group) && sections[index - 1]?.group !== section.group;
      const accent = SITE_ACCENTS[index % SITE_ACCENTS.length];
      const single = section.subs.length === 1;
      const toggle = () => {
        if (single) { handleNavigate(cfg.subHref(section, section.subs[0].id)); return; }
        setSiteToggles((current) => ({ ...current, [toggleKey]: !expanded }));
        if (!expanded && !active) handleNavigate(cfg.sectionHref(section));
      };
      const subsList = (
        <List disablePadding aria-label={section.label} sx={siteStandalone ? { px: 0.75, py: 0.75, borderTop: `1px solid ${alpha(accent, 0.25)}` } : { mb: 0.6 }}>
          {section.subs.map((sub) => {
            const subActive = active && cfg.current?.subId === sub.id;
            return (
              <ListItemButton
                key={sub.id}
                selected={subActive}
                aria-current={subActive ? 'page' : undefined}
                onClick={() => handleNavigate(cfg.subHref(section, sub.id))}
                sx={{ ...subRowSx(subActive), minHeight: 34 }}
              >
                <ListItemIcon sx={navIconSx(18, subIconColor(subActive))}>{cfg.subIcons?.[sub.id] ?? <SubDot active={subActive} />}</ListItemIcon>
                <ListItemText primary={sub.label} sx={{ ...subTextSx(subActive), '& .MuiListItemText-primary': { ...subTextSx(subActive)['& .MuiListItemText-primary'], fontSize: 12.5 } }} />
              </ListItemButton>
            );
          })}
        </List>
      );
      return (
        <Box key={section.id}>
          {firstOfGroup && cfg.groupLabel && <Typography sx={{ px: NAV_ROW_PX, pt: 1, pb: 0.25, fontSize: 11, fontWeight: 800, letterSpacing: 0.3, color: universityColors.gold }}>{cfg.groupLabel}</Typography>}
          {siteStandalone ? (
            <Box sx={{ mt: 1.25, borderRadius: '16px', overflow: 'hidden', border: `1px solid ${alpha(accent, expanded || active ? 0.45 : 0.22)}`, borderInlineStart: `4px solid ${accent}`, bgcolor: expanded || active ? alpha(accent, 0.07) : 'rgba(255,255,255,0.03)' }}>
              <ListItemButton
                aria-expanded={single ? undefined : expanded}
                aria-current={single && active ? 'page' : undefined}
                onClick={toggle}
                sx={{ ...CARD_HEAD_PAD, minHeight: 48, borderRadius: 0, bgcolor: expanded ? alpha(accent, 0.16) : 'transparent', color: '#FFFFFF', '&:hover': { bgcolor: alpha(accent, 0.2) } }}
              >
                <Box sx={{ width: 34, height: 34, marginInlineEnd: '9px', marginInlineStart: 0, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: alpha(accent, 0.22), color: accent, flexShrink: 0, '& svg': { fontSize: 20 } }}>{cfg.icons[section.id]}</Box>
                <ListItemText primary={section.label} sx={{ '& .MuiListItemText-primary': { fontSize: 14, fontWeight: 800, color: active ? accent : '#FFFFFF' } }} />
                {single ? <Box sx={{ width: 20, flexShrink: 0 }} /> : <ExpandMoreRoundedIcon sx={{ fontSize: 20, color: alpha(accent, 0.8), transform: expanded ? 'none' : CLOSED_ARROW, transition: 'transform .2s' }} />}
              </ListItemButton>
              {!single && <Collapse in={expanded} timeout="auto" unmountOnExit>{subsList}</Collapse>}
            </Box>
          ) : (
            <>
              <ListItemButton
                aria-expanded={single ? undefined : expanded}
                aria-current={single && active ? 'page' : undefined}
                onClick={toggle}
                sx={{ ...subRowSx(false), color: active ? parentActiveColor : 'rgba(255,255,255,0.74)' }}
              >
                <ListItemIcon sx={navIconSx(19, active ? parentActiveColor : subIconColor(false))}>{cfg.icons[section.id]}</ListItemIcon>
                <ListItemText primary={section.label} sx={{ '& .MuiListItemText-primary': { fontSize: 13, fontWeight: active ? 700 : 400, lineHeight: 1.5 } }} />
                {single ? <Box sx={{ width: 18, flexShrink: 0 }} /> : <ExpandMoreRoundedIcon sx={{ fontSize: 18, color: 'rgba(255,255,255,0.5)', transform: expanded ? 'none' : CLOSED_ARROW, transition: 'transform .2s' }} />}
              </ListItemButton>
              {!single && <Collapse in={expanded} timeout="auto" unmountOnExit>{subsList}</Collapse>}
            </>
          )}
        </Box>
      );
    });
  }

  // كل المجموعات مسكّرة افتراضيًا بكل الحسابات، والمستخدم يفتح ما يحتاجه (اختياره يغلب الافتراضي).
  const [groupToggles, setGroupToggles] = useState<Record<string, boolean>>({});
// نفس القاعدة لمجموعات أقسام شؤون الطلاب.
  const [affairsGroupToggles, setAffairsGroupToggles] = useState<Record<string, boolean>>({});

  // أقسام وحدة شؤون الطلاب: «الرئيسية» ثم المجموعات الأربع. nested = داخل بند «شؤون الطلاب» (مدير النظام والمسجّل)، وإلا في أعلى القائمة (موظف الشؤون).
  function renderAffairsSections(sections: ReadonlyArray<{ id: string; label: string }>, onPath: boolean, nested: boolean) {
    const currentSection = sections.find((section) => section.id === currentTab)?.id ?? 'home';
    const sectionButton = (section: { id: string; label: string }, inGroup: boolean) => {
      const active = onPath && currentSection === section.id;
      return (
        <ListItemButton
          key={section.id}
          selected={active}
          aria-current={active ? 'page' : undefined}
          onClick={() => handleNavigate(`/affairs?tab=${section.id}`)}
          sx={subRowSx(active)}
        >
          <ListItemIcon sx={navIconSx(inGroup ? 18 : 19, subIconColor(active))}>{AFFAIRS_SECTION_ICON[section.id]}</ListItemIcon>
          <ListItemText primary={section.label} sx={subTextSx(active)} />
        </ListItemButton>
      );
    };
    const home = sections.find((section) => section.id === 'home');
    return (
      <Box component="div" sx={nested ? undefined : { mt: 0.5 }}>
        {/* داخل بند «شؤون الطلاب» (nested) البند نفسه هو رئيسية الوحدة، فلا نكرر «الرئيسية» */}
        {home && !nested && sectionButton(home, false)}
        {AFFAIRS_SECTION_GROUPS.map((group) => {
          const items = group.ids.map((id) => sections.find((section) => section.id === id)).filter((section): section is { id: string; label: string } => Boolean(section));
          if (!items.length) return null;
          const hasActive = onPath && items.some((section) => section.id === currentSection);
          const open = affairsGroupToggles[group.key] ?? false;
          const accent = AFFAIRS_GROUP_ACCENT[group.key] ?? universityColors.gold;
          return (
            <Box
              key={group.key}
              sx={{
                mt: 1.25, borderRadius: '16px', overflow: 'hidden',
                border: `1px solid ${alpha(accent, open || hasActive ? 0.45 : 0.22)}`,
                borderInlineStart: `4px solid ${accent}`,
                bgcolor: open || hasActive ? alpha(accent, 0.07) : 'rgba(255,255,255,0.03)',
              }}
            >
              <ListItemButton
                onClick={() => setAffairsGroupToggles((current) => ({ ...current, [group.key]: !open }))}
                aria-expanded={open}
                sx={{ ...CARD_HEAD_PAD, minHeight: 48, borderRadius: 0, bgcolor: open ? alpha(accent, 0.16) : 'transparent', color: '#FFFFFF', '&:hover': { bgcolor: alpha(accent, 0.2) } }}
              >
                <Box sx={{ width: 34, height: 34, marginInlineEnd: '9px', marginInlineStart: 0, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: alpha(accent, 0.22), color: accent, flexShrink: 0, '& svg': { fontSize: 20 } }}>{AFFAIRS_GROUP_ICON[group.key]}</Box>
                <ListItemText primary={group.label} sx={{ '& .MuiListItemText-primary': { fontSize: 14, fontWeight: 800, letterSpacing: 0.2, color: hasActive ? accent : '#FFFFFF' } }} />
                <ExpandMoreRoundedIcon sx={{ fontSize: 20, color: alpha(accent, 0.8), transform: open ? 'none' : CLOSED_ARROW, transition: 'transform .2s' }} />
              </ListItemButton>
              <Collapse in={open} timeout="auto" unmountOnExit={false}>
                <List disablePadding aria-label={group.label} sx={{ px: 0.75, py: 0.75, borderTop: `1px solid ${alpha(accent, 0.25)}` }}>
                  {items.map((section) => sectionButton(section, true))}
                </List>
              </Collapse>
            </Box>
          );
        })}
      </Box>
    );
  }

  // البنود المشتركة بين كل الحسابات بترتيب ثابت: الرئيسية أولاً، وحسابي (إعدادات الحساب) في آخر القائمة.
  const commonBottom = COMMON_BOTTOM.map((path) => visibleItems.find((item) => item.path === path)).filter((item): item is NavigationItem => Boolean(item));
  const commonTop = visibleItems.find((item) => item.path === '/dashboard');

  const isSuper = user?.accountType === 'SUPER_ADMIN';
  const searchPages = useMemo(() => visibleItems.filter((item) => inSuperSearch(item.path)).map((item) => ({ label: SUPER_LABELS[item.path] ?? item.label, path: item.path })), [visibleItems]);
  function renderSections(renderItem: (item: NavigationItem) => ReactNode) {
    // موظف الشؤون: الرئيسية ثم المجموعات الأربع مباشرة (بلا بند «شؤون الطلاب» الوسيط).
    if (staffOnly) {
      return (
        <>
          {renderAffairsSections(affairsSectionsFor(canManageAffairs, userRole, isAffairsMember), true, false)}
          {visibleItems.filter((item) => ['/my-hr-requests', '/my-file', '/help-center'].includes(item.path)).map((item) => <Box key={item.path} sx={{ mt: 1 }}>{renderItem(item)}</Box>)}
          {commonBottom.length > 0 && <Box sx={{ mt: 1 }}>{commonBottom.map(renderItem)}</Box>}
        </>
      );
    }
    const groups = isSuper ? SUPER_GROUPS : NAV_GROUPS;
    const grouped = new Set(NAV_GROUPS.flatMap((group) => group.paths));
    const loose = isSuper ? [] : visibleItems.filter((item) => !grouped.has(item.path) && item.path !== '/dashboard' && !COMMON_BOTTOM.includes(item.path));
    return (
      <>
        {commonTop && !isSuper && renderItem(commonTop)}
        {loose.map(renderItem)}
        {helpStandalone && renderHelpSections()}
        {libraryStandalone && renderLibrarySections()}
        {groups.map((group) => {
          const items = group.paths
            .map((path) => visibleItems.find((item) => item.path === path))
            .filter((item): item is NavigationItem => Boolean(item) && !(libraryStandalone && item!.path === LIBRARY_PATH))
            .map((item) => (isSuper && SUPER_LABELS[item.path] ? { ...item, label: SUPER_LABELS[item.path] } : item));
          if (!items.length) return null;
          // محرر الموقع لا يرى من «إدارة النظام» إلا لوحة الموقع: نعرضها مباشرة بلا عنوان مجموعة وسيط.
          if (items.length === 1 && (items[0].path === '/site-admin' || (items[0].path === '/finance' && financeStandalone))) return <Box key={group.key} sx={{ mt: 1 }}>{renderItem(items[0])}</Box>;
          if (group.key === 'help' && helpStandalone) return null;
          if (group.key === 'hr' && hrStandalone) return <Box key={group.key}>{renderHrSections()}</Box>;
          const hasActive = items.some((item) => location.pathname.startsWith(item.path));
          // «الخدمات الذاتية» و«ملفي الوظيفي»: بطاقة تفتح الصفحة مباشرة. وتصير «الطلبات» مجموعة لمن يبتّ أيضاً في طلبات الموظفين.
          const direct = items.length === 1 && ['requests', 'myfile'].includes(group.key) ? items[0] : null;
          // مجموعات مدير النظام الأعلى قليلة: تبقى مجموعة الصفحة الحالية مفتوحة ما لم يغلقها.
          const open = !direct && (groupToggles[group.key] ?? (isSuper && hasActive));
          const accent = NAV_GROUP_ACCENT[group.key] ?? universityColors.gold;
          return (
            <Box
              key={group.key}
              sx={{
                mt: 1.25, borderRadius: '16px', overflow: 'hidden',
                border: `1px solid ${alpha(accent, open || hasActive ? 0.45 : 0.22)}`,
                borderInlineStart: `4px solid ${accent}`,
                bgcolor: open || hasActive ? alpha(accent, 0.07) : 'rgba(255,255,255,0.03)',
              }}
            >
              <ListItemButton
                onClick={() => (direct ? handleNavigate(direct.path) : setGroupToggles((current) => ({ ...current, [group.key]: !open })))}
                aria-expanded={direct ? undefined : open}
                aria-current={direct && hasActive ? 'page' : undefined}
                sx={{
                  ...CARD_HEAD_PAD, minHeight: 48, borderRadius: 0,
                  bgcolor: open ? alpha(accent, 0.16) : 'transparent',
                  color: '#FFFFFF',
                  '&:hover': { bgcolor: alpha(accent, 0.2) },
                }}
              >
                <Box sx={{ width: 34, height: 34, marginInlineEnd: '9px', marginInlineStart: 0, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: alpha(accent, 0.22), color: accent, flexShrink: 0, '& svg': { fontSize: 20 } }}>{direct?.icon ?? NAV_GROUP_ICON[group.key]}</Box>
                <ListItemText primary={direct?.label ?? group.label} sx={{ '& .MuiListItemText-primary': { fontSize: 14, fontWeight: 800, letterSpacing: 0.2, color: hasActive && group.key !== 'finance' ? accent : '#FFFFFF' } }} />
                {direct ? <Box sx={{ width: 20, flexShrink: 0 }} /> : <ExpandMoreRoundedIcon sx={{ fontSize: 20, color: alpha(accent, 0.8), transform: open ? 'none' : CLOSED_ARROW, transition: 'transform .2s' }} />}
              </ListItemButton>
              <Collapse in={open} timeout="auto" unmountOnExit={false}>
                <Box sx={{ px: 0.75, py: 0.75, borderTop: `1px solid ${alpha(accent, 0.25)}` }}>{group.key === 'finance' ? renderFinanceGroup() : items.map((it) => (it.path === HR_PATH ? renderHrGroup() : it.path === HELP_PATH ? renderHelpGroup() : renderItem(it)))}</Box>
              </Collapse>
            </Box>
          );
        })}
        {commonBottom.length > 0 && <Box sx={{ mt: 2 }}>{commonBottom.map(renderItem)}</Box>}
      </>
    );
  }

  // الرئيسية: «لوحة <الدور>» بأيقونة بيت؛ وباقي الصفحات: اسم الصفحة بأيقونتها من القائمة.
  const onDashboard = location.pathname === '/dashboard';
  const hrStandaloneHome = hrStandalone && Boolean(hrAccess?.keys.has('hr.reports.view'));
  const pageTitle = onDashboard && helpStandalone && !hrStandaloneHome
    ? tNav('helpCenter')
    : helpFound ? helpFound.label
    : libraryFound ? libraryFound.label
    : onDashboard && libraryStandalone && !hrStandaloneHome ? tNav('universityLibrary')
    : onDashboard
    ? (user?.accountType === 'SUPER_ADMIN' ? tNav('centralDashboard') : DASHBOARD_TITLES[userRole] ?? tNav('home'))
    : hrStandalone && hrFound ? hrFound.sub.label : (user?.accountType === 'SUPER_ADMIN' && SUPER_LABELS[location.pathname]) || getPageTitle(location.pathname);
  const pageIcon = helpFound ? helpIcon[helpFound.id] : libraryFound ? libraryIcon[libraryFound.id] : onDashboard
    ? <HomeRoundedIcon />
    : hrStandalone && hrFound ? hrSubIcon[hrFound.sub.id] : (navigationItems.find((item) => item.path !== '/dashboard' && location.pathname.startsWith(item.path))?.icon ?? <DashboardRoundedIcon />);

  function handleNavigate(
    path: string,
  ) {
    navigate(path);

    if (isMobile) {
      setMobileOpen(false);
    }
  }

  function handleLogout() {
    logout();

    navigate(
      '/login',
      {
        replace: true,
      },
    );
  }

  const drawerContent = (
    <Box
      sx={{
        height: '100%',

        display: 'flex',

        flexDirection: 'column',

        bgcolor:
          universityColors.navyDark,

        color: '#FFFFFF',

        // زر القائمة في المكتبة يجعل النص يساراً: نعيده بجانب أيقونته.
        '& .MuiListItemText-root': { textAlign: start },
      }}
    >
      <Box
        sx={{
          minHeight: 92,

          display: 'flex',

          alignItems: 'center',

          px: 2.5,

          borderBottom:
            '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <Box
          component="img"
          src="/logo-white.webp"
          alt={tc('almaaliUniversity')}
          sx={{
            width: 58,
            height: 58,

            objectFit: 'contain',

            flexShrink: 0,
          }}
        />

        <Box
          sx={{
            marginInlineStart: 1.5,

            minWidth: 0,
          }}
        >
          <Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.35, color: '#FFFFFF' }}>
            {tNav('almaaliPrivateUniversity')}
          </Typography>
          <Typography dir="ltr" sx={{ mt: 0.3, fontSize: 10.5, fontWeight: 600, letterSpacing: 1.2, color: 'rgba(255,255,255,0.72)', textAlign: start }}>
            ALMAALI UNIVERSITY
          </Typography>
        </Box>
      </Box>

      <Box
        sx={{
          flex: 1,

          overflowY: 'auto',

          px: 1.5,

          py: 2.5,
        }}
      >

        <List disablePadding>
          {renderSections(
            (item) => {
              // «شؤون الطلاب» = رئيسية الوحدة: يتحدد وحده عند الرئيسية، وعند باقي الأقسام يتحدد القسم الفرعي.
              const selected =
                item.path ===
                  '/dashboard'
                  ? location
                    .pathname ===
                  '/dashboard'
                  : item.path === '/affairs'
                    ? location.pathname.startsWith('/affairs') && (!currentTab || currentTab === 'home')
                    : item.path === '/finance'
                      ? location.pathname.startsWith('/finance') && !resolveFinancePath(currentTab)
                    : location.pathname.startsWith(
                      item.path,
                    );

              // صفحة لها أقسام فرعية (عدا «شؤون الطلاب» برئيسيتها): القسم الفرعي هو النشط، والصفحة الأم ذهبية بلا تعبئة.
              const parentOfActive = (selected && !['/affairs', '/finance'].includes(item.path) && Boolean(subSectionsOf(item.path))) || (item.path === '/finance' && !selected && location.pathname.startsWith('/finance'));
              const filled = selected && !parentOfActive;
              const button = (
                <ListItemButton
                  key={item.path}
                  selected={filled}
                  aria-current={filled ? 'page' : undefined}
                  onClick={() => handleNavigate(item.path)}
                  sx={{
                    minHeight: 46,
                    mb: 0.5,
                    px: NAV_ROW_PX,
                    borderRadius: '12px',
                    color: filled ? '#FFFFFF' : parentOfActive ? parentActiveColor : 'rgba(255,255,255,0.86)',
                    '&.Mui-selected': { background: NAV_ACTIVE_FILL, boxShadow: '0 4px 14px rgba(0,0,0,0.18)' },
                    '&.Mui-selected:hover': { background: NAV_ACTIVE_FILL, filter: 'brightness(1.05)' },
                    '&:hover': { bgcolor: NAV_HOVER_BG, color: '#FFFFFF' },
                  }}
                >
                  <ListItemIcon sx={navIconSx(22, filled ? '#FFFFFF' : parentOfActive ? parentActiveColor : 'rgba(255,255,255,0.78)')}>
                    {item.icon}
                  </ListItemIcon>

                  <ListItemText
                    primary={item.label}
                    sx={{ '& .MuiListItemText-primary': { fontSize: 13.5, fontWeight: selected ? 700 : 500 } }}
                  />
                </ListItemButton>
              );

              const subSections = subSectionsOf(item.path);
              if (!subSections) return button;
              // أقسام الوحدة: وسيلة التنقل الرئيسية بين صفحاتها (بدل الشريط الأفقي العلوي)
              const onPath = location.pathname.startsWith(item.path);
              const currentSection = subSections.find((section) => section.id === currentTab)?.id ?? subSections[0].id;
              return (
                <Box key={item.path}>
                  {button}
                  <Collapse in={onPath} timeout="auto" unmountOnExit>
                    <List disablePadding aria-label={tNav('sections', { label: item.label })} sx={{ mb: 0.8 }}>
                      {item.path === '/affairs' ? renderAffairsSections(subSections, onPath, true) : item.path === '/site-admin' ? renderSiteAdminSections(onPath) : item.path === '/finance' ? renderFinanceSections(onPath) : subSections.map((section) => {
                        const active = onPath && currentSection === section.id;
                        return (
                          <ListItemButton
                            key={section.id}
                            selected={active}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => handleNavigate(`${item.path}?tab=${section.id}`)}
                            sx={subRowSx(active)}
                          >
                            <ListItemIcon sx={navIconSx(19, subIconColor(active))}><SubDot active={active} /></ListItemIcon>
                            <ListItemText primary={section.label} sx={subTextSx(active)} />
                          </ListItemButton>
                        );
                      })}
                    </List>
                  </Collapse>
                </Box>
              );
            },
          )}
        </List>
      </Box>

      <Box sx={{ p: 1.5, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <ListItemButton
          onClick={handleLogout}
          sx={{ minHeight: 46, px: NAV_ROW_PX, borderRadius: '12px', color: 'rgba(255,255,255,0.86)', '&:hover': { bgcolor: NAV_HOVER_BG, color: '#FFFFFF' } }}
        >
          <ListItemIcon sx={navIconSx(22, 'rgba(255,255,255,0.78)')}><LogoutRoundedIcon /></ListItemIcon>
          <ListItemText primary={tNav('logOut')} sx={{ '& .MuiListItemText-primary': { fontSize: 13.5, fontWeight: 600 } }} />
        </ListItemButton>
      </Box>
    </Box>
  );

  return (
    <Box
      dir={dir}
      sx={{
        minHeight: '100vh',

        bgcolor:
          universityColors.background,
      }}
    >
      {!isMobile && (
        <Drawer
          variant="permanent"
          anchor={start}
          sx={{
            width:
              DRAWER_WIDTH,

            flexShrink: 0,

            '& .MuiDrawer-paper':
            {
              width:
                DRAWER_WIDTH,

              boxSizing:
                'border-box',

              border: 0,

              right: isRtl ? 0 : 'auto',

              left: isRtl ? 'auto' : 0,
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {isMobile && (
        <Drawer
          variant="temporary"
          anchor={start}
          open={mobileOpen}
          onClose={() =>
            setMobileOpen(false)
          }
          ModalProps={{
            keepMounted: true,
          }}
          sx={{
            '& .MuiDrawer-paper':
            {
              width:
                DRAWER_WIDTH,

              border: 0,
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      <Box
        sx={{
          minHeight: '100vh',

          marginInlineStart: {
            xs: 0,

            md: `${DRAWER_WIDTH}px`,
          },
        }}
      >
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            bgcolor:
              'rgba(255,255,255,0.96)',

            color:
              universityColors.text,

            borderBottom:
              `1px solid ${universityColors.border}`,

            backdropFilter:
              'blur(12px)',
          }}
        >
          <Toolbar
            sx={{
              minHeight: {
                xs: '58px !important',
                sm: '66px !important',
                md: '70px !important',
              },

              px: {
                xs: 1.25,
                sm: 2.5,
                lg: 4,
              },
            }}
          >
            {isMobile && (
              <IconButton
                aria-label={tNav('openTheMainMenu')}
                onClick={() =>
                  setMobileOpen(
                    true,
                  )
                }
                sx={{
                  marginInlineEnd: 1,

                  color:
                    universityColors.navy,
                }}
              >
                <MenuRoundedIcon />
              </IconButton>
            )}

            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Box sx={{ display: 'grid', placeItems: 'center', color: universityColors.navy, '& svg': { fontSize: { xs: 24, md: 28 } } }}>
                {pageIcon}
              </Box>
              <Box sx={{ minWidth: 0, pb: 0.5, borderBottom: `2px solid ${universityColors.gold}` }}>
                <Typography noWrap component="div" sx={{ fontSize: { xs: 15.5, md: 19 }, fontWeight: 800, color: universityColors.navyDark, lineHeight: 1.5 }}>
                  {pageTitle}
                </Typography>
              </Box>
            </Box>

            {user?.accountType === 'SUPER_ADMIN' && <PageSearch pages={searchPages} />}
            {userRole && <NotificationsBell role={userRole} />}

            <Divider
              orientation="vertical"
              flexItem
              sx={{
                mx: 2,

                my: 2,

                display: {
                  xs: 'none',

                  sm: 'block',
                },
              }}
            />

            <ButtonBase
              onClick={(e) => setAccountAnchor(e.currentTarget)}
              aria-label={tNav('accountMenu')}
              aria-haspopup="dialog"
              sx={{ display: 'flex', alignItems: 'center', gap: 1.1, borderRadius: '12px', px: 0.75, py: 0.5, textAlign: start, '&:hover': { bgcolor: universityColors.blueSoft } }}
            >
              <Avatar src={headerPhoto || undefined} sx={{ width: 37, height: 37, bgcolor: universityColors.navy, fontSize: 14, fontWeight: 700 }}>
                {shownName.charAt(0).toUpperCase()}
              </Avatar>
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <Typography noWrap sx={{ maxWidth: 180, fontSize: 12.5, fontWeight: 600, color: universityColors.text }}>{shownName}</Typography>
                <Typography sx={{ fontSize: 10.5, color: universityColors.textSecondary }}>{roleTitle}</Typography>
              </Box>
            </ButtonBase>
            <Popover
              open={Boolean(accountAnchor)}
              anchorEl={accountAnchor}
              onClose={() => setAccountAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: end }}
              transformOrigin={{ vertical: 'top', horizontal: end }}
              slotProps={{ paper: { sx: { mt: 1, width: 340, maxWidth: 'calc(100vw - 24px)', borderRadius: '24px', p: 1.5, bgcolor: '#F1F5FA', boxShadow: '0 12px 40px rgba(5,39,70,0.25)' } } }}
            >
              <Box dir={dir}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <IconButton size="small" aria-label={tc('close')} onClick={() => setAccountAnchor(null)}><CloseRoundedIcon /></IconButton>
                </Box>
                <Box sx={{ bgcolor: '#FFFFFF', borderRadius: '18px', p: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box sx={{ position: 'relative', flexShrink: 0 }}>
                    <Avatar src={headerPhoto || undefined} sx={{ width: 68, height: 68, bgcolor: universityColors.navy, fontSize: 26, fontWeight: 700 }}>{shownName.charAt(0).toUpperCase()}</Avatar>
                    <IconButton
                      size="small" aria-label={tNav('changePhoto')} disabled={photoBusy} onClick={() => photoInput.current?.click()}
                      sx={{ position: 'absolute', bottom: -4, insetInlineEnd: -4, width: 26, height: 26, bgcolor: '#FFFFFF', border: `1px solid ${universityColors.border}`, '&:hover': { bgcolor: universityColors.blueSoft } }}
                    ><EditRoundedIcon sx={{ fontSize: 15 }} /></IconButton>
                    <input
                      ref={photoInput} type="file" accept="image/*" hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setPhotoBusy(true); setPhotoError('');
                        squareAvatar(file).then((b) => accountApi.setAvatar(b)).catch(() => setPhotoError(tNav('thePhotoCouldNotBeUploaded'))).finally(() => setPhotoBusy(false));
                      }}
                    />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 800, color: universityColors.navyDark }}>{shownName}</Typography>
                    <Typography noWrap sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>{roleTitle}</Typography>
                    <Typography noWrap dir="ltr" sx={{ fontSize: 13, color: universityColors.textSecondary, textAlign: start }}>{user?.email}</Typography>
                  </Box>
                </Box>
                {photoError && <Typography sx={{ mt: 0.75, px: 1, fontSize: 12, color: 'error.main' }}>{photoError}</Typography>}
                <Box sx={{ mt: 0.75, bgcolor: '#FFFFFF', borderRadius: '18px', overflow: 'hidden' }}>
                  {[
                    ...(userRole === 'STUDENT' ? [{ label: tNav('viewProfile'), icon: <PersonRoundedIcon />, to: '/student/transcript' }] : []),
                    { label: tNav('securityAndPasswordChange'), icon: <ShieldRoundedIcon />, to: '/account?tab=security' },
                  ].map((row) => (
                    <ListItemButton key={row.to} onClick={() => { setAccountAnchor(null); navigate(row.to); }} sx={{ py: 1.4, px: 2.5, borderBottom: `1px solid ${universityColors.border}` }}>
                      <ListItemIcon sx={{ minWidth: 40, color: universityColors.navy }}>{row.icon}</ListItemIcon>
                      <ListItemText primary={row.label} />
                    </ListItemButton>
                  ))}
                  <ListItemButton onClick={() => { setAccountAnchor(null); handleLogout(); }} sx={{ py: 1.4, px: 2.5 }}>
                    <ListItemIcon sx={{ minWidth: 40, color: 'error.main' }}><LogoutRoundedIcon /></ListItemIcon>
                    <ListItemText primary={tNav('logOut')} sx={{ '& .MuiListItemText-primary': { color: 'error.main', fontWeight: 600 } }} />
                  </ListItemButton>
                </Box>
                <Typography sx={{ mt: 1.25, mb: 0.5, textAlign: 'center', fontSize: 11, color: universityColors.textSecondary }}>{tNav('almaaliPrivateUniversity')}</Typography>
              </Box>
            </Popover>
          </Toolbar>
        </AppBar>

        <Box
          component="main"
          sx={{
            width: '100%',

            p: {
              xs: 1.5,

              sm: 3,

              lg: 4,
            },
            pb: {
              xs: 'calc(24px + env(safe-area-inset-bottom))',
              sm: 4,
            },
          }}
        >
          <Box
            sx={{
              width: '100%',

              maxWidth: 1500,

              mx: 'auto',
            }}
          >
            <SuperGate />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
