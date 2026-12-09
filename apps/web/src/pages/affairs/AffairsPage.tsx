import { useEffect, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import AffairsHomeTab from './AffairsHomeTab';
import AffairsRequestsTab from './AffairsRequestsTab';
import AffairsServicesTab from './AffairsServicesTab';
import AffairsStaffTab from './AffairsStaffTab';
import AffairsOperationsTab from './AffairsOperationsTab';
import AffairsFilesTab from './AffairsFilesTab';
import AffairsReferralsTab from './AffairsReferralsTab';
import AffairsDocumentsTab from './AffairsDocumentsTab';
import AffairsReportsTab from './AffairsReportsTab';
import AffairsSettingsTab from './AffairsSettingsTab';
import AffairsStuckTab from './AffairsStuckTab';
import { getAffairsMe } from '../../api/affairs';
import { AFFAIRS_SECTION_DESCRIPTIONS, affairsSectionsFor } from './affairsSections';
import { PageHeader, WelcomeBanner } from '../../components/dashboard/DashboardKit';
import type { Tone } from '../../theme/theme';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import FolderSharedRoundedIcon from '@mui/icons-material/FolderSharedRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import MiscellaneousServicesRoundedIcon from '@mui/icons-material/MiscellaneousServicesRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import type { ReactNode } from 'react';

// أيقونة ولون كل قسم (نفس أيقونات القائمة الجانبية).
const SECTION_ICON: Record<string, ReactNode> = {
  files: <FolderSharedRoundedIcon />, requests: <AssignmentRoundedIcon />, services: <MiscellaneousServicesRoundedIcon />, documents: <DescriptionRoundedIcon />,
  referrals: <SwapHorizRoundedIcon />, stuck: <ReportProblemRoundedIcon />, staff: <BadgeRoundedIcon />, reports: <QueryStatsRoundedIcon />,
  operations: <HistoryRoundedIcon />, settings: <TuneRoundedIcon />,
};
const SECTION_TONE: Record<string, Tone> = {
  files: 'blue', requests: 'blue', services: 'blue', documents: 'blue', referrals: 'green', stuck: 'red', staff: 'green', reports: 'gold', operations: 'gold', settings: 'gold',
};

export default function AffairsPage() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const [params] = useSearchParams();
  // «المعاملات المتعثرة» لمدير النظام ومدير الوحدة فقط.
  const [canManage, setCanManage] = useState(role === 'SYSTEM_ADMIN');
  const [isStaff, setIsStaff] = useState(role !== 'REGISTRAR');
  useEffect(() => { getAffairsMe().then((me) => { setCanManage(me.canManage); setIsStaff(me.isStaff || role === 'SYSTEM_ADMIN'); }).catch(() => undefined); }, [role]);
  const sections = affairsSectionsFor(canManage, role, isStaff);
  const current = sections.find((s) => s.id === params.get('tab')) ?? sections[0];

  return (
    <Stack spacing={2}>
      {/* التنقل بين الأقسام صار من القائمة الجانبية (تحت «شؤون الطلاب»)، فالعنوان هنا اسم القسم الحالي */}
      {current.id === 'home' ? (
        <WelcomeBanner
          icon={<SupportAgentRoundedIcon />}
          title="مرحبًا بك في لوحة شؤون الطلاب"
          description={role === 'SYSTEM_ADMIN' && AFFAIRS_SECTION_DESCRIPTIONS.home ? AFFAIRS_SECTION_DESCRIPTIONS.home : 'تابع طلبات الطلاب ومعاملاتهم ووثائقهم من مكان واحد.'}
        />
      ) : (
        <PageHeader icon={SECTION_ICON[current.id] ?? <SupportAgentRoundedIcon />} tone={SECTION_TONE[current.id] ?? 'blue'} sx={{ mb: 0 }}>
          <Box>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>{current.label}</Typography>
            {role === 'SYSTEM_ADMIN' && AFFAIRS_SECTION_DESCRIPTIONS[current.id] && (
              <Typography variant="body2" color="text.secondary">{AFFAIRS_SECTION_DESCRIPTIONS[current.id]}</Typography>
            )}
          </Box>
        </PageHeader>
      )}
      <Box>
        {current.id === 'home' && <AffairsHomeTab />}
        {current.id === 'files' && <AffairsFilesTab />}
        {current.id === 'requests' && <AffairsRequestsTab role={role} />}
        {current.id === 'documents' && <AffairsDocumentsTab role={role} />}
        {current.id === 'reports' && <AffairsReportsTab role={role} />}
        {current.id === 'settings' && <AffairsSettingsTab role={role} />}
        {current.id === 'referrals' && <AffairsReferralsTab role={role} />}
        {current.id === 'stuck' && <AffairsStuckTab role={role} />}
        {current.id === 'services' && <AffairsServicesTab role={role} />}
        {current.id === 'staff' && <AffairsStaffTab role={role} />}
        {current.id === 'operations' && <AffairsOperationsTab />}
      </Box>
    </Stack>
  );
}
