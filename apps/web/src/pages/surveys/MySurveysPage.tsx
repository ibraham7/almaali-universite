import { useState } from 'react';
import { Box, Button, Chip, FormControlLabel, Radio, RadioGroup, TextField, Typography } from '@mui/material';
import PollRoundedIcon from '@mui/icons-material/PollRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import { Bar, Block, Busy, Note } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import type { MySurvey } from './surveysApi';

// استبيانات المستخدم المتاحة: إجابات مجهولة الهوية، ومشاركة واحدة لكل استبيان أو مقرر.
export default function MySurveysPage() {
  const fb = useFeedback(); const { data, err, reload } = useApi<MySurvey[]>('/surveys/mine'); const [open, setOpen] = useState<{ id: string; target: string } | null>(null);
  const s = data?.find((x) => x.id === open?.id);
  return (
    <Box>
      <PageHead icon={<PollRoundedIcon />} title="الاستبيانات" note="رأيك يساعد الجامعة على التحسين" />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        <Alert inline severity="info">إجاباتك مجهولة: لا تُحفظ مع اسمك، ولا تظهر النتائج إلا مجمّعة.</Alert>
        {s && open ? <Answer key={`${s.id}${open.target}`} s={s} target={open.target} onBack={() => setOpen(null)} onDone={() => { setOpen(null); fb.setOk('شكراً، وصلت إجابتك.'); reload(); }} /> : data?.map((x) => (
          <Block key={x.id} title={x.title}>
            {x.intro && <Typography sx={{ fontSize: 14, whiteSpace: 'pre-line' }}>{x.intro}</Typography>}{x.closesOn && <Note>متاح حتى {x.closesOn}</Note>}
            {x.targets.map((t) => <Bar key={t.target}>{t.label && <Typography sx={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{t.label}</Typography>}{t.done ? <Chip size="small" color="success" label="تمت المشاركة" /> : <Button size="small" variant="contained" onClick={() => setOpen({ id: x.id, target: t.target })}>{t.label ? 'تقييم' : 'ابدأ'}</Button>}</Bar>)}
          </Block>
        ))}
        {data && !data.length && <Alert inline severity="info">لا توجد استبيانات متاحة لك الآن.</Alert>}
      </Box>
    </Box>
  );
}

function Answer({ s, target, onBack, onDone }: { s: MySurvey; target: string; onBack: () => void; onDone: () => void }) {
  const fb = useFeedback(); const [a, setA] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const label = s.targets.find((t) => t.target === target)?.label;
  const send = async () => { setBusy(true); const ok = await fb.run(() => call('post', `/surveys/mine/${s.id}`, { target, answers: a })); setBusy(false); if (ok) onDone(); };
  return (
    <Block title={label ? `${s.title}: ${label}` : s.title}>
      {s.questions.map((q, i) => {
        const opts: Array<[string, string]> = q.type === 'RATING' ? [['5', 'ممتاز'], ['4', 'جيد جداً'], ['3', 'جيد'], ['2', 'مقبول'], ['1', 'ضعيف']] : q.type === 'YESNO' ? [['YES', 'نعم'], ['NO', 'لا']] : q.options.map((o) => [o, o]);
        return (
          <Box key={q.id} role="group" aria-label={q.text}>
            <Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{i + 1}. {q.text}{q.required ? '' : ' (اختياري)'}</Typography>
            {q.type === 'TEXT' ? <TextField size="small" fullWidth multiline minRows={2} value={a[q.id] ?? ''} onChange={(e) => setA({ ...a, [q.id]: e.target.value })} sx={{ mt: 1 }} slotProps={{ htmlInput: { maxLength: 1000, 'aria-label': q.text } }} /> : <RadioGroup row value={a[q.id] ?? ''} onChange={(e) => setA({ ...a, [q.id]: e.target.value })}>{opts.map(([k, l]) => <FormControlLabel key={k} value={k} control={<Radio size="small" />} label={l} />)}</RadioGroup>}
          </Box>
        );
      })}
      {fb.node}<Bar><Button variant="contained" disabled={busy} onClick={() => void send()}>إرسال</Button><Button disabled={busy} onClick={onBack}>رجوع</Button></Bar>
    </Block>
  );
}
