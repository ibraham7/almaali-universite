import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import Attachments from '../../components/Attachments';
import { apiClient } from '../../api/client';
import { call, useApi } from '../../api/useApi';
import { query, type Hit } from '../hr-admin/hrApi';
import { Bar, Block, Busy, FormDialog, Grid, Info, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { letterFields } from './letterFields';
import { DIRECTION, PRIORITY, REFERRAL, STATUS, type LetterFull } from './lettersApi';

const people = async (q: string) => (await apiClient.get<Hit[]>(`/letters/people${query({ q })}`)).data;

export default function LetterView({ id, onBack, onOpen }: { id: string; onBack: () => void; onOpen: (id: string) => void }) {
  const fb = useFeedback(); const { data: l, err, reload } = useApi<LetterFull>(`/letters/${id}`); const [dlg, setDlg] = useState<'edit' | 'refer' | 'archive' | 'reply' | null>(null); const [answer, setAnswer] = useState('');
  const back = <Box><Button onClick={onBack}>{tr('backToCorrespondence')}</Button></Box>;
  if (err) return <>{back}<Alert inline severity="error">{err}</Alert></>; if (!l) return <Busy />;
  const post = async (path: string, body: unknown, ok: string) => { await call('post', `/letters/${id}${path}`, body); fb.setOk(ok); reload(); };
  const mine = l.referrals.find((r) => r.mine && r.status === 'PENDING'); const replyDir = l.direction === 'IN' ? 'OUT' : l.direction === 'OUT' ? 'IN' : 'INTERNAL';
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {back}{fb.node}
      <Block title={tr('number', { v0: DIRECTION[l.direction][0], number: l.number })} action={<>{l.canEdit && <><Button size="small" variant="contained" onClick={() => setDlg('refer')}>{tr('refer')}</Button><Button size="small" variant="outlined" onClick={() => setDlg('reply')}>{l.direction === 'IN' ? tr('replyWithAnOutgoingLetter') : tr('linkedLetter')}</Button><Button size="small" onClick={() => setDlg('edit')}>{tr('edit')}</Button><Button size="small" onClick={() => setDlg('archive')}>{tr('archive')}</Button></>}{l.canReopen && <Button size="small" onClick={() => void fb.run(() => post('/status', { archive: false }, tr('theLetterWasReopened')))}>{tr('reopen')}</Button>}</>}>
        <Typography component="h3" sx={{ fontWeight: 800, fontSize: 17 }}>{l.subject}</Typography>
        <Bar><Tag of={l.status} map={STATUS} />{l.priority !== 'NORMAL' && <Tag of={l.priority} map={PRIORITY} />}{l.confidential && <Chip size="small" color="error" variant="outlined" label={tr('confidential')} />}{l.late && <Chip size="small" color="error" label={tc('overdue')} />}</Bar>
        <Info items={[[tr('party'), l.party], [tr('registrationDate'), l.date], ...(l.direction === 'IN' ? [[tr('thePartysLetterNumber'), l.externalNo], [tr('dateOfThePartysLetter'), l.externalDate]] as Array<[string, string | null]> : []), [tr('classification'), l.category], [tr('completionDate'), l.dueOn], [tr('recordedBy'), l.by], ...(l.archiveRef ? [[tr('folder'), l.archiveRef]] as Array<[string, string]> : [])]} />
        {l.summary && <Typography sx={{ whiteSpace: 'pre-line', fontSize: 14, lineHeight: 1.9 }}>{l.summary}</Typography>}
        {(l.replyTo || l.replies.length > 0) && <Bar>{l.replyTo && <Button size="small" onClick={() => onOpen(l.replyTo!.id)}>{tr('linkedToLetter', { number: l.replyTo.number, subject: l.replyTo.subject })}</Button>}{l.replies.map((r) => <Button key={r.id} size="small" onClick={() => onOpen(r.id)}>{tr('followedByLetter', { number: r.number, subject: r.subject })}</Button>)}</Bar>}
      </Block>
      {mine && <Block title={tr('yourReplyIsNeeded')}><Alert inline severity="info">{mine.instruction}{mine.dueOn ? ` ${tr('before', { dueOn: mine.dueOn })}` : ''}</Alert><TextField size="small" multiline minRows={2} label={tr('reply')} value={answer} onChange={(e) => setAnswer(e.target.value)} /><Box><Button variant="contained" onClick={() => void fb.run(async () => { await call('post', `/letters/referrals/${mine.id}/respond`, { response: answer }); setAnswer(''); reload(); }, tr('yourReplyWasSent'))}>{tr('sendTheReply')}</Button></Box></Block>}
      <Block title={tr('attachments')}><Attachments files={l.files} base="/letters/files" uploadUrl={`/letters/${id}/files`} canEdit={l.canEdit} onChange={reload} /></Block>
      <Block title={tr('referrals')}><Grid heads={[tr('to'), tr('whatIsNeeded'), tr('date'), tr('status'), tr('reply')]} count={l.referrals.length} empty={tr('theLetterHasNotBeenReferred')}>{l.referrals.map((r) => <tr key={r.id}><td><b>{r.to}</b><Note>{r.on}{r.from ? ` ${tr('from', { from: r.from })}` : ''}</Note></td><td>{r.instruction}</td><td>{r.dueOn ?? '—'}</td><td><Tag of={r.status} map={REFERRAL} /></td><td>{r.response ?? '—'}{r.respondedOn && <Note>{r.respondedOn}</Note>}</td></tr>)}</Grid></Block>
      {dlg === 'edit' && <FormDialog title={tr('editTheLetter')} initial={{ ...l }} fields={letterFields(l.direction, l.canSecret)} onClose={() => setDlg(null)} onSave={async (v) => { await call('put', `/letters/${id}`, { confidential: l.confidential, ...v }); fb.setOk(tr('theChangeWasSaved')); reload(); }} />}
      {dlg === 'refer' && <FormDialog title={tr('referTheLetter')} saveLabel={tr('refer')} initial={{}} fields={[{ key: 'toUserId', label: tr('toEmployeeName'), type: 'find', find: people, full: true }, { key: 'instruction', label: tr('whatIsNeeded'), type: 'area' }, { key: 'dueOn', label: tr('date'), type: 'date' }]} onClose={() => setDlg(null)} onSave={(v) => post('/refer', v, tr('theLetterWasReferredAndThe'))} />}
      {dlg === 'archive' && <FormDialog title={tr('archiveTheLetter')} saveLabel={tr('archive')} initial={{}} fields={[{ key: 'archiveRef', label: tr('folderNumberOrStoragePlace') }, ...(l.waiting.length ? [{ key: 'force', label: tr('archiveAlthoughWaitingForAReply', { waiting: joinList(l.waiting) }), type: 'bool' as const, full: true }] : [])]} onClose={() => setDlg(null)} onSave={(v) => post('/status', { ...v, archive: true }, tr('theLetterWasArchived'))} />}
      {dlg === 'reply' && <FormDialog title={l.direction === 'IN' ? tr('replyWithAnOutgoingLetter') : tr('linkedLetter')} initial={{ priority: 'NORMAL', party: l.party, subject: tr('reply2', { subject: l.subject }).slice(0, 300), confidential: l.confidential }} fields={letterFields(replyDir, l.canSecret)} onClose={() => setDlg(null)} onSave={async (v) => { onOpen((await call<{ id: string }>('post', '/letters', { ...v, direction: replyDir, replyToId: id })).id); }} />}
    </Box>
  );
}
