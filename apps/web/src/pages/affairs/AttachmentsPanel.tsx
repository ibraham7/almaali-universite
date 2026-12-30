import { tc } from '../../i18n';
import { tr } from './i18n';
import { useRef, useState } from 'react';
import { Box, Button, Chip, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import type { AttachmentItem } from '../../api/affairs';
import { checkUpload, errorText, formatDate, formatSize, saveBlob } from './affairsUi';

// Shared by staff (request dialog) and student (my request): list, download, upload and (staff only) archive.
export default function AttachmentsPanel({ attachments, canUpload, onUpload, onDownload, onArchive }: {
  attachments: AttachmentItem[];
  canUpload: boolean;
  onUpload: (file: File) => Promise<unknown>;
  onDownload: (attachment: AttachmentItem) => Promise<Blob>;
  onArchive?: (attachment: AttachmentItem, reason: string) => Promise<unknown>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [archiving, setArchiving] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  async function run(work: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await work(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  async function pick(file: File | undefined) {
    if (input.current) input.current.value = '';
    if (!file) return;
    const problem = checkUpload(file);
    if (problem) { setError(problem); return; }
    await run(() => onUpload(file));
  }

  return (
    <Stack spacing={1}>
      <Typography sx={{ fontWeight: 700 }}>{tr('attachments')}</Typography>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {attachments.length === 0 && <Typography variant="body2" color="text.secondary">{tr('thereAreNoAttachments')}</Typography>}
      {attachments.map((a) => (
        <Box key={a.id} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1 }}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, minWidth: 140, overflowWrap: 'anywhere' }}>{a.fileName}</Typography>
            <Typography variant="caption" color="text.secondary">{formatSize(a.sizeBytes)} · {formatDate(a.createdAt)}</Typography>
            {a.uploadedBy && <Chip size="small" label={a.uploadedBy === 'student' ? tr('fromTheStudent') : tr('fromTheEmployeeInternal')} variant="outlined" />}
            <Button size="small" disabled={busy} onClick={() => run(async () => saveBlob(await onDownload(a), a.fileName))}>{tr('download')}</Button>
            {onArchive && <Button size="small" color="warning" disabled={busy} onClick={() => { setArchiving(archiving === a.id ? null : a.id); setReason(''); }}>{tr('archive')}</Button>}
          </Stack>
          {archiving === a.id && onArchive && (
            <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
              <TextField size="small" label={tr('archivingReasonRequired')} value={reason} onChange={(e) => setReason(e.target.value)} sx={{ flex: 1 }} />
              <Button variant="outlined" disabled={busy || !reason.trim()} onClick={() => run(async () => { await onArchive(a, reason.trim()); setArchiving(null); })}>{tc('confirm')}</Button>
            </Stack>
          )}
        </Box>
      ))}
      {canUpload && (
        <Box>
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden aria-label={tr('chooseAFile')} onChange={(e) => void pick(e.target.files?.[0])} />
          <Button variant="outlined" disabled={busy} onClick={() => input.current?.click()}>{tr('addAnAttachment')}</Button>
          <Typography variant="caption" color="text.secondary" sx={{ ms: 1 }}> {tr('pdfJpgOrPngUpTo')}</Typography>
        </Box>
      )}
    </Stack>
  );
}
