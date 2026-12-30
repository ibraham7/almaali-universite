import { tc } from '../../../i18n';
import { tr } from '../i18n';
import { useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import AttachFileRoundedIcon from '@mui/icons-material/AttachFileRounded';
import { apiClient } from '../../../api/client';
import { call } from '../../../api/useApi';
import { TONES } from '../../../theme/theme';
import { FormDialog, Note, Pick } from '../../hr-admin/HrKit';
import { useFeedback } from '../../hr-admin/useFeedback';
import { BASE, dmy, fetchFile, saveBlob, type StepDef, type TrackDetail, type TrackFile } from './followupApi';

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// وثائق المادة. kind: وثائق مرحلة واحدة. brief: قائمة مختصرة للتنزيل فقط.
export default function TrackFiles({ d, defs, kind, brief, onChanged }: { d: TrackDetail; defs: StepDef[]; kind?: string; brief?: boolean; onChanged: () => void }) {
  const fb = useFeedback(); const input = useRef<HTMLInputElement>(null); const [to, setTo] = useState(kind ?? ''); const [busy, setBusy] = useState(false); const [del, setDel] = useState<TrackFile | null>(null);
  const label = (k: string) => defs.find((x) => x.key === k)?.label ?? tr('otherDocuments'); const files = d.files.filter((f) => !kind || f.kind === kind); const shown = brief ? files.slice(0, 4) : files;
  if (!d.canFiles) return <Note>{tr('viewingThemNeedsTheQuestionFiles', { v0: d.fileCount ? `${tr('numberOfDocumentsSavedForThis', { fileCount: d.fileCount })} ` : `${tr('thereAreNoDocuments')} ` })}</Note>;
  const upload = async (f?: File) => { if (f) { setBusy(true); if (await fb.run(async () => { const b = new FormData(); b.append('kind', to); b.append('file', f); await apiClient.post(`${BASE}/tracks/${d.track.id}/files`, b, { headers: { 'Content-Type': 'multipart/form-data' } }); }, tr('theDocumentWasSaved'))) onChanged(); setBusy(false); } if (input.current) input.current.value = ''; };
  return (
    <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}
      {d.canEditFiles && !brief && (
        <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
          {!kind && <Pick label={tr('theDocumentIsFor')} all={tr('chooseTheStage')} width={220} value={to} onChange={setTo} options={[...defs.map((x): [string, string] => [x.key, x.label]), ['OTHER', tr('otherDocuments')]]} />}
          <input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" onChange={(e) => void upload(e.target.files?.[0])} />
          <Button variant="outlined" startIcon={<AttachFileRoundedIcon />} disabled={busy || !to} onClick={() => input.current?.click()}>{tr('uploadADocument')}</Button><Note>{tr('pdfImageWordOrExcelUp')}</Note>
        </Box>
      )}
      {shown.map((f) => (
        <Box key={f.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, borderBottom: '1px solid', borderColor: 'divider', pb: 0.75, minWidth: 0 }}>
          <AttachFileRoundedIcon sx={{ fontSize: 18, color: TONES.blue.main }} />
          <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: 13.5, fontWeight: 700, overflowWrap: 'anywhere' }}>{kind ? f.fileName : label(f.kind)}</Typography><Typography color="text.secondary" sx={{ fontSize: 12, overflowWrap: 'anywhere' }}>{[kind ? null : f.fileName, ...(brief ? [] : [size(f.sizeBytes), f.uploadedByName, dmy(f.createdAt)])].filter(Boolean).map((x, i) => <span key={i}>{i > 0 && `${tr('text4')} `}<bdi>{x}</bdi></span>)}</Typography></Box>
          <Button size="small" aria-label={tr('download2', { fileName: f.fileName })} onClick={() => void fb.run(async () => saveBlob(await fetchFile('get', `/files/${f.id}`), f.fileName))}>{tr('download')}</Button>
          {d.canEditFiles && !brief && <Button size="small" color="error" aria-label={tr('delete', { fileName: f.fileName })} onClick={() => setDel(f)}>{tc('delete')}</Button>}
        </Box>
      ))}
      {!files.length && <Note>{tr('thereAreNoSavedDocuments')}</Note>}
      {!brief && <Note>{tr('confidentialDocumentsEveryUploadDownloadAnd')}</Note>}
      {del && <FormDialog title={tr('deleteADocument')} note={tr('willBePermanentlyDeletedAndThe', { fileName: del.fileName })} saveLabel={tr('deleteTheDocument')} fields={[{ key: 'reason', label: tr('deletionReason'), type: 'area' }]} initial={{ reason: '' }} onClose={() => setDel(null)} onSave={async (v) => { await call('post', `${BASE}/files/${del.id}/remove`, { reason: v.reason ?? '' }); fb.setOk(tr('theDocumentWasDeleted')); onChanged(); }} />}
    </Box>
  );
}
