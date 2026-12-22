import { useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, TextField } from '@mui/material';
import { call } from '../../api/useApi';
import { Bar, Block, DateInput, Note, Pick } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { AUDIENCE, emptyQuestion, KIND, QTYPE, type Draft, type Question } from './surveysApi';

export default function SurveyEditor({ draft, colleges, onBack, onSaved }: { draft: Draft; colleges: Array<{ id: string; nameAr: string }>; onBack: () => void; onSaved: () => void }) {
  const fb = useFeedback(); const [d, setD] = useState(draft); const [busy, setBusy] = useState(false); const set = (p: Partial<Draft>) => setD({ ...d, ...p });
  const q = (i: number, p: Partial<Question>) => set({ questions: d.questions.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const move = (i: number, by: number) => { const list = [...d.questions]; [list[i], list[i + by]] = [list[i + by], list[i]]; set({ questions: list }); };
  const save = async () => { setBusy(true); const ok = await fb.run(() => call(d.id ? 'put' : 'post', `/surveys${d.id ? `/${d.id}` : ''}`, { ...d, collegeId: d.collegeId || null, opensOn: d.opensOn || null, closesOn: d.closesOn || null })); setBusy(false); if (ok) onSaved(); };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box><Button onClick={onBack}>رجوع</Button></Box>
      <Block title={d.id ? 'تعديل الاستبيان' : 'استبيان جديد'}>
        <TextField size="small" label="العنوان" value={d.title} onChange={(e) => set({ title: e.target.value })} /><TextField size="small" label="مقدمة تظهر للمشارك" multiline minRows={2} value={d.intro} onChange={(e) => set({ intro: e.target.value })} />
        <Bar><Pick label="النوع" all={null} width={230} value={d.kind} onChange={(kind) => set({ kind, ...(kind === 'COURSE' ? { audience: 'STUDENTS' } : {}) })} options={Object.entries(KIND)} />{d.kind === 'GENERAL' && <Pick label="لمن" all={null} value={d.audience} onChange={(audience) => set({ audience, ...(audience === 'STUDENTS' ? {} : { collegeId: '' }) })} options={Object.entries(AUDIENCE)} />}{d.audience === 'STUDENTS' && <Pick label="الكلية" all="كل الكليات" width={220} value={d.collegeId} onChange={(collegeId) => set({ collegeId })} options={colleges.map((c) => [c.id, c.nameAr])} />}<DateInput label="من" value={d.opensOn} onChange={(opensOn) => set({ opensOn })} /><DateInput label="إلى" value={d.closesOn} onChange={(closesOn) => set({ closesOn })} /></Bar>
        {d.kind === 'COURSE' && <Note>يقيّم كل طالب مقررات فصله الحالي ومدرّسيها، كل مقرر على حدة.</Note>}
      </Block>
      {d.questions.map((x, i) => (
        <Block key={i} title={`السؤال ${i + 1}`} action={<><Button size="small" disabled={!i} onClick={() => move(i, -1)}>أعلى</Button><Button size="small" disabled={i === d.questions.length - 1} onClick={() => move(i, 1)}>أسفل</Button><Button size="small" color="error" disabled={d.questions.length === 1} onClick={() => set({ questions: d.questions.filter((_, j) => j !== i) })}>حذف</Button></>}>
          <TextField size="small" label="نص السؤال" value={x.text} onChange={(e) => q(i, { text: e.target.value })} />
          <Bar><Pick label="نوع الإجابة" all={null} width={200} value={x.type} onChange={(type) => q(i, { type })} options={Object.entries(QTYPE)} /><FormControlLabel control={<Checkbox checked={x.required} onChange={(e) => q(i, { required: e.target.checked })} />} label="إجباري" /></Bar>
          {x.type === 'CHOICE' && <TextField size="small" multiline minRows={3} label="الخيارات (كل خيار بسطر)" value={x.options.join('\n')} onChange={(e) => q(i, { options: e.target.value.split('\n') })} />}
        </Block>
      ))}
      {fb.node}<Bar><Button variant="outlined" onClick={() => set({ questions: [...d.questions, emptyQuestion()] })}>إضافة سؤال</Button><Button variant="contained" disabled={busy} onClick={() => void save()}>حفظ المسودة</Button></Bar>
    </Box>
  );
}
