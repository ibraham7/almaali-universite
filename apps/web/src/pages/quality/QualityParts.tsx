import { tr } from './i18n';
import { end, tc, tTerm } from '../../i18n';
import { useRef, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { download } from '../../api/download';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { PALETTE } from '../central/centralLabels';
import { showDay } from '../central/centralPeriod';
import { Bar, Busy, FormDialog, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { DOC_CATEGORY, DOC_STATE, FILE_TYPES, pct, uploadDoc, type DocChip, type DocDetail } from './qualityApi';

const tone = (v: number | null) => (v === null ? PALETTE.gray : v >= 80 ? PALETTE.green : v >= 50 ? PALETTE.gold : PALETTE.red);
// شريط نسبة مع قيمتها المكتوبة. before: قيمة سابقة للمقارنة.
export const Meter = ({ label, value, before, note }: { label: string; value: number | null; before?: number | null; note?: string }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 210px) minmax(0, 1fr) 96px' }, gap: 0.75, columnGap: 1.5, alignItems: 'center' }}>
    <Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{label}</Typography>{note && <Note>{note}</Note>}</Box>
    <LinearProgress aria-label={label} variant="determinate" value={value ?? 0} sx={{ height: 9, borderRadius: 5, bgcolor: '#EDF1F6', order: { xs: 3, sm: 0 }, gridColumn: { xs: '1 / -1', sm: 'auto' }, '& .MuiLinearProgress-bar': { bgcolor: tone(value), borderRadius: 5 } }} />
    <Typography component="div" sx={{ fontSize: 13.5, fontWeight: 800, color: C.navyDark, textAlign: end }}>{pct(value)}{before !== undefined && <Typography component="span" sx={{ display: 'block', fontSize: 11.5, color: 'text.secondary' }}>{tr('was2', { before: pct(before) })}</Typography>}</Typography>
  </Box>
);
export const Due = ({ day, late }: { day: string; late: boolean }) => <Box component="span" sx={{ whiteSpace: 'nowrap', color: late ? 'error.main' : undefined, fontWeight: late ? 700 : undefined }}>{showDay(day)}{late && ` ${tr('overdue2')}`}</Box>;

const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
// زر رفع ملف واحد.
export function UploadButton({ label, onFile, small = true }: { label: string; onFile: (f: File) => Promise<unknown>; small?: boolean }) {
  const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (ref.current) ref.current.value = ''; if (!f) return; setBusy(true); try { await onFile(f); } finally { setBusy(false); } };
  return <><input ref={ref} type="file" hidden accept={FILE_TYPES} aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} /><Button size={small ? 'small' : 'medium'} variant="outlined" disabled={busy} onClick={() => ref.current?.click()}>{busy ? tr('uploading') : label}</Button></>;
}
export const DocChips = ({ docs, onOpen }: { docs: DocChip[]; onOpen: (id: string) => void }) => <>{docs.map((d) => <Chip key={d.id} size="small" variant="outlined" color={DOC_STATE[d.status]?.[1] ?? 'default'} label={`${d.title}${d.version && d.version > 1 ? ` ${tr('version2', { version: d.version })}` : ''} — ${DOC_STATE[d.status]?.[0] ?? ''}`} onClick={() => onOpen(d.id)} sx={{ maxWidth: '100%' }} />)}</>;

// وثيقة واحدة: إصداراتها وسجل مراجعتها، والمراجعة والاعتماد لمن يملكهما.
export function DocDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data: d, err, reload } = useApi<DocDetail>(`/quality/documents/${id}`); const fb = useFeedback(); const { sure, node: question } = useConfirm(); const [ask, setAsk] = useState<'REJECT' | null>(null); const [fresh, setFresh] = useState<File | null>(null); const done = () => { reload(); onChanged(); };
  const step = async (s: string, ok: string) => { if (await fb.run(() => call('post', `/quality/documents/${id}/decide`, { step: s }), ok)) done(); };
  const remove = async () => { if (d && (await sure({ title: tr('delete2', { title: d.title }), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/quality/documents/${id}`), tr('theDocumentWasDeleted')))) { onChanged(); onClose(); } };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{d?.title ?? tr('document')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.5 }}>
        {fb.node}{question}{err && <Alert inline severity="error">{err}</Alert>}{!d && !err && <Busy />}
        {d && <><Bar><Tag of={d.status} map={DOC_STATE} /><Note>{[d.number, DOC_CATEGORY[d.category], tTerm(d.unit)].filter(Boolean).join(' — ')}</Note></Bar>
          {d.versions.map((v) => <Box key={v.id} sx={{ p: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 2, display: 'grid', gap: 0.5 }}>
            <Bar><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{tr('version3', { version: v.version })}</Typography><Tag of={v.status} map={DOC_STATE} /><Box sx={{ flex: 1 }} /><Button size="small" onClick={() => void fb.run(() => download(`/quality/documents/files/${v.id}`, v.fileName))}>{tr('download')}</Button></Bar>
            <Note>{tr('uploadedByOn', { fileName: v.fileName, sizeBytes: kb(v.sizeBytes), v2: v.by ?? tr('employee'), on: showDay(v.on), v4: v.note ? ` — ${v.note}` : '' })}</Note>
            {v.reviewedBy && <Note>{tr('reviewedByOn', { reviewedBy: v.reviewedBy, reviewedOn: showDay(v.reviewedOn) })}</Note>}{v.approvedBy && <Note>{tr('on', { v0: v.status === 'REJECTED' ? tr('rejectedBy') : tr('approvedBy'), approvedBy: v.approvedBy, approvedOn: showDay(v.approvedOn) })}</Note>}{v.decisionNote && <Note>{tr('note3', { decisionNote: v.decisionNote })}</Note>}
          </Box>)}</>}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        {d?.can.remove && <Button color="error" onClick={() => void remove()}>{tc('delete')}</Button>}{d?.can.version && <UploadButton small={false} label={tr('newVersion')} onFile={async (f) => setFresh(f)} />}
        {(d?.can.review || d?.can.approve) && <Button color="error" onClick={() => setAsk('REJECT')}>{tr('reject')}</Button>}{d?.can.review && <Button variant="contained" onClick={() => void step('REVIEW', tr('theReviewWasRecorded'))}>{tr('reviewed')}</Button>}{d?.can.approve && <Button variant="contained" onClick={() => void step('APPROVE', tr('theDocumentWasApproved'))}>{tr('approve')}</Button>}
        <Button onClick={onClose}>{tc('close')}</Button>
      </DialogActions>
      {ask && <FormDialog title={tr('rejectTheDocument')} initial={{ note: '' }} fields={[{ key: 'note', label: tr('rejectionReason'), type: 'area' }]} saveLabel={tr('reject')} onClose={() => setAsk(null)} onSave={async (v) => { await call('post', `/quality/documents/${id}/decide`, { ...v, step: 'REJECT' }); done(); }} />}
      {fresh && <FormDialog title={tr('newVersion')} note={tr('fileTheEarlierVersionStaysSaved', { name: fresh.name })} initial={{ note: '' }} fields={[{ key: 'note', label: tr('whatChanged'), full: true }]} saveLabel={tr('upload')} onClose={() => setFresh(null)} onSave={async (v) => { await uploadDoc(`/quality/documents/${id}/versions`, fresh, v as Record<string, string>); done(); }} />}
    </Dialog>
  );
}
