import { useCallback, useEffect, useRef, useState } from 'react';
import { Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Paper, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { activateTemplate, getTemplate, previewTemplate, saveTemplate, stopTemplate, templateFile, uploadTemplate, type DataSource, type DocumentSetup, type FieldLink, type TemplateDetail } from '../../api/affairs';
import DocxPreview from '../exams/followup/DocxPreview';
import { saveBlob } from '../exams/followup/followupApi';
import { errorText, formatDate } from './affairsUi';

const STATE = { DRAFT: 'بانتظار الاعتماد', ACTIVE: 'المستعمل الآن', OLD: 'سابق' } as const;

// قالب Word لوثيقة واحدة: رفع، ثم ربط كل خانة بمصدرها، ثم معاينة واعتماد.
export default function TemplateDialog({ type, sources, onClose, onChanged }: { type: DocumentSetup['types'][number]; sources: DataSource[]; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const [id, setId] = useState(() => (type.templates.find((t) => t.status === 'DRAFT') ?? type.templates.find((t) => t.status === 'ACTIVE'))?.id ?? null);
  const [tpl, setTpl] = useState<TemplateDetail | null>(null); const [fields, setFields] = useState<Record<string, FieldLink>>({}); const [verify, setVerify] = useState(true); const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false); const [student, setStudent] = useState(''); const [preview, setPreview] = useState(false); const input = useRef<HTMLInputElement>(null); const { sure, node: question } = useConfirm();

  const open = useCallback(async (next: string) => { const t = await getTemplate(next); setTpl(t); setFields(t.fields); setVerify(t.addVerify); setDirty(false); }, []);
  useEffect(() => { let alive = true; if (id) void (async () => { try { await open(id); } catch (cause) { if (alive) setError(errorText(cause)); } })(); return () => { alive = false; }; }, [id, open]);
  const run = async (work: () => Promise<unknown>, done?: string) => { setBusy(true); setError(''); setOk(''); try { await work(); if (done) setOk(done); return true; } catch (cause) { setError(errorText(cause)); return false; } finally { setBusy(false); } };

  const body = { fields, addVerify: verify }; const left = tpl?.slots.filter((s) => !fields[s.id]).length ?? 0; const hasQr = Object.values(fields).some((f) => f.source === 'qr');
  const upload = async (file?: File) => {
    if (file && (!dirty || (await sure({ title: 'رفع ملف جديد؟', text: 'لديك تعديلات غير محفوظة على الربط الحالي.', label: 'رفع' })))) await run(async () => { const r = await uploadTemplate(type.id, file); await onChanged(); setId(r.id); }, 'رُفع الملف. راجع ربط الخانات ثم اعتمده.');
    if (input.current) input.current.value = '';
  };
  const save = () => run(async () => { await saveTemplate(tpl!.id, body); setDirty(false); await onChanged(); }, 'حُفظ الربط.');
  const activate = () => run(async () => { await saveTemplate(tpl!.id, body); await activateTemplate(tpl!.id); await onChanged(); await open(tpl!.id); }, 'اعتُمد القالب، وتصدر به الوثائق الجديدة.');
  const stop = async () => { if (await sure({ title: 'العودة إلى القالب الموحد للموقع؟', text: 'تصدر الوثائق الجديدة بالقالب الموحد. يبقى ملفك محفوظاً ويمكنك استعماله من جديد.', label: 'العودة' })) await run(async () => { await stopTemplate(tpl!.id); await onChanged(); await open(tpl!.id); }, 'صارت الوثائق الجديدة تصدر بالقالب الموحد.'); };
  const close = async () => { if (!dirty || (await sure({ title: 'إغلاق بلا حفظ؟', text: 'التعديلات على الربط لن تُحفظ.', label: 'إغلاق', danger: true }))) onClose(); };
  const link = (slot: string, next: FieldLink | null) => { setDirty(true); setFields((old) => { const copy = { ...old }; if (next) copy[slot] = next; else delete copy[slot]; return copy; }); };

  return (
    <Dialog open onClose={busy ? undefined : () => void close()} fullWidth maxWidth="md">
      <DialogTitle>القالب المعتمد: {type.nameAr}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
          {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
          <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
            <input ref={input} type="file" hidden accept=".docx" aria-label="ملف القالب" onChange={(e) => void upload(e.target.files?.[0])} />
            <Button variant={tpl ? 'outlined' : 'contained'} disabled={busy} onClick={() => input.current?.click()}>{tpl ? 'رفع ملف جديد' : 'رفع القالب (Word)'}</Button>
            {tpl && <><Typography dir="auto" sx={{ fontWeight: 700 }}>{tpl.fileName}</Typography><Chip size="small" label={STATE[tpl.status]} color={tpl.status === 'ACTIVE' ? 'success' : tpl.status === 'DRAFT' ? 'warning' : 'default'} /></>}
          </Box>
          {!tpl && !id && <Alert inline severity="info">ارفع القالب كما هو عندك. الفراغات المنقّطة ‎(.........) يتعرف عليها الموقع وحده. ولجدول العلامات اكتب في صف واحد أسماء الخانات بين قوسين مزدوجين، مثل {'{{اسم المقرر}}'} و{'{{العلامة}}'}، ويتكرر الصف لكل مقرر.</Alert>}
          {tpl && (
            <>
              <Alert inline severity={left ? 'warning' : 'success'}>{left ? `وجدنا ${tpl.slots.length} خانة، بقي ${left} بلا مصدر. اختر من أين تُعبّأ كل واحدة.` : `كل الخانات مربوطة (${tpl.slots.length}).${tpl.status === 'ACTIVE' ? '' : ' عاين القالب قبل اعتماده.'}`}</Alert>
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
                        <Autocomplete size="small" popupIcon={null} sx={{ '& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment': { right: 'auto', left: 8 } }} options={sources} groupBy={(o) => o.group} getOptionLabel={(o) => o.label} isOptionEqualToValue={(a, b) => a.key === b.key} value={source} onChange={(_, v) => link(s.id, v ? { source: v.key } : null)} noOptionsText="لا يوجد مصدر بهذا الاسم" renderInput={(p) => <TextField {...p} label="تُعبّأ من" />} />
                        {f?.source === 'fixed' && <TextField size="small" multiline label="النص الثابت" value={f.text ?? ''} onChange={(e) => link(s.id, { source: 'fixed', text: e.target.value })} />}
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
              {!hasQr && <FormControlLabel label="أضف رقم الوثيقة ورمز التحقق (QR) أسفل الملف" control={<Checkbox checked={verify} onChange={(e) => { setDirty(true); setVerify(e.target.checked); }} />} />}
              <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField size="small" label="الرقم الجامعي لطالب (اختياري)" value={student} onChange={(e) => setStudent(e.target.value)} sx={{ width: 240 }} />
                <Button variant="outlined" disabled={busy} onClick={() => setPreview(true)}>معاينة</Button>
                <Typography variant="caption" color="text.secondary">بلا رقم تظهر المعاينة ببيانات مثال.</Typography>
              </Box>
            </>
          )}
          {type.templates.length > 1 && (
            <Box>
              <Typography sx={{ fontWeight: 700, mb: 1 }}>الملفات المرفوعة لهذه الوثيقة</Typography>
              <Stack spacing={0.75}>
                {type.templates.map((t) => (
                  <Box key={t.id} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="body2" dir="auto" sx={{ fontWeight: t.id === tpl?.id ? 700 : 400 }}>{t.fileName}</Typography>
                    <Typography variant="caption" color="text.secondary">{STATE[t.status]}، {t.uploadedByName ?? '—'}، {formatDate(t.createdAt)}</Typography>
                    {t.id !== tpl?.id && <Button size="small" disabled={busy || dirty} onClick={() => setId(t.id)}>فتح</Button>}
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
        {question}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        <Button disabled={busy} onClick={() => void close()}>إغلاق</Button>
        {tpl && <Button disabled={busy} onClick={() => void run(async () => saveBlob(await templateFile(tpl.id), tpl.fileName))}>تنزيل الملف</Button>}
        {tpl?.status === 'ACTIVE' && <Button color="warning" disabled={busy} onClick={() => void stop()}>العودة إلى القالب الموحد</Button>}
        {tpl && <Button variant={tpl.status === 'ACTIVE' ? 'contained' : 'outlined'} disabled={busy || !dirty} onClick={() => void save()}>حفظ</Button>}
        {tpl && tpl.status !== 'ACTIVE' && <Button variant="contained" disabled={busy || left > 0} onClick={() => void activate()}>اعتماد القالب</Button>}
      </DialogActions>
      {preview && tpl && <DocxPreview title={`معاينة: ${type.nameAr}`} name="معاينة.docx" load={() => previewTemplate(tpl.id, { ...body, ...(student.trim() ? { universityId: student.trim() } : {}) })} onClose={() => setPreview(false)} />}
    </Dialog>
  );
}
