import { tr } from '../i18n';
import { useRef } from 'react';
import { Box, Button, Chip } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { apiClient } from '../../../api/client';
import { useApi } from '../../../api/useApi';
import { Bar, Block, Busy, Note } from '../../hr-admin/HrKit';
import { useFeedback } from '../../hr-admin/useFeedback';
import { BASE, dmy, fetchFile, saveBlob } from './followupApi';

// i18n-data: خانات تُكتب داخل قالب Word كما هي ويملؤها الخادم.
const LETTER = ['رقم الخطاب', 'تاريخ الخطاب', 'اسم المدرّس', 'الكلية', 'الفصل', 'العام الدراسي', 'آخر موعد', 'المواد']; const ROW = ['م', 'المادة', 'رمز المادة', 'الاختصاص', 'السنة'];
const Slots = ({ names }: { names: string[] }) => <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>{names.map((n) => <Chip key={n} size="small" variant="outlined" label={`{{${n}}}`} />)}</Box>;

// قالب Word المعتمد: يُرفع مرة واحدة، والنظام يملأ خاناته في كل خطاب.
export default function TemplateTab({ canUpload }: { canUpload: boolean }) {
  const { data, err, reload } = useApi<{ current: { fileName: string; uploadedByName: string | null; createdAt: string } | null }>(`${BASE}/template`); const fb = useFeedback(); const input = useRef<HTMLInputElement>(null);
  const upload = async (f?: File) => { if (f && (await fb.run(async () => { const form = new FormData(); form.append('file', f); await apiClient.post(`${BASE}/template`, form, { headers: { 'Content-Type': 'multipart/form-data' } }); }, tr('theTemplateWasApprovedAndNew')))) reload(); if (input.current) input.current.value = ''; };
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!data) return <Busy />;
  return (
    <Block title={tr('assignmentLetterTemplate')}>
      {fb.node}
      {data.current ? <Alert inline severity="success">{tr('currentTemplateUploadedByOn', { fileName: data.current.fileName, v1: data.current.uploadedByName ?? '—', createdAt: dmy(data.current.createdAt) })}</Alert> : <Alert inline severity="warning">{tr('theUniversitysApprovedTemplateHasNot')}</Alert>}
      <Bar>
        <Button variant="outlined" onClick={() => void fb.run(async () => saveBlob(await fetchFile('get', '/template/file'), data.current?.fileName ?? tr('assignmentLetterTemplateStartingDocx')))}>{tr('downloadTheCurrentTemplate')}</Button>
        {canUpload && <><input ref={input} type="file" hidden accept=".docx" aria-label={tr('templateFile')} onChange={(e) => void upload(e.target.files?.[0])} /><Button variant="contained" onClick={() => input.current?.click()}>{tr('uploadAnApprovedTemplateWord')}</Button></>}
      </Bar>
      <Note>{tr('writeTheFollowingFieldsInTheir')}</Note>
      <Slots names={LETTER} />
      <Note>{tr('theseAreWrittenInsideOneRow')}</Note>
      <Slots names={ROW} />
      <Note>{tr('lettersIssuedEarlierKeepTheirOld')}</Note>
    </Block>
  );
}
