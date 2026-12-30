import { tr } from './i18n';
import { dir } from '../../i18n';
import { useState } from 'react';
import { Box, Tab, Tabs } from '@mui/material';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { Bar, Busy } from '../hr-admin/HrKit';
import ArchiveTab from './followup/ArchiveTab';
import IssueTab from './followup/IssueTab';
import TemplateTab from './followup/TemplateTab';
import TermPick from './followup/TermPick';
import { BASE, LETTER_PERMS, type GateContext, type Term } from './followup/followupApi';

// خطابات تكليف المدرّسين بإعداد الأسئلة: إصدار من بيانات المنظومة، وأرشيف، وقالب معتمد.
export default function ExamLettersPage() {
  const { perms, admin } = useOutletContext<GateContext>(); const can = (k: string) => admin || Boolean(perms?.has(k)); const [params, setParams] = useSearchParams(); const [tick, setTick] = useState(0); const [pick, setPick] = useState<{ year: string; termId: string } | null>(null);
  const { data: terms, err } = useApi<Term[]>(`${BASE}/terms`);
  const tabs: Array<[string, string]> = [...(can(LETTER_PERMS.create) ? [['issue', tr('issueLetters')] as [string, string]] : []), ['archive', tr('letterArchive')], ...(can(LETTER_PERMS.create) || can(LETTER_PERMS.template) ? [['template', tr('approvedTemplate')] as [string, string]] : [])];
  const tab = tabs.find(([k]) => k === params.get('tab'))?.[0] ?? tabs[0][0]; const term = terms?.find((t) => t.id === pick?.termId) ?? terms?.find((t) => t.current) ?? terms?.[0];
  return (
    <Box dir={dir}>
      <WelcomeBanner title={tr('assignmentLetters')} description={tr('issueTheLettersAssigningInstructorsTo')} icon={<DescriptionRoundedIcon />} />
      {err && <Alert inline severity="error">{err}</Alert>}{!terms && !err && <Busy />}
      {terms && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Bar>
            <Tabs value={tab} onChange={(_, v: string) => setParams({ tab: v }, { replace: true })} variant="scrollable" allowScrollButtonsMobile sx={{ flex: 1, minWidth: 0 }}>{tabs.map(([k, l]) => <Tab key={k} value={k} label={l} sx={{ fontWeight: 700 }} />)}</Tabs>
            {tab !== 'template' && term && <TermPick terms={terms} year={term.yearLabel} termId={term.id} onChange={(year, termId) => setPick({ year, termId })} />}
          </Bar>
          {tab === 'template' ? <TemplateTab canUpload={can(LETTER_PERMS.template)} /> : !term ? <Alert inline severity="info">{tr('thereIsNoUniversityTermYet')}</Alert>
            : tab === 'issue' ? <IssueTab key={term.id} term={term} onIssued={() => setTick((n) => n + 1)} /> : <ArchiveTab key={term.id} termId={term.id} tick={tick} />}
        </Box>
      )}
    </Box>
  );
}
