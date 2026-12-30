import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { issueDocument, previewIssue, type IssueForm } from '../../api/affairs';
import DocxPreview from '../exams/followup/DocxPreview';
import { errorText } from './affairsUi';

// قبل الإصدار: ما يكتبه الموظف بيده، وتنبيه بما ينقص ملف الطالب، ومعاينة الوثيقة كما ستصدر.
export default function IssueDocumentDialog({ requestId, form, onClose, onDone }: { requestId: string; form: IssueForm; onClose: () => void; onDone: () => void }) {
  const [manual, setManual] = useState<Record<string, string>>(() => Object.fromEntries(form.manual.map((m) => [m.id, m.value]))); const [preview, setPreview] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const issue = async () => { setBusy(true); setError(''); try { await issueDocument(requestId, manual); onDone(); } catch (cause) { setError(errorText(cause)); setBusy(false); } };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{tr('issue', { typeName: form.typeName })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {form.missing.length > 0 && <Alert inline severity="warning">{tr('notFoundInTheStudentsFile', { missing: joinList(form.missing), v1: form.word ? tr('itsPlaceWillStayEmptyIn') : tr('itWillNotAppearInThe') })}</Alert>}
          {form.manual.map((m) => <TextField key={m.id} label={m.label} multiline value={manual[m.id] ?? ''} onChange={(e) => setManual({ ...manual, [m.id]: e.target.value })} helperText={m.byStudent ? (m.value ? tr('filledInByTheStudentIn') : tr('notFilledInByTheStudent')) : m.context !== m.label ? m.context : undefined} />)}
          {!form.manual.length && !form.missing.length && <Alert inline severity="info">{tr('allTheDataIsInThe')}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button>
        {form.word && <Button variant="outlined" onClick={() => setPreview(true)} disabled={busy}>{tr('preview')}</Button>}
        <Button variant="contained" onClick={() => void issue()} disabled={busy}>{tr('issueTheDocument')}</Button>
      </DialogActions>
      {preview && <DocxPreview title={tr('preview2', { typeName: form.typeName })} name={tr('previewDocx')} load={() => previewIssue(requestId, manual)} onClose={() => setPreview(false)} />}
    </Dialog>
  );
}
