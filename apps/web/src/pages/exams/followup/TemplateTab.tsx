import { useRef } from 'react';
import { Box, Button, Chip } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { apiClient } from '../../../api/client';
import { useApi } from '../../../api/useApi';
import { Bar, Block, Busy, Note } from '../../hr-admin/HrKit';
import { useFeedback } from '../../hr-admin/useFeedback';
import { BASE, dmy, fetchFile, saveBlob } from './followupApi';

const LETTER = ['رقم الخطاب', 'تاريخ الخطاب', 'اسم المدرّس', 'الكلية', 'الفصل', 'العام الدراسي', 'آخر موعد', 'المواد']; const ROW = ['م', 'المادة', 'رمز المادة', 'الاختصاص', 'السنة'];
const Slots = ({ names }: { names: string[] }) => <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>{names.map((n) => <Chip key={n} size="small" variant="outlined" label={`{{${n}}}`} />)}</Box>;

// قالب Word المعتمد: يُرفع مرة واحدة، والنظام يملأ خاناته في كل خطاب.
export default function TemplateTab({ canUpload }: { canUpload: boolean }) {
  const { data, err, reload } = useApi<{ current: { fileName: string; uploadedByName: string | null; createdAt: string } | null }>(`${BASE}/template`); const fb = useFeedback(); const input = useRef<HTMLInputElement>(null);
  const upload = async (f?: File) => { if (f && (await fb.run(async () => { const form = new FormData(); form.append('file', f); await apiClient.post(`${BASE}/template`, form, { headers: { 'Content-Type': 'multipart/form-data' } }); }, 'اعتُمد القالب، وتصدر به الخطابات الجديدة.'))) reload(); if (input.current) input.current.value = ''; };
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!data) return <Busy />;
  return (
    <Block title="قالب خطاب التكليف">
      {fb.node}
      {data.current ? <Alert inline severity="success">القالب الحالي: {data.current.fileName}، رفعه {data.current.uploadedByName ?? '—'} في {dmy(data.current.createdAt)}.</Alert> : <Alert inline severity="warning">لم يُرفع قالب الجامعة المعتمد بعد. تصدر الخطابات الآن بقالب مبدئي بسيط.</Alert>}
      <Bar>
        <Button variant="outlined" onClick={() => void fb.run(async () => saveBlob(await fetchFile('get', '/template/file'), data.current?.fileName ?? 'قالب خطاب التكليف (مبدئي).docx'))}>تنزيل القالب الحالي</Button>
        {canUpload && <><input ref={input} type="file" hidden accept=".docx" aria-label="ملف القالب" onChange={(e) => void upload(e.target.files?.[0])} /><Button variant="contained" onClick={() => input.current?.click()}>رفع قالب معتمد (Word)</Button></>}
      </Bar>
      <Note>اكتب الخانات التالية في أماكنها داخل ملف Word كما هي مع الأقواس، ثم ارفع الملف. يبقى الشعار والترويسة والتنسيق كما في ملفك.</Note>
      <Slots names={LETTER} />
      <Note>وهذه تُكتب داخل صف واحد من جدول المواد، ويكرّر النظام الصف لكل مادة:</Note>
      <Slots names={ROW} />
      <Note>الخطابات الصادرة سابقاً تبقى بقالبها القديم.</Note>
    </Block>
  );
}
