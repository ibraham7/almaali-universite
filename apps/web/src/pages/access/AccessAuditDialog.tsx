import { tc } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Box, Chip, Dialog, DialogContent, DialogTitle, IconButton, InputAdornment, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TablePagination, TextField, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { TONES, universityColors } from '../../theme/theme';
import { ACCESS_ACTION_LABELS, accessApi, accessError, type AuditRow } from '../../api/access';
import { fmtDateTime } from './accessFormat';
import { formatAuditDetails } from './auditFormat';
import { useCodeNames } from '../../api/codeNames';

// سجل كامل لعمليات إدارة الأدوار والصلاحيات: ترقيم، وتصفية بالنوع والتاريخ، وبحث بالاسم أو نص التفاصيل.
export default function AccessAuditDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<{ key: string; total: number; rows: AuditRow[] } | null>(null);
  const [error, setError] = useState('');
  const names = useCodeNames(open);
  const key = `${page}|${pageSize}|${action}|${q}|${from}|${to}`;

  // البحث النصي يُطبَّق بعد توقف الكتابة (تأخير قصير) لتخفيف الطلبات.
  useEffect(() => {
    const timer = setTimeout(() => { setQ(search.trim()); setPage(0); }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    accessApi.auditSearch({ page: page + 1, pageSize, action: action || undefined, q: q || undefined, from: from || undefined, to: to || undefined })
      .then((d) => { if (alive) { setData({ key, total: d.total, rows: d.rows }); setError(''); } })
      .catch((e) => { if (alive) setError(accessError(e)); });
    return () => { alive = false; };
  }, [open, key, page, pageSize, action, q, from, to]);

  const loading = !data || data.key !== key;
  const rows = data?.rows ?? [];

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        {tr('rolesAndPermissionsOperationsLog')}
        <IconButton aria-label={tc('close')} onClick={onClose}><CloseRoundedIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr 0.8fr 0.8fr' }, mb: 2 }}>
          <TextField size="small" label={tr('searchNameOfWhoDidIt')} value={search} onChange={(e) => setSearch(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
          <TextField select size="small" label={tr('operationType')} value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }}>
            <MenuItem value="">{tr('allOperations')}</MenuItem>
            {Object.entries(ACCESS_ACTION_LABELS).map(([k, v]) => <MenuItem key={k} value={k}>{v.label}</MenuItem>)}
          </TextField>
          <TextField size="small" type="date" label={tr('fromDate')} value={from} onChange={(e) => { setFrom(e.target.value); setPage(0); }} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label={tr('toDate')} value={to} onChange={(e) => { setTo(e.target.value); setPage(0); }} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
        {error && <Typography color="error" sx={{ mb: 1 }}>{error}</Typography>}
        <Box sx={{ overflowX: 'auto', opacity: loading ? 0.5 : 1 }}>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>{tr('date')}</TableCell><TableCell>{tr('operation')}</TableCell><TableCell>{tr('carriedOutBy')}</TableCell><TableCell>{tr('on')}</TableCell><TableCell>{tr('details')}</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {rows.map((l) => {
                const meta = ACCESS_ACTION_LABELS[l.action] ?? { label: tr('otherOperation'), tone: 'navy' as const };
                const t = TONES[meta.tone];
                return (
                  <TableRow key={l.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{fmtDateTime(l.createdAt)}</TableCell>
                    <TableCell><Chip size="small" label={meta.label} sx={{ bgcolor: t.soft, color: t.main, fontWeight: 700 }} /></TableCell>
                    <TableCell>{l.actor}</TableCell>
                    <TableCell>{l.target ?? '—'}</TableCell>
                    <TableCell sx={{ fontSize: 12.5, maxWidth: 360, overflowWrap: 'anywhere' }}>{formatAuditDetails(l.details, names)}</TableCell>
                  </TableRow>
                );
              })}
              {!rows.length && !loading && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: universityColors.textSecondary }}>{tr('noMatchingOperations')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
        <TablePagination
          component="div" count={data?.total ?? 0} page={page} onPageChange={(_, p) => setPage(p)}
          rowsPerPage={pageSize} onRowsPerPageChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }} rowsPerPageOptions={[25, 50, 100]}
          labelRowsPerPage={tr('rowsPerPage')} labelDisplayedRows={({ from: a, to: b, count }) => tr('of', { a, b, count })}
        />
      </DialogContent>
    </Dialog>
  );
}
