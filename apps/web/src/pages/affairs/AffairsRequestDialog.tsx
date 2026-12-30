import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import {
  getIssueForm, issueDocument, previewIssue, archiveAttachment, setDelayReason, assignAffairsRequest, changeAffairsStatus, commentAffairsRequest, downloadStaffAttachment, getAffairsRequest, getAffairsStaff, uploadStaffAttachment,
  type AffairsStaffItem, type IssueForm, type RequestDetails, type RequestStatus,
} from '../../api/affairs';
import { CHANNEL_LABEL, REASON_REQUIRED, STATUS_LABEL, errorText, formatDate } from './affairsUi';
import IssueDocumentDialog from './IssueDocumentDialog';
import AttachmentsPanel from './AttachmentsPanel';
import FormAnswers from './FormAnswers';
import DocxPreview from '../exams/followup/DocxPreview';
import ReferralPanel from './ReferralPanel';
import { DOCUMENT_STATUS_LABEL } from './affairsUi';
import { StatusChip, Timeline } from './AffairsBits';

// Mounted only while a request is open, so every opening starts clean.
export default function AffairsRequestDialog({ requestId, role, onClose, onChanged, onOpenStudent }: {
  requestId: string; role: string; onClose: () => void; onChanged: () => void; onOpenStudent?: (studentId: string) => void;
}) {
  const [data, setData] = useState<RequestDetails | null>(null);
  const [staff, setStaff] = useState<AffairsStaffItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [delayText, setDelayText] = useState('');
  const [status, setStatus] = useState<RequestStatus | ''>('');
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const [staffId, setStaffId] = useState('');
  const [reassignReason, setReassignReason] = useState('');

  const [preview, setPreview] = useState(false);
  const [issuing, setIssuing] = useState<IssueForm | null>(null);

  const load = useCallback(() => getAffairsRequest(requestId)
    .then((result) => { setData(result); setError(''); })
    .catch((cause) => setError(errorText(cause, tr('theRequestCouldNotBeLoaded')))), [requestId]);

  useEffect(() => {
    void load();
    getAffairsStaff().then(setStaff).catch(() => undefined);
  }, [requestId, role, load]);

  async function run(work: () => Promise<unknown>, after?: () => void) {
    setBusy(true); setError('');
    try { await work(); after?.(); await load(); onChanged(); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  // النموذج يظهر فقط إن كان هناك ما يكتبه الموظف أو يعاينه أو ينتبه إليه؛ وإلا تصدر الوثيقة مباشرة.
  async function startIssue(id: string) {
    setBusy(true); setError('');
    try { const form = await getIssueForm(id); if (form.word || form.missing.length) { setIssuing(form); return; } await issueDocument(id); await load(); onChanged(); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  const needsReason = status !== '' && REASON_REQUIRED.includes(status);
  const eligibleStaff = staff.filter((member) => member.isActive && data && member.serviceIds.includes(data.service.id) && member.id !== data.assignedStaff?.id);

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md" aria-labelledby="affairs-request-title">
      <DialogTitle id="affairs-request-title">
        {data ? <>{tr('request2', { number: data.number })} <StatusChip status={data.status} /></> : tr('requestDetails')}
      </DialogTitle>
      <DialogContent dividers>
        {!data && !error && <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress /></Box>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {data && (
          <Stack spacing={2}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
              <Typography variant="body2"><b>{tr('student2')}</b> {data.student.name} ({data.student.universityId}){onOpenStudent && <Button size="small" onClick={() => onOpenStudent(data.student.id)}>{tr('studentFile')}</Button>}</Typography>
              <Typography variant="body2"><b>{tr('service2')}</b> {tTerm(data.service.nameAr)}</Typography>
              <Typography variant="body2"><b>{tr('requestSource2')}</b> {CHANNEL_LABEL[data.channel]}</Typography>
              <Typography variant="body2"><b>{tr('lastUpdated')}</b> {formatDate(data.updatedAt, true)}</Typography>
              <Typography variant="body2"><b>{tr('mainOwnerResponsibleUntilClosing')}</b> {data.assignedStaff?.name ?? tr('notAssigned')}</Typography>
              <Typography variant="body2"><b>{tr('expectedDate')}</b> {formatDate(data.dueAt)}</Typography>
              <Typography variant="body2"><b>{tr('studentsPhone')}</b> {data.student.phone ?? '—'}</Typography>
              <Typography variant="body2"><b>{tr('submissionDate')}</b> {formatDate(data.createdAt, true)}</Typography>
            </Box>
            {(data.subject || data.details) && (
              <Box>
                {data.subject && <Typography sx={{ fontWeight: 700 }}>{data.subject}</Typography>}
                {data.details && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{data.details}</Typography>}
              </Box>
            )}
            <FormAnswers items={data.form} />
            {data.canPreviewForm && !data.canIssueDocument && !data.documents.some((d) => d.status === 'ACTIVE') && <Box><Button variant="outlined" size="small" onClick={() => setPreview(true)}>{tr('previewTheFilledForm')}</Button></Box>}
            {preview && <DocxPreview title={tr('formForReview', { nameAr: tTerm(data.service.nameAr) })} name={`${data.number}.docx`} load={() => previewIssue(data.id, {})} onClose={() => setPreview(false)} />}
            {data.decisionReason && <Alert severity="info">{tr('reason', { decisionReason: data.decisionReason })}</Alert>}
            {(data.delayReason || data.overdue || data.canNoteDelay) && (
              <Box sx={{ border: 1, borderColor: data.overdue && !data.delayReason ? 'warning.main' : 'divider', borderRadius: 1, p: 1.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{tr('delayReason', { v0: data.overdue ? ` ${tr('theTransactionIsPastItsDate')}` : '' })}</Typography>
                {data.delayReason ? <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{data.delayReason} <Typography component="span" variant="caption" color="text.secondary">— {formatDate(data.delayReasonAt, true)}</Typography></Typography> : <Typography variant="body2" color="text.secondary">{tr('noReasonWasRecorded')}</Typography>}
                {data.canNoteDelay && (
                  <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                    <TextField size="small" sx={{ flex: 1 }} label={data.delayReason ? tr('editTheDelayReason') : tr('delayReasonInternal')} value={delayText} onChange={(event) => setDelayText(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
                    <Button variant="outlined" disabled={busy || !delayText.trim()} onClick={() => run(() => setDelayReason(data.id, delayText.trim()).then(() => setDelayText('')))}>{tc('save')}</Button>
                  </Stack>
                )}
              </Box>
            )}
            {(data.service.requiredData || data.service.attachmentsNote || data.service.feeNote || data.service.workflowNote) && (
              <Alert severity="info" icon={false} sx={{ '& .MuiAlert-message': { fontSize: 13 } }}>
                {data.service.requiredData && <div><b>{tr('informationNeededFromTheStudent')}</b> {data.service.requiredData}</div>}
                {data.service.attachmentsNote && <div><b>{tr('requiredAttachments')}</b> {data.service.attachmentsNote}</div>}
                {data.service.feeNote && <div><b>{tr('fees')}</b> {data.service.feeNote}</div>}
                {data.service.workflowNote && <div><b>{tr('processingPath')}</b> {data.service.workflowNote}</div>}
              </Alert>
            )}

            <Divider />
            <Typography sx={{ fontWeight: 700 }}>{tr('requestLog')}</Typography>
            <Timeline events={data.events} showActor />

            <Divider />
            <AttachmentsPanel
              attachments={data.attachments}
              canUpload={data.canAct && !['COMPLETED', 'REJECTED', 'CANCELLED'].includes(data.status)}
              onUpload={async (file) => { await uploadStaffAttachment(data.id, file); await load(); onChanged(); }}
              onDownload={(a) => downloadStaffAttachment(data.id, a.id)}
              onArchive={data.canAct ? async (a, reason) => { await archiveAttachment(data.id, a.id, reason); await load(); onChanged(); } : undefined}
            />
            <Divider />
            <ReferralPanel data={data} onChanged={() => { void load(); onChanged(); }} />
            {(data.documents.length > 0 || data.documentTypeName) && (
              <>
                <Divider />
                <Stack spacing={1}>
                  <Typography sx={{ fontWeight: 700 }}>{tr('issuedDocuments')}</Typography>
                  {data.documents.length === 0 && <Typography variant="body2" color="text.secondary">{tr('noDocumentHasBeenIssuedFor')}</Typography>}
                  {data.documents.map((d) => (
                    <Stack key={d.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }} dir="ltr">{d.number}</Typography>
                      <Typography variant="body2">{d.typeName} · {DOCUMENT_STATUS_LABEL[d.status]} · {formatDate(d.issuedAt)}</Typography>
                      <Button size="small" component="a" href={`/documents/${d.id}`} target="_blank" rel="noopener noreferrer">{tr('viewPrint')}</Button>
                    </Stack>
                  ))}
                  {data.canIssueDocument && (
                    <Box><Button variant="contained" disabled={busy} onClick={() => void startIssue(data.id)}>{tr('issueADocument', { documentTypeName: data.documentTypeName })}</Button></Box>
                  )}
                  {!data.canIssueDocument && data.documentTypeName && data.documents.every((d) => d.status === 'REVOKED') && !['ACCEPTED', 'COMPLETED'].includes(data.status) && (
                    <Typography variant="caption" color="text.secondary">{tr('theDocumentIsIssuedAfterThe')}</Typography>
                  )}
                </Stack>
              </>
            )}

            {(data.canTake || data.canAssign) && <Divider />}

            {data.canTake && (
              <Box><Button variant="contained" disabled={busy} onClick={() => run(() => assignAffairsRequest(data.id, {}))}>{tr('takeTheRequest')}</Button></Box>
            )}
            {data.takeBlockedReason && <Alert severity="info">{tr('youCannotTakeThisRequest', { takeBlockedReason: data.takeBlockedReason })}</Alert>}

            {data.canAct && data.allowedStatuses.length > 0 && (
              <Stack spacing={1}>
                <Typography sx={{ fontWeight: 700 }}>{tr('changeTheStatus')}</Typography>
                <TextField select size="small" label={tr('newStatus')} value={status} onChange={(e) => setStatus(e.target.value as RequestStatus)}>
                  {data.allowedStatuses.map((s) => <MenuItem key={s} value={s}>{STATUS_LABEL[s]}</MenuItem>)}
                </TextField>
                {status !== '' && (
                  <TextField size="small" multiline minRows={2} label={needsReason ? tr('reasonRequiredShownToTheStudent') : tr('noteOptionalShownToTheStudent')} value={note} onChange={(e) => setNote(e.target.value)} required={needsReason} />
                )}
                <Box>
                  <Button variant="contained" disabled={busy || status === '' || (needsReason && !note.trim())}
                    onClick={() => run(() => changeAffairsStatus(data.id, { status, note: note.trim() || undefined }), () => { setStatus(''); setNote(''); })}>
                    {tr('saveTheStatus')}
                  </Button>
                </Box>
              </Stack>
            )}

            {data.canAct && (
              <Stack spacing={1}>
                <Typography sx={{ fontWeight: 700 }}>{tr('internalNoteNotShownToThe')}</Typography>
                <TextField size="small" multiline minRows={2} label={tr('note')} value={comment} onChange={(e) => setComment(e.target.value)} />
                <Box>
                  <Button variant="outlined" disabled={busy || !comment.trim()} onClick={() => run(() => commentAffairsRequest(data.id, { note: comment.trim() }), () => setComment(''))}>{tr('addANote')}</Button>
                </Box>
              </Stack>
            )}

            {data.canAssign && (
              <Stack spacing={1}>
                <Typography sx={{ fontWeight: 700 }}>{data.assignedStaff ? tr('reassign') : tr('assignTheRequest')}</Typography>
                <TextField select size="small" label={tr('employee')} value={staffId} onChange={(e) => setStaffId(e.target.value)} helperText={eligibleStaff.length === 0 ? tr('thereIsNoOtherActiveEmployee') : undefined}>
                  {eligibleStaff.map((member) => <MenuItem key={member.id} value={member.id}>{tr('open3', { name: member.name, open: member.open })}</MenuItem>)}
                </TextField>
                {data.assignedStaff && <TextField size="small" label={tr('reassignmentReasonRequired')} value={reassignReason} onChange={(e) => setReassignReason(e.target.value)} />}
                <Box>
                  <Button variant="outlined" disabled={busy || !staffId || (Boolean(data.assignedStaff) && !reassignReason.trim())}
                    onClick={() => run(() => assignAffairsRequest(data.id, { staffId, reason: reassignReason.trim() || undefined }), () => { setStaffId(''); setReassignReason(''); })}>
                    {data.assignedStaff ? tr('reassign') : tr('assign')}
                  </Button>
                </Box>
              </Stack>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{tc('close')}</Button></DialogActions>
      {issuing && data && <IssueDocumentDialog requestId={data.id} form={issuing} onClose={() => setIssuing(null)} onDone={() => { setIssuing(null); void load(); onChanged(); }} />}
    </Dialog>
  );
}
