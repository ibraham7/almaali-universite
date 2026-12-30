import { useState } from 'react';
import { MenuItem, Stack, TextField } from '@mui/material';
import Alert from '../components/FeedbackAlert';
import { accountApi } from '../api/account';
import { accessError } from '../api/access';
import { applyLanguage, language, LANGUAGE_NAMES, tAccount, type Language } from '../i18n';

// اختيار لغة الواجهة: تُحفظ بحساب المستخدم ثم تُعاد الصفحة باللغة الجديدة. لا تغيّر البيانات ولا الصلاحيات.
export default function LanguageSetting() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const change = async (next: Language) => {
    if (next === language) return;
    setBusy(true); setError('');
    try {
      await accountApi.update({ language: next });
      applyLanguage(next);
    } catch (cause) {
      setError(accessError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <TextField select label={tAccount('interfaceLanguage')} value={language} disabled={busy} onChange={(e) => void change(e.target.value as Language)} helperText={tAccount('interfaceLanguageHelp')} sx={{ maxWidth: 360 }}>
        {(Object.keys(LANGUAGE_NAMES) as Language[]).map((code) => <MenuItem key={code} value={code} lang={code}>{LANGUAGE_NAMES[code]}</MenuItem>)}
      </TextField>
    </Stack>
  );
}
