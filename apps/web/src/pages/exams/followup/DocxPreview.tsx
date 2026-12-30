import { tc } from '../../../i18n';
import { tr } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { accessError } from '../../../api/access';
import { Busy, Note } from '../../hr-admin/HrKit';
import { saveBlob } from './followupApi';

// يعرض ملف Word داخل الصفحة كما سيصدر. المكتبة تُحمَّل عند الحاجة فقط.
export default function DocxPreview({ title, load, name, onClose }: { title: string; load: () => Promise<Blob>; name: string; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null); const fn = useRef(load); const [blob, setBlob] = useState<Blob | null>(null); const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const b = await fn.current(); const { renderAsync } = await import('docx-preview'); if (!alive || !host.current) return;
        await renderAsync(b, host.current, undefined, { inWrapper: false, ignoreWidth: false, useBase64URL: true, ignoreFonts: true }); if (alive) setBlob(b);
      } catch (e) { if (alive) setErr((e as { response?: unknown }).response ? accessError(e) : tr('theFileCouldNotBeShown')); }
    })();
    return () => { alive = false; };
  }, []);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>{title}</DialogTitle>
      <DialogContent sx={{ bgcolor: '#EEF2F6', pt: '16px !important' }}>
        {err ? <Alert inline severity="error">{err}</Alert> : !blob && <Busy />}
        <Box ref={host} sx={{ overflowX: 'auto', '& section.docx': { bgcolor: '#fff', mx: 'auto', mb: 2, boxShadow: 2, boxSizing: 'border-box' } }} />
      </DialogContent>
      <DialogActions><Box sx={{ flex: 1, px: 1 }}><Note>{tr('itMayLookSlightlyDifferentFrom')}</Note></Box><Button disabled={!blob} onClick={() => blob && saveBlob(blob, name)}>{tr('downloadWord')}</Button><Button variant="contained" onClick={onClose}>{tc('close')}</Button></DialogActions>
    </Dialog>
  );
}
