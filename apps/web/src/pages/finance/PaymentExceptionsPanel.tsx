import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Stack, Typography } from '@mui/material';
import { accessError } from '../../api/access';
import { paymentExceptionsApi, type ExceptionRow, type ExceptionStatus } from '../../api/paymentExceptions';
import Alert from '../../components/FeedbackAlert';
import ReasonDialog from '../../components/ReasonDialog';
import { locale, tTerm } from '../../i18n';
import { tr } from './i18n';

const STATUS: Record<ExceptionStatus, { label: string; color: 'warning' | 'success' | 'error' }> = {
  PENDING: { label: tr('exceptionPending'), color: 'warning' },
  APPROVED: { label: tr('exceptionApproved'), color: 'success' },
  REJECTED: { label: tr('exceptionRejected'), color: 'error' },
};
const day = (value: string) => new Date(value).toLocaleDateString(locale());

// طلبات المشرفين لاستثناء طلابهم من الدفعة الأولى. الموافقة تُفعّل الطالب فوراً كأنه سدّد.
export default function PaymentExceptionsPanel({ onDecided }: { onDecided: () => void }) {
  const [view, setView] = useState<ExceptionStatus>('PENDING');
  const [data, setData] = useState<{ canDecide: boolean; rows: ExceptionRow[] } | null>(null);
  const [rejecting, setRejecting] = useState<ExceptionRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const load = useCallback(() => paymentExceptionsApi.list().then(setData).catch((e) => setError(accessError(e))), []);
  useEffect(() => { void load(); }, [load]);

  const decide = async (row: ExceptionRow, approve: boolean, note?: string) => {
    setSaving(true); setError('');
    try {
      const result = await paymentExceptionsApi.decide(row.id, approve, note);
      setDone(!approve ? tr('exceptionWasRejected') : result.reason ? tr('exceptionApprovedNotActivated', { reason: result.reason }) : tr('exceptionWasApproved', { name: row.name }));
      onDecided();
    } catch (e) { setError(accessError(e)); }
    finally { setSaving(false); setRejecting(null); void load(); }
  };

  const feedback = <>
    {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
    {done && <Alert severity="success" onClose={() => setDone('')}>{done}</Alert>}
  </>;
  if (!data?.rows.length) return feedback;
  const rows = data.rows.filter((row) => row.status === view);
  return <>
    {feedback}
    <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('exceptionRequests')}</Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {(Object.keys(STATUS) as ExceptionStatus[]).map((key) => <Chip key={key} clickable color={view === key ? 'primary' : 'default'} variant={view === key ? 'filled' : 'outlined'} onClick={() => setView(key)} label={`${STATUS[key].label} (${data.rows.filter((row) => row.status === key).length})`} />)}
        </Stack>
      </Stack>
      {!rows.length && <Typography color="text.secondary">{tr('noExceptionRequests')}</Typography>}
      {rows.map((row) => <Box key={row.id} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid', borderColor: 'divider', pt: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 220 }}>
          <Typography sx={{ fontWeight: 700 }}>{row.name} ({row.universityId})</Typography>
          <Typography variant="body2">{tr('exceptionReason', { reason: row.reason })}</Typography>
          <Typography variant="caption" color="text.secondary">{tr('exceptionRequestedBy', { name: row.requestedBy, date: day(row.createdAt), semester: [tTerm(row.year), tTerm(row.semester)].filter(Boolean).join(' · ') })}</Typography>
          {row.decidedAt && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{tr('exceptionDecidedBy', { name: row.decidedBy ?? '', date: day(row.decidedAt) })}{row.decisionNote ? ` · ${row.decisionNote}` : ''}</Typography>}
        </Box>
        {row.status === 'PENDING' && data.canDecide
          ? <Stack direction="row" spacing={1}>
            <Button size="small" variant="contained" disabled={saving} onClick={() => void decide(row, true)}>{tr('approveException')}</Button>
            <Button size="small" color="error" disabled={saving} onClick={() => setRejecting(row)}>{tr('rejectException')}</Button>
          </Stack>
          : <Chip size="small" color={STATUS[row.status].color} label={STATUS[row.status].label} />}
      </Box>)}
      {view === 'PENDING' && rows.length > 0 && !data.canDecide && <Typography variant="body2" color="text.secondary">{tr('exceptionNeedsManager')}</Typography>}
    </Card>
    {rejecting && <ReasonDialog title={tr('rejectException')} message={`${rejecting.name} (${rejecting.universityId})`} saving={saving} submitLabel={tr('rejectException')} onClose={() => setRejecting(null)} onSubmit={(note) => void decide(rejecting, false, note)} />}
  </>;
}
