import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { allRows, call, useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, DateInput, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { MemberDialog } from './MembersTab';
import { findBook, findBorrower, LOAN_STATE, MEMBER, pairs, stateOf, type Loan, type LoanPage, type Policy } from './libraryApi';

interface Closed { late: number; fined: number; offered: string | null }
const after = (r: Closed) => [r.late ? `متأخر ${r.late} يوم.` : '', r.fined ? `سُجّلت غرامة ${r.fined}.` : '', r.offered ? `النسخة محجوزة الآن لـ ${r.offered}، احفظها له.` : ''].filter(Boolean).join(' ');

export default function LoansTab() {
  const [params] = useSearchParams(); const fb = useFeedback(); const { sure, node } = useConfirm(); const [f, setF] = useState({ state: params.get('state') ?? 'ACTIVE', type: '', from: '', to: '', search: '', page: 1 }); const [form, setForm] = useState(Boolean(params.get('new')));
  const [end, setEnd] = useState<Loan | null>(null); const [renew, setRenew] = useState<Loan | null>(null); const [who, setWho] = useState<string | null>(null); const [code, setCode] = useState('');
  const { data, err, reload } = useApi<LoanPage>(`/library/loans${query(f)}`); const policy = useApi<Policy>('/library/policy').data;
  const quick = async () => { if (await fb.run(async () => { const r = await call<Closed & { title: string; borrower: string }>('post', '/library/loans/return', { copy: code.trim() }); fb.setOk(`أُعيد «${r.title}» من ${r.borrower}. ${after(r)}`); })) { setCode(''); reload(); } };
  const back = async (l: Loan) => { if (await sure({ title: `استلام «${l.title}»؟`, text: `من ${l.borrower}. النسخة سليمة وتعود إلى الرف.`, label: 'استلام' }) && (await fb.run(async () => { const r = await call<Closed>('post', `/library/loans/${l.id}/close`, {}); fb.setOk(`أُعيد الكتاب. ${after(r)}`); }))) reload(); };
  const HEADS = ['الكتاب', 'رقم النسخة', 'المستعير', 'الرقم', 'الصفة', 'تاريخ الإعارة', 'موعد الإعادة', 'تاريخ الإرجاع', 'الحالة'];
  return (
    <>
      <Block title="إرجاع سريع">
        <Bar><TextField size="small" label="رقم النسخة أو الباركود" value={code} autoFocus={Boolean(params.get('back'))} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && code.trim()) void quick(); }} sx={{ minWidth: 230 }} /><Button variant="contained" size="small" disabled={!code.trim()} onClick={() => void quick()}>استلام</Button><Note>يعمل مع قارئ الباركود: امسح الرقم فيُسجَّل الإرجاع مباشرة.</Note></Bar>
      </Block>
      <Block title="الإعارات" action={<><Button size="small" variant="contained" onClick={() => setForm(true)}>إعارة كتاب</Button><Button size="small" variant="outlined" onClick={() => void fb.run(async () => { const r = await call<{ sent: number }>('post', '/library/loans/remind'); fb.setOk(r.sent ? `أُرسل ${r.sent} تذكير.` : 'لا يوجد من يحتاج تذكيراً اليوم.'); reload(); })}>تذكير المتأخرين</Button><Export title="إعارات المكتبة" heads={HEADS} rows={async () => (await allRows<Loan>((page) => `/library/loans${query({ ...f, page })}`)).map((l) => [l.title, l.copy ?? '', l.borrower, l.borrowerNo ?? '', MEMBER[l.borrowerType], l.loanedOn, l.dueOn, l.closedOn ?? '', LOAN_STATE[stateOf(l)][0]])} /></>}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}
        <Bar><Pick label="الحالة" value={f.state} all="كل الحركة" onChange={(state) => setF({ ...f, state, page: 1 })} options={pairs(LOAN_STATE)} /><Pick label="المستعير" value={f.type} onChange={(type) => setF({ ...f, type, page: 1 })} options={pairs(MEMBER)} /><DateInput label="أُعير من" value={f.from} onChange={(from) => setF({ ...f, from, page: 1 })} /><DateInput label="إلى" value={f.to} onChange={(to) => setF({ ...f, to, page: 1 })} /><Search label="بحث بالكتاب أو المستعير أو رقم النسخة" onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /></Bar>
        {!data && !err && <Busy />}
        {data && <><Grid heads={['الكتاب', 'المستعير', 'الإعارة', 'موعد الإعادة', 'الحالة', '']} count={data.rows.length} empty="لا توجد إعارات.">
          {data.rows.map((l) => <tr key={l.id}><td><b>{l.title}</b><Note>{[l.copy && `نسخة ${l.copy}`, l.callNumber].filter(Boolean).join(' — ')}</Note></td><td><Button size="small" sx={{ p: 0, minWidth: 0 }} onClick={() => setWho(l.ref)}>{l.borrower}</Button><Note>{l.borrowerNo ?? MEMBER[l.borrowerType]}</Note></td><td>{l.loanedOn}{l.issuedBy && <Note>{l.issuedBy}</Note>}</td><td>{l.dueOn}{l.renewals > 0 && <Note>مُدّد {l.renewals}</Note>}{l.remindedOn && <Note>ذُكّر {l.remindedOn}</Note>}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} />{l.late && <Note>{l.lateDays} يوم</Note>}{l.closedOn && <Note>{l.closedOn}</Note>}</td>
            <td>{l.status === 'ACTIVE' && <Bar><Button size="small" variant="outlined" onClick={() => void back(l)}>استلام</Button><Button size="small" onClick={() => setRenew(l)}>تجديد</Button><Button size="small" color="error" onClick={() => setEnd(l)}>تلف أو فقدان</Button></Bar>}</td></tr>)}
        </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      </Block>
      {form && <FormDialog title="إعارة كتاب" initial={{}} saveLabel="إعارة" onClose={() => setForm(false)} onSave={async (v) => { const r = await call<{ copy: string; dueOn: string }>('post', '/library/loans', v); fb.setOk(`سُجّلت الإعارة: النسخة ${r.copy} حتى ${r.dueOn}.`); reload(); }} fields={[{ key: 'borrower', label: 'المستعير (اسم أو رقم جامعي)', type: 'find', find: findBorrower, full: true }, { key: 'itemId', label: 'الكتاب', type: 'find', find: findBook, full: true }, { key: 'copy', label: 'رقم النسخة أو الباركود', help: 'يكفي بدل اختيار الكتاب' }, { key: 'dueOn', label: 'موعد الإعادة', type: 'date', help: 'اتركه فارغاً لتُحسب المدة من السياسة' }, { key: 'note', label: 'ملاحظة', full: true }]} />}
      {renew && <FormDialog title={`تجديد إعارة «${renew.title}»`} note={`موعد الإعادة الحالي ${renew.dueOn}.`} saveLabel="تجديد" initial={{}} onClose={() => setRenew(null)} onSave={async (v) => { const r = await call<Loan>('post', `/library/loans/${renew.id}/renew`, v); fb.setOk(`جُدّدت الإعارة حتى ${r.dueOn}.`); reload(); }} fields={[{ key: 'dueOn', label: 'الموعد الجديد', type: 'date', full: true, help: 'اتركه فارغاً لتُحسب المدة من السياسة' }]} />}
      {end && <FormDialog title={`«${end.title}»`} note={`عند ${end.borrower}. تخرج النسخة من المتاح حتى تُصلَح أو يُعثر عليها.`} saveLabel="تسجيل" initial={{ what: 'damaged' }} onClose={() => setEnd(null)} onSave={async (v) => { const r = await call<Closed>('post', `/library/loans/${end.id}/close`, { [String(v.what)]: true, note: v.note, fine: v.fine }); fb.setOk(`أُغلقت الإعارة. ${after(r)}`); reload(); }} fields={[{ key: 'what', label: 'ما حدث', type: 'select', none: null, options: [['damaged', 'أُعيد تالفاً'], ['lost', 'فُقد الكتاب']] }, ...(policy?.finesOn ? [{ key: 'fine', label: 'قيمة التعويض', type: 'number' as const, help: 'اختياري' }] : []), { key: 'note', label: 'ملاحظة', type: 'area' }]} />}
      {who && <MemberDialog id={who} onClose={() => setWho(null)} onChange={reload} />}
    </>
  );
}
