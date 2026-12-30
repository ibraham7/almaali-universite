import { joinList } from '../../i18n';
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
  const back = <Box><Button onClick={onBack}>رجوع إلى المراسلات</Button></Box>;
  if (err) return <>{back}<Alert inline severity="error">{err}</Alert></>; if (!l) return <Busy />;
  const post = async (path: string, body: unknown, ok: string) => { await call('post', `/letters/${id}${path}`, body); fb.setOk(ok); reload(); };
  const mine = l.referrals.find((r) => r.mine && r.status === 'PENDING'); const replyDir = l.direction === 'IN' ? 'OUT' : l.direction === 'OUT' ? 'IN' : 'INTERNAL';
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {back}{fb.node}
      <Block title={`${DIRECTION[l.direction][0]} رقم ${l.number}`} action={<>{l.canEdit && <><Button size="small" variant="contained" onClick={() => setDlg('refer')}>إحالة</Button><Button size="small" variant="outlined" onClick={() => setDlg('reply')}>{l.direction === 'IN' ? 'ردّ بكتاب صادر' : 'كتاب مرتبط'}</Button><Button size="small" onClick={() => setDlg('edit')}>تعديل</Button><Button size="small" onClick={() => setDlg('archive')}>أرشفة</Button></>}{l.canReopen && <Button size="small" onClick={() => void fb.run(() => post('/status', { archive: false }, 'أُعيد فتح الكتاب.'))}>إعادة فتح</Button>}</>}>
        <Typography component="h3" sx={{ fontWeight: 800, fontSize: 17 }}>{l.subject}</Typography>
        <Bar><Tag of={l.status} map={STATUS} />{l.priority !== 'NORMAL' && <Tag of={l.priority} map={PRIORITY} />}{l.confidential && <Chip size="small" color="error" variant="outlined" label="سرّي" />}{l.late && <Chip size="small" color="error" label="متأخر" />}</Bar>
        <Info items={[['الجهة', l.party], ['تاريخ القيد', l.date], ...(l.direction === 'IN' ? [['رقم كتاب الجهة', l.externalNo], ['تاريخ كتاب الجهة', l.externalDate]] as Array<[string, string | null]> : []), ['التصنيف', l.category], ['موعد الإنجاز', l.dueOn], ['سجّله', l.by], ...(l.archiveRef ? [['الحافظة', l.archiveRef]] as Array<[string, string]> : [])]} />
        {l.summary && <Typography sx={{ whiteSpace: 'pre-line', fontSize: 14, lineHeight: 1.9 }}>{l.summary}</Typography>}
        {(l.replyTo || l.replies.length > 0) && <Bar>{l.replyTo && <Button size="small" onClick={() => onOpen(l.replyTo!.id)}>مرتبط بالكتاب {l.replyTo.number}: {l.replyTo.subject}</Button>}{l.replies.map((r) => <Button key={r.id} size="small" onClick={() => onOpen(r.id)}>تبعه الكتاب {r.number}: {r.subject}</Button>)}</Bar>}
      </Block>
      {mine && <Block title="ردّك مطلوب"><Alert inline severity="info">{mine.instruction}{mine.dueOn ? ` — قبل ${mine.dueOn}` : ''}</Alert><TextField size="small" multiline minRows={2} label="الردّ" value={answer} onChange={(e) => setAnswer(e.target.value)} /><Box><Button variant="contained" onClick={() => void fb.run(async () => { await call('post', `/letters/referrals/${mine.id}/respond`, { response: answer }); setAnswer(''); reload(); }, 'أُرسل ردّك.')}>إرسال الردّ</Button></Box></Block>}
      <Block title="المرفقات"><Attachments files={l.files} base="/letters/files" uploadUrl={`/letters/${id}/files`} canEdit={l.canEdit} onChange={reload} /></Block>
      <Block title="الإحالات"><Grid heads={['إلى', 'المطلوب', 'الموعد', 'الحالة', 'الردّ']} count={l.referrals.length} empty="لم يُحَل الكتاب بعد.">{l.referrals.map((r) => <tr key={r.id}><td><b>{r.to}</b><Note>{r.on}{r.from ? ` — من ${r.from}` : ''}</Note></td><td>{r.instruction}</td><td>{r.dueOn ?? '—'}</td><td><Tag of={r.status} map={REFERRAL} /></td><td>{r.response ?? '—'}{r.respondedOn && <Note>{r.respondedOn}</Note>}</td></tr>)}</Grid></Block>
      {dlg === 'edit' && <FormDialog title="تعديل الكتاب" initial={{ ...l }} fields={letterFields(l.direction, l.canSecret)} onClose={() => setDlg(null)} onSave={async (v) => { await call('put', `/letters/${id}`, { confidential: l.confidential, ...v }); fb.setOk('حُفظ التعديل.'); reload(); }} />}
      {dlg === 'refer' && <FormDialog title="إحالة الكتاب" saveLabel="إحالة" initial={{}} fields={[{ key: 'toUserId', label: 'إلى (اسم الموظف)', type: 'find', find: people, full: true }, { key: 'instruction', label: 'المطلوب', type: 'area' }, { key: 'dueOn', label: 'الموعد', type: 'date' }]} onClose={() => setDlg(null)} onSave={(v) => post('/refer', v, 'أُحيل الكتاب ووصل إشعار للموظف.')} />}
      {dlg === 'archive' && <FormDialog title="أرشفة الكتاب" saveLabel="أرشفة" initial={{}} fields={[{ key: 'archiveRef', label: 'رقم الحافظة أو مكان الحفظ' }, ...(l.waiting.length ? [{ key: 'force', label: `أرشفة رغم انتظار ردّ: ${joinList(l.waiting)}`, type: 'bool' as const, full: true }] : [])]} onClose={() => setDlg(null)} onSave={(v) => post('/status', { ...v, archive: true }, 'أُرشف الكتاب.')} />}
      {dlg === 'reply' && <FormDialog title={l.direction === 'IN' ? 'ردّ بكتاب صادر' : 'كتاب مرتبط'} initial={{ priority: 'NORMAL', party: l.party, subject: `ردّ: ${l.subject}`.slice(0, 300), confidential: l.confidential }} fields={letterFields(replyDir, l.canSecret)} onClose={() => setDlg(null)} onSave={async (v) => { onOpen((await call<{ id: string }>('post', '/letters', { ...v, direction: replyDir, replyToId: id })).id); }} />}
    </Box>
  );
}
