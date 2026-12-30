import { tr } from './i18n';
import { locale, start } from '../../i18n';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Button, MenuItem, Paper, Skeleton, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { download } from '../../api/download';
import { useApi } from '../../api/useApi';
import { useAuth } from '../../auth/AuthContext';
import { universityColors as C } from '../../theme/theme';
import { MODULES, nf, show } from './centralLabels';
import { Before, } from './CentralParts';
import PeriodBar from './PeriodBar';
import { span, today, useCan, usePeriod } from './centralPeriod';
import type { Report } from './ModulesPage';
import UsageChart from './UsageChart';

const month = new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' });
const box = { borderRadius: '14px', border: `1px solid ${C.border}`, p: 1.5 };

function Export({ url, name }: { url: string; name: string }) {
  const can = useCan(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!can('central.reports.export')) return null;
  return <Box>{err && <Alert severity="error">{err}</Alert>}<Button variant="outlined" startIcon={<DownloadRoundedIcon />} disabled={busy} onClick={() => { setBusy(true); setErr(''); download(url, `${name}.xlsx`).catch((e) => setErr(accessError(e))).finally(() => setBusy(false)); }}>{tr('exportExcel')}</Button></Box>;
}

function Compare() {
  const s = usePeriod(); const navigate = useNavigate(); const { data, err } = useApi<Report>(s.query ? `/central/reports/modules?${s.query}` : null);
  return <>
    <PeriodBar s={s} />
    {err && <Alert inline severity="error">{err}</Alert>}
    {!data ? !err && <Skeleton variant="rounded" height={380} /> : (
      <Paper elevation={0} sx={box}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between', mb: 1 }}><Typography sx={{ fontSize: 13.5 }}><b>{span(data.period)}</b>{data.against && <> {tr('comparedWith', { against: span(data.against) })}</>}</Typography><Export url={`/central/reports/modules/export?${s.query}`} name={tr('unitsReport')} /></Box>
        <TableContainer><Table size="small" aria-label={tr('unitComparison')}>
          <TableHead><TableRow>{[tr('unit'), tr('transactionsReceived'), tr('completed2'), tr('completionRate'), tr('overdue'), tr('averageCompletionDays'), tr('onTime2'), tr('operations'), tr('users')].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>{data.rows.map((r) => { const b = r.before; const cell = (v: number | null, old: number | null | undefined, unit = '', good?: 'up' | 'down') => <TableCell><Box component="span" sx={{ fontWeight: 700 }}>{show(v, unit)}</Box><Before now={v} before={old} unit={unit} good={good} /></TableCell>; return (
            <TableRow key={r.key} hover onClick={() => navigate(`/central/modules/${r.key}?${s.keep}`)} sx={{ cursor: 'pointer', verticalAlign: 'top' }}>
              <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{MODULES[r.key].label}</TableCell>{cell(r.created, b?.created)}{cell(r.done, b?.done, '', 'up')}{cell(r.percent, b ? b.percent : undefined, '%', 'up')}{cell(r.overdue, b?.overdue, '', 'down')}{cell(r.avgDays, b ? b.avgDays : undefined, '', 'down')}{cell(r.onTime, b ? b.onTime : undefined, '%', 'up')}{cell(r.operations, b?.operations)}{cell(r.users, b?.users)}
            </TableRow>
          ); })}</TableBody>
        </Table></TableContainer>
        <Typography variant="caption" color="text.secondary">{tr('theNumbersAreForTransactionsReceived')}</Typography>
      </Paper>
    )}
  </>;
}

interface Hist { year: number; firstYear: number; months: string[]; rows: Array<{ key: string; months: Array<{ created: number; done: number; operations: number }> }> }
const METRICS = { created: tr('transactionsReceived'), done: tr('completedOfThem'), operations: tr('recordedOperations') } as const;
function History() {
  const [year, setYear] = useState(Number(today().slice(0, 4))); const [metric, setMetric] = useState<keyof typeof METRICS>('created'); const { data, err } = useApi<Hist>(`/central/reports/history?year=${year}`);
  const current = Number(today().slice(0, 4)); const first = Math.min(current - 1, data?.firstYear ?? current); const years = Array.from({ length: current - first + 1 }, (_, i) => current - i);
  const max = Math.max(1, ...(data?.rows.flatMap((r) => r.months.map((m) => m[metric])) ?? [])); const total = (r: Hist['rows'][number]) => r.months.reduce((a, m) => a + m[metric], 0);
  return <>
    <Paper elevation={0} sx={{ ...box, mb: 2, display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center' }}>
      <TextField select size="small" label={tr('year')} value={year} onChange={(e) => setYear(Number(e.target.value))} sx={{ minWidth: 120 }}>{years.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</TextField>
      <TextField select size="small" label={tr('indicator')} value={metric} onChange={(e) => setMetric(e.target.value as keyof typeof METRICS)} sx={{ minWidth: 190 }}>{Object.entries(METRICS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
      <Box sx={{ flex: 1 }} /><Export url={`/central/reports/history/export?year=${year}`} name={tr('historicalReport', { year })} />
    </Paper>
    {err && <Alert inline severity="error">{err}</Alert>}
    {!data ? !err && <Skeleton variant="rounded" height={380} /> : (
      <Paper elevation={0} sx={box}><TableContainer><Table size="small" aria-label={tr('in', { v0: METRICS[metric], year: data.year })} sx={{ '& td, & th': { px: 1, textAlign: 'center' }, '& td:first-of-type, & th:first-of-type': { textAlign: start, fontWeight: 700, whiteSpace: 'nowrap' } }}>
        <TableHead><TableRow><TableCell>{tr('unit')}</TableCell>{data.months.map((m) => <TableCell key={m}>{month.format(new Date(`${m}-01T00:00:00Z`))}</TableCell>)}<TableCell>{tr('total')}</TableCell></TableRow></TableHead>
        <TableBody>
          {data.rows.map((r) => <TableRow key={r.key}><TableCell>{MODULES[r.key].label}</TableCell>{r.months.map((m, i) => <TableCell key={data.months[i]} sx={{ bgcolor: m[metric] ? `rgba(45, 99, 184, ${0.06 + 0.34 * (m[metric] / max)})` : undefined, color: m[metric] ? C.navyDark : C.textSecondary }}>{nf.format(m[metric])}</TableCell>)}<TableCell sx={{ fontWeight: 800 }}>{nf.format(total(r))}</TableCell></TableRow>)}
          <TableRow sx={{ '& td': { fontWeight: 800, bgcolor: C.softBlue } }}><TableCell>{tr('total')}</TableCell>{data.months.map((m, i) => <TableCell key={m}>{nf.format(data.rows.reduce((a, r) => a + r.months[i][metric], 0))}</TableCell>)}<TableCell>{nf.format(data.rows.reduce((a, r) => a + total(r), 0))}</TableCell></TableRow>
        </TableBody>
      </Table></TableContainer><Typography variant="caption" color="text.secondary">{tr('theDarkerTheColorTheHigher')}</Typography></Paper>
    )}
  </>;
}

const TABS = [['compare', tr('unitComparison')], ['history', tr('historicalReport2')], ['usage', tr('systemUsage')]] as const;
export default function ReportsPage() {
  const navigate = useNavigate(); const { user } = useAuth(); const [params, setParams] = useSearchParams(); const tab = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'compare';
  return (
    <Box>
      <PageHeader icon={<AssessmentRoundedIcon />} tone="blue"><Box><Typography variant="h5">{tr('reports')}</Typography><Typography color="text.secondary">{tr('unitPerformanceAcrossPeriodsAndSemesters')}</Typography></Box>{user?.accountType === 'SUPER_ADMIN' && <Button variant="outlined" onClick={() => navigate('/insights')}>{tr('academicPerformanceIndicators')}</Button>}</PageHeader>
      <Tabs value={tab} onChange={(_, v: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', v); return n; }, { replace: true })} variant="scrollable" sx={{ mb: 2 }}>{TABS.map(([id, label]) => <Tab key={id} value={id} label={label} />)}</Tabs>
      {tab === 'compare' ? <Compare /> : tab === 'history' ? <History /> : <UsageChart />}
    </Box>
  );
}
