import { tc } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { procApi, type FileMeta } from '../../api/finance';

const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// قائمة مرفقات (عقد أو مورّد) مع رفع وتنزيل وحذف. الرفع/الحذف يظهران عند canEdit.
export default function FilesPanel({ kind, id, canEdit }: { kind: 'contracts' | 'suppliers' | 'expenses' | 'custody'; id: string; canEdit: boolean }) {
  const [files, setFiles] = useState<FileMeta[]>([]); const [err, setErr] = useState(''); const input = useRef<HTMLInputElement>(null);
  const load = useCallback(() => { procApi.files(kind, id).then(setFiles).catch((e) => setErr(accessError(e))); }, [kind, id]);
  useEffect(() => { load(); }, [load]);
  const pick = async (f?: File) => { if (!f) return; setErr(''); try { await procApi.upload(kind, id, f); load(); } catch (e) { setErr(accessError(e)); } if (input.current) input.current.value = ''; };
  const del = async (f: FileMeta) => { if (!window.confirm(tr('delete', { fileName: f.fileName }))) return; try { await procApi.deleteFile(f.id); load(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {canEdit && <Box><input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" onChange={(e) => void pick(e.target.files?.[0])} /><Button variant="outlined" size="small" onClick={() => input.current?.click()}>{tr('attachAFilePdfImageWord')}</Button></Box>}
      {files.map((f) => (
        <Box key={f.id} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button size="small" onClick={() => void procApi.downloadFile(f).catch((e) => setErr(accessError(e)))}>{f.fileName}</Button>
          <Typography color="text.secondary" sx={{ fontSize: 12 }}>{kb(f.sizeBytes)} — {f.uploadedByName ?? ''} — {f.createdAt.slice(0, 10)}</Typography>
          {canEdit && <Button size="small" color="error" onClick={() => void del(f)}>{tc('delete')}</Button>}
        </Box>
      ))}
      {!files.length && <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('thereAreNoAttachments')}</Typography>}
    </Box>
  );
}
