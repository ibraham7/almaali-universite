import { tc } from '../i18n';
import { useRef } from 'react';
import { Box, Button } from '@mui/material';
import { apiClient } from '../api/client';
import { download } from '../api/download';
import { call } from '../api/useApi';
import { Bar, Note } from '../pages/hr-admin/HrKit';
import { useFeedback } from '../pages/hr-admin/useFeedback';
import type { FileMeta } from '../pages/hr-admin/hrApi';

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// مرفقات عنصر: تنزيل للجميع، ورفع وحذف لمن يملك التعديل. base: مسار الملفات (تنزيل وحذف)، uploadUrl: مسار الرفع.
export default function Attachments({ files, base, uploadUrl, canEdit, onChange }: { files: Array<Pick<FileMeta, 'id' | 'fileName' | 'sizeBytes'>>; base: string; uploadUrl: string; canEdit: boolean; onChange: () => void }) {
  const fb = useFeedback(); const input = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => { if (f && (await fb.run(async () => { const d = new FormData(); d.append('file', f); await apiClient.post(uploadUrl, d, { headers: { 'Content-Type': 'multipart/form-data' } }); }, tc('theFileWasAttached')))) onChange(); if (input.current) input.current.value = ''; };
  const del = async (id: string, name: string) => { if (window.confirm(tc('delete2', { name })) && (await fb.run(() => call('delete', `${base}/${id}`), tc('theFileWasDeleted')))) onChange(); };
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      {fb.node}
      {canEdit && <Box><input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" onChange={(e) => void pick(e.target.files?.[0])} /><Button variant="outlined" size="small" onClick={() => input.current?.click()}>{tc('attachAFilePdfImageWord')}</Button></Box>}
      {files.map((f) => <Bar key={f.id}><Button size="small" onClick={() => void fb.run(() => download(`${base}/${f.id}`, f.fileName))}>{f.fileName}</Button><Note>{size(f.sizeBytes)}</Note>{canEdit && <Button size="small" color="error" onClick={() => void del(f.id, f.fileName)}>{tc('delete')}</Button>}</Bar>)}
      {!files.length && <Note>{tc('noFiles')}</Note>}
    </Box>
  );
}
