import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Chip, MenuItem, Pagination, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getAffairsRequests, getAffairsServices, type AffairsServiceItem, type RequestRow } from '../../api/affairs';
import AffairsRequestDialog from './AffairsRequestDialog';
import AffairsNewRequestDialog from './AffairsNewRequestDialog';
import StudentFileDialog from './StudentFileDialog';
import { CHANNEL_LABEL, errorText, formatDate } from './affairsUi';
import { StatusChip } from './AffairsBits';
import { useLiveRefresh } from '../../api/liveNotifications';

const VIEWS = [
  { value: 'all', label: tc('all') },
  { value: 'open', label: tr('open4') },
  { value: 'new', label: tr('new') },
  { value: 'mine', label: tr('assignedToMe2') },
  { value: 'waiting', label: tr('waitingForCompletion') },
  { value: 'referred', label: tr('referred2') },
  { value: 'done', label: tr('completedAndRejected') },
];

// Filters that arrive in the address (from a home counter or a report) and are shown as removable chips.
const URL_FILTERS: { key: string; label: string }[] = [
  { key: 'overdue', label: tr('overdue') }, { key: 'closedToday', label: tr('completedToday') }, { key: 'status', label: tr('specificStatus') },
  { key: 'from', label: tr('fromDate') }, { key: 'to', label: tr('toDate') }, { key: 'serviceId', label: tr('specificService') }, { key: 'staffId', label: tr('specificEmployee') }, { key: 'collegeId', label: tr('specificCollege') },
];

export default function AffairsRequestsTab({ role }: { role: string }) {
  const [urlParams, setUrlParams] = useSearchParams();
  const initialView = urlParams.get('view') ?? 'all';
  const [extra, setExtra] = useState<Record<string, string>>(() => Object.fromEntries(URL_FILTERS.map((f) => [f.key, urlParams.get(f.key)]).filter(([, v]) => v) as [string, string][]));
  const [view, setView] = useState(VIEWS.some((v) => v.value === initialView) ? initialView : 'all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [channel, setChannel] = useState('');
  const [fileId, setFileId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [services, setServices] = useState<AffairsServiceItem[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [openId, setOpenId] = useState<string | null>(() => urlParams.get('open'));
  const [creating, setCreating] = useState(false);

  useEffect(() => { getAffairsServices().then(setServices).catch(() => undefined); }, []);
  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [search]);

  const load = useCallback(() => getAffairsRequests({ view, search: query || undefined, serviceId: serviceId || extra.serviceId || undefined, channel: channel || undefined, status: extra.status, overdue: extra.overdue, closedToday: extra.closedToday, from: extra.from, to: extra.to, staffId: extra.staffId, collegeId: extra.collegeId, page })
    .then((result) => { setRows(result.items); setTotal(result.total); setPageSize(result.pageSize); setError(''); })
    .catch((cause) => setError(errorText(cause, tr('theRequestsCouldNotBeLoaded')))), [view, query, serviceId, channel, extra, page]);

  useLiveRefresh(load, (kind) => kind.startsWith('REQUEST_') || kind.startsWith('REFERRAL') || kind.startsWith('DEADLINE_') || ['UNASSIGNED', 'ATTACHMENT_FROM_STUDENT', 'OVERDUE', 'WAITING'].includes(kind));
  useEffect(() => { void load(); }, [load]);

  const [now] = useState(() => Date.now());
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {VIEWS.map((v) => (
            <Chip key={v.value} label={v.label} clickable color={view === v.value ? 'primary' : 'default'} variant={view === v.value ? 'filled' : 'outlined'}
              onClick={() => { setView(v.value); setPage(1); }} />
          ))}
        </Stack>
        <Button variant="contained" onClick={() => setCreating(true)}>{tr('newRequest')}</Button>
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField size="small" label={tr('searchRequestNumberUniversityIdStudent')} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
        <TextField select size="small" label={tr('service')} value={serviceId} onChange={(e) => { setServiceId(e.target.value); setPage(1); }} sx={{ minWidth: 200 }}>
          <MenuItem value="">{tr('allServices')}</MenuItem>
          {services.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.nameAr)}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={tr('source')} value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }} sx={{ minWidth: 140 }}>
          <MenuItem value="">{tc('all')}</MenuItem>
          <MenuItem value="ONLINE">{CHANNEL_LABEL.ONLINE}</MenuItem>
          <MenuItem value="IN_PERSON">{CHANNEL_LABEL.IN_PERSON}</MenuItem>
        </TextField>
      </Stack>

      {Object.keys(extra).length > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Chip size="small" color="info" label={tr('filtersFromTheIndicator')} />
          {URL_FILTERS.filter((f) => extra[f.key]).map((f) => (
            <Chip key={f.key} size="small" variant="outlined" label={f.key === 'from' || f.key === 'to' ? `${f.label}: ${extra[f.key]}` : f.label}
              onDelete={() => { const next = { ...extra }; delete next[f.key]; setExtra(next); const p = new URLSearchParams(urlParams); p.delete(f.key); setUrlParams(p, { replace: true }); setPage(1); }} />
          ))}
        </Stack>
      )}
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('requests')}>
          <TableHead>
            <TableRow>
              <TableCell>{tr('number')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('service')}</TableCell><TableCell>{tr('source')}</TableCell><TableCell>{tr('status')}</TableCell>
              <TableCell>{tr('employee')}</TableCell><TableCell>{tr('date')}</TableCell><TableCell>{tr('lastUpdated2')}</TableCell><TableCell>{tr('dueDate')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => {
              const late = !['COMPLETED', 'REJECTED', 'CANCELLED'].includes(row.status) && row.dueAt && new Date(row.dueAt).getTime() < now;
              return (
                <TableRow key={row.id} hover sx={{ cursor: 'pointer' }} onClick={() => setOpenId(row.id)}>
                  <TableCell sx={{ fontWeight: 700 }}>{row.number}</TableCell>
                  <TableCell>{row.student.name}<Box component="span" sx={{ color: 'text.secondary', display: 'block', fontSize: 12 }}>{row.student.universityId}</Box></TableCell>
                  <TableCell>{tTerm(row.service.nameAr)}</TableCell>
                  <TableCell>{CHANNEL_LABEL[row.channel]}</TableCell>
                  <TableCell><StatusChip status={row.status} /></TableCell>
                  <TableCell>{row.assignedStaff?.name ?? '—'}</TableCell>
                  <TableCell>{formatDate(row.createdAt)}</TableCell>
                  <TableCell>{formatDate(row.updatedAt)}</TableCell>
                  <TableCell sx={late ? { color: 'error.main', fontWeight: 700 } : undefined}>{formatDate(row.dueAt)}{late ? ` ${tr('overdue2')}` : ''}</TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoRequests')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {total > pageSize && <Pagination count={Math.ceil(total / pageSize)} page={page} onChange={(_, value) => setPage(value)} sx={{ alignSelf: 'center' }} />}

      {openId && <AffairsRequestDialog requestId={openId} role={role} onClose={() => setOpenId(null)} onChanged={() => void load()} onOpenStudent={setFileId} />}
      {fileId && <StudentFileDialog studentId={fileId} onClose={() => setFileId(null)} />}
      {creating && <AffairsNewRequestDialog onClose={() => setCreating(false)} onCreated={(number) => { setCreating(false); setMessage(tr('requestWasSubmitted', { number })); void load(); }} />}
    </Stack>
  );
}
