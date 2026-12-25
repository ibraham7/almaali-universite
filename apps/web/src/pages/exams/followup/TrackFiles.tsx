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
  const label = (k: string) => defs.find((x) => x.key === k)?.label ?? 'وثائق أخرى'; const files = d.files.filter((f) => !kind || f.kind === kind); const shown = brief ? files.slice(0, 4) : files;
  if (!d.canFiles) return <Note>{d.fileCount ? `عدد الوثائق المحفوظة لهذه المادة: ${d.fileCount}. ` : 'لا توجد وثائق. '}الاطلاع عليها يحتاج صلاحية «ملفات الأسئلة وسلالم التصحيح».</Note>;
  const upload = async (f?: File) => { if (f) { setBusy(true); if (await fb.run(async () => { const b = new FormData(); b.append('kind', to); b.append('file', f); await apiClient.post(`${BASE}/tracks/${d.track.id}/files`, b, { headers: { 'Content-Type': 'multipart/form-data' } }); }, 'حُفظت الوثيقة.')) onChanged(); setBusy(false); } if (input.current) input.current.value = ''; };
  return (
    <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}
      {d.canEditFiles && !brief && (
        <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
          {!kind && <Pick label="الوثيقة تخص" all="اختر المرحلة" width={220} value={to} onChange={setTo} options={[...defs.map((x): [string, string] => [x.key, x.label]), ['OTHER', 'وثائق أخرى']]} />}
          <input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" onChange={(e) => void upload(e.target.files?.[0])} />
          <Button variant="outlined" startIcon={<AttachFileRoundedIcon />} disabled={busy || !to} onClick={() => input.current?.click()}>رفع وثيقة</Button><Note>PDF أو صورة أو Word أو Excel حتى 8MB.</Note>
        </Box>
      )}
      {shown.map((f) => (
        <Box key={f.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, borderBottom: '1px solid', borderColor: 'divider', pb: 0.75, minWidth: 0 }}>
          <AttachFileRoundedIcon sx={{ fontSize: 18, color: TONES.blue.main }} />
          <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: 13.5, fontWeight: 700, overflowWrap: 'anywhere' }}>{kind ? f.fileName : label(f.kind)}</Typography><Typography color="text.secondary" sx={{ fontSize: 12, overflowWrap: 'anywhere' }}>{[kind ? null : f.fileName, ...(brief ? [] : [size(f.sizeBytes), f.uploadedByName, dmy(f.createdAt)])].filter(Boolean).map((x, i) => <span key={i}>{i > 0 && '، '}<bdi>{x}</bdi></span>)}</Typography></Box>
          <Button size="small" aria-label={`تنزيل ${f.fileName}`} onClick={() => void fb.run(async () => saveBlob(await fetchFile('get', `/files/${f.id}`), f.fileName))}>تنزيل</Button>
          {d.canEditFiles && !brief && <Button size="small" color="error" aria-label={`حذف ${f.fileName}`} onClick={() => setDel(f)}>حذف</Button>}
        </Box>
      ))}
      {!files.length && <Note>لا توجد وثائق محفوظة.</Note>}
      {!brief && <Note>وثائق سرية: كل رفع وتنزيل وحذف يُسجَّل باسم صاحبه.</Note>}
      {del && <FormDialog title="حذف وثيقة" note={`سيُحذف «${del.fileName}» نهائياً، ويبقى أثر الحذف في السجل التاريخي.`} saveLabel="حذف الوثيقة" fields={[{ key: 'reason', label: 'سبب الحذف', type: 'area' }]} initial={{ reason: '' }} onClose={() => setDel(null)} onSave={async (v) => { await call('post', `${BASE}/files/${del.id}/remove`, { reason: v.reason ?? '' }); fb.setOk('حُذفت الوثيقة.'); onChanged(); }} />}
    </Box>
  );
}
