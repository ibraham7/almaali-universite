import { tr } from './i18n';
import { lazy, Suspense, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import { PageHead } from '../../components/PageHead';
import { useAuth } from '../../auth/AuthContext';
import { usePerms } from '../../routes/usePerms';
import { hrOnHome } from '../hr-admin/useHrAccess';
import { Busy } from '../hr-admin/HrKit';
import LibraryHome from './LibraryHome';
import { LIBRARY_PATH, libraryHref, librarySectionsFor } from './librarySections';

const Holdings = lazy(() => import('./HoldingsTab'));
const Classify = lazy(() => import('./ClassifyTab'));
const Search = lazy(() => import('./SearchTab'));
const Loans = lazy(() => import('./LoansTab'));
const Requests = lazy(() => import('./RequestsTab'));
const Members = lazy(() => import('./MembersTab'));
const Inventory = lazy(() => import('./InventoryTab'));
const Reports = lazy(() => import('./ReportsTab'));
const Settings = lazy(() => import('./SettingsTab'));
const TAB: Record<string, ReactNode> = { holdings: <Holdings />, classify: <Classify />, search: <Search />, loans: <Loans />, requests: <Requests />, members: <Members />, inventory: <Inventory />, reports: <Reports />, settings: <Settings /> };
// قسم واحد في كل مرة بحسب ?tab=. أقسام موظف المكتبة في قائمته الجانبية، وغيره يتنقل بالتبويبات.
export default function LibraryPage() {
  const can = usePerms(); const { user } = useAuth(); const navigate = useNavigate(); const [params] = useSearchParams(); const sections = librarySectionsFor((k) => can(k)); const cur = sections.find((s) => s.id === params.get('tab')); const inMenu = hrOnHome(user?.role ?? '') && user?.accountType !== 'SUPER_ADMIN';
  return (
    <Box>
      <PageHead icon={<LocalLibraryRoundedIcon />} title={cur?.label ?? tr('universityLibrary')} note={cur?.note ?? tr('keyLibraryStatisticsAndActivity')} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {!inMenu && <Tabs value={cur?.id ?? 'home'} onChange={(_, v: string) => navigate(v === 'home' ? LIBRARY_PATH : libraryHref(v))} variant="scrollable" scrollButtons="auto"><Tab value="home" label={tr('home')} />{sections.map((s) => <Tab key={s.id} value={s.id} label={s.label} />)}</Tabs>}
        {/* المفتاح يعيد بناء القسم عند فتحه من رابط سريع بشروط مختلفة */}
        {cur ? <Suspense fallback={<Busy />}><Box key={params.toString()} sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>{TAB[cur.id]}</Box></Suspense> : <LibraryHome can={can} />}
      </Box>
    </Box>
  );
}
