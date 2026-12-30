import { tr } from './i18n';
import { dir, tc } from '../../i18n';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, CircularProgress, InputAdornment, TextField, Typography } from '@mui/material';
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded';
import DashboardCustomizeRoundedIcon from '@mui/icons-material/DashboardCustomizeRounded';
import DonutLargeRoundedIcon from '@mui/icons-material/DonutLargeRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import LibraryBooksRoundedIcon from '@mui/icons-material/LibraryBooksRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import RateReviewRoundedIcon from '@mui/icons-material/RateReviewRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { activityTime } from '../../components/dashboard/activityTime';
import { ActivityRow, Panel, PanelEmpty, StatRow, StatTile, WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors as C } from '../../theme/theme';
import { actionLabel, subjectOf } from '../supervisor/auditLabels';
import { PanelIcon } from './PanelIcon';
import { StateChip } from './StateChip';
import { HELP_PATH } from './helpSections';
import type { Overview, PanelState } from './helpApi';

const COLOR: Record<PanelState, string> = { DONE: TONES.green.main, PROGRESS: '#D9A441', NONE: '#A9B6C4' };
const tab = (id: string) => `${HELP_PATH}?tab=${id}`;

// حلقة نسبة الاكتمال: قوس لكل حالة، والنسبة في الوسط.
function Donut({ parts, percent }: { parts: Array<{ state: PanelState; count: number }>; percent: number }) {
  const total = parts.reduce((n, p) => n + p.count, 0) || 1; const R = 54; const L = 2 * Math.PI * R;
  const arcs = parts.map((p, i) => ({ ...p, len: (p.count / total) * L, from: (parts.slice(0, i).reduce((n, x) => n + x.count, 0) / total) * L })).filter((a) => a.len > 0);
  return (
    <Box sx={{ position: 'relative', width: 150, height: 150, flexShrink: 0 }}>
      <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={tr('complete', { percent })} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="#EDF1F5" strokeWidth="15" />
        {arcs.map((a) => <circle key={a.state} cx="70" cy="70" r={R} fill="none" stroke={COLOR[a.state]} strokeWidth="15" strokeDasharray={`${Math.max(0, a.len - (arcs.length > 1 ? 2 : 0))} ${L}`} strokeDashoffset={-a.from} />)}
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}><Typography sx={{ fontSize: 26, fontWeight: 800, color: C.navyDark, lineHeight: 1.1 }}>{percent}%</Typography><Typography sx={{ fontSize: 11, color: C.textSecondary }}>{tr('completionRate')}</Typography></Box>
    </Box>
  );
}

// رئيسية مسؤول التوثيق: بقالب اللوحات نفسه، وأرقامها من الأدلة واللوحات الفعلية.
export default function HelpHome({ children }: { children?: ReactNode }) {
  const navigate = useNavigate(); const { data: d, err } = useApi<Overview>('/help-center/overview'); const [q, setQ] = useState('');
  const go = (path: string) => () => { void navigate(path); };
  const alertPanels = d?.panels.filter((p) => p.newPages.length || p.state === 'NONE') ?? [];
  const shown = d ? [...alertPanels, ...d.panels.filter((p) => !alertPanels.includes(p))].slice(0, 12) : [];
  return (
    <Box dir={dir}>
      <WelcomeBanner title={tr('documentationAndHelpCenter')} description={tr('fullManagementOfUserGuidesFor')} icon={<AutoStoriesRoundedIcon />}>
        <Box component="form" onSubmit={(e) => { e.preventDefault(); void navigate(`${tab('topics')}&q=${encodeURIComponent(q.trim())}`); }}>
          <TextField size="small" fullWidth placeholder={tr('searchForAGuideDashboardOr')} value={q} onChange={(e) => setQ(e.target.value)} sx={{ bgcolor: '#FFFFFF', borderRadius: '10px' }} slotProps={{ htmlInput: { 'aria-label': tr('searchTheGuides') }, input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
        </Box>
      </WelcomeBanner>
      {children}
      {err && <Alert inline severity="error">{err}</Alert>}
      {!d ? !err && <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box> : (
        <>
          <StatRow>
            <StatTile label={tr('documentedDashboards')} value={d.documented} hint={tr('ofAllDashboards', { v0: d.total ? Math.round((d.documented / d.total) * 100) : 0 })} icon={<DashboardCustomizeRoundedIcon />} tone="blue" to={tab('panels')} />
            <StatTile label={tr('availableGuides')} value={d.guides} hint={d.drafts ? tr('waitingToBePublished', { drafts: d.drafts }) : tr('allChangesArePublished')} icon={<MenuBookRoundedIcon />} tone="gold" to={tab('guides')} />
            <StatTile label={tr('topicsAndExplanations3')} value={d.topics} hint={tc('showDetails')} icon={<LibraryBooksRoundedIcon />} tone="green" to={tab('topics')} />
            <StatTile label={tr('updateRequests2')} value={d.openRequests} hint={d.newRequests ? tr('new2', { newRequests: d.newRequests }) : tr('thereAreNoNewRequests')} icon={<RateReviewRoundedIcon />} tone={d.newRequests ? 'red' : 'navy'} to={tab('requests')} />
          </StatRow>
          <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, mb: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' } }}>
            <Panel title={tr('systemDashboards')} icon={<DashboardCustomizeRoundedIcon />} action={{ to: tab('panels') }}>
              <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' } }}>
                {shown.map((p) => (
                  <ButtonBase key={p.key} onClick={go(`${tab('panels')}&panel=${p.key}`)} sx={{ display: 'flex', flexDirection: 'column', gap: 0.9, p: 1.5, borderRadius: '12px', border: `1px solid ${C.border}`, fontFamily: 'inherit', '&:hover': { bgcolor: '#F6F8FB' } }}>
                    <PanelIcon panel={p.key} /><Typography sx={{ fontSize: 13, fontWeight: 700, color: C.navyDark, textAlign: 'center', lineHeight: 1.5 }}>{p.label}</Typography><StateChip state={p.state} percent={p.percent} />
                  </ButtonBase>
                ))}
              </Box>
            </Panel>
            <Panel title={tr('documentationStatusInTheSystem')} icon={<DonutLargeRoundedIcon />} action={{ label: tc('showDetails'), to: tab('panels') }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, flexWrap: 'wrap', height: '100%' }}>
                <Donut percent={d.percent} parts={[{ state: 'DONE', count: d.documented }, { state: 'PROGRESS', count: d.progress }, { state: 'NONE', count: d.none }]} />
                <Box sx={{ display: 'grid', gap: 1.25 }}>
                  {([[tr('fullyDocumented'), d.documented, 'DONE'], [tr('beingDocumented'), d.progress, 'PROGRESS'], [tr('notDocumented'), d.none, 'NONE']] as Array<[string, number, PanelState]>).map(([l, n, s]) => <Box key={s} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Box sx={{ width: 11, height: 11, borderRadius: '50%', bgcolor: COLOR[s] }} /><Typography sx={{ fontSize: 13, flex: 1 }}>{l}</Typography><Typography sx={{ fontSize: 14, fontWeight: 800 }}>{n}</Typography></Box>)}
                </Box>
              </Box>
            </Panel>
          </Box>
          <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' } }}>
            <Panel title={tr('latestUpdates')} icon={<HistoryRoundedIcon />} action={{ label: tr('versionHistory'), to: tab('versions') }}>
              {d.updates.map((u) => { const name = subjectOf(u.details); return <ActivityRow key={u.id} icon={<EditRoundedIcon />} title={`${actionLabel(u.action)}${name ? `: ${name}` : ''}`} time={activityTime(u.createdAt)} />; })}
              {!d.updates.length && <PanelEmpty text={tr('thereAreNoChangesYetEverything')} />}
            </Panel>
            <Panel title={tr('startNowAndExploreTheHelp')} icon={<AutoStoriesRoundedIcon />}>
              <Typography sx={{ fontSize: 13.5, lineHeight: 2, color: C.text, mb: 1.5 }}>{tr('youCanBrowseTheAvailableGuides')}</Typography>
              <Button variant="contained" startIcon={<MenuBookRoundedIcon />} onClick={go(tab('guides'))}>{tr('browseTheGuides')}</Button>
            </Panel>
          </Box>
        </>
      )}
    </Box>
  );
}
