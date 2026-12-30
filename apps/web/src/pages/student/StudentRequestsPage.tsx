import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import {
  createMyAffairsRequest, downloadMyAttachment, getMyAffairsConfig, getMyAffairsRequest, getMyAffairsRequests, getMyAffairsServices, uploadMyAttachment,
  type StudentMyRequest, type StudentMyRequestDetails,
} from '../../api/affairs';
import { checkUpload, errorText, formatDate } from '../affairs/affairsUi';
import AttachmentsPanel from '../affairs/AttachmentsPanel';
import FormAnswers from '../affairs/FormAnswers';
import ServiceFormFields from '../affairs/ServiceFormFields';
import { DOCUMENT_STATUS_LABEL } from '../affairs/affairsUi';
import { StatusChip, Timeline } from '../affairs/AffairsBits';
import { useLiveRefresh } from '../../api/liveNotifications';

export default function StudentRequestsPage() {
  const [rows, setRows] = useState<StudentMyRequest[]>([]);
  const [services, setServices] = useState<Awaited<ReturnType<typeof getMyAffairsServices>>>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<File[]>([]);
  const [config, setConfig] = useState<{ onlineSubmissionEnabled: boolean; maxAttachmentMb: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [detail, setDetail] = useState<StudentMyRequestDetails | null>(null);
  const [urlParams, setUrlParams] = useSearchParams();
  const wanted = urlParams.get('open');

  const load = useCallback(() => getMyAffairsRequests()
    .then((list) => { setRows(list); setError(''); })
    .catch((cause) => setError(errorText(cause, tr('yourRequestsCouldNotBeLoaded')))), []);
  useLiveRefresh(load, (kind) => kind.startsWith('REQUEST_') || kind.startsWith('DOCUMENT_'));
  useEffect(() => { void load(); getMyAffairsServices().then(setServices).catch(() => undefined); getMyAffairsConfig().then(setConfig).catch(() => undefined); }, [load]);
  useEffect(() => {
    if (!wanted) return;
    getMyAffairsRequest(wanted).then(setDetail).catch(() => undefined);
    setUrlParams({}, { replace: true });
  }, [wanted, setUrlParams]);

  const selectedService = services.find((s) => s.id === serviceId);

  async function submit() {
    setBusy(true); setDialogError('');
    try {
      const created = await createMyAffairsRequest({ serviceId, subject: subject.trim(), details: details.trim() || undefined, ...(selectedService?.form ? { fields, templateId: selectedService.form.templateId } : {}) });
      // Attachments are sent after the request exists; a failed file does not undo the request.
      const failed: string[] = [];
      for (const file of files) {
        try { await uploadMyAttachment(created.id, file); } catch { failed.push(file.name); }
      }
      setCreating(false); setServiceId(''); setSubject(''); setDetails(''); setFields({}); setFiles([]);
      setMessage(tr('yourRequestWasSubmittedWithNumber', { number: created.number, v1: failed.length ? ` ${tr('couldNotUploadOpenTheRequest', { failed: joinList(failed) })}` : '' }));
      await load();
    } catch (cause) { setDialogError(errorText(cause)); }
    finally { setBusy(false); }
  }

  async function open(id: string) {
    try { setDetail(await getMyAffairsRequest(id)); } catch (cause) { setError(errorText(cause, tr('theRequestCouldNotBeLoaded'))); }
  }

  return (
    <Stack spacing={2}>
      <PageHeader icon={<AssignmentRoundedIcon />} tone="green" sx={{ mb: 0 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{tr('myRequests')}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 13.5 }}>{tr('submitStudentServiceRequestsAndFollow')}</Typography>
        </Box>
        <Button variant="contained" disabled={config?.onlineSubmissionEnabled === false} onClick={() => { setDialogError(''); setCreating(true); getMyAffairsServices().then(setServices).catch(() => undefined); }}>{tr('newRequest')}</Button>
      </PageHeader>
      {config?.onlineSubmissionEnabled === false && <Alert severity="warning">{tr('onlineRequestsArePausedForNow')}</Alert>}
      {services.some((item) => item.code === 'REGISTRATION_COMPLETION') && !rows.some((row) => row.service.code === 'REGISTRATION_COMPLETION') && (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => { const target = services.find((item) => item.code === 'REGISTRATION_COMPLETION'); if (target) { setServiceId(target.id); setSubject(target.nameAr); setDialogError(''); setCreating(true); } }}>{tr('completeRegistration')}</Button>}>
          {tr('toCompleteYourRegistrationSubmitThe')}
        </Alert>
      )}
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('myRequests')}>
          <TableHead><TableRow><TableCell>{tr('number')}</TableCell><TableCell>{tr('service')}</TableCell><TableCell>{tr('subject')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('date')}</TableCell></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => void open(r.id)}>
                <TableCell sx={{ fontWeight: 700 }}>{r.number}</TableCell>
                <TableCell>{tTerm(r.service.nameAr)}</TableCell>
                <TableCell>{r.subject ?? '—'}</TableCell>
                <TableCell><StatusChip status={r.status} /></TableCell>
                <TableCell>{formatDate(r.createdAt)}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('youHaveNotSubmittedAnyRequests')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={creating} onClose={busy ? undefined : () => setCreating(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('newRequest')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {dialogError && <Alert severity="error">{dialogError}</Alert>}
            <TextField select label={tr('service')} value={serviceId} onChange={(e) => { setServiceId(e.target.value); setFields({}); }}
              helperText={selectedService ? tr('expectedTimeDays', { expectedDays: selectedService.expectedDays, v1: selectedService.description ? ' — ' + selectedService.description : '' }) : undefined}>
              {services.map((s) => <MenuItem key={s.id} value={s.id}>{tTerm(s.nameAr)}</MenuItem>)}
            </TextField>
            {selectedService?.form && <ServiceFormFields fields={selectedService.form.fields} values={fields} onChange={setFields} />}
            <TextField label={tr('subject')} value={subject} onChange={(e) => setSubject(e.target.value)} />
            <TextField label={tr('details')} multiline minRows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
            {selectedService && (selectedService.attachmentsNote || selectedService.feeNote || selectedService.requiredData) && (
              <Alert severity="info" icon={false}>
                {selectedService.requiredData && <div><b>{tr('informationNeededFromYou')}</b> {selectedService.requiredData}</div>}
                {selectedService.attachmentsNote && <div><b>{tr('requiredAttachments')}</b> {selectedService.attachmentsNote}</div>}
                {selectedService.feeNote && <div><b>{tr('fees')}</b> {selectedService.feeNote}</div>}
              </Alert>
            )}
            <Box>
              <Button variant="outlined" component="label">{tr('chooseAttachments')}
                <input type="file" hidden multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-label={tr('chooseAttachments')}
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    const bad = picked.map((f) => ({ f, p: checkUpload(f) })).find((x) => x.p);
                    if (bad) { setDialogError(`${bad.f.name}: ${bad.p}`); return; }
                    setDialogError(''); setFiles((prev) => [...prev, ...picked].slice(0, 10));
                  }} />
              </Button>
              <Typography variant="caption" color="text.secondary"> {tr('pdfJpgOrPngUpTo', { v0: config?.maxAttachmentMb ?? 5 })}</Typography>
              {files.map((f, i) => (
                <Typography key={`${f.name}-${i}`} variant="body2">{f.name} <Button size="small" onClick={() => setFiles(files.filter((_, j) => j !== i))}>{tr('remove')}</Button></Typography>
              ))}
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setCreating(false); setFiles([]); }} disabled={busy}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={submit} disabled={busy || !serviceId || !subject.trim() || Boolean(selectedService?.form?.fields.some((f) => f.required && !fields[f.id]?.trim()))}>{tr('submitTheRequest')}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        <DialogTitle>{detail && <>{tr('request', { number: detail.number })} <StatusChip status={detail.status} /></>}</DialogTitle>
        <DialogContent dividers>
          {detail && (
            <Stack spacing={2}>
              <Box>
                <Typography variant="body2"><b>{tr('service2')}</b> {tTerm(detail.service.nameAr)}</Typography>
                <Typography variant="body2"><b>{tr('expectedDate')}</b> {formatDate(detail.dueAt)}</Typography>
                {detail.subject && <Typography sx={{ fontWeight: 700, mt: 1 }}>{detail.subject}</Typography>}
                {detail.details && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{detail.details}</Typography>}
              </Box>
              <FormAnswers items={detail.form} />
              {detail.decisionReason && <Alert severity="info">{tr('reason', { decisionReason: detail.decisionReason })}</Alert>}
              <Typography sx={{ fontWeight: 700 }}>{tr('requestProgress')}</Typography>
              <Timeline events={detail.events} />
              {detail.documents.length > 0 && (
                <Stack spacing={1}>
                  <Typography sx={{ fontWeight: 700 }}>{tr('issuedDocuments')}</Typography>
                  {detail.documents.map((d) => (
                    <Stack key={d.id} direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }} dir="ltr">{d.number}</Typography>
                      <Typography variant="body2">{d.typeName} · {DOCUMENT_STATUS_LABEL[d.status]}</Typography>
                      <Button size="small" component="a" href={`/documents/${d.id}`} target="_blank" rel="noopener noreferrer">{tr('viewPrint')}</Button>
                    </Stack>
                  ))}
                </Stack>
              )}
              <AttachmentsPanel
                attachments={detail.attachments}
                canUpload={!['COMPLETED', 'REJECTED', 'CANCELLED'].includes(detail.status)}
                onUpload={async (file) => { await uploadMyAttachment(detail.id, file); await open(detail.id); }}
                onDownload={(a) => downloadMyAttachment(detail.id, a.id)}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setDetail(null)}>{tc('close')}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
