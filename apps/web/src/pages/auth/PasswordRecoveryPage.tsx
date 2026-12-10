import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Link as MuiLink, Paper, TextField, Typography } from '@mui/material';
import { forgotPasswordRequest, resetPasswordRequest } from '../../api/auth';

function errorText(error: unknown) {
  const data = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
  if (message?.includes('longer than or equal to 12')) return 'كلمة المرور لازم تكون 12 حرفاً على الأقل.';
  return message ?? 'تعذّر تنفيذ الطلب. حاول مرة أخرى.';
}

// استعادة كلمة المرور: /forgot-password (طلب الرابط) و/reset-password?token=... (تعيين كلمة جديدة).
export default function PasswordRecoveryPage({ mode }: { mode: 'forgot' | 'reset' }) {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (mode === 'reset' && password !== confirm) { setError('كلمتا المرور غير متطابقتين.'); return; }
    setLoading(true);
    try {
      setDone(mode === 'forgot' ? (await forgotPasswordRequest(identifier)).message : (await resetPasswordRequest(token, password)).message);
    } catch (e) { setError(errorText(e)); } finally { setLoading(false); }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: '#F4F7FA', p: 2 }} dir="rtl">
      <Paper component="form" onSubmit={submit} elevation={0} sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 4 }, border: '1px solid', borderColor: 'divider' }}>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 800, mb: 1 }}>{mode === 'forgot' ? 'استعادة كلمة المرور' : 'تعيين كلمة مرور جديدة'}</Typography>
        {done ? (
          <>
            <Alert severity="success" sx={{ my: 2 }}>{done}</Alert>
            <Button component={Link} to="/login" fullWidth variant="contained">الذهاب لتسجيل الدخول</Button>
          </>
        ) : mode === 'reset' && !token ? (
          <Alert severity="error" sx={{ mt: 2 }}>الرابط غير صالح. اطلب رابطاً جديداً من صفحة «نسيت كلمة المرور».</Alert>
        ) : (
          <>
            <Typography sx={{ fontSize: 14, color: '#4A5A70', mb: 2 }}>
              {mode === 'forgot' ? 'اكتب الرقم الجامعي أو اسم المستخدم، وسنرسل رابط الاستعادة إلى البريد البديل المسجَّل في حسابك.' : 'اختر كلمة مرور جديدة (12 حرفاً على الأقل).'}
            </Typography>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            {mode === 'forgot' ? (
              <TextField fullWidth required autoFocus label="الرقم الجامعي أو اسم المستخدم" value={identifier} onChange={(e) => setIdentifier(e.target.value)} sx={{ mb: 2 }} />
            ) : (
              <>
                <TextField fullWidth required autoFocus type="password" label="كلمة المرور الجديدة" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" sx={{ mb: 2 }} />
                <TextField fullWidth required type="password" label="تأكيد كلمة المرور" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" sx={{ mb: 2 }} />
              </>
            )}
            <Button type="submit" fullWidth variant="contained" disabled={loading} sx={{ minHeight: 46 }}>
              {loading ? <CircularProgress size={22} color="inherit" /> : mode === 'forgot' ? 'إرسال رابط الاستعادة' : 'تغيير كلمة المرور'}
            </Button>
            <Typography align="center" sx={{ mt: 2, fontSize: 14 }}><MuiLink component={Link} to="/login" underline="hover">الرجوع لتسجيل الدخول</MuiLink></Typography>
          </>
        )}
      </Paper>
    </Box>
  );
}
