import { joinList } from '../../i18n';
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
    if (active.some((l) => l.itemId === i.id)) return <Note>معار لك حالياً</Note>; const r = waiting.find((x) => x.itemId === i.id && x.kind !== 'RENEW'); if (r) return <Note>{r.status === 'READY' ? `محفوظ لك حتى ${r.holdUntil}` : 'طلبك قيد المعالجة'}</Note>;
    if (i.isDigital) return i.locked && <Button size="small" variant="contained" onClick={() => setAsk({ url: `/library/mine/requests/${i.id}`, title: `طلب الوصول إلى «${i.title}»`, label: 'سبب الطلب', ok: 'أُرسل الطلب. يصلك إشعار عند الموافقة.' })}>طلب الوصول</Button>;
    return i.lendable && i.copies > 0 && <Button size="small" variant="contained" onClick={() => void act(() => call('post', `/library/mine/requests/${i.id}`), i.available ? 'أُرسل الطلب. يصلك إشعار عندما يجهز الكتاب للاستلام.' : 'سُجّل حجزك. يصلك إشعار عند توفر نسخة.')}>{i.available ? 'طلب استعارة' : 'حجز'}</Button>;
  };
  const cancel = async (id: string, title: string) => { if (await sure({ title: `إلغاء طلب «${title}»؟`, label: 'إلغاء الطلب', danger: true })) await act(() => call('delete', `/library/mine/requests/${id}`), 'أُلغي الطلب.'); };
  return (
    <Box>
      <PageHead icon={<LocalLibraryRoundedIcon />} title="المكتبة" note="تصفح الكتب والمواد الرقمية واطلب الاستعارة" />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {fb.node}{node}{active.some((l) => l.late) && <Alert inline severity="warning">لديك كتاب تجاوز موعد إعادته. أعده إلى المكتبة.</Alert>}{ready.map((r) => <Alert key={r.id} inline severity="success">«{r.title}» جاهز للاستلام من المكتبة حتى {r.holdUntil}.</Alert>)}
        {me?.notices.map((n) => <Alert key={n.id} inline severity="info"><b>{n.title}</b>{n.kind === 'EVENT' ? ` — ${[n.on, n.time, n.place].filter(Boolean).join(' — ')}` : ''}{n.body ? <Box component="span" sx={{ display: 'block' }}>{n.body}</Box> : null}</Alert>)}
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)}><Tab label="البحث في الفهرس" /><Tab label={`كتبي وطلباتي (${active.length + waiting.length})`} /></Tabs>
        {tab === 0 && <>
          <CatalogSearch f={f} onChange={setF} options={options.data} />{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
          {data && <>{!data.rows.length && <Note>لا توجد نتائج.</Note>}<Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            {data.rows.map((i) => <Card key={i.id} sx={{ p: 2, display: 'flex', gap: 1.75 }}><Cover id={i.cover} title={i.title} width={60} /><Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 0.75, alignContent: 'start' }}>
              <Typography component="h2" sx={{ fontWeight: 800, fontSize: 15.5 }}>{i.title}</Typography><Note>{[describe(i), i.category].filter(Boolean).join(' — ')}</Note>
              <Bar><Availability i={i} />{!i.isDigital && (i.callNumber || i.location) && <Note>{[i.callNumber, i.location].filter(Boolean).join(' — ')}</Note>}</Bar>
              <DigitalLinks i={i} /><Bar>{order(i)}<Button size="small" onClick={() => setOpen(i.id)}>التفاصيل</Button></Bar>
            </Box></Card>)}
          </Box><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
        </>}
        {tab === 1 && (!me ? (mine.err ? <Alert inline severity="error">{mine.err}</Alert> : <Busy />) : <>
          {me.reasons.length > 0 && <Alert inline severity="warning">لا يمكنك استعارة كتاب جديد الآن: {joinList(me.reasons)}.</Alert>}
          <Block title="إعاراتي"><Note>مدة الإعارة {me.policy.days} يوماً، وحتى {me.policy.max} كتب معاً، والتجديد {['غير متاح', 'مرة واحدة', 'مرتين'][me.policy.maxRenewals] ?? `حتى ${me.policy.maxRenewals} مرات`}.</Note><Grid heads={['الكتاب', 'الإعارة', 'موعد الإعادة', 'الحالة', '']} count={me.loans.length} empty="لا توجد إعارات.">
            {me.loans.map((l) => <tr key={l.id}><td><b>{l.title}</b></td><td>{l.loanedOn}</td><td>{l.dueOn}{l.renewals > 0 && <Note>مُدّد {l.renewals}</Note>}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} /></td><td>{l.status === 'ACTIVE' && (l.asked ? <Note>طلب التمديد قيد المعالجة</Note> : me.policy.selfRenew && !l.late && l.renewals < me.policy.maxRenewals ? <Button size="small" variant="outlined" onClick={() => void act(() => call('post', `/library/mine/loans/${l.id}/renew`), 'مُدّدت الإعارة.')}>تمديد</Button> : <Button size="small" onClick={() => setAsk({ url: `/library/mine/loans/${l.id}/extend`, title: `طلب تمديد «${l.title}»`, label: 'سبب التمديد', ok: 'أُرسل طلب التمديد إلى المكتبة.' })}>طلب تمديد</Button>)}</td></tr>)}
          </Grid></Block>
          <Block title="حجوزاتي وطلباتي"><Grid heads={['المادة', 'الطلب', 'التاريخ', 'الحالة', '']} count={me.requests.length} empty="لا توجد طلبات.">{me.requests.map((r) => <tr key={r.id}><td><b>{r.title}</b></td><td>{REQUEST_KIND[r.kind]}</td><td>{r.on}</td><td><Tag of={r.status} map={REQUEST_STATE} />{r.status === 'READY' && <Note>حتى {r.holdUntil}</Note>}{r.accessUntil && <Note>الوصول حتى {r.accessUntil}</Note>}{r.reply && <Note>{r.reply}</Note>}</td><td>{['PENDING', 'READY'].includes(r.status) && <Button size="small" color="error" onClick={() => void cancel(r.id, r.title)}>إلغاء</Button>}</td></tr>)}</Grid></Block>
        </>)}
      </Box>
      {open && <ItemDialog id={open} base="/library/catalog" onClose={() => setOpen(null)}>{(i) => <Bar>{order(i)}</Bar>}</ItemDialog>}
      {ask && <FormDialog title={ask.title} saveLabel="إرسال" initial={{}} fields={[{ key: 'note', label: ask.label, type: 'area', help: 'اختياري' }]} onClose={() => setAsk(null)} onSave={async (v) => { await call('post', ask.url, v); fb.setOk(ask.ok); done(); }} />}
    </Box>
  );
}
