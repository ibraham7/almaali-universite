import { tr } from './i18n';
import { end, start, tc } from '../../i18n';
import { NextArrowIcon } from '../../components/directionIcons';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Paper, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import PieChartRoundedIcon from '@mui/icons-material/PieChartRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded';
import WidgetsRoundedIcon from '@mui/icons-material/WidgetsRounded';
import Alert from '../../components/FeedbackAlert';
import { siteMediaUrl, useSiteContent } from '../../api/site';
import { useApi } from '../../api/useApi';
import { activityTime } from '../../components/dashboard/activityTime';
import { universityColors as C } from '../../theme/theme';
import TodayReminder from '../reminders/TodayReminder';
import { actionLabel } from '../supervisor/auditLabels';
import { AlertsDialog } from './CentralDialogs';
import { Card } from './CentralCard';
import { MODULES, nf, PALETTE, type CentralData } from './centralLabels';
import UsageChart from './UsageChart';

const REFRESH_MS = 5 * 60_000;

function Hero({ at, onRefresh }: { at?: string; onRefresh: () => void }) {
  const { content } = useSiteContent(); const image = siteMediaUrl(content?.settings?.heroImageId) || '/exams-banner.webp';
  return (
    <Paper elevation={0} sx={{ position: 'relative', overflow: 'hidden', borderRadius: '16px', minHeight: { xs: 104, md: 140 }, mb: 2, display: 'flex', alignItems: 'center', bgcolor: C.navyDark, color: '#fff' }}>
      <Box aria-hidden sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', insetBlock: 0, insetInlineEnd: 0, width: '60%', backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      <Box component="svg" aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', insetBlock: 0, insetInlineStart: 0, width: { md: '66%', xl: '60%' }, height: '100%' }}>
        <path d="M0 100 C16 86 14 22 34 0 H100 V100 Z" fill={C.gold} /><path d="M3 100 C19 86 17 22 37 0 H100 V100 Z" fill={C.navyDark} />
      </Box>
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.25 }, px: { xs: 2, md: 4 }, py: 2 }}>
        <BarChartRoundedIcon sx={{ fontSize: { xs: 42, md: 62 }, color: C.gold }} />
        <Box><Typography component="h1" sx={{ fontSize: { xs: 17, md: 25 }, fontWeight: 800, lineHeight: 1.5 }}>{tr('welcomeToTheCentralDashboard')}</Typography><Typography sx={{ fontSize: { xs: 12.5, md: 15 }, opacity: 0.9 }}>{tr('aFullViewOfTheSystems')}</Typography></Box>
      </Box>
      <ButtonBase onClick={onRefresh} aria-label={tr('refreshTheNumbers')} sx={{ position: 'absolute', insetInlineEnd: 14, bottom: 14, display: { xs: 'none', md: 'flex' }, gap: 1, px: 1.5, py: 0.75, borderRadius: '12px', fontFamily: 'inherit', color: C.navyDark, bgcolor: 'rgba(255,255,255,0.9)' }}>
        <RefreshRoundedIcon fontSize="small" /><Box sx={{ textAlign: start }}><Typography sx={{ fontSize: 11.5, fontWeight: 700 }}>{tr('lastUpdated')}</Typography><Typography sx={{ fontSize: 11.5 }}>{at ? activityTime(at) : '…'}</Typography></Box>
      </ButtonBase>
    </Paper>
  );
}

function Kpi({ value, label, hint, color, soft, icon, onClick, id }: { value: ReactNode; label: string; hint: ReactNode; color: string; soft: string; icon: ReactNode; onClick: () => void; id: string }) {
  return (
    <ButtonBase onClick={onClick} sx={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, p: { xs: 1.5, xl: 2 }, borderRadius: '16px', textAlign: start, fontFamily: 'inherit', bgcolor: soft, border: `1px solid ${color}33`, transition: 'box-shadow .2s', '&:hover, &:focus-visible': { boxShadow: `0 6px 18px ${color}2E` } }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography data-testid={`central-${id}`} component="div" sx={{ fontSize: { xs: 23, md: 28 }, fontWeight: 800, lineHeight: 1.3, color: C.navyDark }}>{value}</Typography>
        <Typography sx={{ fontSize: { xs: 12.5, md: 13.5 }, fontWeight: 700, color: C.navyDark }}>{label}</Typography>
        <Typography component="div" sx={{ fontSize: { xs: 11, md: 12 }, color: C.text }}>{hint}</Typography>
      </Box>
      <Box sx={{ flexShrink: 0, width: { xs: 40, xl: 54 }, height: { xs: 40, xl: 54 }, borderRadius: '50%', display: 'grid', placeItems: 'center', color, bgcolor: `${color}22`, '& svg': { fontSize: { xs: 24, xl: 32 } } }}>{icon}</Box>
    </ButtonBase>
  );
}

function Ring({ value, ratio, label, color, tip, hint, to }: { value: string; ratio: number | null; label: string; color: string; tip: string; hint: string; to: string }) {
  const navigate = useNavigate(); const R = 42; const len = 2 * Math.PI * R;
  return (
    <Tooltip title={tip}>
      <ButtonBase onClick={() => navigate(to)} sx={{ display: 'block', textAlign: 'center', minWidth: 0, borderRadius: '12px', p: 0.5, fontFamily: 'inherit', '&:hover': { bgcolor: C.softBlue } }}>
        <Box component="svg" viewBox="0 0 100 100" role="img" aria-label={`${label}: ${value}. ${tip}`} sx={{ width: '100%', maxWidth: 108 }}>
          <circle cx="50" cy="50" r={R} fill="none" stroke={color} strokeOpacity="0.18" strokeWidth="7" />
          {ratio ? <circle cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(len * ratio) / 100} ${len}`} transform="rotate(-90 50 50)" /> : null}
          <text x="50" y="56" textAnchor="middle" fontSize={value.length > 6 ? 13 : 18} fontWeight="800" fill={C.navyDark}>{value}</text>
        </Box>
        <Typography sx={{ fontSize: { xs: 11.5, md: 12.5 }, fontWeight: 700, color: C.navyDark, lineHeight: 1.5 }}>{label}</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 11, lineHeight: 1.6 }}>{hint}</Typography>
      </ButtonBase>
    </Tooltip>
  );
}

function Rings({ d }: { d: CentralData }) {
  const k = d.kpi; const s = k.satisfaction; const from = k.since ? new Intl.DateTimeFormat('en-GB').format(new Date(k.since)) : '';
  const ms = k.responseMs; const pc = (v: number | null) => (v === null ? '—' : `${v}%`);
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))', lg: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' }, gap: 1.25, height: '100%', alignContent: 'center', alignItems: 'start' }}>
      <Ring value={pc(k.onTime === null ? null : Math.round((k.onTime / Math.max(1, k.onTimeOf)) * 1000) / 10)} ratio={k.onTimeOf ? (k.onTime! / k.onTimeOf) * 100 : null} to="/central/modules/affairs?p=all&source=request" label={tr('meetingDeadlines')} hint={k.onTimeOf ? tr('ofRequests', { onTime: nf.format(k.onTime!), onTimeOf: nf.format(k.onTimeOf) }) : tr('noDataYet')} color={PALETTE.gold} tip={k.onTimeOf ? tr('ofStudentRequestsWereCompletedOn', { onTime: k.onTime, onTimeOf: k.onTimeOf }) : tr('thereAreNoCompletedRequestsYet')} />
      <Ring value={pc(s.percent)} ratio={s.percent} to="/central/modules/quality?p=all" label={tr('userSatisfaction')} hint={s.percent === null ? tr('notEnoughData') : tr('outOf5InSurveys', { average: s.average })} color={PALETTE.violet} tip={s.percent === null ? tr('appearsAfterAtLeastFiveSurvey') : tr('averageOutOf5FromSurvey', { average: s.average, people: nf.format(s.people) })} />
      <Ring value={ms === null ? '—' : tr('s', { v0: (ms / 1000).toFixed(2) })} ratio={ms === null ? null : 100} to="/central/system" label={tr('averageResponseTime')} hint={ms === null ? tr('beingMeasured') : tr('serverResponseTime')} color={PALETTE.blue} tip={ms === null ? tr('measurementHasStartedAndTheNumber') : tr('serverResponseTimePerRequestSince', { from })} />
      <Ring value={pc(k.availability)} ratio={k.availability} to="/central/system" label={tr('systemAvailability')} hint={k.availability === null ? tr('beingMeasured') : tr('since', { from })} color={PALETTE.green} tip={k.availability === null ? tr('theNumberAppearsAnHourAfter') : tr('serverUptimeAsAShareOf', { from })} />
    </Box>
  );
}

const Trend = ({ change, days }: { change: number | null; days: number }) => (change === null ? <>{tr('lastDays', { days })}</> : <><Box component="b" sx={{ color: change < 0 ? PALETTE.red : PALETTE.green }}><bdi dir="ltr">{Math.abs(change)}%</bdi> {change < 0 ? '↓' : '↑'}</Box> {tr('fromThePreviousMonth')}</>);

export default function CentralDashboard() {
  const navigate = useNavigate(); const [open, setOpen] = useState(false); const { data: d, err, reload } = useApi<CentralData>('/central');
  useEffect(() => { const t = setInterval(reload, REFRESH_MS); return () => clearInterval(t); }, [reload]);
  const wide = (cols: string) => ({ display: 'grid', gap: { xs: 1.5, md: 2 }, mb: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: cols } });
  const reports: Array<[string, ReactNode, () => void]> = [
    [tr('overallPerformanceReport'), <PieChartRoundedIcon />, () => navigate('/insights')], [tr('systemUsageReport'), <BarChartRoundedIcon />, () => navigate('/central/reports?tab=usage')],
    [tr('dataQualityReport'), <VerifiedUserRoundedIcon />, () => navigate('/central/quality')], [tr('unitsReport'), <GridViewRoundedIcon />, () => navigate('/central/reports')],
  ];
  return (
    <Box>
      <Hero at={d?.at} onRefresh={reload} />
      <TodayReminder />
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      {!d ? !err && <Skeleton variant="rounded" height={420} /> : (
        <>
          <Box sx={{ display: 'grid', gap: { xs: 1.25, md: 2 }, mb: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' }, '& > :last-child': { gridColumn: { xs: '1 / -1', lg: 'auto' } } }}>
            <Kpi id="modules" value={d.modules.filter((m) => m.active).length} label={tr('activeUnits')} hint={tr('outOf', { modules: d.modules.length })} color={PALETTE.gold} soft="#FEF6EA" icon={<WidgetsRoundedIcon />} onClick={() => navigate('/central/modules')} />
            <Kpi id="users" value={nf.format(d.users.active)} label={tr('activeUsers')} hint={tr('ofAccountsLastDays', { accounts: nf.format(d.users.accounts), days: d.days })} color={PALETTE.violet} soft="#F5F0FD" icon={<GroupsRoundedIcon />} onClick={() => navigate('/users')} />
            <Kpi id="operations" value={nf.format(d.operations.count)} label={tr('totalOperations')} hint={<Trend change={d.operations.change} days={d.days} />} color={PALETTE.blue} soft="#EDF4FD" icon={<SettingsRoundedIcon />} onClick={() => navigate('/audit-logs')} />
            <Kpi id="completion" value={d.completion.percent === null ? '—' : `${d.completion.percent}%`} label={tr('transactionCompletionRate')} hint={tr('ofCompleted', { done: nf.format(d.completion.done), total: nf.format(d.completion.total) })} color={PALETTE.green} soft="#EAF6EF" icon={<CheckCircleRoundedIcon />} onClick={() => navigate('/central/reports?p=all')} />
            <Kpi id="alerts" value={d.alerts.length} label={tr('alertsToFollowUp')} hint={<Box component="b" sx={{ color: C.blue }}>{tr('showDetails')}</Box>} color={PALETTE.red} soft="#FDEEEE" icon={<NotificationsRoundedIcon />} onClick={() => setOpen(true)} />
          </Box>

          <Box sx={wide('minmax(0, 2fr) minmax(0, 3fr)')}>
            <Card title={tr('statusOfTheUnits')} icon={<ViewInArRoundedIcon />} action={<Typography variant="caption" color="text.secondary">{tr('completionRateOfItsTransactions')}</Typography>}>
              <Box sx={{ display: 'grid', height: '100%', alignContent: 'space-between', gap: 0.25 }}>
                {d.modules.map((m) => { const x = MODULES[m.key]; return (
                  <Tooltip key={m.key} title={m.total ? tr('ofCompleted2', { counts: x.counts, done: nf.format(m.done), total: nf.format(m.total) }) : tr('thereAreNoTransactionsYet')}>
                    <ButtonBase onClick={() => navigate(`/central/modules/${m.key}?p=all`)} aria-label={`${x.label}: ${m.percent === null ? tr('thereAreNoTransactions') : `${m.percent}%`}`} sx={{ width: '100%', display: 'grid', gridTemplateColumns: '26px minmax(0, 1.2fr) minmax(0, 1fr) 46px', gap: 1, alignItems: 'center', p: 0.5, borderRadius: '8px', fontFamily: 'inherit', '&:hover': { bgcolor: C.softBlue }, '& > svg': { color: x.color, fontSize: 23 } }}>
                      {x.icon}<Typography noWrap sx={{ fontSize: 13.5, fontWeight: 700, textAlign: start }}>{x.label}</Typography>
                      <Box sx={{ height: 8, borderRadius: 4, bgcolor: '#E3E8F0', overflow: 'hidden' }}><Box sx={{ height: '100%', width: `${m.percent ?? 0}%`, borderRadius: 4, bgcolor: x.color }} /></Box>
                      <Typography sx={{ fontSize: 13.5, fontWeight: 800, textAlign: end }}>{m.percent === null ? '—' : `${Math.round(m.percent)}%`}</Typography>
                    </ButtonBase>
                  </Tooltip>
                ); })}
              </Box>
            </Card>
            <UsageChart />
          </Box>

          <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, mb: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))', xl: 'minmax(0, 4fr) minmax(0, 5fr) minmax(0, 6fr)' }, '& > :last-child': { gridColumn: { lg: '1 / -1', xl: 'auto' } } }}>
            <Card title={tr('quickReports')} icon={<DescriptionRoundedIcon />}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: '1fr', gap: 1.25, height: '100%' }}>
                {reports.map(([label, icon, go]) => <ButtonBase key={label} onClick={go} sx={{ minHeight: 76, display: 'flex', flexDirection: 'column', gap: 0.75, p: 1, borderRadius: '12px', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.navyDark, bgcolor: C.blueSoft, border: '1px solid #D6E3F6', '&:hover': { borderColor: C.blue }, '& svg': { color: C.blue, fontSize: 27 } }}>{icon}{label}</ButtonBase>)}
              </Box>
            </Card>
            <Card title={tr('keyPerformanceIndicators')} icon={<BarChartRoundedIcon />}><Rings d={d} /></Card>
            <Card title={tr('latestActivity')} icon={<HistoryRoundedIcon />} action={<Button size="small" endIcon={<NextArrowIcon />} onClick={() => navigate('/audit-logs')}>{tc('viewAll')}</Button>}>
              <TableContainer><Table size="small" sx={{ '& td, & th': { px: 1, py: 0.8, fontSize: 12.5 } }}>
                <TableHead><TableRow>{[tr('time'), tr('user'), tr('operation2'), tr('unit')].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {d.recent.map((r) => <TableRow key={r.id}><TableCell sx={{ whiteSpace: 'nowrap' }}>{activityTime(r.at)}</TableCell><TableCell>{r.user ?? tr('system')}</TableCell><TableCell>{actionLabel(r.action)}</TableCell><TableCell sx={{ whiteSpace: 'nowrap', '& svg': { fontSize: 17, verticalAlign: 'middle', marginInlineEnd: 0.5, color: MODULES[r.module]?.color } }}>{MODULES[r.module]?.icon}{MODULES[r.module]?.label}</TableCell></TableRow>)}
                  {!d.recent.length && <TableRow><TableCell colSpan={4} align="center">{tc('noActivityYet')}</TableCell></TableRow>}
                </TableBody>
              </Table></TableContainer>
            </Card>
          </Box>
        </>
      )}
      <Box component="footer" sx={{ position: 'relative', overflow: 'hidden', borderRadius: '14px', px: 2.5, py: 1.5, color: '#fff', bgcolor: C.navyDark }}>
        <Box component="svg" aria-hidden viewBox="0 0 100 10" preserveAspectRatio="none" sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', insetBlock: 0, insetInlineEnd: 0, width: '60%', height: '100%' }}><path d="M58 0 C70 0 74 10 88 10 H83 C70 10 66 1 52 0 Z" fill={C.gold} /></Box>
        <Typography sx={{ position: 'relative', fontSize: 12.5 }}>{tr('almaaliPrivateUniversityAllRightsReserved', { v0: new Date().getFullYear() })}</Typography>
      </Box>
      {d && open && <AlertsDialog data={d} onClose={() => setOpen(false)} />}
    </Box>
  );
}
