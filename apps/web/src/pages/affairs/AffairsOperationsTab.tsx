import { ARROW } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useState } from 'react';
import { Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getAffairsOperations, type OperationItem } from '../../api/affairs';
import { EVENT_LABEL, STATUS_LABEL, errorText, formatDate } from './affairsUi';
import { safeLabel } from '../../api/safeLabel';

export default function AffairsOperationsTab() {
  const [items, setItems] = useState<OperationItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => getAffairsOperations(page)
    .then((r) => { setItems(r.items); setHasMore(r.hasMore); setError(''); })
    .catch((cause) => setError(errorText(cause, tr('theLogCouldNotBeLoaded')))), [page]);
  useEffect(() => { void load(); }, [load]);

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('operationsLog')}>
          <TableHead><TableRow><TableCell>{tr('time')}</TableCell><TableCell>{tr('request')}</TableCell><TableCell>{tr('operation')}</TableCell><TableCell>{tr('carriedOutBy')}</TableCell><TableCell>{tr('reasonNote')}</TableCell></TableRow></TableHead>
          <TableBody>
            {items.map((e) => (
              <TableRow key={e.id}>
                <TableCell>{formatDate(e.createdAt, true)}</TableCell>
                <TableCell>{e.requestNumber} · {e.serviceName}</TableCell>
                <TableCell>
                  {EVENT_LABEL[e.type] ?? safeLabel(e.type)}
                  {e.type === 'STATUS_CHANGED' && e.fromStatus && e.toStatus ? `: ${STATUS_LABEL[e.fromStatus]} ${ARROW} ${STATUS_LABEL[e.toStatus]}` : ''}
                </TableCell>
                <TableCell>{e.actor ?? '—'}</TableCell>
                <TableCell>{e.note ?? '—'}</TableCell>
              </TableRow>
            ))}
            {items.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoOperationsYet')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center' }}>
        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr('previous')}</Button>
        <Button disabled={!hasMore} onClick={() => setPage(page + 1)}>{tr('next')}</Button>
      </Stack>
    </Stack>
  );
}
