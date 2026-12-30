import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { activateTemplate, getTemplate, previewTemplate, saveTemplate, stopTemplate, templateFile, uploadTemplate, type DataSource, type DocumentSetup, type FieldLink, type ServiceFieldType, type TemplateDetail, type TemplateSlot } from '../../api/affairs';
import DocxPreview from '../exams/followup/DocxPreview';
import { saveBlob } from '../exams/followup/followupApi';
import { errorText, formatDate } from './affairsUi';
import ServiceFormFields from './ServiceFormFields';

const STATE = { DRAFT: tr('waitingForApproval'), ACTIVE: tr('inUseNow'), OLD: tr('previous2') } as const;
const TYPES: Record<ServiceFieldType, string> = { text: tr('oneLine'), long: tr('longText'), number: tr('number2'), date: tr('date2'), choice: tr('chooseFromAList') };
const studentLink = (slot: TemplateSlot): FieldLink => ({ source: 'student', type: /تاريخ/.test(slot.label) ? 'date' : 'text', required: true });


// إعداد الخانة التي يعبّئها الطالب: السؤال كما يراه، ونوع الجواب، وهل هو إلزامي.
function StudentFieldSetup({ slot, link, disabled, onChange }: { slot: TemplateSlot; link: FieldLink; disabled: boolean; onChange: (next: FieldLink) => void }) {
  const [options, setOptions] = useState(() => (link.options ?? []).join('\n'));
  return (
    <Stack spacing={1}>
      <TextField size="small" disabled={disabled} label={tr('theQuestionAsTheStudentSees')} value={link.label ?? slot.label} onChange={(e) => onChange({ ...link, label: e.target.value })} />
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField select size="small" disabled={disabled} label={tr('answerType')} value={link.type ?? 'text'} onChange={(e) => onChange({ ...link, type: e.target.value as ServiceFieldType })} sx={{ flex: 1 }}>{Object.entries(TYPES).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
        <FormControlLabel label={tr('required')} disabled={disabled} control={<Checkbox checked={link.required !== false} onChange={(e) => onChange({ ...link, required: e.target.checked })} />} sx={{ m: 0 }} />
      </Box>
      {link.type === 'choice' && <TextField size="small" multiline minRows={2} disabled={disabled} label={tr('optionsOnePerLine')} value={options} onChange={(e) => { setOptions(e.target.value); onChange({ ...link, options: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) }); }} />}
    </Stack>
  );
}

// قالب Word لوثيقة أو لخدمة: رفع، ثم تحديد ما يُعبّأ تلقائياً وما يعبّئه الطالب، ثم معاينة واعتماد. وتحته سجل النسخ.
export default function TemplateDialog({ type, title, shared, sources, onUpload, onClose, onChanged }: { type: Pick<DocumentSetup['types'][number], 'id' | 'nameAr' | 'templates'> & { bodyTemplate?: string }; title?: string; shared?: string[]; sources: DataSource[]; onUpload?: (file: File) => Promise<{ id: string }>; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const [id, setId] = useState(() => (type.templates.find((t) => t.status === 'DRAFT') ?? type.templates.find((t) => t.status === 'ACTIVE'))?.id ?? null);
  const [tpl, setTpl] = useState<TemplateDetail | null>(null); const [fields, setFields] = useState<Record<string, FieldLink>>({}); const [verify, setVerify] = useState(true); const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false); const [student, setStudent] = useState(''); const [preview, setPreview] = useState(false); const [seen, setSeen] = useState(false); const [asStudent, setAsStudent] = useState(false); const [note, setNote] = useState(''); const input = useRef<HTMLInputElement>(null); const { sure, node: question } = useConfirm();

  const open = useCallback(async (next: string) => { const t = await getTemplate(next); setTpl(t); setFields(t.fields); setVerify(t.addVerify); setDirty(false); setNote(''); setSeen(false); setAsStudent(false); }, []);
  useEffect(() => { let alive = true; if (id) void (async () => { try { await open(id); } catch (cause) { if (alive) setError(errorText(cause)); } })(); return () => { alive = false; }; }, [id, open]);
  const run = async (work: () => Promise<unknown>, done?: string) => { setBusy(true); setError(''); setOk(''); try { await work(); if (done) setOk(done); return true; } catch (cause) { setError(errorText(cause)); return false; } finally { setBusy(false); } };

  const body = { fields, addVerify: verify }; const left = tpl?.slots.filter((s) => !fields[s.id]).length ?? 0; const hasQr = Object.values(fields).some((f) => f.source === 'qr');
  const old = tpl?.status === 'OLD'; const count = (test: (source: string) => boolean) => tpl?.slots.filter((s) => fields[s.id] && test(fields[s.id].source)).length ?? 0; const byStudent = count((x) => x === 'student'); const byStaff = count((x) => x === 'manual'); const other = count((x) => x === 'blank' || x === 'fixed'); const auto = count(() => true) - byStudent - byStaff - other;
  const versions = type.templates.filter((t) => t.status !== 'DRAFT').sort((a, b) => (b.version ?? 0) - (a.version ?? 0)); const draft = type.templates.find((t) => t.status === 'DRAFT');
  const upload = async (file?: File) => {
    if (file && (!dirty || (await sure({ title: tr('uploadANewFile'), text: tr('youHaveUnsavedChangesToThe'), label: tr('upload') })))) await run(async () => { const r = await (onUpload ? onUpload(file) : uploadTemplate(type.id, file)); await onChanged(); setId(r.id); }, tr('theFileWasUploadedReviewThe'));
    if (input.current) input.current.value = '';
  };
  const show = async (next: string) => { await onChanged(); if (next === tpl!.id) await open(next); else setId(next); };
  const save = () => run(async () => { const r = await saveTemplate(tpl!.id, { ...body, note: note.trim() || undefined }); await show(r.id); }, tpl?.status === 'ACTIVE' ? tr('aNewVersionWasSavedAnd') : tr('theLinksWereSaved'));
  const activate = async () => {
    if (!old && !seen && !(await sure({ title: tr('approveTheTemplateWithoutAPreview'), text: tr('youHaveNotOpenedThePreview'), label: tr('approve') }))) return;
    await run(async () => { if (!old) await saveTemplate(tpl!.id, body); const r = await activateTemplate(tpl!.id, note.trim() || undefined); await show(r.id); }, tr('theTemplateWasApprovedAndIs'));
  };
  const stop = async () => { if (await sure({ title: tr('returnToTheWebsitesStandardTemplate'), text: tr('newDocumentsWillBeIssuedWith'), label: tr('return') })) await run(async () => { await stopTemplate(tpl!.id); await onChanged(); await open(tpl!.id); }, tr('newDocumentsAreNowIssuedWith')); };
  const close = async () => { if (!dirty || (await sure({ title: tr('closeWithoutSaving'), text: tr('theChangesToTheLinksWill'), label: tc('close'), danger: true }))) onClose(); };
  const link = (slot: string, next: FieldLink | null) => { setDirty(true); setFields((old) => { const copy = { ...old }; if (next) copy[slot] = next; else delete copy[slot]; return copy; }); };

  return (
    <Dialog open onClose={busy ? undefined : () => void close()} fullWidth maxWidth="md">
      <DialogTitle>{title ?? tr('approvedTemplate2', { nameAr: tTerm(type.nameAr) })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
          {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
          {shared && shared.length > 0 && <Alert inline severity="info">{tr('thisTemplateIsSharedWithAny', { shared: joinList(shared) })}</Alert>}
          <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
            <input ref={input} type="file" hidden accept=".docx" aria-label={tr('templateFile')} onChange={(e) => void upload(e.target.files?.[0])} />
            <Button variant={tpl ? 'outlined' : 'contained'} disabled={busy} onClick={() => input.current?.click()}>{tpl ? tr('uploadANewFile2') : tr('uploadTheTemplateWord')}</Button>
            {tpl && <><Typography dir="auto" sx={{ fontWeight: 700 }}>{tpl.fileName}</Typography><Chip size="small" label={tpl.version ? tr('version2', { version: tpl.version, v1: STATE[tpl.status] }) : STATE[tpl.status]} color={tpl.status === 'ACTIVE' ? 'success' : tpl.status === 'DRAFT' ? 'warning' : 'default'} /></>}
          </Box>
          {!tpl && !id && <Alert inline severity="info">
            {/* i18n-data: أسماء خانات القالب عربية دائماً */}
            {tr('uploadTheTemplateAsYouHaveIt', { course: '{{اسم المقرر}}', grade: '{{العلامة}}' })}
          </Alert>}
          {tpl && (
            <>
              {old ? <Alert inline severity="info">{tr('aPreviousVersionKeptForReference')}</Alert> : <Alert inline severity={left ? 'warning' : 'success'}>{left ? tr('fieldsFoundWithoutASourceFor', { slots: tpl.slots.length, left }) : tr('allFieldsAreSet', { slots: tpl.slots.length, v1: tpl.status === 'ACTIVE' ? '' : ` ${tr('previewTheTemplateBeforeApprovingIt')}` })}</Alert>}
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {([[tr('filledAutomatically'), auto], [tr('filledInByTheStudent'), byStudent], [tr('writtenByTheEmployee'), byStaff], [tr('fixedOrForSignature'), other]] as const).filter(([, n]) => n).map(([l, n]) => <Chip key={l} size="small" variant="outlined" label={`${l}: ${n}`} />)}
              </Box>
              <Stack spacing={1}>
                {tpl.slots.map((s) => {
                  const f = fields[s.id]; const source = sources.find((x) => x.key === f?.source) ?? null;
                  return (
                    <Paper key={s.id} variant="outlined" sx={{ p: 1.5, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, alignItems: 'center', borderColor: f ? undefined : 'warning.main' }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700 }}>{s.label}</Typography>
                        {s.context !== s.label && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>{s.context}</Typography>}
                      </Box>
                      <Stack spacing={1}>
                        <Autocomplete size="small" disabled={old} popupIcon={null} sx={{ '& .MuiOutlinedInput-root': { paddingInlineStart: '10px !important', paddingInlineEnd: '34px !important' }, '& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment': { insetInlineStart: 'auto', insetInlineEnd: 8 } }} options={sources} groupBy={(o) => o.group} getOptionLabel={(o) => o.label} isOptionEqualToValue={(a, b) => a.key === b.key} value={source} onChange={(_, v) => link(s.id, v ? (v.key === 'student' ? studentLink(s) : { source: v.key }) : null)} noOptionsText={tr('thereIsNoSourceWithThis')} renderInput={(p) => <TextField {...p} label={tr('filledFrom')} />} />
                        {!f && <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => link(s.id, studentLink(s))}>{tr('filledInByTheStudent2')}</Button>}
                        {f?.source === 'student' && <StudentFieldSetup key={tpl.id} slot={s} link={f} disabled={old} onChange={(next) => link(s.id, next)} />}
                        {f?.source === 'fixed' && <TextField disabled={old} size="small" multiline label={tr('fixedText')} value={f.text ?? ''} onChange={(e) => link(s.id, { source: 'fixed', text: e.target.value })} />}
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
              {!hasQr && <FormControlLabel label={tr('addTheDocumentNumberAndVerification')} disabled={old} control={<Checkbox checked={verify} onChange={(e) => { setDirty(true); setVerify(e.target.checked); }} />} />}
              <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField size="small" label={tr('aStudentsUniversityIdOptional')} value={student} onChange={(e) => setStudent(e.target.value)} sx={{ width: 240 }} />
                <Button variant="outlined" disabled={busy} onClick={() => { setSeen(true); setPreview(true); }}>{tr('previewTheFile')}</Button>
                {byStudent > 0 && <Button variant="outlined" onClick={() => setAsStudent(!asStudent)}>{asStudent ? tr('hideTheStudentForm') : tr('whatTheStudentSees')}</Button>}
                <Typography variant="caption" color="text.secondary">{tr('withoutAnIdThePreviewUses')}</Typography>
              </Box>
              {asStudent && <Paper variant="outlined" sx={{ p: 2 }}><Typography sx={{ fontWeight: 700, mb: 2 }}>{tr('thisIsHowTheFormAppears')}</Typography><ServiceFormFields fields={tpl.slots.filter((s) => fields[s.id]?.source === 'student').map((s) => { const f = fields[s.id]; return { id: s.id, label: f.label || s.label, type: f.type ?? 'text', required: f.required !== false, options: f.options ?? [] }; })} values={{}} /></Paper>}
              {!old && versions.length > 0 && (tpl.status === 'DRAFT' || dirty) && <TextField size="small" label={tr('whatChangedInThisVersionOptional')} value={note} onChange={(e) => setNote(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />}
            </>
          )}
          {versions.length > 0 && (
            <Box>
              <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('templateLog')}</Typography>
              <Stack spacing={1}>
                {draft && draft.id !== tpl?.id && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Typography variant="body2">{tr('versionWaitingForApproval')} <bdi>{draft.fileName}</bdi></Typography><Button size="small" disabled={busy || dirty} onClick={() => setId(draft.id)}>{tr('open5')}</Button></Box>}
                {versions.map((t) => (
                  <Paper key={t.id} variant="outlined" sx={{ p: 1.25, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', borderColor: t.id === tpl?.id ? 'primary.main' : undefined }}>
                    <Box sx={{ flex: 1, minWidth: 220 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{tr('version3', { version: t.version })} <bdi>{t.fileName}</bdi></Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{tr('approvedByOn', { v0: t.activatedByName ?? t.uploadedByName ?? '—', v1: formatDate(t.activatedAt, true), v2: t.stoppedAt ? tr('andUsedUntil', { v0: formatDate(t.stoppedAt, true) }) : '' })}</Typography>
                      {t.note && <Typography variant="caption" sx={{ display: 'block' }}>{t.note}</Typography>}
                    </Box>
                    {t.status === 'ACTIVE' && <Chip size="small" color="success" label={STATE.ACTIVE} />}
                    {t.id !== tpl?.id && <Button size="small" disabled={busy || dirty} onClick={() => setId(t.id)}>{tr('open5')}</Button>}
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
        {question}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        <Button disabled={busy} onClick={() => void close()}>{tc('close')}</Button>
        {tpl && <Button disabled={busy} onClick={() => void run(async () => saveBlob(await templateFile(tpl.id), tpl.fileName))}>{tr('downloadTheFile')}</Button>}
        {tpl?.status === 'ACTIVE' && Boolean(type.bodyTemplate?.trim()) && <Button color="warning" disabled={busy} onClick={() => void stop()}>{tr('returnToTheStandardTemplate')}</Button>}
        {tpl && !old && <Button variant={tpl.status === 'ACTIVE' ? 'contained' : 'outlined'} disabled={busy || !dirty || (tpl.status === 'ACTIVE' && left > 0)} onClick={() => void save()}>{tpl.status === 'ACTIVE' ? tr('saveANewVersion') : tc('save')}</Button>}
        {tpl && tpl.status !== 'ACTIVE' && <Button variant="contained" disabled={busy || left > 0} onClick={() => void activate()}>{old ? tr('useThisVersion') : tr('approveTheTemplate')}</Button>}
      </DialogActions>
      {preview && tpl && <DocxPreview title={tr('preview3', { nameAr: tTerm(type.nameAr) })} name={tr('previewDocx')} load={() => previewTemplate(tpl.id, { ...body, ...(student.trim() ? { universityId: student.trim() } : {}) })} onClose={() => setPreview(false)} />}
    </Dialog>
  );
}
