import { joinList, start } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { checkUsersDeletion, deleteUnlinkedUsers, type DeletionCheck, type SystemUser } from '../../api/users';
import { TONES, universityColors } from '../../theme/theme';

const box = { borderRadius: '12px', border: `1px solid ${universityColors.border}`, maxHeight: 220, overflowY: 'auto' };
const row = { px: 1.75, py: 1.1, '& + &': { borderTop: `1px solid ${universityColors.border}` } };
const count = (n: number) => (n === 1 ? 'حساب واحد' : n === 2 ? 'حسابين' : n <= 10 ? `${n} حسابات` : `${n} حساباً`);

// يفحص الحسابات أولاً ثم يعرض ما سيُحذف وما لن يُحذف مع السبب. لا يُحذف إلا غير المرتبط بأي سجل.
export default function DeleteUsersDialog({ users, onClose, onDone }: { users: SystemUser[]; onClose: () => void; onDone: (message: string) => void }) {
  const [rows, setRows] = useState<DeletionCheck[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    checkUsersDeletion(users.map((u) => u.id)).then((r) => { if (alive) setRows(r); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [users]);
  const free = rows?.filter((r) => !r.blockers.length) ?? [];
  const linked = rows?.filter((r) => r.blockers.length) ?? [];
  const login = (id: string) => { const u = users.find((x) => x.id === id); return u?.username ?? u?.email ?? ''; };
  async function remove() {
    setBusy(true); setErr('');
    try {
      const r = await deleteUnlinkedUsers(free.map((x) => x.id));
      onDone(`تم حذف ${count(r.deleted.length)}.${linked.length + r.skipped.length ? ` وبقي ${count(linked.length + r.skipped.length)} لارتباطها بسجلات في النظام.` : ''}`);
    } catch (e) { setErr(accessError(e)); setBusy(false); }
  }
  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>حذف الحسابات</DialogTitle>
      <DialogContent dividers>
        {err && <Alert inline severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        {!rows && !err && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 3, justifyContent: 'center' }}><CircularProgress size={22} /><Typography>جارٍ فحص ارتباطات الحسابات...</Typography></Box>}
        {free.length > 0 && (
          <Box sx={{ mb: linked.length ? 2.5 : 0 }}>
            <Typography sx={{ fontWeight: 800, mb: 1, color: TONES.red.main }}>سيُحذف نهائياً ({free.length})</Typography>
            <Box sx={box}>{free.map((r) => <Box key={r.id} sx={row}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{r.name}</Typography><Typography dir="ltr" sx={{ fontSize: 12, color: 'text.secondary', textAlign: start }}>{login(r.id)}</Typography></Box>)}</Box>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 1 }}>تُحذف معه أدواره وصلاحياته وإشعاراته، ولا يمكن التراجع. يصبح اسم الدخول متاحاً لحساب جديد.</Typography>
          </Box>
        )}
        {linked.length > 0 && (
          <Box>
            <Typography sx={{ fontWeight: 800, mb: 1 }}>لن يُحذف ({linked.length})</Typography>
            <Box sx={box}>{linked.map((r) => <Box key={r.id} sx={row}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{r.name}</Typography><Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>السبب: {joinList(r.blockers)}</Typography></Box>)}</Box>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 1 }}>الحساب المرتبط يمكن إيقافه: «عرض التفاصيل» ثم الحالة «معطل».</Typography>
          </Box>
        )}
        {rows && !rows.length && <Typography>لم تعد هذه الحسابات موجودة.</Typography>}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>{free.length ? 'إلغاء' : 'إغلاق'}</Button>
        {free.length > 0 && <Button color="error" variant="contained" disabled={busy} onClick={() => void remove()}>{busy ? <CircularProgress size={20} /> : `حذف نهائي (${free.length})`}</Button>}
      </DialogActions>
    </Dialog>
  );
}
