import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, FormControlLabel, MenuItem, Radio, RadioGroup, TextField, Typography } from '@mui/material';
import RecordVoiceOverRoundedIcon from '@mui/icons-material/RecordVoiceOverRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { showDay } from '../central/centralPeriod';
import { Bar, Block, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { COMPLAINT_CATEGORY, COMPLAINT_KIND, COMPLAINT_STATE, pairs } from './qualityApi';

interface Public { id?: string; number: string; kind: string; category: string; subject: string; body: string; status: string; reply: string | null; on: string; closedOn: string | null; canAdd: boolean; steps: Array<{ id: string; kind: string; body: string; on: string }> }
const EMPTY = { kind: 'COMPLAINT', category: '', subject: '', body: '', who: 'SECRET' };

// تقديم شكوى أو مقترح ومتابعته، لكل صاحب حساب.
export default function ComplaintsPage() {
  const fb = useFeedback(); const [v, setV] = useState(EMPTY); const [busy, setBusy] = useState(false); const [sent, setSent] = useState<{ code: string; number: string; anonymous: boolean } | null>(null); const [code, setCode] = useState(''); const [found, setFound] = useState<{ code: string; row: Public } | null>(null);
  const { data: mine, reload } = useApi<Public[]>('/complaints'); const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  const send = async () => { setBusy(true); await fb.run(async () => { const r = await call<{ code: string; number: string }>('post', '/complaints', { ...v, anonymous: v.who === 'ANON', confidential: v.who !== 'OPEN' }); setSent({ ...r, anonymous: v.who === 'ANON' }); setV(EMPTY); reload(); }); setBusy(false); };
  const track = (c: string) => fb.run(async () => setFound({ code: c, row: await call<Public>('post', '/complaints/track', { code: c }) }));
  return (
    <Box>
      <PageHead icon={<RecordVoiceOverRoundedIcon />} title={tr('complaintsAndSuggestions')} note={tr('goesOnlyToTheQualityAssurance')} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Block title={tr('sendAComplaintOrSuggestion')}>
          {fb.node}
          {sent && <Alert inline severity="success"><Box sx={{ display: 'grid', gap: 0.5 }}><b>{tr('receivedWithNumber', { number: sent.number })}</b><span>{tr('trackingCode')} <Box component="b" dir="ltr" sx={{ fontSize: 18, letterSpacing: 1, userSelect: 'all' }}>{sent.code}</Box></span><span>{sent.anonymous ? tr('saveItNowItDoesNot') : tr('youCanAlsoFollowItFrom')}</span></Box></Alert>}
          <TextField select size="small" label={tr('type')} value={v.kind} onChange={(e) => set({ kind: e.target.value })}>{pairs(COMPLAINT_KIND).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
          <TextField select size="small" label={tr('classification')} value={v.category} onChange={(e) => set({ category: e.target.value })}>{pairs(COMPLAINT_CATEGORY).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('subject')} value={v.subject} onChange={(e) => set({ subject: e.target.value })} /><TextField size="small" multiline minRows={4} label={tr('details')} value={v.body} onChange={(e) => set({ body: e.target.value })} />
          <RadioGroup value={v.who} onChange={(e) => set({ who: e.target.value })} aria-label={tr('yourIdentity')}>
            <FormControlLabel value="SECRET" control={<Radio size="small" />} label={tr('inMyNameConfidentiallyOnlyThe')} /><FormControlLabel value="OPEN" control={<Radio size="small" />} label={tr('inMyNameThePartyConcerned')} /><FormControlLabel value="ANON" control={<Radio size="small" />} label={tr('anonymousMyNameAndAccountAre')} />
          </RadioGroup>{v.who === 'ANON' && <Note>{tr('doNotWriteAnythingThatIdentifies')}</Note>}
          <Box><Button variant="contained" disabled={busy || !v.category || !v.subject.trim() || !v.body.trim()} onClick={() => void send()}>{tr('send')}</Button></Box>
        </Block>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Block title={tr('followWithACode')}><Bar><TextField size="small" label={tr('trackingCode2')} value={code} onChange={(e) => setCode(e.target.value)} slotProps={{ htmlInput: { dir: 'ltr', autoComplete: 'off' } }} sx={{ flex: 1, minWidth: 180 }} /><Button variant="outlined" disabled={!code.trim()} onClick={() => void track(code)}>{tr('search')}</Button></Bar>{found && <One row={found.row} code={found.code} onChanged={() => void track(found.code)} />}</Block>
          <Block title={tr('whatISentInMyName')}>{!mine?.length && <Note>{tr('nothingYet')}</Note>}{mine?.map((c) => <One key={c.id} row={c} onChanged={reload} />)}</Block>
        </Box>
      </Box>
    </Box>
  );
}

function One({ row: c, code, onChanged }: { row: Public; code?: string; onChanged: () => void }) {
  const fb = useFeedback(); const [text, setText] = useState(''); const add = async () => { if (await fb.run(() => call('post', '/complaints/info', { ...(code ? { code } : { id: c.id }), body: text }), tr('added'))) { setText(''); onChanged(); } };
  return (
    <Box sx={{ p: 1.5, border: `1px solid ${C.border}`, borderRadius: 2, display: 'grid', gap: 0.75, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}<Bar><Typography sx={{ fontWeight: 800, fontSize: 14.5, flex: 1 }}>{c.subject}</Typography><Tag of={c.status} map={COMPLAINT_STATE} /></Bar><Note>{c.number} — {COMPLAINT_KIND[c.kind]} — {COMPLAINT_CATEGORY[c.category]} — {showDay(c.on)}</Note><Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</Typography>
      {c.steps.map((s) => <Note key={s.id}><b>{s.kind === 'MESSAGE' ? tr('qualityOffice') : tr('yourAddition')}</b> ({showDay(s.on)}): {s.body}</Note>)}{c.reply && <Alert inline severity={c.status === 'ANSWERED' ? 'success' : 'info'}>{c.status === 'ANSWERED' ? tr('reply') : tr('closingReason')}: {c.reply}</Alert>}
      {c.canAdd && <Bar><TextField size="small" label={tr('addInformation')} value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1, minWidth: 180 }} /><Button size="small" disabled={!text.trim()} onClick={() => void add()}>{tr('add')}</Button></Bar>}
    </Box>
  );
}
