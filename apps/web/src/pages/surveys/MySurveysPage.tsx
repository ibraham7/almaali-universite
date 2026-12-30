import { tc } from '../../i18n';
import { tr } from './i18n';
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
      <PageHead icon={<PollRoundedIcon />} title={tr('surveys')} note={tr('yourOpinionHelpsTheUniversityImprove')} />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        <Alert inline severity="info">{tr('yourAnswersAreAnonymousTheyAre')}</Alert>
        {s && open ? <Answer key={`${s.id}${open.target}`} s={s} target={open.target} onBack={() => setOpen(null)} onDone={() => { setOpen(null); fb.setOk(tr('thankYouYourAnswerWasReceived')); reload(); }} /> : data?.map((x) => (
          <Block key={x.id} title={x.title}>
            {x.intro && <Typography sx={{ fontSize: 14, whiteSpace: 'pre-line' }}>{x.intro}</Typography>}{x.closesOn && <Note>{tr('availableUntil', { closesOn: x.closesOn })}</Note>}
            {x.targets.map((t) => <Bar key={t.target}>{t.label && <Typography sx={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{t.label}</Typography>}{t.done ? <Chip size="small" color="success" label={tr('completed')} /> : <Button size="small" variant="contained" onClick={() => setOpen({ id: x.id, target: t.target })}>{t.label ? tr('evaluate') : tr('start')}</Button>}</Bar>)}
          </Block>
        ))}
        {data && !data.length && <Alert inline severity="info">{tr('thereAreNoSurveysAvailableFor')}</Alert>}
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
        const opts: Array<[string, string]> = q.type === 'RATING' ? [['5', tr('excellent')], ['4', tr('veryGood')], ['3', tr('good')], ['2', tr('fair')], ['1', tr('poor')]] : q.type === 'YESNO' ? [['YES', tr('yes')], ['NO', tr('no')]] : q.options.map((o) => [o, o]);
        return (
          <Box key={q.id} role="group" aria-label={q.text}>
            <Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{i + 1}. {q.text}{q.required ? '' : ` ${tr('optional')}`}</Typography>
            {q.type === 'TEXT' ? <TextField size="small" fullWidth multiline minRows={2} value={a[q.id] ?? ''} onChange={(e) => setA({ ...a, [q.id]: e.target.value })} sx={{ mt: 1 }} slotProps={{ htmlInput: { maxLength: 1000, 'aria-label': q.text } }} /> : <RadioGroup row value={a[q.id] ?? ''} onChange={(e) => setA({ ...a, [q.id]: e.target.value })}>{opts.map(([k, l]) => <FormControlLabel key={k} value={k} control={<Radio size="small" />} label={l} />)}</RadioGroup>}
          </Box>
        );
      })}
      {fb.node}<Bar><Button variant="contained" disabled={busy} onClick={() => void send()}>{tr('send')}</Button><Button disabled={busy} onClick={onBack}>{tc('back')}</Button></Bar>
    </Block>
  );
}
