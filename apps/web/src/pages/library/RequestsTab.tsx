import { tr } from './i18n';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Tab, Tabs } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { allRows, call, useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { findBook, findBorrower, pairs, REQUEST_KIND, REQUEST_STATE, type Page } from './libraryApi';

interface Req { id: string; kind: string; status: string; title: string; callNumber: string | null; location: string | null; borrower: string; borrowerNo: string | null; on: string; note: string | null; reply: string | null; available: number; copy: string | null; holdUntil: string | null; accessUntil: string | null; dueOn: string | null; renewals: number | null; decidedOn: string | null; decidedBy: string | null }
type Data = Page<Req> & { open: Record<string, number> };
const TABS: Array<[string, string]> = [['BORROW', tr('bookReservations')], ['RENEW', tr('extensionRequests')], ['DIGITAL', tr('digitalItemRequests')]];

export default function RequestsTab() {
  const [params] = useSearchParams(); const fb = useFeedback(); const [f, setF] = useState({ kind: 'BORROW', status: 'OPEN', search: '', page: 1 }); const [ask, setAsk] = useState<{ r: Req; no?: boolean } | null>(null); const [add, setAdd] = useState(Boolean(params.get('new')));
  const { data, err, reload } = useApi<Data>(`/library/requests${query(f)}`); const decide = async (id: string, body: unknown) => { await call('post', `/library/requests/${id}/decide`, body); reload(); };
  const run = (r: Req, body: unknown, ok: string) => void fb.run(() => decide(r.id, body), ok);
  const detail = (r: Req) => r.kind === 'BORROW' ? (r.status === 'READY' ? <>{tr('copy3', { copy: r.copy })}<Note>{tr('keptUntil', { holdUntil: r.holdUntil })}</Note></> : r.status === 'PENDING' ? (r.available ? tr('available2', { available: r.available }) : tr('waitingForACopyToBe')) : '—') : r.kind === 'RENEW' ? <>{tr('returnDate2', { v0: r.dueOn ?? '—' })}<Note>{tr('extendedBefore', { v0: r.renewals ?? 0 })}</Note></> : r.status === 'DONE' ? (r.accessUntil ? tr('accessUntil', { accessUntil: r.accessUntil }) : tr('permanentAccess')) : '—';
  const accept: Field[] = ask?.r.kind === 'RENEW' ? [{ key: 'dueOn', label: tr('newDate2'), type: 'date', full: true, help: tr('leaveItEmptyToUseThe2') }] : [{ key: 'accessUntil', label: tr('accessUntil2'), type: 'date', full: true, help: tr('leaveItEmptyForPermanentAccess') }];
  return (
    <Block action={<><Box sx={{ flex: 1 }}><Tabs value={f.kind} onChange={(_, kind: string) => setF({ ...f, kind, page: 1 })} variant="scrollable">{TABS.map(([k, l]) => <Tab key={k} value={k} label={data?.open[k] ? `${l} (${data.open[k]})` : l} />)}</Tabs></Box><Button size="small" variant="contained" onClick={() => setAdd(true)}>{tr('reserveABook')}</Button></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Pick label={tr('status')} value={f.status} onChange={(status) => setF({ ...f, status, page: 1 })} options={[['OPEN', tr('open')], ...pairs(REQUEST_STATE)]} /><Search label={tr('searchByItemOrRequester')} onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Export title={REQUEST_KIND[f.kind]} heads={[tr('item'), tr('requestedBy'), tr('number'), tr('date'), tr('status'), tr('decisionDate'), tr('decidedBy')]} rows={async () => (await allRows<Req>((page) => `/library/requests${query({ ...f, page })}`)).map((r) => [r.title, r.borrower, r.borrowerNo ?? '', r.on, REQUEST_STATE[r.status]?.[0] ?? '', r.decidedOn ?? '', r.decidedBy ?? ''])} /></Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={[tr('item'), tr('requestedBy'), tr('date'), tr('details'), tr('status'), '']} count={data.rows.length} empty={tr('thereAreNoRequests')}>{data.rows.map((r) => <tr key={r.id}><td><b>{r.title}</b><Note>{[r.callNumber, r.location].filter(Boolean).join(' — ')}</Note></td><td>{r.borrower}<Note>{r.borrowerNo ?? tr('employee')}</Note></td><td>{r.on}</td><td>{detail(r)}{r.note && <Note>{r.note}</Note>}</td><td><Tag of={r.status} map={REQUEST_STATE} />{r.reply && <Note>{r.reply}</Note>}{r.decidedBy && !['PENDING', 'READY'].includes(r.status) && <Note>{r.decidedBy} — {r.decidedOn}</Note>}</td>
        <td>{['PENDING', 'READY'].includes(r.status) && <Bar>{r.kind === 'BORROW' ? <><Button size="small" variant="contained" disabled={!r.available && r.status !== 'READY'} onClick={() => run(r, { accept: true }, tr('theBookWasHandedOverAnd'))}>{tr('handOver')}</Button>{r.status === 'PENDING' && r.available > 0 && <Button size="small" variant="outlined" onClick={() => run(r, { hold: true }, tr('aCopyWasKeptForThem'))}>{tr('keepForPickup')}</Button>}</> : <Button size="small" variant="contained" onClick={() => setAsk({ r })}>{tr('approve')}</Button>}<Button size="small" color="error" onClick={() => setAsk({ r, no: true })}>{tr('reject')}</Button></Bar>}</td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {ask && <FormDialog title={tr('theRequestFor', { v0: ask.no ? tr('reject') : tr('approve2'), title: ask.r.title })} fields={ask.no ? [{ key: 'reply', label: tr('reason'), type: 'area' }] : accept} initial={{}} saveLabel={ask.no ? tr('reject') : tr('approve')} onClose={() => setAsk(null)} onSave={async (v) => { await decide(ask.r.id, ask.no ? v : { ...v, accept: true }); fb.setOk(ask.no ? tr('theRequestWasRejectedAndThe') : tr('theRequestWasApprovedAndThe')); }} />}
      {add && <FormDialog title={tr('reserveABookForAMember')} note={tr('aCopyIsKeptForThem')} saveLabel={tr('reserve')} initial={{}} onClose={() => setAdd(false)} onSave={async (v) => { const r = await call<{ ready: boolean; copy?: string }>('post', '/library/requests', v); fb.setOk(r.ready ? tr('copyWasKeptForThem', { copy: r.copy }) : tr('theReservationWasRecordedAndIs')); reload(); }} fields={[{ key: 'borrower', label: tr('memberNameOrUniversityId'), type: 'find', find: findBorrower, full: true }, { key: 'itemId', label: tr('book'), type: 'find', find: findBook, full: true }, { key: 'note', label: tr('note'), full: true }]} />}
    </Block>
  );
}
