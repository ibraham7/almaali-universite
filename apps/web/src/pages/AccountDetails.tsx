import { start, tAccount, tc } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { Avatar, Box, Button, Stack, TextField, Typography } from '@mui/material';
import Alert from '../components/FeedbackAlert';
import { accountApi, squareAvatar, type AccountContact } from '../api/account';
import { accessError } from '../api/access';
import { universityColors } from '../theme/theme';

// بيانات قابلة للتعديل: الصورة الشخصية، رقم الهاتف، البريد البديل لاستعادة الحساب.
export default function AccountDetails({ name }: { name: string }) {
  const [contact, setContact] = useState<AccountContact | null>(null);
  const [phone, setPhone] = useState('');
  const [mail, setMail] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const applyContact = (c: AccountContact) => { setContact(c); setPhone(c.phone ?? ''); setMail(c.recoveryEmail ?? ''); };
  const loadPhoto = (has: boolean) => {
    if (!has) { setPhoto((old) => { if (old) URL.revokeObjectURL(old); return ''; }); return; }
    accountApi.avatarBlob().then((b) => setPhoto((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); })).catch(() => undefined);
  };

  useEffect(() => {
    let alive = true;
    accountApi.me().then((c) => { if (!alive) return; applyContact(c); loadPhoto(c.hasAvatar); }).catch((e) => { if (alive) setMsg({ ok: false, text: accessError(e) }); });
    return () => { alive = false; };
  }, []);

  const run = async (action: () => Promise<void>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await action(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: e instanceof Error && !('response' in e) ? e.message : accessError(e) }); } finally { setBusy(false); }
  };
  const changed = contact ? phone.trim() !== (contact.phone ?? '') || mail.trim().toLowerCase() !== (contact.recoveryEmail ?? '') : false;

  return (
    <Stack spacing={2}>
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Avatar src={photo || undefined} sx={{ width: 84, height: 84, fontSize: 32, bgcolor: universityColors.navyDark }}>{name.slice(0, 1)}</Avatar>
        <Box>
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" disabled={busy} onClick={() => input.current?.click()}>{contact?.hasAvatar ? tAccount('changePhoto') : tAccount('uploadPhoto')}</Button>
            {contact?.hasAvatar && <Button size="small" color="error" disabled={busy} onClick={() => void run(async () => { await accountApi.removeAvatar(); setContact({ ...contact, hasAvatar: false }); loadPhoto(false); }, tAccount('thePhotoWasDeleted'))}>{tc('delete')}</Button>}
          </Stack>
          <Typography sx={{ fontSize: 12, color: universityColors.textSecondary, mt: 0.75 }}>{tAccount('jpgPngOrWebpCroppedTo')}</Typography>
        </Box>
        <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
          const file = e.target.files?.[0]; e.target.value = '';
          if (file) void run(async () => { await accountApi.setAvatar(await squareAvatar(file)); setContact((c) => (c ? { ...c, hasAvatar: true } : c)); loadPhoto(true); }, tAccount('thePhotoWasUpdated'));
        }} />
      </Stack>
      <TextField size="small" label={tAccount('phoneNumber')} value={phone} onChange={(e) => setPhone(e.target.value)} slotProps={{ htmlInput: { inputMode: 'tel', style: { direction: 'ltr', textAlign: start, unicodeBidi: 'plaintext' } } }} helperText={tAccount('digitsOnlyItMayStartWith')} fullWidth />
      <TextField size="small" label={tAccount('alternativeEmailForAccountRecovery')} value={mail} onChange={(e) => setMail(e.target.value)} slotProps={{ htmlInput: { inputMode: 'email', style: { direction: 'ltr', textAlign: start } } }} helperText={tAccount('mustDifferFromTheAccountEmail')} fullWidth />
      <Box><Button variant="contained" disabled={busy || !changed} sx={{ borderRadius: '10px' }} onClick={() => void run(async () => applyContact(await accountApi.update({ phone: phone.trim(), recoveryEmail: mail.trim() })), tAccount('yourDetailsWereSaved'))}>{tc('save')}</Button></Box>
      <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tAccount('theNamePrimaryEmailAndAccount')}</Typography>
    </Stack>
  );
}
