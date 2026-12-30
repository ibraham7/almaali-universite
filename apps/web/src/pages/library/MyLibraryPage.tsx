import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Card, Tab, Tabs, Typography } from '@mui/material';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, FormDialog, Grid, Note, Pager, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { Availability, CatalogSearch, Cover, DigitalLinks, ItemDialog } from './LibraryKit';
import { describe, LOAN_STATE, NO_FILTERS, REQUEST_KIND, REQUEST_STATE, stateOf, type Filters, type ItemPage, type LibItem, type Loan, type Options } from './libraryApi';

interface Mine { policy: { days: number; max: number; maxRenewals: number; selfRenew: boolean; holdDays: number }; reasons: string[]; loans: Loan[]; requests: Array<{ id: string; kind: string; itemId: string; title: string; status: string; reply: string | null; holdUntil: string | null; accessUntil: string | null; on: string }>; notices: Array<{ id: string; kind: string; title: string; body: string | null; on: string; time: string | null; place: string | null }> }

// المكتبة للقارئ (طالب أو موظف): بحث وتفاصيل وحجز وطلب تمديد أو مادة رقمية ومتابعة إعاراته.
export default function MyLibraryPage() {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const [tab, setTab] = useState(0); const [f, setF] = useState<Filters>(NO_FILTERS); const [open, setOpen] = useState<string | null>(null); const [ask, setAsk] = useState<{ url: string; title: string; label: string; ok: string } | null>(null);
  const { data, err, reload } = useApi<ItemPage>(`/library/catalog${query(f)}`); const options = useApi<Options>('/library/catalog/options'); const mine = useApi<Mine>('/library/mine'); const me = mine.data;
  const done = () => { reload(); mine.reload(); }; const act = async (fn: () => Promise<unknown>, ok: string) => { if (await fb.run(fn, ok)) done(); };
  const active = me?.loans.filter((l) => l.status === 'ACTIVE') ?? []; const waiting = me?.requests.filter((r) => ['PENDING', 'READY'].includes(r.status)) ?? []; const ready = waiting.filter((r) => r.status === 'READY');
  const order = (i: LibItem) => {
    if (active.some((l) => l.itemId === i.id)) return <Note>{tr('onLoanToYouNow')}</Note>; const r = waiting.find((x) => x.itemId === i.id && x.kind !== 'RENEW'); if (r) return <Note>{r.status === 'READY' ? tr('keptForYouUntil', { holdUntil: r.holdUntil }) : tr('yourRequestIsInProgress')}</Note>;
    if (i.isDigital) return i.locked && <Button size="small" variant="contained" onClick={() => setAsk({ url: `/library/mine/requests/${i.id}`, title: tr('requestAccessTo', { title: i.title }), label: tr('requestReason'), ok: tr('theRequestWasSentYouWill') })}>{tr('requestAccess')}</Button>;
    return i.lendable && i.copies > 0 && <Button size="small" variant="contained" onClick={() => void act(() => call('post', `/library/mine/requests/${i.id}`), i.available ? tr('theRequestWasSentYouWill2') : tr('yourReservationWasRecordedYouWill'))}>{i.available ? tr('requestToBorrow') : tr('reserve')}</Button>;
  };
  const cancel = async (id: string, title: string) => { if (await sure({ title: tr('cancelTheRequestFor', { title }), label: tr('cancelTheRequest'), danger: true })) await act(() => call('delete', `/library/mine/requests/${id}`), tr('theRequestWasCancelled')); };
  return (
    <Box>
      <PageHead icon={<LocalLibraryRoundedIcon />} title={tr('library')} note={tr('browseBooksAndDigitalItemsAnd')} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {fb.node}{node}{active.some((l) => l.late) && <Alert inline severity="warning">{tr('youHaveABookPastIts')}</Alert>}{ready.map((r) => <Alert key={r.id} inline severity="success">{tr('isReadyForPickupFromThe', { title: r.title, holdUntil: r.holdUntil })}</Alert>)}
        {me?.notices.map((n) => <Alert key={n.id} inline severity="info"><b>{n.title}</b>{n.kind === 'EVENT' ? ` — ${[n.on, n.time, n.place].filter(Boolean).join(' — ')}` : ''}{n.body ? <Box component="span" sx={{ display: 'block' }}>{n.body}</Box> : null}</Alert>)}
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)}><Tab label={tr('searchTheCatalogue')} /><Tab label={tr('myBooksAndRequests', { v0: active.length + waiting.length })} /></Tabs>
        {tab === 0 && <>
          <CatalogSearch f={f} onChange={setF} options={options.data} />{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
          {data && <>{!data.rows.length && <Note>{tr('thereAreNoResults')}</Note>}<Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            {data.rows.map((i) => <Card key={i.id} sx={{ p: 2, display: 'flex', gap: 1.75 }}><Cover id={i.cover} title={i.title} width={60} /><Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 0.75, alignContent: 'start' }}>
              <Typography component="h2" sx={{ fontWeight: 800, fontSize: 15.5 }}>{i.title}</Typography><Note>{[describe(i), i.category].filter(Boolean).join(' — ')}</Note>
              <Bar><Availability i={i} />{!i.isDigital && (i.callNumber || i.location) && <Note>{[i.callNumber, i.location].filter(Boolean).join(' — ')}</Note>}</Bar>
              <DigitalLinks i={i} /><Bar>{order(i)}<Button size="small" onClick={() => setOpen(i.id)}>{tr('details')}</Button></Bar>
            </Box></Card>)}
          </Box><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
        </>}
        {tab === 1 && (!me ? (mine.err ? <Alert inline severity="error">{mine.err}</Alert> : <Busy />) : <>
          {me.reasons.length > 0 && <Alert inline severity="warning">{tr('youCannotBorrowANewBook', { reasons: joinList(me.reasons) })}</Alert>}
          <Block title={tr('myLoans')}><Note>{tr('theLoanPeriodIsDaysUp', { days: me.policy.days, max: me.policy.max, v2: [tr('notAvailable'), tr('once'), tr('twice')][me.policy.maxRenewals] ?? tr('upToTimes', { maxRenewals: me.policy.maxRenewals }) })}</Note><Grid heads={[tr('book'), tr('loan3'), tr('returnDate'), tr('status'), '']} count={me.loans.length} empty={tr('thereAreNoLoans')}>
            {me.loans.map((l) => <tr key={l.id}><td><b>{l.title}</b></td><td>{l.loanedOn}</td><td>{l.dueOn}{l.renewals > 0 && <Note>{tr('renewed', { renewals: l.renewals })}</Note>}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} /></td><td>{l.status === 'ACTIVE' && (l.asked ? <Note>{tr('theExtensionRequestIsInProgress')}</Note> : me.policy.selfRenew && !l.late && l.renewals < me.policy.maxRenewals ? <Button size="small" variant="outlined" onClick={() => void act(() => call('post', `/library/mine/loans/${l.id}/renew`), tr('theLoanWasExtended'))}>{tr('extend')}</Button> : <Button size="small" onClick={() => setAsk({ url: `/library/mine/loans/${l.id}/extend`, title: tr('requestToExtend', { title: l.title }), label: tr('extensionReason'), ok: tr('theExtensionRequestWasSentTo') })}>{tr('requestAnExtension')}</Button>)}</td></tr>)}
          </Grid></Block>
          <Block title={tr('myReservationsAndRequests')}><Grid heads={[tr('item'), tr('request'), tr('date'), tr('status'), '']} count={me.requests.length} empty={tr('thereAreNoRequests')}>{me.requests.map((r) => <tr key={r.id}><td><b>{r.title}</b></td><td>{REQUEST_KIND[r.kind]}</td><td>{r.on}</td><td><Tag of={r.status} map={REQUEST_STATE} />{r.status === 'READY' && <Note>{tr('until3', { holdUntil: r.holdUntil })}</Note>}{r.accessUntil && <Note>{tr('accessUntil', { accessUntil: r.accessUntil })}</Note>}{r.reply && <Note>{r.reply}</Note>}</td><td>{['PENDING', 'READY'].includes(r.status) && <Button size="small" color="error" onClick={() => void cancel(r.id, r.title)}>{tc('cancel')}</Button>}</td></tr>)}</Grid></Block>
        </>)}
      </Box>
      {open && <ItemDialog id={open} base="/library/catalog" onClose={() => setOpen(null)}>{(i) => <Bar>{order(i)}</Bar>}</ItemDialog>}
      {ask && <FormDialog title={ask.title} saveLabel={tr('send')} initial={{}} fields={[{ key: 'note', label: ask.label, type: 'area', help: tr('optional') }]} onClose={() => setAsk(null)} onSave={async (v) => { await call('post', ask.url, v); fb.setOk(ask.ok); done(); }} />}
    </Box>
  );
}
