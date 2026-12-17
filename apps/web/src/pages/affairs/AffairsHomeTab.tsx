import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Chip, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import FiberNewRoundedIcon from '@mui/icons-material/FiberNewRounded';
import AssignmentIndRoundedIcon from '@mui/icons-material/AssignmentIndRounded';
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import { ActivityRow, Panel, PanelEmpty, PanelGrid, StatTile } from '../../components/dashboard/DashboardKit';
import type { Tone } from '../../theme/theme';
import { getAffairsServices, getAffairsSummary, type AffairsServiceItem, type AffairsSummary } from '../../api/affairs';
import { EVENT_LABEL, STATUS_LABEL, errorText, formatDate } from './affairsUi';
import { safeLabel } from '../../api/safeLabel';

// Each counter opens the list behind it (the requests tab with the same filters), so the number and the list always agree.
const CARDS: { key: keyof AffairsSummary['counts']; label: string; tone: Tone; icon: ReactNode; params: Record<string, string> }[] = [
  { key: 'new', label: 'طلبات جديدة', tone: 'blue', icon: <FiberNewRoundedIcon />, params: { view: 'new' } },
  { key: 'mine', label: 'مسندة لي', tone: 'navy', icon: <AssignmentIndRoundedIcon />, params: { view: 'mine' } },
  { key: 'waiting', label: 'بانتظار الاستكمال', tone: 'gold', icon: <HourglassBottomRoundedIcon />, params: { view: 'waiting' } },
  { key: 'referred', label: 'محالة', tone: 'blue', icon: <SwapHorizRoundedIcon />, params: { view: 'referred' } },
  { key: 'doneToday', label: 'منجزة اليوم', tone: 'green', icon: <TaskAltRoundedIcon />, params: { closedToday: 'true' } },
  { key: 'overdue', label: 'متأخرة', tone: 'red', icon: <ReportProblemRoundedIcon />, params: { overdue: 'true' } },
];

function isoDay(d: Date) { return d.toISOString().slice(0, 10); }

export default function AffairsHomeTab() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<AffairsSummary | null>(null);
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

  useEffect(() => { getAffairsServices().then(setServices).catch(() => undefined); }, []);
  useEffect(() => {
    let active = true;
    getAffairsSummary(filters).then((s) => { if (active) { setSummary(s); setError(''); } }).catch((cause) => { if (active) setError(errorText(cause, 'تعذر تحميل الملخص.')); });
    return () => { active = false; };
  }, [filters]);

  function openList(params: Record<string, string>) {
    navigate(`/affairs?${new URLSearchParams({ tab: 'requests', ...filters, ...params }).toString()}`);
  }

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!summary) return <Typography color="text.secondary">جارٍ التحميل...</Typography>;

  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>المؤشرات حسب:</Typography>
        {([['all', 'كل الفترات'], ['30', 'آخر 30 يوماً'], ['month', 'هذا الشهر']] as const).map(([v, l]) => (
          <Chip key={v} size="small" label={l} clickable color={period === v ? 'primary' : 'default'} variant={period === v ? 'filled' : 'outlined'} onClick={() => setPeriod(v)} />
        ))}
        <TextField select size="small" label="الخدمة" value={serviceId} onChange={(e) => setServiceId(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="">كل الخدمات</MenuItem>
          {services.map((s) => <MenuItem key={s.id} value={s.id}>{s.nameAr}</MenuItem>)}
        </TextField>
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(6, minmax(0, 1fr))' }, gap: { xs: 1.5, md: 2 } }}>
        {CARDS.map((card) => (
          <StatTile
            key={card.key}
            label={card.label}
            tone={card.tone}
            icon={card.icon}
            value={<span data-testid={`count-${card.key}`}>{summary.counts[card.key]}</span>}
            onClick={() => openList(card.params)}
          />
        ))}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(6, minmax(0, 1fr))' }, gap: { xs: 1.5, md: 2 } }}>
        <StatTile label="إجمالي الطلاب" tone="navy" icon={<GroupsRoundedIcon />} value={<span data-testid="students-total">{summary.students.total}</span>} />
        <StatTile label="الطلاب المستمرون" hint="حالتهم «مستمر»" tone="green" icon={<GroupsRoundedIcon />} value={<span data-testid="students-active">{summary.students.active}</span>} />
      </Box>

      <PanelGrid>
        <Panel title="آخر الأحداث" icon={<HistoryRoundedIcon />}>
          {summary.recentEvents.length === 0 && <PanelEmpty text="لا توجد أحداث بعد." />}
          {summary.recentEvents.map((event) => (
            <ActivityRow
              key={event.id}
              icon={<EventNoteRoundedIcon />}
              tone={event.type === 'STATUS_CHANGED' ? 'green' : 'blue'}
              title={`${event.requestNumber} · ${event.serviceName} — ${EVENT_LABEL[event.type] ?? safeLabel(event.type)}${event.type === 'STATUS_CHANGED' && event.toStatus ? ` (${STATUS_LABEL[event.toStatus]})` : ''}`}
              time={formatDate(event.createdAt, true)}
            />
          ))}
        </Panel>

        {summary.staffLoad && (
          <Panel title="حجم العمل لكل موظف" icon={<BadgeRoundedIcon />} variant="navy">
            <Table size="small" aria-label="حجم العمل">
              <TableHead><TableRow><TableCell>الموظف</TableCell><TableCell>مفتوح</TableCell><TableCell>منجز</TableCell></TableRow></TableHead>
              <TableBody>
                {summary.staffLoad.map((s) => <TableRow key={s.id} hover sx={{ cursor: 'pointer' }} onClick={() => openList({ staffId: s.id, view: 'open' })}><TableCell>{s.name}</TableCell><TableCell>{s.open}</TableCell><TableCell>{s.done}</TableCell></TableRow>)}
                {summary.staffLoad.length === 0 && <TableRow><TableCell colSpan={3} align="center">لا يوجد موظفون بعد.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Panel>
        )}
      </PanelGrid>
    </Stack>
  );
}
