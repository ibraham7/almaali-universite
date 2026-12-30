import { tc } from '../../i18n';
import { tr } from './i18n';
import RowActions from '../../components/RowActions';
import { useCallback, useEffect, useState } from 'react';
import { Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Pagination, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getIssuedDocuments, revokeDocument, type IssuedDocumentRow } from '../../api/affairs';
import DocumentTypes from './DocumentTypes';
import { DOCUMENT_STATUS_LABEL, errorText, formatDate } from './affairsUi';

function IssuedList() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<IssuedDocumentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revoking, setRevoking] = useState<IssuedDocumentRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [search]);

  const load = useCallback(() => getIssuedDocuments({ search: query || undefined, status: status || undefined, page })
    .then((r) => { setRows(r.items); setTotal(r.total); setPageSize(r.pageSize); setError(''); })
    .catch((cause) => setError(errorText(cause, tr('theDocumentsCouldNotBeLoaded')))), [query, status, page]);
  useEffect(() => { void load(); }, [load]);

  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    try { await revokeDocument(revoking.id, reason.trim()); setMessage(tr('documentWasCancelled', { number: revoking.number })); setRevoking(null); setReason(''); await load(); }
    catch (cause) { setError(errorText(cause)); setRevoking(null); }
    finally { setBusy(false); }
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField size="small" label={tr('searchDocumentNumberUniversityIdName')} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
        <Stack direction="row" spacing={1}>
          {[['', tc('all')], ['ACTIVE', tr('active')], ['REVOKED', tr('cancelled')]].map(([v, l]) => (
            <Chip key={v} label={l} clickable color={status === v ? 'primary' : 'default'} variant={status === v ? 'filled' : 'outlined'} onClick={() => { setStatus(v); setPage(1); }} />
          ))}
        </Stack>
      </Stack>
      <Alert severity="info">{tr('aDocumentIsIssuedFromThe')}</Alert>
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('issuedDocuments')}>
          <TableHead><TableRow><TableCell>{tr('documentNumber')}</TableCell><TableCell>{tr('type')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('request')}</TableCell><TableCell>{tr('issueDate')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((d) => (
              <TableRow key={d.id}>
                <TableCell sx={{ fontWeight: 700 }}>{d.number}</TableCell>
                <TableCell>{d.typeName}</TableCell>
                <TableCell>{d.studentName}<br /><small>{d.universityId}</small></TableCell>
                <TableCell>{d.requestNumber ?? '—'}</TableCell>
                <TableCell>{formatDate(d.issuedAt)}</TableCell>
                <TableCell><Chip size="small" color={d.status === 'ACTIVE' ? 'success' : 'error'} label={DOCUMENT_STATUS_LABEL[d.status]} />{d.revokedReason && <><br /><small>{d.revokedReason}</small></>}</TableCell>
                <TableCell>
                  <RowActions slots={[
                    { key: 'print', label: tr('viewPrint'), width: 92, href: `/documents/${d.id}` },
                    { key: 'revoke', label: tc('cancel'), width: 56, color: 'warning', show: d.status === 'ACTIVE', onClick: () => { setRevoking(d); setReason(''); } },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoDocuments')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {total > pageSize && <Pagination count={Math.ceil(total / pageSize)} page={page} onChange={(_, v) => setPage(v)} sx={{ alignSelf: 'center' }} />}
      <Dialog open={Boolean(revoking)} onClose={busy ? undefined : () => setRevoking(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('cancelDocument', { number: revoking?.number })}</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth margin="dense" label={tr('cancellationReasonRequired')} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Typography variant="caption" color="text.secondary">{tr('theDocumentIsKeptWithThe')}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRevoking(null)} disabled={busy}>{tr('goBack')}</Button>
          <Button color="warning" variant="contained" onClick={revoke} disabled={busy || !reason.trim()}>{tr('confirmTheCancellation')}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

export default function AffairsDocumentsTab() {
  const [section, setSection] = useState<'issued' | 'types'>('issued');
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1}>
        <Chip label={tr('issuedDocuments')} clickable color={section === 'issued' ? 'primary' : 'default'} variant={section === 'issued' ? 'filled' : 'outlined'} onClick={() => setSection('issued')} />
        <Chip label={tr('documentTypesAndTemplates')} clickable color={section === 'types' ? 'primary' : 'default'} variant={section === 'types' ? 'filled' : 'outlined'} onClick={() => setSection('types')} />
      </Stack>
      {section === 'issued' ? <IssuedList /> : <DocumentTypes />}
    </Stack>
  );
}
