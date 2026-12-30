import { tAuth, tc } from '../../i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { Box, Button, Checkbox, CircularProgress, FormControlLabel, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import QRCode from 'qrcode';
import { mfaErrorText } from './mfaError';
import { mfaEnableRequest, mfaSetupRequest, mfaVerifyRequest, type MfaEnrollment } from '../../api/auth';
import type { SessionResponse } from '../../types/auth';

// صورة QR لرابط otpauth، تُرسم محلياً في المتصفح (لا يُرسل السر لأي خدمة خارجية).
export function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { margin: 1, width: 220 }).then((url) => { if (alive) setSrc(url); }).catch(() => undefined);
    return () => { alive = false; };
  }, [value]);
  return src ? <Box component="img" src={src} alt={tAuth('qrCodeForAddingTheAccount')} sx={{ width: 220, height: 220, bgcolor: '#fff', p: 1, borderRadius: 2, border: '1px solid', borderColor: 'divider' }} /> : <CircularProgress size={28} />;
}

export function RecoveryCodes({ codes }: { codes: string[] }) {
  return (
    <Box>
      <Alert severity="warning" sx={{ mb: 1.5 }}>{tAuth('saveTheseRecoveryCodesInA')}</Alert>
      <Box dir="ltr" sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.75, p: 1.5, bgcolor: 'action.hover', borderRadius: 2, fontFamily: 'monospace', fontSize: 15, textAlign: 'center' }}>
        {codes.map((code) => <span key={code}>{code}</span>)}
      </Box>
      <Button size="small" sx={{ mt: 1 }} onClick={() => void navigator.clipboard?.writeText(codes.join('\n'))}>{tAuth('copyCodes')}</Button>
    </Box>
  );
}

// الخطوة الثانية بعد كلمة السر: رمز التطبيق أو رمز طوارئ.
export function MfaCodeStep({ token, onSession, onBack }: { token: string; onSession: (session: SessionResponse) => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setBusy(true);
    try { onSession(await mfaVerifyRequest(token, code.trim(), remember)); } catch (cause) { setError(mfaErrorText(cause)); } finally { setBusy(false); }
  }

  return (
    <Box component="form" onSubmit={submit}>
      <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>{tAuth('twoStepVerification')}</Typography>
      <Typography color="text.secondary" sx={{ mb: 2.5, fontSize: 14 }}>{tAuth('openTheAuthenticatorAppOnYour')}</Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <TextField fullWidth autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" autoComplete="one-time-code" required slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr', maxLength: 16, style: { textAlign: 'center', letterSpacing: 6, fontSize: 22 } } }} sx={{ mb: 1 }} />
      <FormControlLabel sx={{ mb: 1.5 }} control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label={tAuth('rememberThisDeviceFor30Days')} />
      <Button fullWidth type="submit" variant="contained" size="large" disabled={busy || code.trim().length < 6}>{busy ? tAuth('verifying') : tc('confirm')}</Button>
      <Button fullWidth sx={{ mt: 1 }} onClick={onBack} disabled={busy}>{tc('back')}</Button>
    </Box>
  );
}

// أول دخول لدور إلزامي: مسح QR ثم إدخال رمز ثم عرض رموز الطوارئ مرة واحدة.
export function MfaSetupStep({ token, onSession, onBack }: { token: string; onSession: (session: SessionResponse) => void; onBack: () => void }) {
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<(SessionResponse & { recoveryCodes: string[] }) | null>(null);

  useEffect(() => {
    let alive = true;
    mfaSetupRequest(token).then((data) => { if (alive) setEnrollment(data); }).catch((cause) => { if (alive) setError(mfaErrorText(cause)); });
    return () => { alive = false; };
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setBusy(true);
    try { setDone(await mfaEnableRequest(token, code.trim(), remember)); } catch (cause) { setError(mfaErrorText(cause)); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 800, mb: 1.5 }}>{tAuth('twoStepVerificationIsOn')}</Typography>
        <RecoveryCodes codes={done.recoveryCodes} />
        <Button fullWidth variant="contained" size="large" sx={{ mt: 2.5 }} onClick={() => onSession(done)}>{tAuth('iSavedThemContinue')}</Button>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={submit}>
      <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>{tAuth('turnOnTwoStepVerification')}</Typography>
      <Typography color="text.secondary" sx={{ mb: 2, fontSize: 14 }}>{tAuth('thisAccountRequiresASecondVerification')}</Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {enrollment ? (
        <Stack spacing={1.5} sx={{ mb: 2.5, alignItems: 'center' }}>
          <QrImage value={enrollment.otpauthUrl} />
          <Typography variant="caption" color="text.secondary">{tAuth('orEnterThisKeyManuallyIn')}</Typography>
          <Box dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 14, letterSpacing: 1, wordBreak: 'break-all', textAlign: 'center' }}>{enrollment.secret}</Box>
        </Stack>
      ) : !error && <Box sx={{ textAlign: 'center', mb: 2 }}><CircularProgress size={28} /></Box>}
      <TextField fullWidth value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" autoComplete="one-time-code" required disabled={!enrollment} slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr', maxLength: 8, style: { textAlign: 'center', letterSpacing: 6, fontSize: 22 } } }} sx={{ mb: 1 }} />
      <FormControlLabel sx={{ mb: 1.5 }} control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label={tAuth('rememberThisDeviceFor30Days')} />
      <Button fullWidth type="submit" variant="contained" size="large" disabled={busy || !enrollment || code.trim().length < 6}>{busy ? tAuth('turningOn') : tAuth('turnOnAndContinue')}</Button>
      <Button fullWidth sx={{ mt: 1 }} onClick={onBack} disabled={busy}>{tc('back')}</Button>
    </Box>
  );
}
