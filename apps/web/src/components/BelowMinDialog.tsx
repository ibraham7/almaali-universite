import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { tc } from '../i18n';

const MIN_REASON = 3;

// ساعات أقل من الحد الأدنى للفصل: يُكتب السبب ليطّلع عليه المشرف الأكاديمي. تظهر عندما يعيد الخادم الرمز BELOW_MIN.
export default function BelowMinDialog({ message, saving, submitLabel, onClose, onSubmit }: { message: string; saving: boolean; submitLabel: string; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={Boolean(message)} onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><WarningAmberRoundedIcon color="warning" />{tc('belowMinTitle')}</DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 2 }}>{message}</Typography>
        <TextField fullWidth multiline minRows={3} label={tc('belowMinReason')} value={reason} onChange={(event) => setReason(event.target.value.slice(0, 500))} />
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>{tc('back')}</Button>
        <Button variant="contained" disabled={saving || reason.trim().length < MIN_REASON} onClick={() => onSubmit(reason.trim())}>{submitLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
