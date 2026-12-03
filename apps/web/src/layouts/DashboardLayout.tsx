import { canSeeAffairs, isAffairsOnly } from '../auth/affairsStaff';
import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import {
  AppBar,
  Avatar,
  Box,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';

import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ClassRoundedIcon from '@mui/icons-material/ClassRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import DateRangeRoundedIcon from '@mui/icons-material/DateRangeRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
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

import NotificationsBell from '../components/NotificationsBell';
import { getAffairsMe } from '../api/affairs';
import { AFFAIRS_SECTION_GROUPS, affairsSectionsFor } from '../pages/affairs/affairsSections';
import { SITE_ADMIN_GROUP_LABEL, SITE_ADMIN_SECTIONS, resolveSiteAdminPath } from '../pages/site-admin/siteAdminSections';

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

// مجموعات القائمة الجانبية (قابلة للفتح والإغلاق). العناصر خارج أي مجموعة تظهر أولاً.
const NAV_GROUPS: Array<{ key: string; label: string; paths: string[] }> = [
  { key: 'students', label: 'إدارة شؤون الطلاب', paths: ['/students', '/affairs', '/advisor/affairs'] },
  { key: 'academic', label: 'الإدارة الأكاديمية', paths: ['/academic-structure', '/supervisor/study-plan', '/courses', '/supervisor/sections', '/supervisor/registration-periods', '/academic-settings'] },
  { key: 'system', label: 'إدارة النظام', paths: ['/users', '/settings', '/site-admin'] },
  { key: 'support', label: 'التواصل والدعم', paths: ['/support-tickets'] },
  { key: 'audit', label: 'المتابعة والرقابة', paths: ['/audit-logs'] },
];

const navigationItems: NavigationItem[] = [
  {
    label: 'الرئيسية',
    path: '/dashboard',
    icon: <DashboardRoundedIcon />,
    roles: [
      'STUDENT',
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'تسجيل المقررات',
    path: '/student/registration',
    icon: <MenuBookRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: 'جدولي الدراسي',
    path: '/student/schedule',
    icon: <CalendarMonthRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: 'الحالة الأكاديمية',
    path: '/student/academic-status',
    icon: <SchoolRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: 'طلباتي',
    path: '/student/requests',
    icon: <AssignmentRoundedIcon />,
    roles: ['STUDENT'],
  },

  {
    label: 'شؤون الطلاب',
    path: '/affairs',
    icon: <SupportAgentRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF'],
  },

  {
    label: 'شؤون الطلاب (المحالة إليّ)',
    path: '/advisor/affairs',
    icon: <SupportAgentRoundedIcon />,
    roles: ['ADVISOR'],
  },

  {
    label: 'طلبات التسجيل',
    path: '/advisor/registrations',
    icon: (
      <AssignmentTurnedInRoundedIcon />
    ),
    roles: ['ADVISOR'],
  },

  {
    label: 'تسجيل مواد لطالب',
    path: '/advisor/student-registration',
    icon: <AssignmentTurnedInRoundedIcon />,
    roles: ['ADVISOR'],
  },

  {
    label: 'الخطط الدراسية',
    path: '/supervisor/study-plan',
    icon: <AccountTreeRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'الطلاب',
    path: '/students',
    icon: <GroupsRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'المقررات',
    path: '/courses',
    icon: <MenuBookRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'الشعب الدراسية',
    path: '/supervisor/sections',
    icon: <ClassRoundedIcon />,
    roles: [
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'الهيكل الأكاديمي',
    path: '/academic-structure',
    icon: <SchoolRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'الفصول والفترات',
    path:
      '/supervisor/registration-periods',
    icon: <DateRangeRoundedIcon />,
    roles: [
      'ADVISOR',
      'REGISTRAR',
      'SYSTEM_ADMIN',
    ],
  },

  {
    label: 'الإعدادات الأكاديمية',
    path: '/academic-settings',
    icon: <TuneRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN'],
  },

  {
    label: 'سجل العمليات',
    path: '/audit-logs',
    icon: <HistoryRoundedIcon />,
    roles: ['REGISTRAR', 'SYSTEM_ADMIN'],
  },

  {
    label:
      'المستخدمون والصلاحيات',
    path: '/users',
    icon: <PersonRoundedIcon />,
    roles: ['SYSTEM_ADMIN'],
  },

  {
    label: 'لوحة الموقع',
    path: '/site-admin',
    icon: <PublicRoundedIcon />,
    roles: ['SYSTEM_ADMIN', 'SITE_EDITOR'],
  },
  {
    label: 'إعدادات النظام',
    path: '/settings',
    icon: <SettingsRoundedIcon />,
    roles: ['SYSTEM_ADMIN'],
  },
  {
    label: 'المشكلات والاقتراحات',
    path: '/support-tickets',
    icon: <ForumRoundedIcon />,
    roles: ['STUDENT', 'ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN'],
  },
  {
    label: 'الأمان',
    path: '/security',
    icon: <LockOutlinedIcon />,
    roles: ['STUDENT', 'ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF', 'SITE_EDITOR'],
  },
];

function getRoleLabel(
  role?: string,
) {
  switch (role) {
    case 'STUDENT':
      return 'طالب';

    case 'ADVISOR':
      return 'المشرف الأكاديمي';

    case 'REGISTRAR':
      return 'مسجل الجامعة';

    case 'SYSTEM_ADMIN':
      return 'مدير النظام';

    case 'AFFAIRS_STAFF':
      return 'موظف شؤون الطلاب';

    case 'SITE_EDITOR':
      return 'محرر الموقع';

    default:
      return 'مستخدم';
  }
}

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
    'نظام إدارة الجامعة'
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

  // موظف شؤون الطلاب: قائمته بنود الشؤون فقط (بلا بنود المسجّل أو الأكاديمية أو إدارة النظام)، بلا مجموعات.
  const staffOnly = isAffairsOnly(user);

  const visibleItems =
    useMemo(
      () =>
        navigationItems.filter(
          (item) =>
            item.roles.includes(
              userRole,
            ) && (!staffOnly || item.path.startsWith('/affairs')) && (item.path !== '/affairs' || canSeeAffairs(user)),
        ),
      [userRole, staffOnly, user],
    );

  // أقسام شؤون الطلاب بالقائمة الجانبية (المتعثرة لمدير النظام ومدير الوحدة فقط)
  const [canManageAffairs, setCanManageAffairs] = useState(userRole === 'SYSTEM_ADMIN');
  useEffect(() => {
    if (!canSeeAffairs(user)) return;
    getAffairsMe().then((me) => setCanManageAffairs(me.canManage)).catch(() => undefined);
  }, [user]);
  // بنود القائمة التي تتفرع لأقسام (بدل الشريط الأفقي العلوي بصفحاتها): شؤون الطلاب ولوحة الموقع
  const subSectionsOf = (path: string): ReadonlyArray<{ id: string; label: string }> | null => {
    if (path === '/affairs') return affairsSectionsFor(canManageAffairs, userRole);
    if (path === '/site-admin') return SITE_ADMIN_SECTIONS;
    return null;
  };
  const currentTab = new URLSearchParams(location.search).get('tab');

  // الضغط على القسم المفتوح يسكّره (وفتح قسم آخر أو الضغط عليه من جديد يعيد فتحه).
  const [siteCollapsed, setSiteCollapsed] = useState(false);
  // أيقونة دلالية لكل قسم رئيسي في لوحة الموقع.
  const siteSectionIcon: Record<string, ReactNode> = {
    settings: <TextFieldsRoundedIcon />, items: <ViewListRoundedIcon />, academic: <ApartmentRoundedIcon />, news: <NewspaperRoundedIcon />,
    events: <EventRoundedIcon />, research: <BiotechRoundedIcon />, graduates: <WorkspacePremiumRoundedIcon />, campus: <LocalLibraryRoundedIcon />,
    testimonials: <FormatQuoteRoundedIcon />, media: <PermMediaRoundedIcon />, messages: <MarkEmailUnreadRoundedIcon />,
  };
  // لوحة الموقع: أقسام رئيسية (أول ثلاثة تحت عنوان «إدارة المحتوى») يتفرع كل منها لأقسام فرعية تظهر للقسم الحالي.
  function renderSiteAdminSections(onPath: boolean) {
    const params = new URLSearchParams(location.search);
    const { section: currentSite, sub: currentSub } = resolveSiteAdminPath(params.get('tab'), params.get('sub'));
    return SITE_ADMIN_SECTIONS.map((section, index) => {
      const active = onPath && currentSite.id === section.id;
      const expanded = active && !siteCollapsed;
      const firstOfGroup = Boolean(section.group) && SITE_ADMIN_SECTIONS[index - 1]?.group !== section.group;
      return (
        <Box key={section.id}>
          {firstOfGroup && <Typography sx={{ px: 1.5, pt: 0.5, pb: 0.5, fontSize: 11, fontWeight: 800, letterSpacing: 0.3, color: universityColors.gold }}>{SITE_ADMIN_GROUP_LABEL}</Typography>}
          <ListItemButton
            selected={active}
            aria-current={active ? 'page' : undefined}
            aria-expanded={expanded}
            onClick={() => { if (active) { setSiteCollapsed((value) => !value); return; } setSiteCollapsed(false); handleNavigate(`/site-admin?tab=${section.id}`); }}
            sx={{
              minHeight: 38, mb: 0.3, px: 1.5, borderRadius: 2,
              color: active ? '#FFFFFF' : 'rgba(255,255,255,0.8)',
              '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.11)' },
              '&.Mui-selected:hover': { bgcolor: 'rgba(255,255,255,0.14)' },
              '&:hover': { bgcolor: 'rgba(255,255,255,0.07)', color: '#FFFFFF' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 30, color: active ? universityColors.goldLight : 'rgba(255,255,255,0.7)', '& svg': { fontSize: 19 } }}>{siteSectionIcon[section.id]}</ListItemIcon>
            <ListItemText primary={section.label} sx={{ '& .MuiListItemText-primary': { fontSize: 13, fontWeight: active ? 700 : 500, color: active ? universityColors.goldLight : 'inherit' } }} />
            <ExpandMoreRoundedIcon sx={{ fontSize: 18, color: universityColors.gold, transform: expanded ? 'none' : 'rotate(90deg)', transition: 'transform .2s' }} />
          </ListItemButton>
          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <List disablePadding aria-label={section.label} sx={{ mr: 1.25, mb: 0.6, pr: 0.75 }}>
              {section.subs.map((sub) => {
                const subActive = currentSub.id === sub.id;
                return (
                  <ListItemButton
                    key={sub.id}
                    selected={subActive}
                    aria-current={subActive ? 'page' : undefined}
                    onClick={() => handleNavigate(`/site-admin?tab=${section.id}&sub=${sub.id}`)}
                    sx={{
                      minHeight: 34, mb: 0.2, px: 1.5, borderRadius: 2, color: subActive ? '#FFFFFF' : 'rgba(255,255,255,0.7)',
                      '&.Mui-selected': { bgcolor: 'rgba(213,170,85,0.18)' },
                      '&.Mui-selected:hover': { bgcolor: 'rgba(213,170,85,0.22)' },
                      '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', color: '#FFFFFF' },
                    }}
                  >
                    <ListItemText primary={sub.label} sx={{ '& .MuiListItemText-primary': { fontSize: 12.5, fontWeight: subActive ? 700 : 400, lineHeight: 1.45 } }} />
                  </ListItemButton>
                );
              })}
            </List>
          </Collapse>
        </Box>
      );
    });
  }

  // المجموعات مسكّرة افتراضيًا، ما عدا المجموعة اللي فيها الصفحة الحالية. اختيار المستخدم يغلب الافتراضي.
  const [groupToggles, setGroupToggles] = useState<Record<string, boolean>>({});
  // مجموعات أقسام شؤون الطلاب مفتوحة افتراضيًا (اختيار المستخدم يغلب).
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
          sx={{
            minHeight: 38, mb: 0.3, px: 1.5, borderRadius: 2, ...(inGroup ? { pr: 2.5 } : {}),
            color: active ? '#FFFFFF' : 'rgba(255,255,255,0.78)',
            '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.11)' },
            '&.Mui-selected:hover': { bgcolor: 'rgba(255,255,255,0.14)' },
            '&:hover': { bgcolor: 'rgba(255,255,255,0.07)', color: '#FFFFFF' },
          }}
        >
          <ListItemText primary={section.label} sx={{ '& .MuiListItemText-primary': { fontSize: 13, fontWeight: active ? 700 : (inGroup ? 400 : 600), color: active ? universityColors.goldLight : 'inherit' } }} />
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
          const open = affairsGroupToggles[group.key] ?? true;
          return (
            <Box key={group.key} sx={{ mt: 1 }}>
              <ListItemButton
                onClick={() => setAffairsGroupToggles((current) => ({ ...current, [group.key]: !open }))}
                aria-expanded={open}
                sx={{ minHeight: 36, px: 1.5, borderRadius: 2, color: hasActive ? universityColors.goldLight : 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: 'rgba(255,255,255,0.07)' } }}
              >
                <ListItemText primary={group.label} sx={{ '& .MuiListItemText-primary': { fontSize: 13.5, fontWeight: 800 } }} />
                <ExpandMoreRoundedIcon sx={{ fontSize: 20, color: universityColors.gold, transform: open ? 'none' : 'rotate(90deg)', transition: 'transform .2s' }} />
              </ListItemButton>
              <Collapse in={open} timeout="auto" unmountOnExit={false}>
                <List disablePadding aria-label={group.label} sx={{ mr: 1.5, pr: 0.5 }}>
                  {items.map((section) => sectionButton(section, true))}
                </List>
              </Collapse>
            </Box>
          );
        })}
      </Box>
    );
  }

  function renderSections(renderItem: (item: NavigationItem) => ReactNode) {
    // موظف الشؤون: الرئيسية ثم المجموعات الأربع مباشرة (بلا بند «شؤون الطلاب» الوسيط).
    if (staffOnly) return renderAffairsSections(affairsSectionsFor(canManageAffairs, userRole), true, false);
    const grouped = new Set(NAV_GROUPS.flatMap((group) => group.paths));
    const loose = visibleItems.filter((item) => !grouped.has(item.path));
    return (
      <>
        {loose.map(renderItem)}
        {NAV_GROUPS.map((group) => {
          const items = group.paths
            .map((path) => visibleItems.find((item) => item.path === path))
            .filter((item): item is NavigationItem => Boolean(item));
          if (!items.length) return null;
          // محرر الموقع لا يرى من «إدارة النظام» إلا لوحة الموقع: نعرضها مباشرة بلا عنوان مجموعة وسيط.
          if (items.length === 1 && items[0].path === '/site-admin') return <Box key={group.key} sx={{ mt: 1 }}>{renderItem(items[0])}</Box>;
          const hasActive = items.some((item) => location.pathname.startsWith(item.path));
          const open = groupToggles[group.key] ?? hasActive;
          return (
            <Box key={group.key} sx={{ mt: 2 }}>
              <ListItemButton
                onClick={() => setGroupToggles((current) => ({ ...current, [group.key]: !open }))}
                aria-expanded={open}
                sx={{
                  minHeight: 42,
                  mb: 0.5,
                  px: 1.5,
                  borderRadius: 2,
                  bgcolor: 'rgba(255,255,255,0.07)',
                  position: 'relative',
                  '&::before': { content: '""', position: 'absolute', right: 0, top: 10, bottom: 10, width: 3, borderRadius: 10, bgcolor: universityColors.gold },
                  color: '#FFFFFF',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.13)' },
                }}
              >
                <ListItemText primary={group.label} sx={{ '& .MuiListItemText-primary': { fontSize: 14, fontWeight: 800, letterSpacing: 0.2 } }} />
                <ExpandMoreRoundedIcon sx={{ fontSize: 24, color: universityColors.gold, transform: open ? 'none' : 'rotate(90deg)', transition: 'transform .2s' }} />
              </ListItemButton>
              <Collapse in={open} timeout="auto" unmountOnExit={false}>
                <Box sx={{ pr: 1 }}>{items.map(renderItem)}</Box>
              </Collapse>
            </Box>
          );
        })}
      </>
    );
  }

  const pageTitle =
    getPageTitle(
      location.pathname,
    );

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
          alt="جامعة المعالي"
          sx={{
            width: 58,
            height: 58,

            objectFit: 'contain',

            flexShrink: 0,
          }}
        />

        <Box
          sx={{
            mr: 1.5,

            minWidth: 0,
          }}
        >
          <Typography
            sx={{
              fontSize: 17,

              fontWeight: 700,

              lineHeight: 1.4,

              color: '#FFFFFF',
            }}
          >
            جامعة المعالي
          </Typography>

          <Typography
            sx={{
              mt: 0.3,

              fontSize: 11.5,

              color:
                'rgba(255,255,255,0.58)',
            }}
          >
            نظام الإدارة الجامعية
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
        <Typography
          sx={{
            px: 1.5,

            mb: 1,

            fontSize: 11,

            fontWeight: 600,

            color:
              'rgba(255,255,255,0.6)',
          }}
        >
          القائمة الرئيسية
        </Typography>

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
                    : location.pathname.startsWith(
                      item.path,
                    );

              const button = (
                <ListItemButton
                  key={item.path}
                  selected={
                    selected
                  }
                  aria-current={selected ? 'page' : undefined}
                  onClick={() =>
                    handleNavigate(
                      item.path,
                    )
                  }
                  sx={{
                    minHeight: 48,

                    mb: 0.6,

                    px: 1.5,

                    borderRadius: 2.5,

                    color: selected
                      ? '#FFFFFF'
                      : 'rgba(255,255,255,0.86)',

                    position:
                      'relative',

                    '& .MuiListItemIcon-root':
                    {
                      color:
                        selected
                          ? universityColors.gold
                          : 'rgba(255,255,255,0.72)',
                    },

                    '&.Mui-selected':
                    {
                      bgcolor:
                        'rgba(255,255,255,0.09)',
                    },

                    '&.Mui-selected:hover':
                    {
                      bgcolor:
                        'rgba(255,255,255,0.12)',
                    },

                    '&:hover': {
                      bgcolor:
                        'rgba(255,255,255,0.06)',

                      color:
                        '#FFFFFF',
                    },

                    '&::before':
                      selected
                        ? {
                          content:
                            '""',

                          position:
                            'absolute',

                          right: 0,

                          top: 11,

                          bottom: 11,

                          width: 3,

                          borderRadius: 10,

                          bgcolor:
                            universityColors.gold,
                        }
                        : {},
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 40,
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>

                  <ListItemText
                    primary={
                      item.label
                    }
                    sx={{
                      '& .MuiListItemText-primary':
                      {
                        fontSize:
                          13.5,

                        fontWeight:
                          selected
                            ? 600
                            : 400,
                      },
                    }}
                  />

                  {selected && (
                    <ChevronRightRoundedIcon
                      sx={{
                        fontSize:
                          17,

                        color:
                          'rgba(255,255,255,0.4)',

                        transform:
                          'rotate(180deg)',
                      }}
                    />
                  )}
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
                    <List disablePadding aria-label={`أقسام ${item.label}`} sx={item.path === '/affairs' ? { mr: 3.5, mb: 0.8, pr: 0.75, borderRight: '2px solid rgba(213,170,85,0.4)' } : { mr: 2.5, mb: 0.8, pr: 1 }}>
                      {item.path === '/affairs' ? renderAffairsSections(subSections, onPath, true) : item.path === '/site-admin' ? renderSiteAdminSections(onPath) : subSections.map((section) => {
                        const active = onPath && currentSection === section.id;
                        return (
                          <ListItemButton
                            key={section.id}
                            selected={active}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => handleNavigate(`${item.path}?tab=${section.id}`)}
                            sx={{
                              minHeight: 38, mb: 0.3, px: 1.5, borderRadius: 2,
                              color: active ? '#FFFFFF' : 'rgba(255,255,255,0.78)',
                              '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.11)' },
                              '&.Mui-selected:hover': { bgcolor: 'rgba(255,255,255,0.14)' },
                              '&:hover': { bgcolor: 'rgba(255,255,255,0.07)', color: '#FFFFFF' },
                            }}
                          >
                            <ListItemText primary={section.label} sx={{ '& .MuiListItemText-primary': { fontSize: 13, fontWeight: active ? 700 : 400, color: active ? universityColors.goldLight : 'inherit' } }} />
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

      <Box
        sx={{
          p: 1.5,

          borderTop:
            '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <Box
          sx={{
            display: 'flex',

            alignItems: 'center',

            gap: 1.2,

            p: 1.2,

            borderRadius: 2.5,

            bgcolor:
              'rgba(255,255,255,0.045)',
          }}
        >
          <Avatar
            sx={{
              width: 38,

              height: 38,

              bgcolor:
                universityColors.gold,

              color:
                universityColors.navyDark,

              fontSize: 15,

              fontWeight: 700,
            }}
          >
            {user?.email
              ?.charAt(0)
              .toUpperCase() ??
              'U'}
          </Avatar>

          <Box
            sx={{
              flex: 1,

              minWidth: 0,
            }}
          >
            <Typography
              noWrap
              sx={{
                fontSize: 12.5,

                fontWeight: 600,

                color: '#FFFFFF',
              }}
            >
              {user?.email ??
                'المستخدم'}
            </Typography>

            <Typography
              sx={{
                mt: 0.2,

                fontSize: 10.5,

                color:
                  'rgba(255,255,255,0.48)',
              }}
            >
              {getRoleLabel(
                user?.role,
              )}
            </Typography>
          </Box>

          <Tooltip title="تسجيل الخروج">
            <IconButton
              onClick={
                handleLogout
              }
              size="small"
              sx={{
                color:
                  'rgba(255,255,255,0.55)',

                '&:hover': {
                  color:
                    '#FFFFFF',

                  bgcolor:
                    'rgba(255,255,255,0.08)',
                },
              }}
            >
              <LogoutRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box
      dir="rtl"
      sx={{
        minHeight: '100vh',

        bgcolor:
          universityColors.background,
      }}
    >
      {!isMobile && (
        <Drawer
          variant="permanent"
          anchor="right"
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

              right: 0,

              left: 'auto',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {isMobile && (
        <Drawer
          variant="temporary"
          anchor="right"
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

          mr: {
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
                aria-label="فتح القائمة الرئيسية"
                onClick={() =>
                  setMobileOpen(
                    true,
                  )
                }
                sx={{
                  ml: 1,

                  color:
                    universityColors.navy,
                }}
              >
                <MenuRoundedIcon />
              </IconButton>
            )}

            <Box
              sx={{
                flex: 1,
              }}
            >
              <Typography
                sx={{
                  fontSize: {
                    xs: 17,

                    md: 19,
                  },

                  fontWeight: 700,

                  color:
                    universityColors.navyDark,
                }}
              >
                {pageTitle}
              </Typography>

              <Typography
                sx={{
                  display: {
                    xs: 'none',

                    sm: 'block',
                  },

                  mt: 0.2,

                  fontSize: 11.5,

                  color:
                    universityColors.textSecondary,
                }}
              >
                جامعة المعالي · نظام
                الإدارة الجامعية
              </Typography>
            </Box>

            {['STUDENT', 'REGISTRAR', 'SYSTEM_ADMIN', 'AFFAIRS_STAFF', 'ADVISOR'].includes(userRole) && <NotificationsBell role={userRole} />}

            <Tooltip title="تسجيل الخروج">
              <IconButton
                aria-label="تسجيل الخروج"
                onClick={handleLogout}
                sx={{
                  width: 40,

                  height: 40,

                  border:
                    `1px solid ${universityColors.border}`,

                  color:
                    universityColors.navy,

                  bgcolor:
                    '#FFFFFF',
                }}
              >
                <LogoutRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>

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

            <Box
              sx={{
                display: {
                  xs: 'none',

                  sm: 'flex',
                },

                alignItems:
                  'center',

                gap: 1.1,
              }}
            >
              <Avatar
                sx={{
                  width: 37,

                  height: 37,

                  bgcolor:
                    universityColors.navy,

                  fontSize: 14,

                  fontWeight: 700,
                }}
              >
                {user?.email
                  ?.charAt(0)
                  .toUpperCase() ??
                  'U'}
              </Avatar>

              <Box>
                <Typography
                  noWrap
                  sx={{
                    maxWidth: 180,

                    fontSize:
                      12.5,

                    fontWeight:
                      600,

                    color:
                      universityColors.text,
                  }}
                >
                  {user?.email ??
                    'المستخدم'}
                </Typography>

                <Typography
                  sx={{
                    fontSize:
                      10.5,

                    color:
                      universityColors.textSecondary,
                  }}
                >
                  {getRoleLabel(
                    user?.role,
                  )}
                </Typography>
              </Box>
            </Box>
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
            <Outlet />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
