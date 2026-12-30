import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import RowActions from '../../components/RowActions';
import { createDocumentType, getDocumentSetup, updateDocumentType, type DataSource, type DocumentSetup } from '../../api/affairs';
import { errorText } from './affairsUi';
import TemplateDialog from './TemplateDialog';

type TypeRow = DocumentSetup['types'][number];
type TypeForm = { id?: string; nameAr: string; titleAr: string; issuingBody: string; bodyTemplate: string; footerNote: string; includesResults: boolean };
const EMPTY: TypeForm = { nameAr: '', titleAr: '', issuingBody: tr('studentAffairsOffice'), bodyTemplate: '', footerNote: '', includesResults: false };

// النصوص القديمة فيها مفاتيح إنجليزية؛ تُعرض للموظف وتُحفظ بأسمائها العربية.
const toArabic = (text: string, sources: DataSource[]) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, key: string) => { const s = sources.find((x) => x.key === key); return s ? `{{${s.label}}}` : all; });
const inText = (s: DataSource) => !s.key.startsWith('row.') && !['fixed', 'manual', 'blank', 'qr'].includes(s.key);

function TypeDialog({ initial, sources, onClose, onSaved }: { initial: TypeForm; sources: DataSource[]; onClose: () => void; onSaved: (id: string, fresh: boolean) => void }) {
  const [form, setForm] = useState(initial); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const body = useRef<HTMLTextAreaElement>(null);
  const insert = (label: string) => { const el = body.current; const at = el?.selectionStart ?? form.bodyTemplate.length; const end = el?.selectionEnd ?? at; setForm({ ...form, bodyTemplate: `${form.bodyTemplate.slice(0, at)}{{${label}}}${form.bodyTemplate.slice(end)}` }); };
  const save = async () => {
    setBusy(true); setError('');
    const data = { nameAr: form.nameAr.trim(), titleAr: form.titleAr.trim(), issuingBody: form.issuingBody.trim(), bodyTemplate: form.bodyTemplate.trim(), footerNote: form.footerNote.trim(), includesResults: form.includesResults };
    try { const saved = form.id ? await updateDocumentType(form.id, data) : await createDocumentType(data); onSaved(saved.id, !form.id); } catch (cause) { setError(errorText(cause)); setBusy(false); }
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{form.id ? tr('editTheDocument') : tr('addADocument')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField required label={tr('documentName')} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
          <TextField required label={tr('titleOnTheDocument')} value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })} />
          <TextField required label={tr('issuingParty')} value={form.issuingBody} onChange={(e) => setForm({ ...form, issuingBody: e.target.value })} />
          <TextField label={tr('documentTextInTheStandardTemplate')} multiline minRows={6} value={form.bodyTemplate} inputRef={body} onChange={(e) => setForm({ ...form, bodyTemplate: e.target.value })} helperText={tr('clickAFieldToInsertIt')} slotProps={{ htmlInput: { dir: 'rtl' } }} />
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>{sources.filter(inText).map((s) => <Chip key={s.key} size="small" variant="outlined" label={s.label} onClick={() => insert(s.label)} />)}</Box>
          <TextField label={tr('noteAtTheBottomOfThe')} value={form.footerNote} onChange={(e) => setForm({ ...form, footerNote: e.target.value })} />
          <FormControlLabel label={tr('includesTheStudentsGradesTableIn')} control={<Checkbox checked={form.includesResults} onChange={(e) => setForm({ ...form, includesResults: e.target.checked })} />} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy || !form.nameAr.trim() || !form.titleAr.trim() || !form.issuingBody.trim()}>{tc('save')}</Button>
      </DialogActions>
    </Dialog>
  );
}

// أنواع الوثائق: لكل نوع قالبه، إما ملف Word المعتمد من الجامعة أو القالب الموحد للموقع.
export default function DocumentTypes() {
  const [data, setData] = useState<DocumentSetup | null>(null); const [form, setForm] = useState<TypeForm | null>(null); const [open, setOpen] = useState<string | null>(null); const [error, setError] = useState('');
  const load = useCallback(() => getDocumentSetup().then((d) => { setData(d); setError(''); }).catch((cause) => setError(errorText(cause, tr('theTypesCouldNotBeLoaded')))), []);
  useEffect(() => { void load(); }, [load]);
  const toggle = async (t: TypeRow) => { try { await updateDocumentType(t.id, { isActive: !t.isActive }); await load(); } catch (cause) { setError(errorText(cause)); } };
  const edit = data?.canEdit ?? false; const current = data?.types.find((t) => t.id === open);
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Alert severity="info" sx={{ flex: 1 }}>{edit ? tr('uploadTheApprovedDocumentTemplateA') : tr('viewOnlyTemplateManagementIsNot')}</Alert>
        {edit && <Button variant="contained" onClick={() => setForm(EMPTY)}>{tr('addADocument')}</Button>}
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('documentTypes')}>
          <TableHead><TableRow><TableCell>{tr('document')}</TableCell><TableCell>{tr('templateInUse')}</TableCell><TableCell>{tr('issuingParty')}</TableCell><TableCell>{tr('status')}</TableCell>{edit && <TableCell />}</TableRow></TableHead>
          <TableBody>
            {data?.types.map((t) => {
              const active = t.templates.find((x) => x.status === 'ACTIVE'); const draft = t.templates.find((x) => x.status === 'DRAFT');
              return (
                <TableRow key={t.id}>
                  <TableCell sx={{ fontWeight: 700 }}>{tTerm(t.nameAr)}</TableCell>
                  <TableCell>
                    {active ? <Typography variant="body2" dir="auto">{active.fileName}</Typography> : t.bodyTemplate.trim() ? tr('theWebsitesStandardTemplate') : <Chip size="small" color="warning" label={tr('noTemplate')} />}
                    {draft && <Chip size="small" color="warning" variant="outlined" label={tr('templateWaitingForApproval')} sx={{ mt: 0.5 }} />}
                  </TableCell>
                  <TableCell>{t.issuingBody}</TableCell>
                  <TableCell>{edit && <Switch checked={t.isActive} onChange={() => void toggle(t)} slotProps={{ input: { 'aria-label': tr('activate', { nameAr: tTerm(t.nameAr) }) } }} />}<Chip size="small" label={t.isActive ? tr('active3') : tr('paused')} color={t.isActive ? 'success' : 'default'} /></TableCell>
                  {edit && (
                    <TableCell>
                      <RowActions slots={[
                        { key: 'template', label: tr('approvedTemplate'), width: 116, variant: 'outlined', onClick: () => setOpen(t.id) },
                        { key: 'edit', label: tr('edit'), width: 60, onClick: () => setForm({ id: t.id, nameAr: t.nameAr, titleAr: t.titleAr, issuingBody: t.issuingBody, bodyTemplate: toArabic(t.bodyTemplate, data.sources), footerNote: t.footerNote ?? '', includesResults: t.includesResults }) },
                      ]} />
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
            {data && !data.types.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoDocuments')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {form && data && <TypeDialog initial={form} sources={data.sources} onClose={() => setForm(null)} onSaved={(id, fresh) => { setForm(null); void load().then(() => { if (fresh) setOpen(id); }); }} />}
      {current && data && <TemplateDialog type={current} sources={data.sources} onClose={() => setOpen(null)} onChanged={load} />}
    </Stack>
  );
}
