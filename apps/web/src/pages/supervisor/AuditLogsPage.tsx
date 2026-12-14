import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useCallback, useEffect, useState } from 'react';

import {
  getAuditLogActions,
  getAuditLogs,
  type AuditLogEntry,
  type AuditLogFilters,
  type AuditLogPage,
} from '../../api/auditLogs';
import { actionLabel, detailKey, detailValue, entityLabel, parseDetails, subjectOf, summaryOf } from './auditLabels';

const dateFormatter = new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' });
const EMPTY_FILTERS = { q: '', action: '', user: '', from: '', to: '' };

export default function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AuditLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState<AuditLogFilters>({});
  const [actions, setActions] = useState<string[]>([]);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  const reload = useCallback(() => setRefresh((value) => value + 1), []);

  useEffect(() => { getAuditLogActions().then(setActions).catch(() => undefined); }, []);

  useEffect(() => {
    let active = true;
    getAuditLogs(page, applied)
      .then((data) => { if (active) setResult(data); })
      .catch(() => { if (active) setError('تعذر تحميل سجل العمليات. حاول مجددًا.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, refresh, applied]);

  function start(nextPage: number, nextFilters: AuditLogFilters = applied) {
    setResult(null);
    setError('');
    setLoading(true);
    setPage(nextPage);
    setApplied(nextFilters);
  }

  const invalidRange = Boolean(form.from && form.to && form.from > form.to);
  const hasFilters = Object.values(applied).some(Boolean);
  const sortedActions = [...actions].sort((a, b) => actionLabel(a).localeCompare(actionLabel(b), 'ar'));
  const selectedDetails = selected ? parseDetails(selected.details) : null;

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto', pb: 4 }}>
      <PageHeader icon={<HistoryRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>سجل العمليات</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            كل ما تم على النظام: من نفّذ العملية ومتى وعلى ماذا. اضغط على أي سطر لعرض تفاصيله الكاملة.
          </Typography>
        </Box>
        <Button startIcon={<RefreshRoundedIcon />} onClick={reload} disabled={loading}>تحديث</Button>
      </PageHeader>

      <Paper
        variant="outlined"
        component="form"
        role="search"
        aria-label="بحث وتصفية سجل العمليات"
        onSubmit={(event) => { event.preventDefault(); if (!invalidRange) start(1, { ...form }); }}
        sx={{ p: 2, mb: 2 }}
      >
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <TextField size="small" label="بحث" placeholder="كلمة من الوصف أو الاسم" value={form.q} onChange={(event) => setForm({ ...form, q: event.target.value })} sx={{ minWidth: 200, flex: 1 }} />
          <TextField size="small" label="المستخدم" placeholder="اسم من نفّذ العملية" value={form.user} onChange={(event) => setForm({ ...form, user: event.target.value })} sx={{ minWidth: 180 }} />
          <TextField select size="small" label="نوع العملية" value={form.action} onChange={(event) => setForm({ ...form, action: event.target.value })} sx={{ minWidth: 220 }}>
            <MenuItem value="">كل العمليات</MenuItem>
            {sortedActions.map((action) => <MenuItem key={action} value={action}>{actionLabel(action)}</MenuItem>)}
          </TextField>
          <TextField size="small" type="date" label="من تاريخ" value={form.from} onChange={(event) => setForm({ ...form, from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label="إلى تاريخ" value={form.to} error={invalidRange} helperText={invalidRange ? 'تاريخ النهاية قبل البداية' : undefined} onChange={(event) => setForm({ ...form, to: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <Button type="submit" variant="contained" disabled={invalidRange || loading}>بحث</Button>
          {(hasFilters || Object.values(form).some(Boolean)) && (
            <Button onClick={() => { setForm(EMPTY_FILTERS); start(1, {}); }}>مسح التصفية</Button>
          )}
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress aria-label="جارٍ تحميل سجل العمليات" />
        </Box>
      ) : result?.items.length ? (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="سجل العمليات">
            <TableHead>
              <TableRow>
                <TableCell>التاريخ والوقت</TableCell>
                <TableCell>المستخدم</TableCell>
                <TableCell>نوع العملية</TableCell>
                <TableCell>العنصر المتأثر</TableCell>
                <TableCell>الوصف</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {result.items.map((entry) => {
                const subject = subjectOf(entry.details);
                return (
                  <TableRow
                    key={entry.id}
                    hover
                    tabIndex={0}
                    onClick={() => setSelected(entry)}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(entry); } }}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{dateFormatter.format(new Date(entry.createdAt))}</TableCell>
                    <TableCell>{entry.userName ?? (entry.userId ? 'مستخدم محذوف' : 'النظام')}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{actionLabel(entry.action)}</TableCell>
                    <TableCell>{entityLabel(entry.entity)}{subject ? ` · ${subject}` : ''}</TableCell>
                    <TableCell sx={{ maxWidth: 380, overflowWrap: 'anywhere' }}>{summaryOf(entry.action, entry.details)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      ) : !error ? (
        <Alert severity="info">{hasFilters ? 'لا توجد عمليات مطابقة للبحث.' : 'لا توجد عمليات مسجلة في هذه الصفحة.'}</Alert>
      ) : null}

      <Stack direction="row" spacing={2} useFlexGap sx={{ mt: 3, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Button startIcon={<ChevronRightRoundedIcon />} disabled={loading || page === 1} onClick={() => start(page - 1)}>السابق</Button>
        <Typography variant="body2">صفحة {page}</Typography>
        <Button endIcon={<ChevronLeftRoundedIcon />} disabled={loading || !result?.hasMore} onClick={() => start(page + 1)}>التالي</Button>
      </Stack>

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} fullWidth maxWidth="sm" aria-labelledby="audit-detail-title">
        {selected && (
          <>
            <DialogTitle id="audit-detail-title">{actionLabel(selected.action)}</DialogTitle>
            <DialogContent dividers>
              <Stack spacing={1.5}>
                <Field label="التاريخ والوقت" value={dateFormatter.format(new Date(selected.createdAt))} />
                <Field label="المستخدم الذي نفّذ العملية" value={selected.userName ?? (selected.userId ? 'مستخدم محذوف' : 'النظام')} />
                <Field label="العنصر المتأثر" value={`${entityLabel(selected.entity)}${subjectOf(selected.details) ? ` · ${subjectOf(selected.details)}` : ''}`} />
                <Field label="الوصف" value={summaryOf(selected.action, selected.details)} />
                {selectedDetails && typeof selectedDetails === 'object' && Object.entries(selectedDetails).map(([key, value]) => (
                  <Field key={key} label={detailKey(key)} value={detailValue(value)} />
                ))}
                {typeof selectedDetails === 'string' && <Field label="تفاصيل" value={selectedDetails} />}
                <Typography variant="subtitle2" sx={{ pt: 1, color: 'text.secondary' }}>تفاصيل تقنية</Typography>
                <Field label="رمز العملية" value={selected.action} technical />
                <Field label="نوع السجل" value={selected.entity} technical />
                {selected.entityId && <Field label="معرّف العنصر" value={selected.entityId} technical />}
                {selected.userId && <Field label="معرّف المستخدم" value={selected.userId} technical />}
                <Field label="معرّف السجل" value={selected.id} technical />
              </Stack>
            </DialogContent>
            <DialogActions><Button onClick={() => setSelected(null)}>إغلاق</Button></DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}

function Field({ label, value, technical }: { label: string; value: string; technical?: boolean }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="body2" dir={technical ? 'ltr' : undefined} sx={{ overflowWrap: 'anywhere', textAlign: technical ? 'right' : undefined, fontFamily: technical ? 'monospace' : undefined }}>{value}</Typography>
    </Box>
  );
}
