import { locale } from '../../i18n';
import { NextChevronIcon } from '../../components/directionIcons';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import {
  exportAuditLogs,
  getAuditLogActions,
  getAuditLogs,
  type AuditLogEntry,
  type AuditLogFilters,
  type AuditLogPage,
} from '../../api/auditLogs';
import { useAuth } from '../../auth/AuthContext';
import { MODULES } from '../central/centralLabels';
import { useCodeNames } from '../../api/codeNames';
import { actionLabel, readable, detailKey, entityLabel, parseDetails, subjectOf, summaryOf } from './auditLabels';

const dateFormatter = new Intl.DateTimeFormat(locale('ar'), { dateStyle: 'medium', timeStyle: 'short' });
const exportTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Damascus' });
const EMPTY_FILTERS = { q: '', action: '', user: '', from: '', to: '', module: '' };

export default function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AuditLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const { user } = useAuth(); const title = user?.accountType === 'SUPER_ADMIN' ? 'سجل التدقيق' : 'سجل العمليات';
  const [params] = useSearchParams(); const [initial] = useState(() => ({ ...EMPTY_FILTERS, action: params.get('action') ?? '', module: params.get('module') ?? '' }));
  const [form, setForm] = useState(initial);
  const [applied, setApplied] = useState<AuditLogFilters>(initial);
  const [saving, setSaving] = useState(false);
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

  async function save() {
    setSaving(true); setError('');
    try {
      const { items } = await exportAuditLogs(applied);
      // نص فقط: الخلية التي تبدأ برمز معادلة تُسبق بفاصلة علوية.
      const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
      const rows = [['التاريخ والوقت', 'المستخدم', 'نوع العملية', 'العنصر المتأثر', 'الوصف'], ...items.map((e) => [exportTime.format(new Date(e.createdAt)), e.userName ?? (e.userId ? 'مستخدم محذوف' : 'النظام'), actionLabel(e.action), `${entityLabel(e.entity)}${subjectOf(e.details) ? ` ${subjectOf(e.details)}` : ''}`, summaryOf(e.action, e.details)])];
      const link = URL.createObjectURL(new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = link; a.download = `${title}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(link), 10_000);
    } catch { setError('تعذر تصدير السجل. حاول مجددًا.'); } finally { setSaving(false); }
  }

  const invalidRange = Boolean(form.from && form.to && form.from > form.to);
  const hasFilters = Object.values(applied).some(Boolean);
  const sortedActions = [...actions].sort((a, b) => actionLabel(a).localeCompare(actionLabel(b), locale('ar')));
  const selectedDetails = selected ? parseDetails(selected.details) : null;
  const codeNames = useCodeNames();

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto', pb: 4 }}>
      <PageHeader icon={<HistoryRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>{title}</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            كل ما تم على النظام: من نفّذ العملية ومتى وعلى ماذا. اضغط على أي سطر لعرض تفاصيله الكاملة.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}><Button startIcon={<DownloadRoundedIcon />} onClick={() => void save()} disabled={saving || loading || !result?.items.length}>تصدير Excel</Button><Button startIcon={<RefreshRoundedIcon />} onClick={reload} disabled={loading}>تحديث</Button></Box>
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
          <TextField select size="small" label="الوحدة" value={form.module} onChange={(event) => setForm({ ...form, module: event.target.value })} sx={{ minWidth: 170 }}>
            <MenuItem value="">كل الوحدات</MenuItem>
            {Object.entries(MODULES).map(([key, m]) => <MenuItem key={key} value={key}>{m.label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="نوع العملية" value={form.action} onChange={(event) => setForm({ ...form, action: event.target.value })} sx={{ minWidth: 220 }}>
            <MenuItem value="">كل العمليات</MenuItem>
            {form.action && !actions.includes(form.action) && <MenuItem value={form.action}>{actionLabel(form.action)}</MenuItem>}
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
        <Button endIcon={<NextChevronIcon />} disabled={loading || !result?.hasMore} onClick={() => start(page + 1)}>التالي</Button>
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
                {selectedDetails && typeof selectedDetails === 'object' && Object.entries(selectedDetails).map(([key, value]) => {
                  const label = detailKey(key); const text = readable(value, codeNames);
                  return label && text ? <Field key={key} label={label} value={text} /> : null;
                })}
                {typeof selectedDetails === 'string' && readable(selectedDetails, codeNames) && <Field label="تفاصيل" value={readable(selectedDetails, codeNames)} />}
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
