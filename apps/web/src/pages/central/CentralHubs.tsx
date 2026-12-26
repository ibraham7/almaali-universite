import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Typography } from '@mui/material';
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import GradingRoundedIcon from '@mui/icons-material/GradingRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import ContactSupportRoundedIcon from '@mui/icons-material/ContactSupportRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import MailRoundedIcon from '@mui/icons-material/MailRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { universityColors as C } from '../../theme/theme';
import { Card } from './CentralCard';

type Item = [string, string, string, ReactNode];
const GROUPS: Array<[string, ReactNode, Item[]]> = [
  ['الجامعة', <AccountBalanceRoundedIcon />, [
    ['الإعدادات العامة', 'بيانات الجامعة وقواعد التسجيل', '/settings', <SettingsRoundedIcon />], ['الكليات والأقسام والبرامج', 'الهيكل الأكاديمي للجامعة', '/academic-structure', <AccountTreeRoundedIcon />],
    ['التقويم الجامعي', 'الفصول ومواعيدها وسياساتها', '/academic-calendar', <CalendarMonthRoundedIcon />], ['لوحة الموقع', 'محتوى الموقع العام ووسائطه', '/site-admin', <LanguageRoundedIcon />],
  ]],
  ['الشؤون الأكاديمية والامتحانات', <GradingRoundedIcon />, [
    ['الإعدادات الأكاديمية', 'العبء والمعدلات والسياسات', '/academic-settings', <TuneRoundedIcon />], ['سلّم الدرجات', 'التقديرات وحدودها', '/grade-scale', <GradingRoundedIcon />], ['فترات التسجيل', 'فتح التسجيل وإغلاقه', '/supervisor/registration-periods', <EventAvailableRoundedIcon />],
  ]],
  ['وحدات الخدمة', <GroupsRoundedIcon />, [
    ['شؤون الطلاب', 'الخدمات والمهل والصلاحيات', '/affairs?tab=settings', <GroupsRoundedIcon />], ['تصنيفات الموارد البشرية', 'القوائم المستخدمة في الملفات', '/human-resources?tab=lists', <ViewListRoundedIcon />],
    ['أنواع الإجازات', 'الأرصدة والشروط', '/human-resources?tab=leave-types', <EventNoteRoundedIcon />], ['أنظمة الدوام والعطل', 'أوقات العمل والعطل الرسمية', '/human-resources?tab=schedules', <ScheduleRoundedIcon />], ['الأذكار والتذكيرات', 'ما يظهر للمستخدمين يومياً', '/reminders', <NotificationsActiveRoundedIcon />],
  ]],
];

function Links({ items }: { items: Item[] }) {
  const navigate = useNavigate();
  return (
    <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
      {items.map(([label, hint, to, icon]) => (
        <ButtonBase key={to} onClick={() => navigate(to)} sx={{ display: 'flex', justifyContent: 'flex-start', gap: 1.5, p: 1.75, borderRadius: '12px', fontFamily: 'inherit', textAlign: 'right', border: `1px solid ${C.border}`, '&:hover, &:focus-visible': { borderColor: C.blue, bgcolor: C.softBlue }, '& svg': { color: C.blue, fontSize: 28 } }}>
          {icon}<Box><Typography sx={{ fontWeight: 700, fontSize: 14.5, color: C.navyDark }}>{label}</Typography><Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{hint}</Typography></Box>
        </ButtonBase>
      ))}
    </Box>
  );
}

export function SettingsHubPage() {
  return (
    <Box>
      <PageHeader icon={<TuneRoundedIcon />} tone="navy"><Box><Typography variant="h5">الوحدات والإعدادات</Typography><Typography color="text.secondary">الإعدادات العامة وإعدادات كل وحدة في مكان واحد. كل تعديل يُسجَّل في سجل التدقيق.</Typography></Box></PageHeader>
      <Box sx={{ display: 'grid', gap: 2 }}>{GROUPS.map(([title, icon, items]) => <Card key={title} title={title} icon={icon}><Links items={items} /></Card>)}</Box>
    </Box>
  );
}

export function SupportHubPage() {
  return (
    <Box>
      <PageHeader icon={<SupportAgentRoundedIcon />} tone="navy"><Box><Typography variant="h5">الدعم والمساعدة</Typography><Typography color="text.secondary">طلبات المستخدمين والأدلة التي تساعدهم.</Typography></Box></PageHeader>
      <Card title="الدعم والمساعدة" icon={<ContactSupportRoundedIcon />}><Links items={[
        ['طلبات الدعم', 'المشكلات والاقتراحات والرد عليها', '/support-tickets', <SupportAgentRoundedIcon />], ['رسائل الموقع', 'ما يصل من صفحة التواصل', '/site-admin?tab=messages', <MailRoundedIcon />],
        ['مركز المساعدة', 'أدلة الاستخدام وإدارتها', '/help-center', <AutoStoriesRoundedIcon />], ['دليل الاستخدام', 'الأدلة كما يراها المستخدم', '/guide', <MenuBookRoundedIcon />],
      ]} /></Card>
    </Box>
  );
}
