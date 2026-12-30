import { tr } from './i18n';
import { type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { useApi } from '../../api/useApi';
import { Busy } from '../hr-admin/HrKit';
import SurveysPanel from '../surveys/QualityPage';
import ComplaintsTab from './ComplaintsTab';
import CyclesTab from './CyclesTab';
import DashboardTab from './DashboardTab';
import DocumentsTab from './DocumentsTab';
import ImproveTab from './ImproveTab';
import PlanTab from './PlanTab';
import ReportsTab, { RegisterTab } from './ReportsTab';
import StandardsTab, { UnitsTab } from './StandardsTab';
import type { Options } from './qualityApi';
import { useQualityAccess } from './useQualityAccess';

const OFFICE = ['quality.office.view', 'quality.planning.manage', 'quality.standards.manage', 'quality.evaluations.manage', 'quality.review.update', 'quality.approval.approve', 'quality.improvement.manage'];
const TABS: Array<[string, string, string[]]> = [
  ['home', tr('mainDashboard'), OFFICE], ['plan', tr('planningAndPerformance'), OFFICE], ['cycles', tr('unitAssessment'), OFFICE], ['standards', tr('standards'), OFFICE], ['documents', tr('evidenceAndDocuments'), OFFICE], ['improve', tr('continuousImprovement2'), OFFICE],
  ['surveys', tr('surveys'), ['quality.surveys.manage', 'quality.results.view']], ['complaints', tr('complaintsAndSuggestions'), ['quality.complaints.manage']], ['reports', tr('reports'), OFFICE], ['register', tr('qualityLog'), OFFICE], ['units', tr('units'), OFFICE],
];

// مكتب ضمان الجودة. كل قسم يظهر لمن يملك صلاحيته.
export default function QualityOfficePage() {
  const [params, setParams] = useSearchParams(); const access = useQualityAccess(); const tabs = TABS.filter(([, , keys]) => keys.some((k) => access?.keys.has(k))); const tab = tabs.find(([k]) => k === params.get('tab'))?.[0] ?? tabs[0]?.[0] ?? '';
  const { data: o, err, reload } = useApi<Options>(access && tab && tab !== 'surveys' ? '/quality/options' : null);
  if (!access) return <Busy />; if (!tabs.length) return <Alert inline severity="info">{tr('youDoNotHavePermissionFor')}</Alert>;
  const go = (p: Record<string, string>) => setParams({ tab, ...p });
  const view = (): ReactNode => {
    if (tab === 'surveys') return <SurveysPanel />; if (err && !o) return <Alert inline severity="error">{err}</Alert>; if (!o) return <Busy />;
    switch (tab) {
      case 'plan': return <PlanTab o={o} />; case 'cycles': return <CyclesTab o={o} params={params} go={go} />; case 'standards': return <StandardsTab o={o} />; case 'documents': return <DocumentsTab o={o} status={params.get('status') ?? ''} />; case 'improve': return <ImproveTab o={o} />;
      case 'complaints': return <ComplaintsTab o={o} id={params.get('c')} onOpen={(c) => go(c ? { c } : {})} />; case 'reports': return <ReportsTab />; case 'register': return <RegisterTab o={o} />; case 'units': return <UnitsTab o={o} onChanged={reload} />; default: return <DashboardTab go={go} />;
    }
  };
  return (
    <Box>
      <PageHead icon={<VerifiedRoundedIcon />} title={tr('qualityAssuranceOffice')} note={tr('unitAssessmentStandardsEvidenceAndImprovement')} />
      <Tabs value={tab} onChange={(_, t: string) => setParams({ tab: t })} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile sx={{ mb: 2, '& .MuiTab-root': { minWidth: 0, px: { xs: 1.5, lg: 1.1 }, fontSize: { lg: 13 } } }}>{tabs.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs>
      <Box key={tab} sx={{ '& td:first-of-type': { minWidth: 150 } }}>{view()}</Box>
    </Box>
  );
}
