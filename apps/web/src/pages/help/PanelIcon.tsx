import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import ClassRoundedIcon from '@mui/icons-material/ClassRounded';
import DashboardCustomizeRoundedIcon from '@mui/icons-material/DashboardCustomizeRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import MailRoundedIcon from '@mui/icons-material/MailRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import MiscellaneousServicesRoundedIcon from '@mui/icons-material/MiscellaneousServicesRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import WarehouseRoundedIcon from '@mui/icons-material/WarehouseRounded';
import { TONES } from '../../theme/theme';

const ICONS: Record<string, ReactNode> = {
  student: <SchoolRoundedIcon />, advisor: <AssignmentTurnedInRoundedIcon />, affairs: <GroupsRoundedIcon />, registry: <AccountTreeRoundedIcon />, academic: <AssignmentRoundedIcon />, calendar: <EventNoteRoundedIcon />, scheduling: <CalendarMonthRoundedIcon />,
  teaching: <ClassRoundedIcon />, exams: <AssessmentRoundedIcon />, finance: <PaymentsRoundedIcon />, hr: <BadgeRoundedIcon />, requests: <AccountBalanceWalletRoundedIcon />, letters: <MailRoundedIcon />, services: <MiscellaneousServicesRoundedIcon />,
  library: <LocalLibraryRoundedIcon />, stores: <WarehouseRoundedIcon />, quality: <VerifiedRoundedIcon />, reminders: <NotificationsActiveRoundedIcon />, insights: <QueryStatsRoundedIcon />, site: <PublicRoundedIcon />, admin: <AdminPanelSettingsRoundedIcon />,
  help: <MenuBookRoundedIcon />, account: <PersonRoundedIcon />,
};
// أيقونة اللوحة؛ والوحدة المكتشفة حديثاً بأيقونة عامة.
export const PanelIcon = ({ panel, size = 44 }: { panel: string; size?: number }) => (
  <Box aria-hidden sx={{ flexShrink: 0, width: size, height: size, borderRadius: '12px', display: 'grid', placeItems: 'center', bgcolor: TONES.blue.soft, color: TONES.blue.main, '& svg': { fontSize: Math.round(size * 0.58) } }}>{ICONS[panel] ?? <DashboardCustomizeRoundedIcon />}</Box>
);
