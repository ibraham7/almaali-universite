import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useState } from 'react';
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import axios from 'axios';
import { STUDENT_STATUS_LABEL, allowedStudentStatuses, changeStudentStatus, studentStatusLabel } from '../../api/students';

function errorText(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    return Array.isArray(message) ? joinList(message) : typeof message === 'string' ? message : tr('theStatusCouldNotBeChanged');
  }
  return tr('theStatusCouldNotBeChanged');
}

const WARNING: Record<string, string> = {
  WITHDRAWN: tr('aWithdrawnStudentReturnsLaterAs'),
  DISMISSED: tr('aDismissedStudentCanOnlyView'),
  DEREGISTERED: tr('deregistrationIsFinalTheStudentCan'),
  GRADUATED: tr('graduationIsFinalLaterItWill'),
  DEFERRED: tr('aDeferredStudentCannotRegisterFor'),
};

// تغيير حالة الطالب الأكاديمية/الإدارية: الانتقالات المسموحة فقط، والسبب إلزامي.
export default function ChangeStudentStatusDialog({ open, student, role, onClose, onDone }: {
  open: boolean;
  student: { id: string; universityId: string; name: string; status: string; deferredUntil?: string | null } | null;
  role?: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const options = student ? allowedStudentStatuses(student.status, role) : [];
  const close = () => { if (!busy) { setStatus(''); setReason(''); setReturnDate(''); setError(''); onClose(); } };
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  async function save() {
    if (!student) return;
    setBusy(true); setError('');
    try {
      await changeStudentStatus(student.id, { status, reason: reason.trim(), ...(status === 'DEFERRED' ? { returnDate } : {}) });
      onDone(status === 'DEFERRED' && student.status === 'DEFERRED' ? tr('theReturnDateOfWasChanged', { name: student.name, returnDate }) : tr('theStatusOfWasChangedTo', { name: student.name, status: studentStatusLabel(status), v2: status === 'DEFERRED' ? ` ${tr('returnsToContinuingAutomaticallyOn', { returnDate })}` : '' }));
      setStatus(''); setReason(''); setReturnDate('');
      onClose();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  return <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
    <DialogTitle>{tr('changeTheStudentsStatus')}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        {error && <Alert severity="error">{error}</Alert>}
        {student && <Alert severity="info">{tr('currentStatus', { name: student.name, universityId: student.universityId, status: studentStatusLabel(student.status) })}</Alert>}
        {student && options.length === 0 && <Alert severity="warning">{tr('yourAccountHasNoAllowedChanges')}</Alert>}
        <TextField select required label={tr('newStatus')} value={status} disabled={options.length === 0} onChange={(event) => setStatus(event.target.value)}>
          {options.map((value) => <MenuItem key={value} value={value}>{value === student?.status ? tr('changeTheReturnDateStaysDeferred') : STUDENT_STATUS_LABEL[value]}</MenuItem>)}
        </TextField>
        {WARNING[status] && <Alert severity="warning">{WARNING[status]}</Alert>}
        {status === 'DEFERRED' && <TextField required type="date" label={tr('returnDate')} value={returnDate} onChange={(event) => setReturnDate(event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: tomorrow } }}
          helperText={student?.deferredUntil ? tr('currentDateOnThisDateThe', { v0: student.deferredUntil.slice(0, 10) }) : tr('onThisDateTheStudentReturns')} />}
        <TextField required label={tr('changeReason')} value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={2}
          helperText={tr('theReasonIsRecordedWithYour')} slotProps={{ htmlInput: { maxLength: 500 } }} />
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button disabled={busy} onClick={close}>{tc('cancel')}</Button>
      <Button variant="contained" disabled={busy || !status || !reason.trim() || (status === 'DEFERRED' && !returnDate)} onClick={() => void save()}>
        {busy ? <CircularProgress size={20} color="inherit" /> : tr('changeTheStatus')}
      </Button>
    </DialogActions>
  </Dialog>;
}
