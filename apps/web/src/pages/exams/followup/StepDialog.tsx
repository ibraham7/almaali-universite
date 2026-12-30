import { tc } from '../../../i18n';
import { tr } from '../i18n';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField, Typography } from '@mui/material';
import { DateInput, Info } from '../../hr-admin/HrKit';
import { StepChip } from './trackParts';
import TrackFiles from './TrackFiles';
import TrackLogs from './TrackLogs';
import { currentKinds, days, dmy, type TrackDetail } from './followupApi';
import { useStepDraft } from './useStepDraft';

const Head = ({ children }: { children: string }) => <Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>{children}</Typography>;

// عملية واحدة: موعدها وتنفيذها ووثائقها وسجل تعديلاتها.
export default function StepDialog({ d, kind, onClose, onChanged }: { d: TrackDetail; kind: string; onClose: () => void; onChanged: () => void }) {
  const t = d.track; const f = useStepDraft(t, onChanged); const s = t.steps.find((x) => x.kind === kind)!; const def = d.steps.find((x) => x.key === kind)!; const v = f.draft[kind];
  return (
    <Dialog open onClose={f.busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>{def.label}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, gridAutoRows: 'max-content', gridTemplateColumns: 'minmax(0, 1fr)', pt: '8px !important' }}>
        {f.node}
        <Info items={[[tr('responsibleParty'), def.party], [tr('setDate'), dmy(s.dueDate)], [tr('completionDate'), dmy(s.doneDate)], [tr('status'), <StepChip key="s" step={s} current={currentKinds(t).has(kind)} />], ...(s.lateDays ? [[tr('delay'), days(s.lateDays)] as [string, string]] : []), ...(s.note ? [[tr('note'), s.note] as [string, string]] : [])]} />
        {t.canUpdate && (
          <Box sx={{ display: 'grid', gap: 1.5 }}>
            <Head>{tr('updateTheOperation')}</Head>
            <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
              <DateInput label={tr('setDate')} width={180} value={v.dueDate} disabled={f.busy || v.skipped} onChange={(x) => f.set(kind, { dueDate: x })} />
              <DateInput label={tr('completionDate')} width={180} value={v.doneDate} disabled={f.busy || v.skipped || !v.dueDate} onChange={(x) => f.set(kind, { doneDate: x })} />
              {!v.doneDate && v.dueDate && !v.skipped && <Button onClick={() => f.set(kind, { doneDate: d.today })}>{tr('completedToday')}</Button>}
              <FormControlLabel label={tr('theOperationIsNotRequired')} control={<Checkbox size="small" checked={v.skipped} disabled={f.busy || Boolean(v.doneDate)} onChange={(e) => f.set(kind, { skipped: e.target.checked })} />} />
            </Box>
            <TextField size="small" label={tr('note2')} value={v.note} disabled={f.busy} onChange={(e) => f.set(kind, { note: e.target.value })} />
            {f.dirty && <TextField size="small" label={f.needsReason ? tr('editReasonRequired') : tr('editReasonOptional')} value={f.reason} onChange={(e) => f.setReason(e.target.value)} />}
          </Box>
        )}
        <Box sx={{ display: 'grid', gap: 1 }}><Head>{tr('documents')}</Head><TrackFiles d={d} defs={d.steps} kind={kind} onChanged={onChanged} /></Box>
        <Box sx={{ display: 'grid', gap: 1, minWidth: 0 }}><Head>{tr('changeLog')}</Head><TrackLogs logs={d.logs.filter((l) => l.kind === kind)} /></Box>
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={f.busy}>{tc('close')}</Button>{t.canUpdate && <Button variant="contained" disabled={f.blocked} onClick={() => void f.save()}>{tr('saveTheChanges')}</Button>}</DialogActions>
    </Dialog>
  );
}
