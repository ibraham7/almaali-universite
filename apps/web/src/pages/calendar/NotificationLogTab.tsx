import { tc } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, InputAdornment, MenuItem, Pagination, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import MarkEmailReadRoundedIcon from '@mui/icons-material/MarkEmailReadRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { PanelEmpty, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { calendarApi, type LogQuery, type LogRow, type NotificationLog } from '../../api/calendar';
import { accessError } from '../../api/access';
import { CalPanel } from './calendarUi';
import { downloadCsv, fmtDateTime } from './calendarFormat';

const readLabel = (r: LogRow) => (r.isRead === null ? '—' : r.isRead ? tr('read', { v0: r.readAt ? ` (${fmtDateTime(r.readAt)})` : '' }) : tr('unread'));

// سجل إشعارات التقويم لهذا الفصل: ماذا أُرسل، لمن، متى، ونتيجة الإرسال والاطلاع. الإشعارات السابقة للتمديد تبقى ظاهرة ومعلَّمة.
export default function NotificationLogTab({ termId }: { termId: string }) {
  const [q, setQ] = useState<LogQuery>({ page: 1 });
  const [typed, setTyped] = useState('');
  const [data, setData] = useState<NotificationLog | null>(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let alive = true;
    calendarApi.notificationLog(termId, q).then((d) => { if (alive) { setData(d); setError(''); } }).catch((e) => { if (alive) setError(accessError(e)); });
    return () => { alive = false; };
  }, [termId, q]);

  const set = (patch: Partial<LogQuery>) => setQ((cur) => ({ ...cur, ...patch, page: patch.page ?? 1 }));

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all: LogRow[] = [];
      for (let page = 1; page < 200; page += 1) {
        const d = await calendarApi.notificationLog(termId, { ...q, page });
        all.push(...d.rows);
        if (d.rows.length < d.pageSize) break;
      }
      downloadCsv(tr('calendarNotificationsLog'), [tr('sendingDateAndTime'), tr('dateType'), tr('date'), tr('note'), tr('notificationTitle'), tr('notificationText'), tr('targetGroup'), tr('recipient'), tr('numberUsername'), tr('sendingStatus'), tr('failureReason'), tr('readingStatus')],
        all.map((r) => [fmtDateTime(r.sentAt), r.eventTypeLabel, r.eventTitle, r.beforeChange ? tr('sentBeforeTheDateWasExtended') : '', r.title, r.body ?? '', r.audienceLabel, r.recipientName, r.recipientRef ?? '', r.statusLabel, r.failReason ?? '', readLabel(r)]));
    } catch (e) { setError(accessError(e)); } finally { setExporting(false); }
  };

  if (error && !data) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box>;
  const s = data.summary;
  const pages = Math.max(1, Math.ceil(s.total / data.pageSize));

  return (
    <CalPanel
      title={tr('notificationsLog')}
      icon={<NotificationsActiveRoundedIcon />}
      action={<Button size="small" variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportCsv} disabled={exporting || !s.total}>{tr('exportExcel')}</Button>}
    >
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <StatRow>
        <StatTile label={tr('totalNotifications')} value={String(s.total)} tone="navy" icon={<NotificationsActiveRoundedIcon />} />
        <StatTile label={tr('sentSuccessfully')} value={String(s.sent)} tone="green" icon={<SendRoundedIcon />} onClick={() => set({ status: 'SENT' })} />
        <StatTile label={tr('failedToSend')} value={String(s.failed)} tone="red" icon={<ErrorOutlineRoundedIcon />} onClick={() => set({ status: 'FAILED' })} />
        <StatTile label={tr('read2')} value={tr('of', { read: s.read, sent: s.sent })} tone="blue" icon={<MarkEmailReadRoundedIcon />} hint={s.unread ? tr('unread2', { unread: s.unread }) : undefined} onClick={() => set({ read: 'unread' })} />
      </StatRow>

      <Box sx={{ display: 'grid', gap: 1.5, mb: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' } }}>
        <TextField select size="small" label={tr('date')} value={q.eventId ?? ''} onChange={(e) => set({ eventId: e.target.value })}>
          <MenuItem value="">{tr('allDates')}</MenuItem>
          {data.events.map((e) => <MenuItem key={e.id} value={e.id}>{e.title}{e.extendedCount ? ` ${tr('extended')}` : ''}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={tr('targetGroup')} value={q.audience ?? ''} onChange={(e) => set({ audience: e.target.value })}>
          <MenuItem value="">{tr('allGroups')}</MenuItem>
          {data.audiences.map((a) => <MenuItem key={a.id} value={a.id}>{a.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={tr('sendingStatus')} value={q.status ?? ''} onChange={(e) => set({ status: e.target.value })}>
          <MenuItem value="">{tc('all')}</MenuItem>
          <MenuItem value="SENT">{tr('sent')}</MenuItem>
          <MenuItem value="FAILED">{tr('failed')}</MenuItem>
        </TextField>
        <TextField select size="small" label={tr('readingStatus')} value={q.read ?? ''} onChange={(e) => set({ read: e.target.value })}>
          <MenuItem value="">{tc('all')}</MenuItem>
          <MenuItem value="read">{tr('read3')}</MenuItem>
          <MenuItem value="unread">{tr('unread')}</MenuItem>
        </TextField>
        <Box component="form" onSubmit={(e) => { e.preventDefault(); set({ search: typed.trim() }); }}>
          <TextField size="small" fullWidth label={tr('searchByRecipientName')} value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={() => typed.trim() !== (q.search ?? '') && set({ search: typed.trim() })}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
        </Box>
      </Box>

      {data.rows.length === 0 ? <PanelEmpty text={s.total ? tr('noMatchingResults') : tr('noNotificationsHaveBeenSentFor')} /> : (
        <TableContainer>
          <Table size="small" sx={{ minWidth: 1000 }}>
            <TableHead>
              <TableRow>
                <TableCell>{tr('sendingDateAndTime')}</TableCell>
                <TableCell>{tr('date')}</TableCell>
                <TableCell>{tr('notificationText')}</TableCell>
                <TableCell>{tr('category')}</TableCell>
                <TableCell>{tr('recipient')}</TableCell>
                <TableCell>{tr('sending')}</TableCell>
                <TableCell>{tr('reading')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.sentAt)}</TableCell>
                  <TableCell>
                    <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>{r.eventTitle}</Typography>
                    <Typography variant="caption" color="text.secondary" component="div">{r.eventTypeLabel}{r.timingLabel ? ` · ${r.timingLabel}` : ''}</Typography>
                    {r.beforeChange && (
                      <Tooltip title={r.anchorAt ? tr('sentForThePreviousDate', { anchorAt: fmtDateTime(r.anchorAt) }) : ''}>
                        <Chip size="small" color="warning" variant="outlined" label={tr('beforeTheExtension')} sx={{ mt: 0.5 }} />
                      </Tooltip>
                    )}
                    {r.isTest && <Chip size="small" variant="outlined" label={tr('test')} sx={{ mt: 0.5 }} />}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 320 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>{r.title}</Typography>
                    {r.body && <Typography variant="caption" color="text.secondary" component="div" sx={{ whiteSpace: 'pre-wrap' }}>{r.body}</Typography>}
                  </TableCell>
                  <TableCell>{r.audienceLabel}</TableCell>
                  <TableCell>
                    <Typography sx={{ fontSize: 13.5 }}>{r.recipientName || '—'}</Typography>
                    {r.recipientRef && <Typography variant="caption" color="text.secondary">{r.recipientRef}</Typography>}
                  </TableCell>
                  <TableCell>
                    <Stack sx={{ gap: 0.5, alignItems: 'flex-start' }}>
                      <Chip size="small" color={r.status === 'SENT' ? 'success' : 'error'} variant="outlined" label={r.statusLabel} />
                      {r.failReason && <Typography variant="caption" color="error.main">{r.failReason}</Typography>}
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {r.isRead === null ? '—' : <Chip size="small" color={r.isRead ? 'primary' : 'default'} variant={r.isRead ? 'filled' : 'outlined'} label={r.isRead ? tr('read3') : tr('unread')} />}
                    {r.isRead && r.readAt && <Typography variant="caption" color="text.secondary" component="div">{fmtDateTime(r.readAt)}</Typography>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {pages > 1 && <Stack sx={{ alignItems: 'center', mt: 2 }}><Pagination count={pages} page={data.page} onChange={(_, page) => set({ page })} /></Stack>}
    </CalPanel>
  );
}
