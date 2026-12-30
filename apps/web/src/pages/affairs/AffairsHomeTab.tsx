import { NextArrowIcon } from '../../components/directionIcons';
import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Chip, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import FiberNewRoundedIcon from '@mui/icons-material/FiberNewRounded';
import AssignmentIndRoundedIcon from '@mui/icons-material/AssignmentIndRounded';
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import { PanelEmpty, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, type Tone } from '../../theme/theme';
import { BoardHero, BoardPanel, CollegeShare, QuickActions, RequestStats, StudentCards, StudentTrend } from './AffairsBoard';
import { getAffairsBoard, getAffairsServices, getAffairsSummary, type AffairsBoard, type AffairsServiceItem, type AffairsSummary } from '../../api/affairs';
import { EVENT_LABEL, STATUS_LABEL, errorText, formatDate } from './affairsUi';
import { safeLabel } from '../../api/safeLabel';

// Each counter opens the list behind it (the requests tab with the same filters), so the number and the list always agree.
const CARDS: { key: keyof AffairsSummary['counts']; label: string; tone: Tone; icon: ReactNode; params: Record<string, string> }[] = [
  { key: 'new', label: tr('newRequests'), tone: 'blue', icon: <FiberNewRoundedIcon />, params: { view: 'new' } },
  { key: 'mine', label: tr('assignedToMe'), tone: 'navy', icon: <AssignmentIndRoundedIcon />, params: { view: 'mine' } },
  { key: 'waiting', label: tr('waitingForCompletion'), tone: 'gold', icon: <HourglassBottomRoundedIcon />, params: { view: 'waiting' } },
  { key: 'referred', label: tr('referred'), tone: 'blue', icon: <SwapHorizRoundedIcon />, params: { view: 'referred' } },
  { key: 'doneToday', label: tr('completedToday'), tone: 'green', icon: <TaskAltRoundedIcon />, params: { closedToday: 'true' } },
  { key: 'overdue', label: tr('overdue'), tone: 'red', icon: <ReportProblemRoundedIcon />, params: { overdue: 'true' } },
];

// أخضر للمنجز والصادر، أحمر للمرفوض والملغى، ذهبي للإحالات، وأزرق للباقي.
const eventTone = (e: AffairsSummary['recentEvents'][number]): Tone => (/CANCEL|REVOK/.test(e.type) || ['REJECTED', 'CANCELLED'].includes(e.toStatus ?? '') ? 'red' : e.type === 'DOCUMENT_ISSUED' || ['COMPLETED', 'ACCEPTED'].includes(e.toStatus ?? '') ? 'green' : e.type.startsWith('REFERRAL') ? 'gold' : 'blue');

function isoDay(d: Date) { return d.toISOString().slice(0, 10); }

export default function AffairsHomeTab() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<AffairsSummary | null>(null);
  const [board, setBoard] = useState<AffairsBoard | null>(null);
  const [services, setServices] = useState<AffairsServiceItem[]>([]);
  const [period, setPeriod] = useState<'all' | '30' | 'month'>('all');
  const [serviceId, setServiceId] = useState('');
  const [error, setError] = useState('');

  const filters = useMemo(() => {
    const now = new Date();
    const f: Record<string, string> = {};
    if (period === '30') { f.from = isoDay(new Date(now.getTime() - 29 * 86400000)); f.to = isoDay(now); }
    if (period === 'month') { f.from = isoDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))); f.to = isoDay(now); }
    if (serviceId) f.serviceId = serviceId;
    return f;
  }, [period, serviceId]);

  useEffect(() => { getAffairsBoard().then(setBoard).catch((cause) => setError(errorText(cause, tr('theDashboardNumbersCouldNotBe')))); }, []);
  useEffect(() => { getAffairsServices().then(setServices).catch(() => undefined); }, []);
  useEffect(() => {
    let active = true;
    getAffairsSummary(filters).then((s) => { if (active) { setSummary(s); setError(''); } }).catch((cause) => { if (active) setError(errorText(cause, tr('theSummaryCouldNotBeLoaded'))); });
    return () => { active = false; };
  }, [filters]);

  function openList(params: Record<string, string>) {
    navigate(`/affairs?${new URLSearchParams({ tab: 'requests', ...filters, ...params }).toString()}`);
  }

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!summary || !board) return <Stack spacing={2}><BoardHero /><Typography color="text.secondary">{tr('loading')}</Typography></Stack>;

  return (
    <Stack spacing={2}>
      <BoardHero />
      <StudentCards b={board} />

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1.15fr)', xl: 'minmax(0, 0.95fr) minmax(0, 1.55fr) minmax(0, 1.75fr)' }, '& > :first-of-type': { gridColumn: { lg: '1 / -1', xl: 'auto' } } }}>
        <QuickActions /><CollegeShare b={board} /><StudentTrend b={board} />
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.35fr) minmax(0, 1fr)' } }}>
        <RequestStats b={board} />
        <BoardPanel title={tr('latestActivity')} icon={<HistoryRoundedIcon />} light action={<Button size="small" endIcon={<NextArrowIcon />} onClick={() => navigate('/affairs?tab=operations')}>{tc('viewAll')}</Button>}>
          {summary.recentEvents.length === 0 && <PanelEmpty text={tr('thereAreNoEventsYet')} />}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {summary.recentEvents.slice(0, 5).map((event) => (
              <Box component="li" key={event.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 1, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
                <Box aria-hidden sx={{ width: 11, height: 11, borderRadius: '50%', flexShrink: 0, bgcolor: TONES[eventTone(event)].main }} />
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{EVENT_LABEL[event.type] ?? safeLabel(event.type)}{event.type === 'STATUS_CHANGED' && event.toStatus ? ` (${STATUS_LABEL[event.toStatus]})` : ''}: {event.serviceName} <Box component="bdi" sx={{ color: 'text.secondary', fontWeight: 400, whiteSpace: 'nowrap' }}>{event.requestNumber}</Box></Typography>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{formatDate(event.createdAt, true)}</Typography>
              </Box>
            ))}
          </Box>
        </BoardPanel>
      </Box>

      <BoardPanel title={tr('requestFollowUp')} icon={<AssignmentTurnedInRoundedIcon />} light>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{tr('numbersBy')}</Typography>
          {([['all', tr('allPeriods')], ['30', tr('last30Days')], ['month', tr('thisMonth')]] as const).map(([v, l]) => (
            <Chip key={v} size="small" label={l} clickable color={period === v ? 'primary' : 'default'} variant={period === v ? 'filled' : 'outlined'} onClick={() => setPeriod(v)} />
          ))}
          <TextField select size="small" label={tr('service')} value={serviceId} onChange={(e) => setServiceId(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">{tr('allServices')}</MenuItem>
            {services.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.nameAr)}</MenuItem>)}
          </TextField>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(6, minmax(0, 1fr))' }, gap: { xs: 1.25, md: 1.5 } }}>
          {CARDS.map((card) => <StatTile key={card.key} label={card.label} tone={card.tone} icon={card.icon} value={<span data-testid={`count-${card.key}`}>{summary.counts[card.key]}</span>} onClick={() => openList(card.params)} />)}
        </Box>
      </BoardPanel>

      {summary.staffLoad && (
        <BoardPanel title={tr('workloadPerEmployee')} icon={<BadgeRoundedIcon />}>
          <Box sx={{ maxHeight: 340, overflowY: 'auto' }}>
            <Table size="small" stickyHeader aria-label={tr('workload')}>
              <TableHead><TableRow><TableCell>{tr('employee')}</TableCell><TableCell>{tr('open')}</TableCell><TableCell>{tr('completed')}</TableCell></TableRow></TableHead>
              <TableBody>
                {summary.staffLoad.map((s) => <TableRow key={s.id} hover sx={{ cursor: 'pointer' }} onClick={() => openList({ staffId: s.id, view: 'open' })}><TableCell>{s.name}</TableCell><TableCell>{s.open}</TableCell><TableCell>{s.done}</TableCell></TableRow>)}
                {summary.staffLoad.length === 0 && <TableRow><TableCell colSpan={3} align="center">{tr('thereAreNoEmployeesYet')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </BoardPanel>
      )}
    </Stack>
  );
}
