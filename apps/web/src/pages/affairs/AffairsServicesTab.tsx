import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { createAffairsService, getAffairsServices, getDocumentSetup, updateAffairsService, uploadServiceTemplate, type AffairsServiceItem, type DocumentSetup, type ServiceGroup } from '../../api/affairs';
import RowActions from '../../components/RowActions';
import TemplateDialog from './TemplateDialog';
import { SERVICE_GROUP_LABEL, groupServices } from './serviceGroups';
import { OUTCOME_SERVICE_LABEL, SERVICE_CHANNEL_LABEL, errorText } from './affairsUi';

type Form = { id?: string; group: ServiceGroup | ''; code: string; nameAr: string; description: string; expectedDays: string; specialization: string; channel: string; outcome: string; attachmentsNote: string; feeNote: string; workflowNote: string; requiredData: string; documentTypeId: string };
const EMPTY: Form = { group: '', code: '', nameAr: '', description: '', expectedDays: '5', specialization: '', channel: 'BOTH', outcome: 'NONE', attachmentsNote: '', feeNote: '', workflowNote: '', requiredData: '', documentTypeId: '' };

// مدير النظام يطّلع على الخدمات فقط؛ الإضافة والتعديل والتفعيل لموظفي الوحدة ومدير الوحدة.
export default function AffairsServicesTab({ role }: { role: string }) {
  const canEdit = role !== 'SYSTEM_ADMIN';
  const [items, setItems] = useState<AffairsServiceItem[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [initial, setInitial] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<DocumentSetup | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => Promise.all([getAffairsServices(), getDocumentSetup()])
    .then(([list, docs]) => { setItems(list); setSetup(docs); setError(''); })
    .catch((cause) => setError(errorText(cause, tr('theServicesCouldNotBeLoaded')))), []);
  useEffect(() => { void load(); }, [load]);

  async function toggle(item: AffairsServiceItem) {
    try { await updateAffairsService(item.id, { isActive: !item.isActive }); await load(); } catch (cause) { setError(errorText(cause)); }
  }

  async function save() {
    if (!form) return;
    setBusy(true); setDialogError('');
    const body = onlyGroup ? { group: form.group } : { ...(form.group ? { group: form.group } : {}), nameAr: form.nameAr.trim(), description: form.description.trim(), expectedDays: Number(form.expectedDays), specialization: form.specialization.trim(), channel: form.channel, outcome: form.outcome, attachmentsNote: form.attachmentsNote.trim(), feeNote: form.feeNote.trim(), workflowNote: form.workflowNote.trim(), requiredData: form.requiredData.trim(), documentTypeId: form.documentTypeId || null };
    try {
      const created = !form.id;
      const saved = form.id ? await updateAffairsService(form.id, body) : await createAffairsService({ ...body, code: form.code.trim() });
      // الخدمة تُحفظ أولاً؛ فشل الملف لا يلغيها ويمكن رفعه من «قالب الخدمة».
      let bad = ''; if (file) { try { await uploadServiceTemplate(saved.id, file); } catch (cause) { bad = errorText(cause); } }
      await load(); setForm(null); setFile(null);
      if (bad) { setError(tr('theServiceWasSavedButThe', { bad })); return; }
      if (file) setOpen(saved.id);
      if (created) setNotice(tr('theServiceWasCreatedAsStopped'));
    } catch (cause) { setDialogError(errorText(cause)); }
    finally { setBusy(false); }
  }

  const start = (next: Form) => { setDialogError(''); setFile(null); setInitial(next); setForm(next); };
  // نقل خدمة إلى مجموعة أخرى لا يلزمه إكمال بقية الحقول.
  const onlyGroup = Boolean(form?.id && initial && !file && form.group !== initial.group && JSON.stringify({ ...form, group: '' }) === JSON.stringify({ ...initial, group: '' }));
  const typeOf = (item?: AffairsServiceItem) => setup?.types.find((t) => t.id === item?.documentTypeId);
  const canTemplate = canEdit && Boolean(setup?.canEdit); const service = items.find((x) => x.id === open);

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Alert severity="info" sx={{ flex: 1, me: 2 }}>{canEdit ? tr('servicesAreNotDeletedTheyCan') : tr('viewOnlyStudentAffairsOfficersAnd')}</Alert>
        {canEdit && <Button variant="contained" onClick={() => start(EMPTY)}>{tr('addAService')}</Button>}
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('services')}>
          <TableHead><TableRow><TableCell>{tr('service')}</TableCell><TableCell>{tr('code')}</TableCell><TableCell>{tr('submissionChannel')}</TableCell><TableCell>{tr('result')}</TableCell><TableCell>{tr('fees2')}</TableCell><TableCell>{tr('expectedTime')}</TableCell><TableCell>{tr('responsibility')}</TableCell><TableCell>{tr('template')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {groupServices(items).map((g) => <Fragment key={g.key}>
              <TableRow><TableCell colSpan={10} sx={{ bgcolor: '#e6eefa', color: g.key === 'NONE' ? 'warning.dark' : 'primary.main', fontWeight: 800, fontSize: 15, py: 1.25 }}>{g.label} <Typography component="span" variant="body2" color="text.secondary">({g.items.length})</Typography></TableCell></TableRow>
            {g.items.map((item) => { const templates = typeOf(item)?.templates ?? []; const active = templates.find((t) => t.status === 'ACTIVE'); return (
              <TableRow key={item.id}>
                <TableCell sx={{ fontWeight: 700 }}>{tTerm(item.nameAr)}{item.missing && item.missing.length > 0 && <Chip size="small" color="warning" label={tr('incomplete')} title={tr('missing', { missing: joinList(item.missing) })} sx={{ marginInlineStart: 1 }} />}</TableCell>
                <TableCell>{item.code}</TableCell>
                <TableCell>{SERVICE_CHANNEL_LABEL[item.channel]}</TableCell>
                <TableCell>{OUTCOME_SERVICE_LABEL[item.outcome]}</TableCell>
                <TableCell>{item.feeNote ?? '—'}</TableCell>
                <TableCell>{tr('day2', { count: item.expectedDays })}</TableCell>
                <TableCell>{item.specialization ?? '—'}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {active ? <Typography variant="body2">{tr('version', { version: active.version })}</Typography> : typeOf(item)?.bodyTemplate.trim() ? tr('standardTemplate') : '—'}
                  {item.form && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{tr('filledByTheStudent', { fields: item.form.fields.length })}</Typography>}
                  {templates.some((t) => t.status === 'DRAFT') && <Chip size="small" color="warning" variant="outlined" label={tr('waitingForApproval')} />}
                </TableCell>
                <TableCell>
                  <Switch checked={item.isActive} disabled={!canEdit} onChange={() => void toggle(item)} slotProps={{ input: { 'aria-label': tr('activate', { nameAr: tTerm(item.nameAr) }) } }} />
                  <Chip size="small" label={item.isActive ? tr('active2') : tr('stopped')} color={item.isActive ? 'success' : 'default'} />
                </TableCell>
                <TableCell>{canEdit && <RowActions slots={[
                  ...(canTemplate ? [{ key: 'template', label: tr('serviceTemplate'), width: 108, variant: 'outlined' as const, onClick: () => setOpen(item.id) }] : []),
                  { key: 'edit', label: tr('edit'), width: 60, onClick: () => start({ id: item.id, group: item.group ?? '', code: item.code, nameAr: item.nameAr, description: item.description ?? '', expectedDays: String(item.expectedDays), specialization: item.specialization ?? '', channel: item.channel, outcome: item.outcome, attachmentsNote: item.attachmentsNote ?? '', feeNote: item.feeNote ?? '', workflowNote: item.workflowNote ?? '', requiredData: item.requiredData ?? '', documentTypeId: item.documentTypeId ?? '' }) },
                ]} />}</TableCell>
              </TableRow>
            ); })}
            </Fragment>)}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{form?.id ? tr('editAService') : tr('addAService')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {dialogError && <Alert severity="error">{dialogError}</Alert>}
            {form && (<>
              <TextField label={tr('serviceCodeUppercaseEnglishLetters')} value={form.code} disabled={Boolean(form.id)} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
              <TextField label={tr('serviceName')} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
              <TextField select required label={tr('serviceGroup')} value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value as ServiceGroup })}>
                {Object.entries(SERVICE_GROUP_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField label={tr('description')} multiline minRows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <TextField label={tr('expectedTimeDays')} type="number" value={form.expectedDays} onChange={(e) => setForm({ ...form, expectedDays: e.target.value })} />
              <TextField required label={tr('responsiblePartySpecialization')} value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
              <TextField select required label={tr('howTheRequestIsSubmittedChannel')} value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} helperText={tr('studentsDoNotSeeInPerson')}>
                {Object.entries(SERVICE_CHANNEL_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField select label={tr('serviceResult')} value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
                {Object.entries(OUTCOME_SERVICE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField label={tr('informationNeededFromTheStudentOptional')} multiline minRows={2} value={form.requiredData} onChange={(e) => setForm({ ...form, requiredData: e.target.value })} helperText={tr('exampleForDeferralTheSemesterTo')} />
              <TextField required label={tr('requiredAttachmentsTextShownToThe')} value={form.attachmentsNote} onChange={(e) => setForm({ ...form, attachmentsNote: e.target.value })} helperText={tr('ifThereAreNoAttachmentsWrite')} />
              <TextField required label={tr('feesExampleNoFeesOrThe')} value={form.feeNote} onChange={(e) => setForm({ ...form, feeNote: e.target.value })} />
              <TextField select label={tr('documentIssuedByTheService')} disabled={Boolean(file)} value={form.documentTypeId} onChange={(e) => setForm({ ...form, documentTypeId: e.target.value })} helperText={file ? tr('theTemplateYouChoseBelowWill') : tr('chooseAnExistingDocumentOrUpload')}>
                <MenuItem value="">{tr('nothing')}</MenuItem>
                {(setup?.types ?? []).map((t) => <MenuItem key={t.id} value={t.id}>{tTerm(t.nameAr)}</MenuItem>)}
              </TextField>
              {canTemplate && !form.documentTypeId && (
                <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                  <Typography sx={{ fontWeight: 700 }}>{tr('serviceTemplate')}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{tr('uploadTheApprovedFormAWord')}</Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Button component="label" variant="outlined" size="small">{file ? tr('changeTheFile') : tr('chooseTheTemplateFile')}
                      <input type="file" hidden accept=".docx" aria-label={tr('serviceTemplate')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFile(f); if (form.outcome === 'NONE') setForm({ ...form, outcome: 'DOCUMENT' }); } }} />
                    </Button>
                    {file && <><Typography variant="body2" dir="auto">{file.name}</Typography><Button size="small" color="error" onClick={() => setFile(null)}>{tr('remove')}</Button></>}
                  </Box>
                </Box>
              )}
              <TextField label={tr('reviewAndApprovalStepsOptional')} multiline minRows={2} value={form.workflowNote} onChange={(e) => setForm({ ...form, workflowNote: e.target.value })} />
            </>)}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setForm(null)} disabled={busy}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={save} disabled={busy || !form?.group || !form.nameAr.trim() || (!form?.id && !form?.code.trim()) || (!onlyGroup && (!form.specialization.trim() || !form.attachmentsNote.trim() || !form.feeNote.trim()))}>{tc('save')}</Button>
        </DialogActions>
      </Dialog>
      {service && setup && <TemplateDialog key={service.id} title={tr('serviceTemplate2', { nameAr: tTerm(service.nameAr) })} type={typeOf(service) ?? { id: '', nameAr: service.nameAr, templates: [] }} shared={items.filter((x) => x.id !== service.id && x.documentTypeId && x.documentTypeId === service.documentTypeId).map((x) => x.nameAr)} sources={setup.sources} onUpload={(f) => uploadServiceTemplate(service.id, f)} onClose={() => setOpen(null)} onChanged={load} />}
    </Stack>
  );
}
