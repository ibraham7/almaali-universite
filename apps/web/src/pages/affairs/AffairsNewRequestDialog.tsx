import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { createAffairsRequest, getAffairsServices, searchAffairsStudents, type AffairsServiceItem } from '../../api/affairs';
import { errorText } from './affairsUi';
import ServiceFormFields from './ServiceFormFields';

type StudentOption = { id: string; universityId: string; name: string };

// Mounted only while open, so every opening starts with a clean form.
export default function AffairsNewRequestDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (number: string) => void }) {
  const [services, setServices] = useState<AffairsServiceItem[]>([]);
  const [options, setOptions] = useState<StudentOption[]>([]);
  const [student, setStudent] = useState<StudentOption | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getAffairsServices().then((items) => setServices(items.filter((s) => s.isActive))).catch(() => setError(tr('theServicesCouldNotBeLoaded')));
  }, []);

  async function search(text: string) {
    if (text.trim().length < 2) { setOptions([]); return; }
    try { setOptions(await searchAffairsStudents(text.trim())); } catch { setOptions([]); }
  }

  const form = services.find((s) => s.id === serviceId)?.form;

  async function submit() {
    if (!student || !serviceId) return;
    setBusy(true); setError('');
    try {
      const created = await createAffairsRequest({ studentId: student.id, serviceId, subject: subject.trim() || undefined, details: details.trim() || undefined, ...(form ? { fields, templateId: form.templateId } : {}) });
      onCreated(created.number);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="affairs-new-title">
      <DialogTitle id="affairs-new-title">{tr('newRequestOnBehalfOfA')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Autocomplete
            options={options} value={student} onChange={(_, value) => setStudent(value)} filterOptions={(x) => x}
            getOptionLabel={(option) => `${option.universityId} — ${option.name}`} isOptionEqualToValue={(a, b) => a.id === b.id}
            onInputChange={(_, text, reason) => { if (reason === 'input') void search(text); }}
            noOptionsText={tr('enterTheUniversityIdOrThe')}
            renderInput={(params) => <TextField {...params} label={tr('studentUniversityIdOrName')} />}
          />
          <TextField select label={tr('service')} value={serviceId} onChange={(e) => { setServiceId(e.target.value); setFields({}); }}>
            {services.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.nameAr)}</MenuItem>)}
          </TextField>
          {form && <ServiceFormFields fields={form.fields} values={fields} onChange={setFields} />}
          <TextField label={tr('subject')} value={subject} onChange={(e) => setSubject(e.target.value)} />
          <TextField label={tr('details')} multiline minRows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button>
        <Button variant="contained" onClick={submit} disabled={busy || !student || !serviceId || Boolean(form?.fields.some((f) => f.required && !fields[f.id]?.trim()))}>{tr('submitTheRequest')}</Button>
      </DialogActions>
    </Dialog>
  );
}
