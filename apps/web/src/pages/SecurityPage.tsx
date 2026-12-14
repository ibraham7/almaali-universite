import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { PageHeader } from '../components/dashboard/DashboardKit';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import Alert from '../components/FeedbackAlert';
import { getMfaStatus, mfaBegin, mfaConfirm, mfaDisable, mfaRecoveryCodes, type MfaEnrollment, type MfaStatus } from '../api/auth';
import { QrImage, RecoveryCodes } from './auth/MfaPanels';
import { mfaErrorText } from './auth/mfaError';

const codeProps = { htmlInput: { inputMode: 'numeric' as const, dir: 'ltr', maxLength: 16, style: { textAlign: 'center' as const, letterSpacing: 4 } } };

// صفحة الأمان الشخصية: تفعيل/إيقاف المصادقة الثنائية وتجديد رموز الطوارئ.
export default function SecurityPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<'none' | 'disable' | 'regen'>('none');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { getMfaStatus().then(setStatus).catch((e) => setError(mfaErrorText(e))); }, []);
  useEffect(load, [load]);

  async function run(action: () => Promise<void>) {
    setError(''); setBusy(true);
    try { await action(); } catch (e) { setError(mfaErrorText(e)); } finally { setBusy(false); }
  }

  const begin = () => run(async () => { setEnrollment(await mfaBegin()); setCode(''); });
  const confirm = (e: FormEvent) => { e.preventDefault(); void run(async () => { const r = await mfaConfirm(code.trim()); setCodes(r.recoveryCodes); setEnrollment(null); setCode(''); load(); }); };
  const submitMode = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === 'disable') { await mfaDisable(password, code.trim()); setCodes(null); }
      else { setCodes((await mfaRecoveryCodes(password, code.trim())).recoveryCodes); }
      setMode('none'); setPassword(''); setCode(''); load();
    });
  };

  return (
    <Box sx={{ maxWidth: 560 }}>
      {!embedded && <PageHeader icon={<LockOutlinedIcon />} tone="gold"><Box>
        <Typography variant="h5">الأمان</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 14 }}>حماية حسابك بخطوة تحقق ثانية من هاتفك.</Typography>
      </Box></PageHeader>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography sx={{ fontWeight: 700 }}>التحقق بخطوتين (TOTP)</Typography>
          {status && <Chip size="small" color={status.enabled ? 'success' : 'default'} label={status.enabled ? 'مفعّل' : 'غير مفعّل'} />}
        </Stack>
        {status?.required && <Alert severity="info" sx={{ mb: 2 }}>هذه الخطوة إلزامية لدورك ولا يمكن إيقافها.</Alert>}
        {codes && <Box sx={{ mb: 2 }}><RecoveryCodes codes={codes} /></Box>}

        {status && !status.enabled && !enrollment && <Button variant="contained" onClick={() => void begin()} disabled={busy}>تفعيل التحقق بخطوتين</Button>}

        {enrollment && (
          <Box component="form" onSubmit={confirm}>
            <Typography sx={{ mb: 1.5, fontSize: 14 }}>امسح الرمز بتطبيق Google Authenticator أو Microsoft Authenticator ثم أدخل الرمز الظاهر.</Typography>
            <Stack spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
              <QrImage value={enrollment.otpauthUrl} />
              <Box dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 14, wordBreak: 'break-all', textAlign: 'center' }}>{enrollment.secret}</Box>
            </Stack>
            <TextField fullWidth value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" required slotProps={codeProps} sx={{ mb: 2 }} />
            <Stack direction="row" spacing={1}>
              <Button type="submit" variant="contained" disabled={busy || code.trim().length < 6}>تأكيد وتفعيل</Button>
              <Button onClick={() => setEnrollment(null)} disabled={busy}>إلغاء</Button>
            </Stack>
          </Box>
        )}

        {status?.enabled && mode === 'none' && (
          <Stack spacing={1.5}>
            <Typography color="text.secondary" sx={{ fontSize: 14 }}>رموز الطوارئ المتبقية: {status.recoveryLeft}</Typography>
            <Stack direction="row" spacing={1}>
              <Button variant="outlined" onClick={() => { setMode('regen'); setError(''); }}>رموز طوارئ جديدة</Button>
              {!status.required && <Button color="error" variant="outlined" onClick={() => { setMode('disable'); setError(''); }}>إيقاف</Button>}
            </Stack>
          </Stack>
        )}

        {status?.enabled && mode !== 'none' && (
          <Box component="form" onSubmit={submitMode}>
            <Typography sx={{ mb: 1.5, fontSize: 14 }}>{mode === 'disable' ? 'لإيقاف التحقق بخطوتين أكّد كلمة المرور والرمز.' : 'لإنشاء رموز طوارئ جديدة (تُلغى القديمة) أكّد كلمة المرور والرمز.'}</Typography>
            <TextField fullWidth type="password" label="كلمة المرور" value={password} onChange={(e) => setPassword(e.target.value)} required sx={{ mb: 1.5 }} autoComplete="current-password" />
            <TextField fullWidth label="رمز التطبيق" value={code} onChange={(e) => setCode(e.target.value)} required slotProps={codeProps} sx={{ mb: 2 }} />
            <Stack direction="row" spacing={1}>
              <Button type="submit" variant="contained" color={mode === 'disable' ? 'error' : 'primary'} disabled={busy || !password || code.trim().length < 6}>تأكيد</Button>
              <Button onClick={() => { setMode('none'); setPassword(''); setCode(''); }} disabled={busy}>إلغاء</Button>
            </Stack>
          </Box>
        )}
      </Paper>
    </Box>
  );
}
