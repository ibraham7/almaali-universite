import { Box, Button, Checkbox, FormControlLabel, TextField } from '@mui/material';
import { Bar, DateInput, Grid } from '../../hr-admin/HrKit';
import { StepChip } from './trackParts';
import { currentKinds, dmy, type StepDef, type Track } from './followupApi';
import { useStepDraft } from './useStepDraft';

// جدول تعديل مراحل المادة (كلها أو بعضها). لمن له صلاحية العرض فقط تظهر التواريخ نصاً.
export default function StepsEditor({ track, defs, kinds, today, onSaved, onCancel }: { track: Track; defs: StepDef[]; kinds?: string[]; today: string; onSaved: () => void; onCancel?: () => void }) {
  const f = useStepDraft(track, onSaved); const now = currentKinds(track); const edit = track.canUpdate; const steps = track.steps.filter((s) => !kinds || kinds.includes(s.kind));
  return (
    <>
      {f.node}
      <Grid heads={['المرحلة', 'الجهة المسؤولة', 'الموعد المحدد', 'تاريخ التنفيذ', 'الحالة', 'ملاحظة', 'غير مطلوبة']} count={steps.length}>
        {steps.map((s) => { const def = defs.find((x) => x.key === s.kind)!; const d = f.draft[s.kind]; return (
          <tr key={s.kind}>
            <td><b>{def.label}</b></td><td>{def.party}</td>
            {edit ? <>
              <td><DateInput label={`موعد ${def.label}`} width={170} value={d.dueDate} disabled={f.busy || d.skipped} onChange={(v) => f.set(s.kind, { dueDate: v })} /></td>
              <td><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><DateInput label={`تنفيذ ${def.label}`} width={170} value={d.doneDate} disabled={f.busy || d.skipped || !d.dueDate} onChange={(v) => f.set(s.kind, { doneDate: v })} />{!d.doneDate && d.dueDate && !d.skipped && <Button size="small" sx={{ whiteSpace: 'nowrap' }} onClick={() => f.set(s.kind, { doneDate: today })}>تم اليوم</Button>}</Box></td>
            </> : <><td>{dmy(s.dueDate)}</td><td>{dmy(s.doneDate)}</td></>}
            <td><StepChip step={s} current={now.has(s.kind)} /></td>
            <td>{edit ? <TextField size="small" label={`ملاحظة ${def.label}`} value={d.note} disabled={f.busy} onChange={(e) => f.set(s.kind, { note: e.target.value })} sx={{ minWidth: 150 }} /> : s.note ?? '—'}</td>
            <td>{edit ? <FormControlLabel sx={{ m: 0 }} label="" control={<Checkbox size="small" slotProps={{ input: { 'aria-label': `${def.label} غير مطلوبة` } }} checked={d.skipped} disabled={f.busy || Boolean(d.doneDate)} onChange={(e) => f.set(s.kind, { skipped: e.target.checked })} />} /> : s.skipped ? 'نعم' : '—'}</td>
          </tr>); })}
      </Grid>
      {edit && <Bar>{f.dirty && <TextField size="small" label={f.needsReason ? 'سبب التعديل (مطلوب)' : 'سبب التعديل (اختياري)'} value={f.reason} onChange={(e) => f.setReason(e.target.value)} sx={{ flex: 1, minWidth: 220 }} />}<Button variant="contained" disabled={f.blocked} onClick={() => void f.save()}>حفظ التعديلات</Button>{onCancel && <Button disabled={f.busy} onClick={onCancel}>إنهاء التعديل</Button>}</Bar>}
    </>
  );
}
