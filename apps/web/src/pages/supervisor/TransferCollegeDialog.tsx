import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import axios from 'axios';
import { getColleges, type College } from '../../api/academicStructure';
import { transferStudentCollege } from '../../api/students';

function errorText(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    return Array.isArray(message) ? joinList(message) : typeof message === 'string' ? message : tr('theTransferCouldNotBeCompleted');
  }
  return tr('theTransferCouldNotBeCompleted');
}

export default function TransferCollegeDialog({ open, student, onClose, onDone }: {
  open: boolean;
  student: { id: string; universityId: string; name: string; collegeId?: string | null } | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [colleges, setColleges] = useState<College[]>([]);
  const [collegeId, setCollegeId] = useState('');
  const [reason, setReason] = useState('');
  const [year, setYear] = useState('');
  const [needsYear, setNeedsYear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    getColleges().then((items) => { if (active) setColleges(items.filter((item) => item.isActive !== false)); }).catch(() => { if (active) setError(tr('theCollegesCouldNotBeLoaded')); });
    return () => { active = false; };
  }, [open]);

  const close = () => { if (!busy) { setCollegeId(''); setReason(''); setYear(''); setNeedsYear(false); setError(''); onClose(); } };

  async function transfer() {
    if (!student) return;
    setBusy(true); setError('');
    try {
      const result = await transferStudentCollege(student.id, {
        collegeId, reason: reason.trim() || undefined, ...(year ? { admissionYear: Number(year) } : {}),
      });
      onDone(tr('theStudentWasTransferredToThe', { college: result.college, universityId: result.universityId, previousUniversityId: result.previousUniversityId }));
      setCollegeId(''); setReason(''); setYear(''); setNeedsYear(false);
      onClose();
    } catch (cause) {
      const text = errorText(cause);
      // i18n-data: رسالة الخادم باللغتين.
      if (/أدخل سنة القبول|Enter the admission year/.test(text)) setNeedsYear(true);
      setError(text);
    } finally { setBusy(false); }
  }

  const target = colleges.find((college) => college.id === collegeId);
  return <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
    <DialogTitle>{tr('transferTheStudentToAnotherCollege')}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        {error && <Alert severity="error">{error}</Alert>}
        <Alert severity="info">
          {tr('theStudentWillGetANew', { v0: student ? `${student.name} — ${student.universityId}. ` : '' })}
        </Alert>
        <TextField select required label={tr('newCollege')} value={collegeId} onChange={(event) => setCollegeId(event.target.value)}>
          {colleges.filter((college) => college.id !== student?.collegeId).map((college) => (
            <MenuItem key={college.id} value={college.id}>{tTerm(college.nameAr)}{college.code ? ` ${tr('code2', { code: college.code })}` : ` ${tr('noCode2')}`}</MenuItem>
          ))}
        </TextField>
        {target && !target.code && <Alert severity="warning">{tr('thisCollegeHasNoCodeAdd')}</Alert>}
        {needsYear && <TextField label={tr('admissionYear4Digits')} value={year} placeholder="2027" onChange={(event) => setYear(event.target.value.replace(/\D/g, '').slice(0, 4))}
          helperText={tr('theStudentsCurrentIdDoesNot')} />}
        <TextField label={tr('transferReasonOptional')} value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button disabled={busy} onClick={close}>{tc('cancel')}</Button>
      <Button variant="contained" color="warning" disabled={busy || !collegeId || Boolean(target && !target.code)} onClick={() => void transfer()}>
        {busy ? <CircularProgress size={20} color="inherit" /> : tr('transfer')}
      </Button>
    </DialogActions>
  </Dialog>;
}
