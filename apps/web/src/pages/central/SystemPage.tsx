import { tr } from './i18n';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Skeleton, Tab, Tabs, Typography } from '@mui/material';
import DnsRoundedIcon from '@mui/icons-material/DnsRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import SwapVertRoundedIcon from '@mui/icons-material/SwapVertRounded';
import MonitorHeartRoundedIcon from '@mui/icons-material/MonitorHeartRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useApi } from '../../api/useApi';
import { useAuth } from '../../auth/AuthContext';
import { Card } from './CentralCard';
import { nf, PALETTE, show } from './centralLabels';
import { Bars, Tile, Tiles } from './CentralParts';
import { showDay, size } from './centralPeriod';

interface Day { day: string; availability: number | null; responseMs: number | null; requests: number; errors: number }
interface Sys { days: number; startedAt: string; databaseBytes: number; summary: { availability: number | null; responseMs: number | null; since: string | null }; requests: number; errors: number; errorRate: number | null; users: { locked: number; lockEvents: number; accounts: number; active: number }; auditEntries: number; rows: Day[] }
const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Damascus' });

// المدة الحقيقية للقياس: 30 يوماً، أو منذ بدئه إن كان أحدث.
const measured = (since: string | null) => (!since ? tr('measurementHasJustStarted') : Date.now() - +new Date(since) >= 29 * 86_400_000 ? tr('last30Days') : tr('measuredSince', { v0: when.format(new Date(since)) }));

export default function SystemPage() {
  const [days, setDays] = useState(30); const navigate = useNavigate(); const { user } = useAuth(); const { data: d, err } = useApi<Sys>(`/central/system?days=${days}`); const go = user?.accountType === 'SUPER_ADMIN';
  const bars = (pick: (r: Day) => number | null, unit: string) => (d?.rows ?? []).map((r) => ({ key: r.day, label: showDay(r.day), tick: `${Number(r.day.slice(8))}/${Number(r.day.slice(5, 7))}`, parts: [pick(r)], tip: `${showDay(r.day)}: ${show(pick(r))}${pick(r) === null ? '' : unit}` }));
  return (
    <Box>
      <PageHeader icon={<MonitorHeartRoundedIcon />} tone="blue"><Box><Typography variant="h5">{tr('systemMonitoring')}</Typography><Typography color="text.secondary">{tr('systemAvailabilitySpeedAndErrorsDay')}</Typography></Box><Tabs value={days} onChange={(_, v: number) => setDays(v)}>{[7, 30, 90].map((n) => <Tab key={n} value={n} label={tr('last', { n, v1: n === 7 ? tr('days') : tr('days2') })} />)}</Tabs></PageHeader>
      {err && <Alert inline severity="error">{err}</Alert>}
      {!d ? !err && <Skeleton variant="rounded" height={420} /> : <>
        <Tiles>
          <Tile label={tr('systemAvailability')} value={show(d.summary.availability, '%')} color={PALETTE.green} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{measured(d.summary.since)}</Typography>} />
          <Tile label={tr('averageResponseTime2')} value={d.summary.responseMs === null ? '—' : tr('seconds', { v0: (d.summary.responseMs / 1000).toFixed(2) })} color={PALETTE.blue} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{measured(d.summary.since)}</Typography>} />
          <Tile label={tr('serverErrors')} value={show(d.errors)} color={d.errors ? PALETTE.red : PALETTE.green} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{tr('ofRequests2', { requests: nf.format(d.requests), v1: d.errorRate ? ` (${d.errorRate}%)` : '' })}</Typography>} />
          <Tile label={tr('databaseSize')} value={size(d.databaseBytes)} color={PALETTE.teal} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{tr('linesInTheAuditLog', { auditEntries: nf.format(d.auditEntries) })}</Typography>} />
          <Tile label={tr('signedInWithin24Hours')} value={show(d.users.active)} color={PALETTE.violet} onClick={go ? () => navigate('/users') : undefined} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{tr('ofActiveAccounts', { accounts: nf.format(d.users.accounts) })}</Typography>} />
          <Tile label={tr('accountsTemporarilyLockedNow')} value={show(d.users.locked)} color={d.users.locked ? PALETTE.red : PALETTE.gray} onClick={go ? () => navigate('/audit-logs?action=ACCOUNT_LOCKED') : undefined} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{tr('lockedTimesInThePeriod', { lockEvents: nf.format(d.users.lockEvents) })}</Typography>} />
        </Tiles>
        {!d.rows.length ? <Alert inline severity="info">{tr('measurementHasJustStartedTheDaily')}</Alert> : (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
            <Card title={tr('systemAvailability')} icon={<DnsRoundedIcon />}><Bars title={tr('systemAvailabilityByDay')} max={100} unit="%" series={[{ label: tr('availability'), color: PALETTE.green }]} bars={bars((r) => r.availability, '%')} /></Card>
            <Card title={tr('averageResponseTime2')} icon={<SpeedRoundedIcon />}><Bars title={tr('averageResponseTimeByDayIn')} unit={tr('s2')} series={[{ label: tr('responseTime'), color: PALETTE.blue }]} bars={bars((r) => (r.responseMs === null ? null : r.responseMs / 1000), ` ${tr('seconds2')}`)} /></Card>
            <Card title={tr('numberOfRequests')} icon={<SwapVertRoundedIcon />}><Bars title={tr('numberOfRequestsToTheServer')} series={[{ label: tr('requests'), color: PALETTE.violet }]} bars={bars((r) => r.requests, ` ${tr('requests2')}`)} /></Card>
            <Card title={tr('serverErrors')} icon={<ErrorRoundedIcon />}><Bars title={tr('serverErrorsByDay')} series={[{ label: tr('errors'), color: PALETTE.red }]} bars={bars((r) => r.errors, ` ${tr('errors2')}`)} /></Card>
          </Box>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>{tr('theServerLastStartedTheDays', { v0: when.format(new Date(d.startedAt)) })}</Typography>
      </>}
    </Box>
  );
}
