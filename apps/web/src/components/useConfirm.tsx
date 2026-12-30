import { tc } from '../i18n';
import { useCallback, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';

export interface Question { title: string; text?: string; label: string; danger?: boolean }
// سؤال تأكيد بنافذة الموقع نفسه: if (await sure({...})) ...
export function useConfirm() {
  const [ask, setAsk] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);
  const sure = useCallback((q: Question) => new Promise<boolean>((answer) => setAsk({ ...q, answer })), []);
  const done = (yes: boolean) => { ask?.answer(yes); setAsk(null); };
  const node = ask && (
    <Dialog open onClose={() => done(false)} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 800 }}>{ask.title}</DialogTitle>
      {ask.text && <DialogContent><DialogContentText>{ask.text}</DialogContentText></DialogContent>}
      <DialogActions><Button onClick={() => done(false)}>{tc('cancel')}</Button><Button autoFocus variant="contained" color={ask.danger ? 'error' : 'primary'} onClick={() => done(true)}>{ask.label}</Button></DialogActions>
    </Dialog>
  );
  return { sure, node };
}
