import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { showDay } from '../central/centralPeriod';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, FormDialog, Grid, Info, Note, Pager, Pick, Search, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { COMPLAINT_CATEGORY, COMPLAINT_KIND, COMPLAINT_STATE, pairs, PRIORITY, unitPairs, type Options, type PagedRows } from './qualityApi';

interface Row { id: string; number: string; kind: string; category: string; subject: string; status: string; priority: string; anonymous: boolean; from: string | null; unit: string | null; on: string }
interface Step { id: string; kind: string; body: string; by: string | null; visible: boolean; on: string }
interface One extends Row { body: string; confidential: boolean; reply: string | null; closedOn: string | null; open: boolean; steps: Step[] }
const STEP: Record<string, string> = { NOTE: tr('internalNote'), REFERRED: tr('refer'), UNIT_REPLY: tr('unitsReply'), MESSAGE: tr('messageToTheSender'), INFO: tr('additionFromTheSender') };

export default function ComplaintsTab({ o, id, onOpen }: { o: Options; id: string | null; onOpen: (id: string | null) => void }) {
  const [f, setF] = useState({ q: '', status: 'OPEN', kind: '', category: '', page: 1 }); const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, page: 1, ...p })); const { data, err } = useApi<PagedRows<Row>>(id ? null : `/quality/complaints${query(f)}`);
  if (id) return <ComplaintView key={id} o={o} id={id} onBack={() => onOpen(null)} />;
  return (
    <Block title={tr('complaintsAndSuggestions')}>
      <Bar><Search label={tr('searchBySubjectOrNumber')} onChange={(q) => { if (q !== f.q) set({ q }); }} /><Pick label={tr('status')} value={f.status} onChange={(status) => set({ status })} options={[['OPEN', tr('allOpen')], ...pairs(COMPLAINT_STATE)]} /><Pick label={tr('type')} value={f.kind} onChange={(kind) => set({ kind })} options={pairs(COMPLAINT_KIND)} /><Pick label={tr('classification')} value={f.category} onChange={(category) => set({ category })} options={pairs(COMPLAINT_CATEGORY)} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <><Grid heads={[tr('subject'), tr('classification'), tr('sender'), tr('date'), tr('priority'), tr('status'), '']} count={data.rows.length} empty={tr('nothingMatchesThisFilter')}>{data.rows.map((c) => <tr key={c.id}><td><b>{c.subject}</b><Note>{c.number} — {COMPLAINT_KIND[c.kind]}</Note></td><td>{COMPLAINT_CATEGORY[c.category]}</td><td>{c.anonymous ? tr('anonymous') : c.from}</td><td>{showDay(c.on)}</td><td><Tag of={c.priority} map={PRIORITY} /></td><td><Tag of={c.status} map={COMPLAINT_STATE} />{c.unit && <Note>{tTerm(c.unit)}</Note>}</td><td><Button size="small" onClick={() => onOpen(c.id)}>{tr('open')}</Button></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF((x) => ({ ...x, page }))} /></>}
    </Block>
  );
}

function ComplaintView({ o, id, onBack }: { o: Options; id: string; onBack: () => void }) {
  const { data: c, err, reload } = useApi<One>(`/quality/complaints/${id}`); const fb = useFeedback(); const [ask, setAsk] = useState<{ do: string; title: string; note?: string; fields: Field[]; ok: string; label: string } | null>(null);
  if (err && !c) return <Block><Alert inline severity="error">{err}</Alert><Box><Button onClick={onBack}>{tc('back')}</Button></Box></Block>; if (!c) return <Busy />;
  const body = (label: string): Field[] => [{ key: 'body', label, type: 'area' }];
  return (
    <Block title={c.subject} action={<Button size="small" onClick={onBack}>{tc('back')}</Button>}>
      {fb.node}<Bar><Tag of={c.status} map={COMPLAINT_STATE} /><Tag of={c.priority} map={PRIORITY} /><Note>{c.number}</Note>{c.confidential && <Chip size="small" label={tr('confidential')} />}</Bar>
      <Info items={[[tr('type'), COMPLAINT_KIND[c.kind]], [tr('classification'), COMPLAINT_CATEGORY[c.category]], [tr('sender'), c.anonymous ? tr('anonymous') : c.from], [tr('date'), showDay(c.on)], ...(c.unit ? [[tr('referredTo'), c.unit] as [string, string]] : [])]} />
      <Typography sx={{ whiteSpace: 'pre-wrap', fontSize: 14.5, p: 1.5, borderRadius: 2, bgcolor: '#F6F8FB', overflowWrap: 'anywhere' }}>{c.body}</Typography>
      {c.open && <Bar>
        <Button variant="contained" onClick={() => setAsk({ do: 'ANSWER', title: tr('finalReply'), note: tr('theReplyGoesToTheSender'), fields: body(tr('reply')), ok: tr('theReplyWasSent'), label: tr('sendTheReply') })}>{tr('finalReply2')}</Button>
        <Button variant="outlined" onClick={() => setAsk({ do: 'REFER', title: tr('referToAUnit'), note: tr('goesOnlyToTheUnitManager'), fields: [{ key: 'unitId', label: tr('unit'), type: 'select', options: unitPairs(o), none: null, full: true }, ...body(tr('whatTheUnitMustDo'))], ok: tr('referred'), label: tr('refer') })}>{tr('refer')}</Button>
        <Button variant="outlined" onClick={() => setAsk({ do: 'MESSAGE', title: tr('messageToTheSender'), note: tr('theSenderSeesItWhenFollowing'), fields: body(tr('message')), ok: tr('theMessageWasSent'), label: tr('send') })}>{tr('askForClarification')}</Button>
        <Button onClick={() => setAsk({ do: 'NOTE', title: tr('internalNote'), note: tr('notVisibleToTheSender'), fields: body(tr('note')), ok: tr('added2'), label: tr('add') })}>{tr('internalNote')}</Button>
        <Button onClick={() => setAsk({ do: 'CLASSIFY', title: tr('classificationAndPriority'), fields: [{ key: 'category', label: tr('classification'), type: 'select', options: pairs(COMPLAINT_CATEGORY), none: null }, { key: 'priority', label: tr('priority'), type: 'select', options: pairs(PRIORITY), none: null }], ok: tr('theClassificationWasSaved'), label: tc('save') })}>{tr('classify')}</Button>
        <Button color="error" onClick={() => setAsk({ do: 'CLOSE', title: tr('closeWithoutAction'), note: tr('theReasonIsVisibleToThe'), fields: body(tr('reason')), ok: tr('closed'), label: tc('close') })}>{tc('close')}</Button>
      </Bar>}
      {c.reply && <Alert inline severity="success">{tr('reply2', { reply: c.reply })}</Alert>}
      {c.steps.length > 0 && <Box sx={{ display: 'grid', gap: 1 }}>{c.steps.map((s) => <Box key={s.id} sx={{ p: 1.25, border: `1px solid ${C.border}`, borderRadius: 2 }}><Note>{STEP[s.kind]}{s.by ? ` — ${s.by}` : ''} — {showDay(s.on)}{s.visible ? '' : ` ${tr('internal')}`}</Note><Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s.body}</Typography></Box>)}</Box>}
      {ask && <FormDialog title={ask.title} note={ask.note} fields={ask.fields} initial={{ category: c.category, priority: c.priority }} saveLabel={ask.label} onClose={() => setAsk(null)} onSave={async (v) => { await call('post', `/quality/complaints/${id}/act`, { ...v, do: ask.do }); fb.setOk(ask.ok); reload(); }} />}
    </Block>
  );
}
