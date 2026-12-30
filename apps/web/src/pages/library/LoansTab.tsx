import { tr } from './i18n';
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
const after = (r: Closed) => [r.late ? tr('daysLate', { late: r.late }) : '', r.fined ? tr('aFineOfWasRecorded', { fined: r.fined }) : '', r.offered ? tr('theCopyIsNowReservedFor', { offered: r.offered }) : ''].filter(Boolean).join(' ');

export default function LoansTab() {
  const [params] = useSearchParams(); const fb = useFeedback(); const { sure, node } = useConfirm(); const [f, setF] = useState({ state: params.get('state') ?? 'ACTIVE', type: '', from: '', to: '', search: '', page: 1 }); const [form, setForm] = useState(Boolean(params.get('new')));
  const [end, setEnd] = useState<Loan | null>(null); const [renew, setRenew] = useState<Loan | null>(null); const [who, setWho] = useState<string | null>(null); const [code, setCode] = useState('');
  const { data, err, reload } = useApi<LoanPage>(`/library/loans${query(f)}`); const policy = useApi<Policy>('/library/policy').data;
  const quick = async () => { if (await fb.run(async () => { const r = await call<Closed & { title: string; borrower: string }>('post', '/library/loans/return', { copy: code.trim() }); fb.setOk(tr('wasReturnedBy', { title: r.title, borrower: r.borrower, r: after(r) })); })) { setCode(''); reload(); } };
  const back = async (l: Loan) => { if (await sure({ title: tr('receive', { title: l.title }), text: tr('fromTheCopyIsInGood', { borrower: l.borrower }), label: tr('receive2') }) && (await fb.run(async () => { const r = await call<Closed>('post', `/library/loans/${l.id}/close`, {}); fb.setOk(tr('theBookWasReturned', { r: after(r) })); }))) reload(); };
  const HEADS = [tr('book'), tr('copyNumber'), tr('borrower'), tr('number'), tr('role'), tr('loanDate'), tr('returnDate'), tr('returnedOn'), tr('status')];
  return (
    <>
      <Block title={tr('quickReturn')}>
        <Bar><TextField size="small" label={tr('copyNumberOrBarcode')} value={code} autoFocus={Boolean(params.get('back'))} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && code.trim()) void quick(); }} sx={{ minWidth: 230 }} /><Button variant="contained" size="small" disabled={!code.trim()} onClick={() => void quick()}>{tr('receive2')}</Button><Note>{tr('worksWithABarcodeReaderScan')}</Note></Bar>
      </Block>
      <Block title={tr('loans')} action={<><Button size="small" variant="contained" onClick={() => setForm(true)}>{tr('bookLoan')}</Button><Button size="small" variant="outlined" onClick={() => void fb.run(async () => { const r = await call<{ sent: number }>('post', '/library/loans/remind'); fb.setOk(r.sent ? tr('reminderWasSent', { count: r.sent }) : tr('noOneNeedsAReminderToday')); reload(); })}>{tr('remindOverdueBorrowers')}</Button><Export title={tr('libraryLoans')} heads={HEADS} rows={async () => (await allRows<Loan>((page) => `/library/loans${query({ ...f, page })}`)).map((l) => [l.title, l.copy ?? '', l.borrower, l.borrowerNo ?? '', MEMBER[l.borrowerType], l.loanedOn, l.dueOn, l.closedOn ?? '', LOAN_STATE[stateOf(l)][0]])} /></>}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}
        <Bar><Pick label={tr('status')} value={f.state} all={tr('allActivity')} onChange={(state) => setF({ ...f, state, page: 1 })} options={pairs(LOAN_STATE)} /><Pick label={tr('borrower')} value={f.type} onChange={(type) => setF({ ...f, type, page: 1 })} options={pairs(MEMBER)} /><DateInput label={tr('borrowedFrom')} value={f.from} onChange={(from) => setF({ ...f, from, page: 1 })} /><DateInput label={tr('to')} value={f.to} onChange={(to) => setF({ ...f, to, page: 1 })} /><Search label={tr('searchByBookBorrowerOrCopy')} onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /></Bar>
        {!data && !err && <Busy />}
        {data && <><Grid heads={[tr('book'), tr('borrower'), tr('loan3'), tr('returnDate'), tr('status'), '']} count={data.rows.length} empty={tr('thereAreNoLoans')}>
          {data.rows.map((l) => <tr key={l.id}><td><b>{l.title}</b><Note>{[l.copy && tr('copy3', { copy: l.copy }), l.callNumber].filter(Boolean).join(' — ')}</Note></td><td><Button size="small" sx={{ p: 0, minWidth: 0 }} onClick={() => setWho(l.ref)}>{l.borrower}</Button><Note>{l.borrowerNo ?? MEMBER[l.borrowerType]}</Note></td><td>{l.loanedOn}{l.issuedBy && <Note>{l.issuedBy}</Note>}</td><td>{l.dueOn}{l.renewals > 0 && <Note>{tr('renewed', { renewals: l.renewals })}</Note>}{l.remindedOn && <Note>{tr('reminded', { remindedOn: l.remindedOn })}</Note>}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} />{l.late && <Note>{tr('day', { count: l.lateDays })}</Note>}{l.closedOn && <Note>{l.closedOn}</Note>}</td>
            <td>{l.status === 'ACTIVE' && <Bar><Button size="small" variant="outlined" onClick={() => void back(l)}>{tr('receive2')}</Button><Button size="small" onClick={() => setRenew(l)}>{tr('renew')}</Button><Button size="small" color="error" onClick={() => setEnd(l)}>{tr('damagedOrLost')}</Button></Bar>}</td></tr>)}
        </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      </Block>
      {form && <FormDialog title={tr('bookLoan')} initial={{}} saveLabel={tr('loan2')} onClose={() => setForm(false)} onSave={async (v) => { const r = await call<{ copy: string; dueOn: string }>('post', '/library/loans', v); fb.setOk(tr('theLoanWasRecordedCopyUntil', { copy: r.copy, dueOn: r.dueOn })); reload(); }} fields={[{ key: 'borrower', label: tr('borrowerNameOrUniversityId'), type: 'find', find: findBorrower, full: true }, { key: 'itemId', label: tr('book'), type: 'find', find: findBook, full: true }, { key: 'copy', label: tr('copyNumberOrBarcode'), help: tr('enoughInsteadOfChoosingTheBook') }, { key: 'dueOn', label: tr('returnDate'), type: 'date', help: tr('leaveItEmptyToUseThe2') }, { key: 'note', label: tr('note'), full: true }]} />}
      {renew && <FormDialog title={tr('renewTheLoanOf', { title: renew.title })} note={tr('currentReturnDate', { dueOn: renew.dueOn })} saveLabel={tr('renew')} initial={{}} onClose={() => setRenew(null)} onSave={async (v) => { const r = await call<Loan>('post', `/library/loans/${renew.id}/renew`, v); fb.setOk(tr('theLoanWasRenewedUntil', { dueOn: r.dueOn })); reload(); }} fields={[{ key: 'dueOn', label: tr('newDate2'), type: 'date', full: true, help: tr('leaveItEmptyToUseThe2') }]} />}
      {end && <FormDialog title={`«${end.title}»`} note={tr('withTheCopyIsNotAvailable', { borrower: end.borrower })} saveLabel={tr('record')} initial={{ what: 'damaged' }} onClose={() => setEnd(null)} onSave={async (v) => { const r = await call<Closed>('post', `/library/loans/${end.id}/close`, { [String(v.what)]: true, note: v.note, fine: v.fine }); fb.setOk(tr('theLoanWasClosed', { r: after(r) })); reload(); }} fields={[{ key: 'what', label: tr('whatHappened'), type: 'select', none: null, options: [['damaged', tr('returnedDamaged')], ['lost', tr('theBookWasLost')]] }, ...(policy?.finesOn ? [{ key: 'fine', label: tr('compensationAmount'), type: 'number' as const, help: tr('optional') }] : []), { key: 'note', label: tr('note'), type: 'area' }]} />}
      {who && <MemberDialog id={who} onClose={() => setWho(null)} onChange={reload} />}
    </>
  );
}
