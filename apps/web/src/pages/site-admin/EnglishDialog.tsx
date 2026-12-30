import { useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { tc } from '../../i18n';
import { getSiteEnglish, saveSiteEnglish, type SiteEnglishEntity } from '../../api/siteAdmin';
import { errorText } from './adminHelpers';
import { tr } from './i18n';

export interface EnglishField { key: string; label: string; source: string; max: number; multiline?: boolean }
export interface EnglishTarget { entity: SiteEnglishEntity; refId: string; title: string; fields: EnglishField[] }

// النص الإنجليزي لعنصر من الموقع: الأصل العربي للقراءة فوق كل حقل. الحقل الفارغ يعرض للزائر النص العربي.
export default function EnglishDialog({ target, onClose, onSaved }: { target: EnglishTarget; onClose: () => void; onSaved: () => void }) {
  const [saved, setSaved] = useState<Record<string, string> | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { entity, refId } = target;
  useEffect(() => {
    let active = true;
    getSiteEnglish(entity, refId).then((data) => { if (active) { setSaved(data); setValues(data); } }).catch((cause) => { if (active) setError(errorText(cause)); });
    return () => { active = false; };
  }, [entity, refId]);

  // ما لا أصل عربي له لا يُعرض بالموقع، فلا حاجة لترجمته.
  const fields = target.fields.filter((field) => field.source.trim() || values[field.key]);
  const changed = Object.fromEntries(fields.filter((field) => (values[field.key] ?? '') !== (saved?.[field.key] ?? '')).map((field) => [field.key, values[field.key] ?? '']));
  const tooLong = fields.some((field) => (values[field.key] ?? '').length > field.max);

  async function save() {
    setBusy(true); setError('');
    try { await saveSiteEnglish(entity, refId, changed); onSaved(); } catch (cause) { setError(errorText(cause)); setBusy(false); }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{tr('englishTextOf', { title: target.title })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
          <Alert severity="info">{tr('anEmptyFieldShowsTheArabic')}</Alert>
          {saved && fields.map((field) => (
            <Box key={field.key}>
              <Typography variant="body2" dir="rtl" sx={{ mb: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1, whiteSpace: 'pre-line', maxHeight: 160, overflow: 'auto', textAlign: 'start' }}>{field.source}</Typography>
              <TextField fullWidth label={field.label} value={values[field.key] ?? ''} multiline={field.multiline} minRows={field.multiline ? 3 : undefined} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                error={(values[field.key] ?? '').length > field.max} helperText={`${(values[field.key] ?? '').length} / ${field.max}`} slotProps={{ htmlInput: { lang: 'en', style: { direction: 'ltr', textAlign: 'left' } } }} />
            </Box>
          ))}
          {saved && fields.length === 0 && <Alert severity="info">{tr('writeTheArabicTextFirst')}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || tooLong || Object.keys(changed).length === 0}>{tc('save')}</Button></DialogActions>
    </Dialog>
  );
}
