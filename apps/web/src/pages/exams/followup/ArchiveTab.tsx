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
const DONE: Record<Action, string> = { SEND: 'أُرسل للعمادة', SEND_PAPER: 'سُجّل الإرسال الورقي', RECEIVE: 'سُجّل الاستلام', CANCEL: 'أُلغي' };
const when = (at: string | null, by: string | null) => (at ? `${dmy(at)}${by ? `، ${by}` : ''}` : null);

// أرشيف الخطابات وحالتها: صدر، أُرسل للعمادة، استلمته، أُلغي. ومعه ما سُلِّم من نماذج الأسئلة.
export default function ArchiveTab({ termId, tick }: { termId: string; tick: number }) {
  const { data: rows, err, reload } = useApi<ExamLetter[]>(`${BASE}/letters?termId=${termId}&v=${tick}`); const fb = useFeedback();
  const [q, setQ] = useState(''); const [college, setCollege] = useState(''); const [status, setStatus] = useState(''); const [picked, setPicked] = useState<Set<string>>(new Set()); const [failed, setFailed] = useState<string[]>([]); const [view, setView] = useState<ExamLetter | null>(null); const [open, setOpen] = useState<ExamLetter | null>(null); const [cancel, setCancel] = useState<string[] | null>(null);
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!rows) return <Busy />;
  const list = rows.filter((l) => (!q || matches(q, l.teacherName, String(l.number), ...l.courses.map((c) => c.name))) && (!college || l.collegeName === college) && (!status || l.status === status));
  const chosen = list.filter((l) => picked.has(l.id));
  const act = async (action: Action, ids: string[], reason?: string) => { const r = await call<{ done: number; failed: string[] }>('post', `${BASE}/letters/action`, { ids, action, reason }); setFailed(r.failed); if (r.done) fb.setOk(`${DONE[action]}. عدد الخطابات: ${r.done}.`); setPicked(new Set()); setOpen(null); reload(); };
  const run = (action: Action, ids: string[]) => void fb.run(() => act(action, ids));
  const download = (items: ExamLetter[]) => void fb.run(async () => { const b = await fetchFile('post', '/letters/files', { ids: items.map((l) => l.id) }); saveBlob(b, items.length === 1 ? `خطاب تكليف ${items[0].number} - ${items[0].teacherName}.docx` : 'خطابات التكليف.zip'); });
  const ids = (s: ExamLetter['status'][], can: 'canCreate' | 'canReceive') => chosen.filter((l) => s.includes(l.status) && l[can]).map((l) => l.id);
  const send = ids(['ISSUED'], 'canCreate'), receive = ids(['SENT'], 'canReceive');
  const actions = (l: ExamLetter) => (
    <Bar>
      {l.canCreate && l.status === 'ISSUED' && <><Button size="small" variant="contained" onClick={() => run('SEND', [l.id])}>إرسال للعمادة</Button><Button size="small" onClick={() => run('SEND_PAPER', [l.id])}>أُرسل ورقياً</Button></>}
      {l.canReceive && l.status === 'SENT' && <Button size="small" variant="contained" color="success" onClick={() => run('RECEIVE', [l.id])}>تأكيد الاستلام</Button>}
      {l.canCreate && l.status !== 'CANCELLED' && <Button size="small" color="error" onClick={() => setCancel([l.id])}>إلغاء الخطاب</Button>}
    </Bar>
  );
  return (
    <Block title={`أرشيف الخطابات (${list.length})`} action={<Export title="خطابات التكليف" heads={['الرقم', 'المدرّس', 'الكلية', 'المواد', 'آخر موعد', 'النماذج المسلّمة', 'الحالة', 'تاريخ الإصدار']} rows={() => list.map((l) => [l.number, l.teacherName, l.collegeName ?? '', l.courses.map((c) => c.name).join('، '), dmy(l.dueDate), `${l.forms.done} من ${l.forms.total}`, LETTER_STATUS[l.status][0], dmy(l.issuedAt)])} />}>
      {fb.node}{failed.length > 0 && <Alert inline severity="warning">{failed.map((f) => <div key={f}>{f}</div>)}</Alert>}
      <Bar>
        <Search label="بحث بالرقم أو المدرّس أو المادة" onChange={setQ} />
        <Pick label="الكلية" value={college} onChange={setCollege} options={[...new Set(rows.map((r) => r.collegeName).filter((c): c is string => Boolean(c)))].map((c) => [c, c])} />
        <Pick label="الحالة" value={status} onChange={setStatus} options={Object.entries(LETTER_STATUS).map(([k, v]) => [k, v[0]])} />
      </Bar>
      {chosen.length > 0 && <Bar><Note>المختار: {chosen.length}</Note><Button size="small" variant="outlined" onClick={() => download(chosen)}>تنزيل Word</Button>{send.length > 0 && <Button size="small" variant="contained" onClick={() => run('SEND', send)}>إرسال للعمادة ({send.length})</Button>}{receive.length > 0 && <Button size="small" variant="contained" color="success" onClick={() => run('RECEIVE', receive)}>تأكيد الاستلام ({receive.length})</Button>}</Bar>}
      <Grid heads={[<Checkbox key="all" size="small" slotProps={{ input: { 'aria-label': 'اختيار الكل' } }} disabled={!list.length} checked={list.length > 0 && chosen.length === list.length} indeterminate={chosen.length > 0 && chosen.length < list.length} onChange={(e) => setPicked(new Set(e.target.checked ? list.map((l) => l.id) : []))} />, 'الرقم', 'المدرّس', 'المواد', 'آخر موعد', 'النماذج المسلّمة', 'الحالة', '']} count={list.length} empty={rows.length ? 'لا توجد خطابات مطابقة.' : 'لا توجد خطابات في هذا الفصل بعد.'}>
        {list.map((l) => (
          <tr key={l.id}>
            <td style={{ width: 44 }}><Checkbox size="small" slotProps={{ input: { 'aria-label': `اختيار الخطاب ${l.number}` } }} checked={picked.has(l.id)} onChange={(e) => setPicked((o) => { const n = new Set(o); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })} /></td>
            <td><b>{l.number}</b></td><td><b>{l.teacherName}</b><Note>{l.collegeName ?? '—'}</Note></td><td>{l.courses.map((c) => c.name).join('، ')}</td><td>{dmy(l.dueDate)}</td><td>{l.status === 'CANCELLED' ? '—' : `${l.forms.done} من ${l.forms.total}`}</td><td><Tag of={l.status} map={LETTER_STATUS} /></td>
            <td><Box sx={{ display: 'flex', gap: 0.5 }}><Button size="small" onClick={() => setView(l)}>عرض</Button><Button size="small" onClick={() => download([l])}>تنزيل</Button><Button size="small" onClick={() => setOpen(l)}>تفاصيل</Button></Box></td>
          </tr>
        ))}
      </Grid>
      {view && <DocxPreview title={`خطاب التكليف رقم ${view.number}`} name={`خطاب تكليف ${view.number} - ${view.teacherName}.docx`} load={() => fetchFile('post', '/letters/files', { ids: [view.id] })} onClose={() => setView(null)} />}
      {open && (
        <Dialog open onClose={() => setOpen(null)} fullWidth maxWidth="md">
          <DialogTitle sx={{ fontWeight: 800 }}>خطاب التكليف رقم {open.number}</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, gridAutoRows: 'max-content', gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Info items={[['المدرّس', open.teacherName], ['الكلية', open.collegeName], ['آخر موعد للتسليم', dmy(open.dueDate)], ['الحالة', <Tag key="s" of={open.status} map={LETTER_STATUS} />], ['صدر', when(open.issuedAt, open.issuedByName)], ['أُرسل للعمادة', open.sentAt && `${when(open.sentAt, open.sentByName)}${open.onPaper ? ' (ورقياً)' : ''}`], ['استُلم', when(open.receivedAt, open.receivedByName)], ['النماذج المسلّمة', open.status === 'CANCELLED' ? null : `${open.forms.done} من ${open.forms.total}`]]} />
            {open.cancelledAt && <Alert inline severity="warning">أُلغي {when(open.cancelledAt, open.cancelledByName)}. السبب: {open.cancelReason}</Alert>}
            <Grid heads={['المادة', 'الرمز', 'الاختصاص', 'السنة']} count={open.courses.length}>{open.courses.map((c, i) => <tr key={i}><td>{c.name}</td><td>{c.code ?? '—'}</td><td>{[c.specialty, c.track].filter(Boolean).join('، ') || '—'}</td><td>{yearName(c.year)}</td></tr>)}</Grid>
            {actions(open)}
          </DialogContent>
          <DialogActions><Button onClick={() => setOpen(null)}>إغلاق</Button></DialogActions>
        </Dialog>
      )}
      {cancel && <FormDialog title="إلغاء الخطاب" note="يبقى الخطاب ورقمه في الأرشيف، ويمكن بعدها إصدار خطاب جديد للمواد نفسها." fields={[{ key: 'reason', label: 'سبب الإلغاء', type: 'area' }]} initial={{ reason: '' }} saveLabel="تأكيد الإلغاء" onClose={() => setCancel(null)} onSave={(v) => act('CANCEL', cancel, String(v.reason ?? ''))} />}
    </Block>
  );
}
