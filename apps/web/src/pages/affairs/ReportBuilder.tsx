import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { exportReport, getAffairsServices, getReportCatalog, runReport, type AffairsServiceItem, type CatalogSource, type RunReportResult } from '../../api/affairs';
import { STATUS_LABEL, errorText, saveBlob } from './affairsUi';

const STATUS_NAMES: Record<string, string> = { ...STATUS_LABEL, ACTIVE: tr('active'), REVOKED: tr('cancelled'), PENDING: tr('waitingForAReply'), ANSWERED: tr('answered') };

// Report builder: the user can only pick things from the server's catalogue (source, columns, grouping, filters). No free SQL.
export default function ReportBuilder() {
  const [catalog, setCatalog] = useState<CatalogSource[]>([]);
  const [services, setServices] = useState<AffairsServiceItem[]>([]);
  const [sourceId, setSourceId] = useState('requests');
  const [columns, setColumns] = useState<string[]>(['number', 'student', 'service', 'status']);
  const [groupBy, setGroupBy] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [channel, setChannel] = useState('');
  const [result, setResult] = useState<RunReportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getReportCatalog().then(setCatalog).catch((cause) => setError(errorText(cause, tr('theReportCatalogueCouldNotBe'))));
    getAffairsServices().then(setServices).catch(() => undefined);
  }, []);

  const source = catalog.find((s) => s.id === sourceId);
  const body = () => ({ source: sourceId, columns: groupBy ? [] : columns, groupBy: groupBy || undefined, filters: { from: from || undefined, to: to || undefined, status: status || undefined, serviceId: sourceId === 'requests' ? serviceId || undefined : undefined, channel: sourceId === 'requests' ? channel || undefined : undefined } });

  function changeSource(id: string) {
    const next = catalog.find((s) => s.id === id);
    setSourceId(id); setResult(null); setGroupBy(''); setStatus(''); setServiceId(''); setChannel('');
    setColumns((next?.columns ?? []).slice(0, 4).map((c) => c.id));
  }

  async function run() {
    setBusy(true); setError('');
    try { setResult(await runReport(body())); } catch (cause) { setError(errorText(cause)); setResult(null); } finally { setBusy(false); }
  }

  async function download() {
    setBusy(true); setError('');
    try { saveBlob(await exportReport(body()), 'report.csv'); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  const canRun = !busy && (groupBy !== '' || columns.length > 0);

  return (
    <Stack spacing={2}>
      <Alert severity="info">{tr('chooseTheDataSourceColumnsAnd')}</Alert>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 1.5 }}>
            <TextField select size="small" label={tr('source')} value={sourceId} onChange={(e) => changeSource(e.target.value)}>
              {catalog.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.label)}</MenuItem>)}
            </TextField>
            <TextField select size="small" label={tr('groupByOptional')} value={groupBy} onChange={(e) => setGroupBy(e.target.value)} helperText={groupBy ? tr('theCountIsShownForEach') : tr('withoutGroupingTheRowsThemselvesAre')}>
              <MenuItem value="">{tr('noGroupingList')}</MenuItem>
              {source?.dimensions.map((d) => <MenuItem key={d.id} value={d.id}>{d.label}</MenuItem>)}
            </TextField>
            <TextField select size="small" label={tr('status')} value={status} onChange={(e) => setStatus(e.target.value)}>
              <MenuItem value="">{tr('allStatuses')}</MenuItem>
              {source?.statuses.map((s) => <MenuItem key={s} value={s}>{STATUS_NAMES[s] ?? s}</MenuItem>)}
            </TextField>
            <TextField size="small" type="date" label={tr('from2', { v0: source?.dateLabel ?? tr('date') })} value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" type="date" label={tr('to')} value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            {sourceId === 'requests' && (
              <TextField select size="small" label={tr('service')} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                <MenuItem value="">{tr('allServices')}</MenuItem>
                {services.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.nameAr)}</MenuItem>)}
              </TextField>
            )}
            {sourceId === 'requests' && (
              <TextField select size="small" label={tr('sourceOnlineInPerson')} value={channel} onChange={(e) => setChannel(e.target.value)}>
                <MenuItem value="">{tc('all')}</MenuItem><MenuItem value="ONLINE">{tr('online')}</MenuItem><MenuItem value="IN_PERSON">{tr('inPerson')}</MenuItem>
              </TextField>
            )}
          </Box>
          {!groupBy && source && (
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{tr('columns')}</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2 }}>
                {source.columns.map((c) => (
                  <FormControlLabel key={c.id} label={c.label} control={<Checkbox size="small" checked={columns.includes(c.id)} onChange={(e) => setColumns(e.target.checked ? [...columns, c.id] : columns.filter((x) => x !== c.id))} />} />
                ))}
              </Box>
            </Box>
          )}
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={run} disabled={!canRun}>{tr('showTheReport')}</Button>
            <Button variant="outlined" onClick={download} disabled={!canRun}>{tr('exportCsv')}</Button>
          </Stack>
        </Stack>
      </Paper>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {result && (
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">
            {result.groupBy ? tr('recordInTheGroupsBelow', { count: result.total }) : tr('row', { count: result.total, v1: result.shown !== undefined && result.shown < result.total ? ` ${tr('theFirstAreShownTheExport', { shown: result.shown })}` : '' })}
            {result.truncated && ` ${tr('limitedToTheFirst10000Records')}`}
          </Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label={tr('reportResult')}>
              <TableHead><TableRow>{result.columns.map((c) => <TableCell key={c.id}>{c.label}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {result.rows.map((row, i) => <TableRow key={i}>{result.columns.map((c) => <TableCell key={c.id}>{row[c.id] === '' || row[c.id] === undefined ? '—' : row[c.id]}</TableCell>)}</TableRow>)}
                {result.rows.length === 0 && <TableRow><TableCell colSpan={result.columns.length} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereIsNoData')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}
    </Stack>
  );
}
