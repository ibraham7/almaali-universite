import { useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { call, useApi } from '../../../api/useApi';
import { Bar, Block, DateInput, Grid, Info, Note } from '../../hr-admin/HrKit';
import { useFeedback } from '../../hr-admin/useFeedback';
import { StateChip, StepChip, Timeline } from './trackParts';
import { BASE, dmy, yearName, type StepDef, type Track, type TrackHistory } from './followupApi';

const FIELD: Record<string, string> = { dueDate: 'الموعد المحدد', doneDate: 'تاريخ التنفيذ', skipped: 'غير مطلوبة', note: 'ملاحظة' };
const shown = (f: string, v: string | null) => (v === null ? 'فارغ' : f === 'dueDate' || f === 'doneDate' ? dmy(v) : v);
const stamp = (v: string) => new Date(v).toLocaleString('ar-SY-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
type Draft = { dueDate: string; doneDate: string; skipped: boolean; note: string };
const draftOf = (t: Track): Record<string, Draft> => Object.fromEntries(t.steps.map((s) => [s.kind, { dueDate: s.dueDate ?? '', doneDate: s.doneDate ?? '', skipped: s.skipped, note: s.note ?? '' }]));

// سجل مادة واحدة: مراحلها ومواعيدها وتنفيذها، ومن عدّل ماذا ومتى.
export default function TrackDialog({ track, defs, today, onClose, onChanged }: { track: Track; defs: StepDef[]; today: string; onClose: () => void; onChanged: () => void }) {
  const { data: h, reload } = useApi<TrackHistory>(`${BASE}/tracks/${track.id}`); const fb = useFeedback(); const [base, setBase] = useState(track.steps); const [draft, setDraft] = useState(() => draftOf(track)); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  // بعد الحفظ تصل بيانات جديدة: يبدأ النموذج منها.
  if (base !== track.steps) { setBase(track.steps); setDraft(draftOf(track)); }
  const set = (k: string, c: Partial<Draft>) => setDraft((o) => ({ ...o, [k]: { ...o[k], ...c } }));
  const changes = track.steps.flatMap((s) => { const d = draft[s.kind]; const c: Record<string, unknown> = {}; if (d.dueDate !== (s.dueDate ?? '')) c.dueDate = d.dueDate || null; if (d.doneDate !== (s.doneDate ?? '')) c.doneDate = d.doneDate || null; if (d.skipped !== s.skipped) c.skipped = d.skipped; if (d.note.trim() !== (s.note ?? '')) c.note = d.note.trim() || null; return Object.keys(c).length ? [{ kind: s.kind, ...c }] : []; });
  const needsReason = changes.some((c) => { const s = track.steps.find((x) => x.kind === c.kind)!; return ('dueDate' in c && s.dueDate) || ('doneDate' in c && s.doneDate); });
  const save = async () => { setBusy(true); if (await fb.run(() => call('post', `${BASE}/tracks/save`, { ids: [track.id], changes, reason }), 'حُفظت التعديلات.')) { setReason(''); reload(); onChanged(); } setBusy(false); };
  const remove = async () => { if (window.confirm('حذف سجل هذه المادة؟ يمكن إضافتها من جديد لاحقاً.') && (await fb.run(() => call('delete', `${BASE}/tracks/${track.id}`)))) { onChanged(); onClose(); } };
  const removable = track.canUpdate && !track.letter && track.steps.every((s) => !s.doneDate);
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="lg">
      <DialogTitle sx={{ fontWeight: 800 }}>متابعة مادة: {track.courseName}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, gridAutoRows: 'max-content', gridTemplateColumns: 'minmax(0, 1fr)', pt: '8px !important' }}>
        {fb.node}
        <Info items={[['المدرّس', track.teacherName], ['الكلية', track.collegeName], ['الاختصاص', [track.specialty, track.studyTrack].filter(Boolean).join('، ')], ['السنة', yearName(track.yearLevel)], ['الفصل', track.term], ['خطاب التكليف', track.letter ? `رقم ${track.letter}` : 'لم يصدر'], ['اعتراضات الطلاب المسجّلة', h ? (h.linked ? (h.appeals.total ? `${h.appeals.total}، منها ${h.appeals.open} قيد المراجعة` : 'لا يوجد') : 'المادة غير مربوطة بمقرر في النظام') : null], ['الحالة', <StateChip key="s" track={track} />]]} />
        <Block><Timeline track={track} defs={defs} /></Block>
        <Block title="المواعيد والتنفيذ">
          <Grid heads={['المرحلة', 'الجهة المسؤولة', 'الموعد المحدد', 'تاريخ التنفيذ', 'الحالة', 'ملاحظة', 'غير مطلوبة']} count={track.steps.length}>
            {track.steps.map((s) => { const def = defs.find((x) => x.key === s.kind)!; const d = draft[s.kind]; const off = !track.canUpdate || busy; return (
              <tr key={s.kind}>
                <td><b>{def.label}</b></td><td>{def.party}</td>
                {track.canUpdate ? <>
                  <td><DateInput label={`موعد ${def.label}`} width={170} value={d.dueDate} disabled={off || d.skipped} onChange={(v) => set(s.kind, { dueDate: v })} /></td>
                  <td><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><DateInput label={`تنفيذ ${def.label}`} width={170} value={d.doneDate} disabled={off || d.skipped || !d.dueDate} onChange={(v) => set(s.kind, { doneDate: v })} />{!d.doneDate && d.dueDate && !d.skipped && <Button size="small" onClick={() => set(s.kind, { doneDate: today })}>تم اليوم</Button>}</Box></td>
                </> : <><td>{dmy(s.dueDate)}</td><td>{dmy(s.doneDate)}</td></>}
                <td><StepChip step={s} /></td>
                <td>{track.canUpdate ? <TextField size="small" label={`ملاحظة ${def.label}`} value={d.note} disabled={off} onChange={(e) => set(s.kind, { note: e.target.value })} sx={{ minWidth: 150 }} /> : s.note ?? '—'}</td>
                <td>{track.canUpdate ? <FormControlLabel sx={{ m: 0 }} label="" control={<Checkbox size="small" slotProps={{ input: { 'aria-label': `${def.label} غير مطلوبة` } }} checked={d.skipped} disabled={off || Boolean(d.doneDate)} onChange={(e) => set(s.kind, { skipped: e.target.checked })} />} /> : s.skipped ? 'نعم' : '—'}</td>
              </tr>); })}
          </Grid>
          {track.canUpdate && <Bar>{changes.length > 0 && <TextField size="small" label={needsReason ? 'سبب التعديل (مطلوب)' : 'سبب التعديل (اختياري)'} value={reason} onChange={(e) => setReason(e.target.value)} sx={{ flex: 1, minWidth: 220 }} />}<Button variant="contained" disabled={busy || !changes.length || (needsReason && !reason.trim())} onClick={() => void save()}>حفظ التعديلات</Button></Bar>}
        </Block>
        <Block title="سجل التعديلات">
          <Grid heads={['الوقت', 'من عدّل', 'المرحلة', 'ما تغيّر', 'من', 'إلى', 'السبب']} count={h?.logs.length ?? 0} empty={h ? 'لا توجد تعديلات بعد.' : 'جارٍ التحميل...'}>
            {h?.logs.map((l) => <tr key={l.id}><td>{stamp(l.createdAt)}</td><td>{l.byName ?? '—'}</td><td>{l.step}</td><td>{FIELD[l.field] ?? '—'}</td><td>{shown(l.field, l.oldValue)}</td><td>{shown(l.field, l.newValue)}</td><td>{l.reason ?? '—'}</td></tr>)}
          </Grid>
        </Block>
        {!track.canUpdate && <Note>لديك صلاحية العرض فقط.</Note>}
        {track.canUpdate && !track.letter && !track.steps.some((s) => s.dueDate) && <Alert inline severity="info">لم تُحدَّد مواعيد لهذه المادة بعد. يمكن تحديدها هنا، أو لعدة مواد معاً من زر «تحديد لعدة مواد».</Alert>}
      </DialogContent>
      <DialogActions>{removable && <Button color="error" onClick={() => void remove()}>حذف السجل</Button>}<Box sx={{ flex: 1 }} /><Button onClick={onClose}>إغلاق</Button></DialogActions>
    </Dialog>
  );
}
