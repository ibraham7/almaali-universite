import { useState } from 'react';
import { Box, Button, Card, Chip, Link, Tab, Tabs, Typography } from '@mui/material';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import Alert from '../../components/FeedbackAlert';
import { download } from '../../api/download';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { KIND, LOAN_STATE, REQUEST_STATE, stateOf, type ItemPage, type Loan, type Policy } from './libraryApi';

interface Mine { policy: Policy; loans: Loan[]; requests: Array<{ id: string; itemId: string; title: string; status: string; reply: string | null; on: string }> }

// المكتبة للقارئ (طالب أو موظف): تصفح الفهرس والمواد الرقمية وطلب الاستعارة ومتابعة إعاراته.
export default function MyLibraryPage() {
  const fb = useFeedback(); const [tab, setTab] = useState(0); const [f, setF] = useState({ search: '', category: '', digital: '', page: 1 });
  const { data, err, reload } = useApi<ItemPage>(`/library/catalog${query(f)}`); const mine = useApi<Mine>('/library/mine'); const me = mine.data;
  const act = async (fn: () => Promise<unknown>, ok: string) => { if (await fb.run(fn, ok)) { reload(); mine.reload(); } };
  const active = me?.loans.filter((l) => l.status === 'ACTIVE') ?? [];
  return (
    <Box>
      <PageHead icon={<LocalLibraryRoundedIcon />} title="المكتبة" note="تصفح الكتب والمواد الرقمية واطلب الاستعارة" />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {fb.node}{active.some((l) => l.late) && <Alert inline severity="warning">لديك كتاب تجاوز موعد إعادته. أعده إلى المكتبة.</Alert>}
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)}><Tab label="الفهرس" /><Tab label={`كتبي وطلباتي (${active.length})`} /></Tabs>
        {tab === 0 && <>
          <Bar><Search label="بحث بالعنوان أو المؤلف" onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Pick label="التصنيف" value={f.category} onChange={(category) => setF({ ...f, category, page: 1 })} options={(data?.categories ?? []).map((c) => [c, c])} /><Pick label="الشكل" value={f.digital} onChange={(digital) => setF({ ...f, digital, page: 1 })} options={[['0', 'ورقي'], ['1', 'رقمي']]} /></Bar>
          {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
          {data && <><Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            {data.rows.map((i) => {
              const asked = me?.requests.some((r) => r.itemId === i.id && r.status === 'PENDING'); const has = active.some((l) => l.itemId === i.id);
              return (
                <Card key={i.id} sx={{ p: 2, display: 'grid', gap: 0.75, alignContent: 'start' }}>
                  <Typography component="h2" sx={{ fontWeight: 800, fontSize: 15.5 }}>{i.title}</Typography><Note>{[KIND[i.kind], i.author, i.publisher, i.year, i.category].filter(Boolean).join(' — ')}</Note>
                  {i.summary && <Typography sx={{ fontSize: 13.5, whiteSpace: 'pre-line' }}>{i.summary}</Typography>}
                  <Bar>
                    {i.isDigital ? <Chip size="small" color="info" label="مادة رقمية" /> : <Chip size="small" color={i.available ? 'success' : 'default'} label={i.available ? `متاح ${i.available} نسخة` : 'كل النسخ معارة'} />}
                    {!i.isDigital && (i.callNumber || i.location) && <Note>{[i.callNumber, i.location].filter(Boolean).join(' — ')}</Note>}
                  </Bar>
                  <Bar>
                    {i.url && <Button size="small" variant="outlined" component={Link} href={i.url} target="_blank" rel="noopener noreferrer">فتح الرابط</Button>}
                    {i.files.map((x) => <Button key={x.id} size="small" variant="outlined" onClick={() => void fb.run(() => download(`/library/files/${x.id}`, x.fileName))}>تنزيل {x.fileName}</Button>)}
                    {!i.isDigital && (has ? <Note>معار لك حالياً</Note> : asked ? <Note>طلبك قيد المعالجة</Note> : <Button size="small" variant="contained" onClick={() => void act(() => call('post', `/library/mine/requests/${i.id}`), i.available ? 'أُرسل الطلب. راجع المكتبة لاستلام الكتاب.' : 'أُرسل الطلب. يصلك إشعار عند توفر نسخة.')}>طلب استعارة</Button>)}
                  </Bar>
                </Card>
              );
            })}
          </Box>{!data.rows.length && <Alert inline severity="info">لا توجد مواد مطابقة.</Alert>}<Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
        </>}
        {tab === 1 && me && <>
          <Block title="كتبي"><Grid heads={['الكتاب', 'الإعارة', 'موعد الإعادة', 'الحالة', '']} count={me.loans.length} empty="لم تستعر كتباً بعد.">{me.loans.map((l) => <tr key={l.id}><td><b>{l.title}</b></td><td>{l.loanedOn}</td><td>{l.dueOn}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} /></td><td>{l.status === 'ACTIVE' && !l.late && l.renewals < me.policy.maxRenewals && <Button size="small" onClick={() => void act(() => call('post', `/library/mine/loans/${l.id}/renew`), 'مُدّدت الإعارة.')}>تمديد</Button>}</td></tr>)}</Grid></Block>
          <Block title="طلباتي"><Grid heads={['الكتاب', 'التاريخ', 'الحالة', '']} count={me.requests.length} empty="لا توجد طلبات.">{me.requests.map((r) => <tr key={r.id}><td><b>{r.title}</b>{r.reply && <Note>{r.reply}</Note>}</td><td>{r.on}</td><td><Tag of={r.status} map={REQUEST_STATE} /></td><td>{r.status === 'PENDING' && <Button size="small" color="error" onClick={() => void act(() => call('delete', `/library/mine/requests/${r.id}`), 'أُلغي الطلب.')}>إلغاء</Button>}</td></tr>)}</Grid></Block>
          <Note>مدة الإعارة: {me.policy.studentDays} يوماً للطالب و{me.policy.staffDays} للموظف، وحتى {me.policy.maxLoans} كتب معاً.</Note>
        </>}
      </Box>
    </Box>
  );
}
