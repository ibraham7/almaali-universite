import { tr } from '../i18n';
import { joinList, tc } from '../../../i18n';
import { useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { call, useApi } from '../../../api/useApi';
import { matches } from '../../help/helpApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Info, Note, Pick, Search, Tag } from '../../hr-admin/HrKit';
import { useFeedback } from '../../hr-admin/useFeedback';
import DocxPreview from './DocxPreview';
import { BASE, LETTER_STATUS, dmy, fetchFile, saveBlob, yearName, type ExamLetter } from './followupApi';

type Action = 'SEND' | 'SEND_PAPER' | 'RECEIVE' | 'CANCEL';
const DONE: Record<Action, string> = { SEND: tr('sentToTheDeansOffice'), SEND_PAPER: tr('thePaperSendingWasRecorded'), RECEIVE: tr('theReceiptWasRecorded'), CANCEL: tr('cancelled') };
const when = (at: string | null, by: string | null) => (at ? `${dmy(at)}${by ? tr('text3', { by }) : ''}` : null);

// أرشيف الخطابات وحالتها: صدر، أُرسل للعمادة، استلمته، أُلغي. ومعه ما سُلِّم من نماذج الأسئلة.
export default function ArchiveTab({ termId, tick }: { termId: string; tick: number }) {
  const { data: rows, err, reload } = useApi<ExamLetter[]>(`${BASE}/letters?termId=${termId}&v=${tick}`); const fb = useFeedback();
  const [q, setQ] = useState(''); const [college, setCollege] = useState(''); const [status, setStatus] = useState(''); const [picked, setPicked] = useState<Set<string>>(new Set()); const [failed, setFailed] = useState<string[]>([]); const [view, setView] = useState<ExamLetter | null>(null); const [open, setOpen] = useState<ExamLetter | null>(null); const [cancel, setCancel] = useState<string[] | null>(null);
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!rows) return <Busy />;
  const list = rows.filter((l) => (!q || matches(q, l.teacherName, String(l.number), ...l.courses.map((c) => c.name))) && (!college || l.collegeName === college) && (!status || l.status === status));
  const chosen = list.filter((l) => picked.has(l.id));
  const act = async (action: Action, ids: string[], reason?: string) => { const r = await call<{ done: number; failed: string[] }>('post', `${BASE}/letters/action`, { ids, action, reason }); setFailed(r.failed); if (r.done) fb.setOk(tr('numberOfLetters', { v0: DONE[action], done: r.done })); setPicked(new Set()); setOpen(null); reload(); };
  const run = (action: Action, ids: string[]) => void fb.run(() => act(action, ids));
  const download = (items: ExamLetter[]) => void fb.run(async () => { const b = await fetchFile('post', '/letters/files', { ids: items.map((l) => l.id) }); saveBlob(b, items.length === 1 ? tr('assignmentLetterDocx', { number: items[0].number, teacherName: items[0].teacherName }) : tr('assignmentLettersZip')); });
  const ids = (s: ExamLetter['status'][], can: 'canCreate' | 'canReceive') => chosen.filter((l) => s.includes(l.status) && l[can]).map((l) => l.id);
  const send = ids(['ISSUED'], 'canCreate'), receive = ids(['SENT'], 'canReceive');
  const actions = (l: ExamLetter) => (
    <Bar>
      {l.canCreate && l.status === 'ISSUED' && <><Button size="small" variant="contained" onClick={() => run('SEND', [l.id])}>{tr('sendToTheDeansOffice')}</Button><Button size="small" onClick={() => run('SEND_PAPER', [l.id])}>{tr('sentOnPaper')}</Button></>}
      {l.canReceive && l.status === 'SENT' && <Button size="small" variant="contained" color="success" onClick={() => run('RECEIVE', [l.id])}>{tr('confirmReceipt')}</Button>}
      {l.canCreate && l.status !== 'CANCELLED' && <Button size="small" color="error" onClick={() => setCancel([l.id])}>{tr('cancelTheLetter')}</Button>}
    </Bar>
  );
  return (
    <Block title={tr('letterArchive2', { count: list.length })} action={<Export title={tr('assignmentLetters')} heads={[tr('number'), tr('instructor2'), tr('college'), tr('courses4'), tr('deadline2'), tr('submittedModels'), tr('status'), tr('issueDate')]} rows={() => list.map((l) => [l.number, l.teacherName, l.collegeName ?? '', joinList(l.courses.map((c) => c.name)), dmy(l.dueDate), tr('of', { done: l.forms.done, total: l.forms.total }), LETTER_STATUS[l.status][0], dmy(l.issuedAt)])} />}>
      {fb.node}{failed.length > 0 && <Alert inline severity="warning">{failed.map((f) => <div key={f}>{f}</div>)}</Alert>}
      <Bar>
        <Search label={tr('searchByNumberInstructorOrCourse')} onChange={setQ} />
        <Pick label={tr('college')} value={college} onChange={setCollege} options={[...new Set(rows.map((r) => r.collegeName).filter((c): c is string => Boolean(c)))].map((c) => [c, c])} />
        <Pick label={tr('status')} value={status} onChange={setStatus} options={Object.entries(LETTER_STATUS).map(([k, v]) => [k, v[0]])} />
      </Bar>
      {chosen.length > 0 && <Bar><Note>{tr('selected', { count: chosen.length })}</Note><Button size="small" variant="outlined" onClick={() => download(chosen)}>{tr('downloadWord')}</Button>{send.length > 0 && <Button size="small" variant="contained" onClick={() => run('SEND', send)}>{tr('sendToTheDeansOffice2', { count: send.length })}</Button>}{receive.length > 0 && <Button size="small" variant="contained" color="success" onClick={() => run('RECEIVE', receive)}>{tr('confirmReceipt2', { count: receive.length })}</Button>}</Bar>}
      <Grid heads={[<Checkbox key="all" size="small" slotProps={{ input: { 'aria-label': tr('selectAll') } }} disabled={!list.length} checked={list.length > 0 && chosen.length === list.length} indeterminate={chosen.length > 0 && chosen.length < list.length} onChange={(e) => setPicked(new Set(e.target.checked ? list.map((l) => l.id) : []))} />, tr('number'), tr('instructor2'), tr('courses4'), tr('deadline2'), tr('submittedModels'), tr('status'), '']} count={list.length} empty={rows.length ? tr('thereAreNoMatchingLetters') : tr('thereAreNoLettersInThis')}>
        {list.map((l) => (
          <tr key={l.id}>
            <td style={{ width: 44 }}><Checkbox size="small" slotProps={{ input: { 'aria-label': tr('selectLetter', { number: l.number }) } }} checked={picked.has(l.id)} onChange={(e) => setPicked((o) => { const n = new Set(o); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })} /></td>
            <td><b>{l.number}</b></td><td><b>{l.teacherName}</b><Note>{l.collegeName ?? '—'}</Note></td><td>{joinList(l.courses.map((c) => c.name))}</td><td>{dmy(l.dueDate)}</td><td>{l.status === 'CANCELLED' ? '—' : tr('of', { done: l.forms.done, total: l.forms.total })}</td><td><Tag of={l.status} map={LETTER_STATUS} /></td>
            <td><Box sx={{ display: 'flex', gap: 0.5 }}><Button size="small" onClick={() => setView(l)}>{tc('view')}</Button><Button size="small" onClick={() => download([l])}>{tr('download')}</Button><Button size="small" onClick={() => setOpen(l)}>{tr('details')}</Button></Box></td>
          </tr>
        ))}
      </Grid>
      {view && <DocxPreview title={tr('assignmentLetterNumber', { number: view.number })} name={tr('assignmentLetterDocx', { number: view.number, teacherName: view.teacherName })} load={() => fetchFile('post', '/letters/files', { ids: [view.id] })} onClose={() => setView(null)} />}
      {open && (
        <Dialog open onClose={() => setOpen(null)} fullWidth maxWidth="md">
          <DialogTitle sx={{ fontWeight: 800 }}>{tr('assignmentLetterNumber', { number: open.number })}</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, gridAutoRows: 'max-content', gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Info items={[[tr('instructor2'), open.teacherName], [tr('college'), open.collegeName], [tr('submissionDeadline'), dmy(open.dueDate)], [tr('status'), <Tag key="s" of={open.status} map={LETTER_STATUS} />], [tr('issued'), when(open.issuedAt, open.issuedByName)], [tr('sentToTheDeansOffice'), open.sentAt && `${when(open.sentAt, open.sentByName)}${open.onPaper ? ` ${tr('onPaper')}` : ''}`], [tr('received'), when(open.receivedAt, open.receivedByName)], [tr('submittedModels'), open.status === 'CANCELLED' ? null : tr('of', { done: open.forms.done, total: open.forms.total })]]} />
            {open.cancelledAt && <Alert inline severity="warning">{tr('cancelledReason', { v0: when(open.cancelledAt, open.cancelledByName), cancelReason: open.cancelReason })}</Alert>}
            <Grid heads={[tr('course2'), tr('code'), tr('specialty'), tr('year')]} count={open.courses.length}>{open.courses.map((c, i) => <tr key={i}><td>{c.name}</td><td>{c.code ?? '—'}</td><td>{joinList([c.specialty, c.track].filter(Boolean)) || '—'}</td><td>{yearName(c.year)}</td></tr>)}</Grid>
            {actions(open)}
          </DialogContent>
          <DialogActions><Button onClick={() => setOpen(null)}>{tc('close')}</Button></DialogActions>
        </Dialog>
      )}
      {cancel && <FormDialog title={tr('cancelTheLetter')} note={tr('theLetterAndItsNumberStay')} fields={[{ key: 'reason', label: tr('cancellationReason'), type: 'area' }]} initial={{ reason: '' }} saveLabel={tr('confirmTheCancellation')} onClose={() => setCancel(null)} onSave={(v) => act('CANCEL', cancel, String(v.reason ?? ''))} />}
    </Block>
  );
}
