import { tr } from './i18n';
import { start, tc } from '../../i18n';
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
  [tc('university'), <AccountBalanceRoundedIcon />, [
    [tr('generalSettings'), tr('universityDetailsAndRegistrationRules'), '/settings', <SettingsRoundedIcon />], [tr('collegesDepartmentsAndPrograms'), tr('theUniversitysAcademicStructure'), '/academic-structure', <AccountTreeRoundedIcon />],
    [tr('universityCalendar'), tr('semestersTheirDatesAndPolicies'), '/academic-calendar', <CalendarMonthRoundedIcon />], [tr('websiteDashboard'), tr('publicWebsiteContentAndMedia'), '/site-admin', <LanguageRoundedIcon />],
  ]],
  [tr('academicAffairsAndExams'), <GradingRoundedIcon />, [
    [tr('academicSettings'), tr('loadAveragesAndPolicies'), '/academic-settings', <TuneRoundedIcon />], [tr('gradingScale'), tr('ratingsAndTheirLimits'), '/grade-scale', <GradingRoundedIcon />], [tr('registrationPeriods'), tr('openingAndClosingRegistration'), '/supervisor/registration-periods', <EventAvailableRoundedIcon />],
  ]],
  [tr('serviceUnits'), <GroupsRoundedIcon />, [
    [tr('studentAffairs'), tr('servicesDeadlinesAndPermissions'), '/affairs?tab=settings', <GroupsRoundedIcon />], [tr('humanResourcesClassifications'), tr('listsUsedInTheFiles'), '/human-resources?tab=lists', <ViewListRoundedIcon />],
    [tr('leaveTypes'), tr('balancesAndConditions'), '/human-resources?tab=leave-types', <EventNoteRoundedIcon />], [tr('workSchedulesAndHolidays'), tr('workingHoursAndPublicHolidays'), '/human-resources?tab=schedules', <ScheduleRoundedIcon />], [tr('adhkarAndReminders'), tr('whatUsersSeeEveryDay'), '/reminders', <NotificationsActiveRoundedIcon />],
  ]],
];

function Links({ items }: { items: Item[] }) {
  const navigate = useNavigate();
  return (
    <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
      {items.map(([label, hint, to, icon]) => (
        <ButtonBase key={to} onClick={() => navigate(to)} sx={{ display: 'flex', justifyContent: 'flex-start', gap: 1.5, p: 1.75, borderRadius: '12px', fontFamily: 'inherit', textAlign: start, border: `1px solid ${C.border}`, '&:hover, &:focus-visible': { borderColor: C.blue, bgcolor: C.softBlue }, '& svg': { color: C.blue, fontSize: 28 } }}>
          {icon}<Box><Typography sx={{ fontWeight: 700, fontSize: 14.5, color: C.navyDark }}>{label}</Typography><Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{hint}</Typography></Box>
        </ButtonBase>
      ))}
    </Box>
  );
}

export function SettingsHubPage() {
  return (
    <Box>
      <PageHeader icon={<TuneRoundedIcon />} tone="navy"><Box><Typography variant="h5">{tr('unitsAndSettings')}</Typography><Typography color="text.secondary">{tr('generalSettingsAndEachUnitsSettings')}</Typography></Box></PageHeader>
      <Box sx={{ display: 'grid', gap: 2 }}>{GROUPS.map(([title, icon, items]) => <Card key={title} title={title} icon={icon}><Links items={items} /></Card>)}</Box>
    </Box>
  );
}

export function SupportHubPage() {
  return (
    <Box>
      <PageHeader icon={<SupportAgentRoundedIcon />} tone="navy"><Box><Typography variant="h5">{tr('supportAndHelp')}</Typography><Typography color="text.secondary">{tr('userRequestsAndTheGuidesThat')}</Typography></Box></PageHeader>
      <Card title={tr('supportAndHelp')} icon={<ContactSupportRoundedIcon />}><Links items={[
        [tr('supportRequests'), tr('problemsAndSuggestionsAndReplyingTo'), '/support-tickets', <SupportAgentRoundedIcon />], [tr('websiteMessages'), tr('whatComesFromTheContactPage'), '/site-admin?tab=messages', <MailRoundedIcon />],
        [tr('helpCenter'), tr('userGuidesAndManagingThem'), '/help-center', <AutoStoriesRoundedIcon />], [tr('userGuide'), tr('theGuidesAsUsersSeeThem'), '/guide', <MenuBookRoundedIcon />],
      ]} /></Card>
    </Box>
  );
}
