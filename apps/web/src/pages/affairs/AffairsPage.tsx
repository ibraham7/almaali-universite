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

export default function AffairsPage() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const [params] = useSearchParams();
  // «المعاملات المتعثرة» لمدير النظام ومدير الوحدة فقط.
  const [canManage, setCanManage] = useState(role === 'SYSTEM_ADMIN');
  useEffect(() => { getAffairsMe().then((me) => setCanManage(me.canManage)).catch(() => undefined); }, []);
  const sections = affairsSectionsFor(canManage, role);
  const current = sections.find((s) => s.id === params.get('tab')) ?? sections[0];

  return (
    <Stack spacing={2}>
      {/* التنقل بين الأقسام صار من القائمة الجانبية (تحت «شؤون الطلاب»)، فالعنوان هنا اسم القسم الحالي */}
      <Box>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>{current.label}</Typography>
        {role === 'SYSTEM_ADMIN' && AFFAIRS_SECTION_DESCRIPTIONS[current.id] && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{AFFAIRS_SECTION_DESCRIPTIONS[current.id]}</Typography>
        )}
      </Box>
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
