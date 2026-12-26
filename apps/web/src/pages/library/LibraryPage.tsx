import { useState } from 'react';
import { Box, Button, Dialog, DialogContent, DialogTitle, Tab, Tabs } from '@mui/material';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import Alert from '../../components/FeedbackAlert';
import Attachments from '../../components/Attachments';
import { PageHead, Tile, Tiles } from '../../components/PageHead';
import { apiClient } from '../../api/client';
import { allRows, call, useApi } from '../../api/useApi';
import { usePerms } from '../../routes/usePerms';
import { query, type Hit, type Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { KIND, LOAN_STATE, stateOf, type ItemPage, type LoanPage, type Policy } from './libraryApi';

interface Stats { titles: number; copies: number; digital: number; active: number; late: number; requests: number; top: Array<{ title: string; count: number }> }
interface Req { id: string; title: string; callNumber: string | null; location: string | null; borrower: string; borrowerNo: string | null; on: string; available: number }
const findBorrower = async (q: string) => (await apiClient.get<Hit[]>(`/library/borrowers${query({ q })}`)).data;
const findItem = async (q: string): Promise<Hit[]> => (await apiClient.get<ItemPage>(`/library/items${query({ search: q, digital: '0' })}`)).data.rows.filter((i) => i.isActive).map((i) => ({ id: i.id, name: i.title, hint: `${i.author ?? ''} — متاح ${i.available} من ${i.copies}` }));
const ITEM: Field[] = [
  { key: 'title', label: 'العنوان', full: true }, { key: 'author', label: 'المؤلف' }, { key: 'kind', label: 'النوع', type: 'select', none: null, options: Object.entries(KIND) },
  { key: 'isDigital', label: 'مادة رقمية (رابط أو ملف)', type: 'bool' }, { key: 'copies', label: 'عدد النسخ', type: 'number', show: (v) => !v.isDigital },
  { key: 'url', label: 'الرابط', show: (v) => Boolean(v.isDigital), help: 'يبدأ بـ https، أو أرفق ملفاً بعد الحفظ' }, { key: 'category', label: 'التصنيف' }, { key: 'callNumber', label: 'رقم التصنيف', show: (v) => !v.isDigital }, { key: 'location', label: 'الرف', show: (v) => !v.isDigital },
  { key: 'publisher', label: 'الناشر' }, { key: 'year', label: 'سنة النشر', type: 'number' }, { key: 'isbn', label: 'رقم ISBN' }, { key: 'summary', label: 'نبذة', type: 'area' }, { key: 'isActive', label: 'ظاهر في الفهرس', type: 'bool' },
];

export default function LibraryPage() {
  const can = usePerms(); const catalog = can('library.catalog.manage'); const loans = can('library.loans.manage');
  const tabs = [...(loans ? ['الإعارات', 'طلبات الاستعارة'] : []), 'الفهرس', ...(catalog ? ['سياسة الإعارة'] : [])]; const [tab, setTab] = useState(tabs[0]);
  const s = useApi<Stats>('/library/stats'); const d = s.data;
  return (
    <Box>
      <PageHead icon={<LocalLibraryRoundedIcon />} title="إدارة المكتبة" note="الفهرس والمواد الرقمية والإعارة والإرجاع" />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {d && <Tiles><Tile label="العناوين" value={d.titles} /><Tile label="النسخ الورقية" value={d.copies} /><Tile label="مواد رقمية" value={d.digital} /><Tile label="معار حالياً" value={d.active} /><Tile label="متأخر" value={d.late} bad={d.late > 0} /><Tile label="طلبات جديدة" value={d.requests} /></Tiles>}
        <Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable">{tabs.map((t) => <Tab key={t} value={t} label={t} />)}</Tabs>
        {tab === 'الإعارات' && <Loans onChange={s.reload} />}
        {tab === 'طلبات الاستعارة' && <Requests onChange={s.reload} />}
        {tab === 'الفهرس' && <Catalog canEdit={catalog} onChange={s.reload} />}
        {tab === 'سياسة الإعارة' && <PolicyTab />}
        {tab === 'الفهرس' && Boolean(d?.top.length) && <Block title="الأكثر إعارة"><Grid heads={['العنوان', 'مرات الإعارة']} count={d!.top.length}>{d!.top.map((t, i) => <tr key={i}><td>{t.title}</td><td>{t.count}</td></tr>)}</Grid></Block>}
      </Box>
    </Box>
  );
}

function Loans({ onChange }: { onChange: () => void }) {
  const fb = useFeedback(); const [f, setF] = useState({ state: 'ACTIVE', search: '', page: 1 }); const [form, setForm] = useState(false);
  const { data, err, reload } = useApi<LoanPage>(`/library/loans${query(f)}`); const done = () => { reload(); onChange(); };
  const act = async (url: string, body: unknown, ok: string, ask?: string) => { if (ask && !window.confirm(ask)) return; if (await fb.run(() => call('post', url, body), ok)) done(); };
  return (
    <Block title="الإعارات" action={<><Button size="small" variant="contained" onClick={() => setForm(true)}>إعارة كتاب</Button><Button size="small" variant="outlined" onClick={() => void fb.run(async () => { const r = await call<{ sent: number }>('post', '/library/loans/remind'); fb.setOk(r.sent ? `أُرسل ${r.sent} تذكير.` : 'لا يوجد من يحتاج تذكيراً اليوم.'); reload(); })}>تذكير المتأخرين</Button><Export title="إعارات المكتبة" heads={['الكتاب', 'المستعير', 'الرقم', 'تاريخ الإعارة', 'موعد الإعادة', 'الحالة']} rows={async () => (await allRows<LoanPage['rows'][number]>((page) => `/library/loans${query({ ...f, page })}`)).map((l) => [l.title, l.borrower, l.borrowerNo ?? '', l.loanedOn, l.dueOn, LOAN_STATE[stateOf(l)][0]])} /></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Pick label="الحالة" value={f.state} onChange={(state) => setF({ ...f, state, page: 1 })} options={Object.entries(LOAN_STATE).map(([k, v]) => [k, v[0]])} /><Search label="بحث بالكتاب أو المستعير" onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /></Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={['الكتاب', 'المستعير', 'الإعارة', 'موعد الإعادة', 'الحالة', '']} count={data.rows.length} empty="لا توجد إعارات.">
        {data.rows.map((l) => <tr key={l.id}><td><b>{l.title}</b>{l.callNumber && <Note>{l.callNumber}</Note>}</td><td>{l.borrower}<Note>{l.borrowerNo ?? 'موظف'}</Note></td><td>{l.loanedOn}</td><td>{l.dueOn}{l.remindedOn && <Note>ذُكّر {l.remindedOn}</Note>}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} />{l.closedOn && <Note>{l.closedOn}</Note>}</td>
          <td>{l.status === 'ACTIVE' && <Bar><Button size="small" variant="outlined" onClick={() => void act(`/library/loans/${l.id}/close`, {}, 'أُعيد الكتاب.')}>استلام</Button><Button size="small" onClick={() => void act(`/library/loans/${l.id}/renew`, {}, 'مُدّدت الإعارة.')}>تمديد</Button><Button size="small" color="error" onClick={() => void act(`/library/loans/${l.id}/close`, { lost: true }, 'سُجّل الكتاب مفقوداً.', `تسجيل «${l.title}» مفقوداً؟ ينقص عدد النسخ.`)}>مفقود</Button></Bar>}</td></tr>)}
      </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {form && <FormDialog title="إعارة كتاب" initial={{}} saveLabel="إعارة" onClose={() => setForm(false)} onSave={async (v) => { await call('post', '/library/loans', v); fb.setOk('سُجّلت الإعارة.'); done(); }} fields={[{ key: 'borrower', label: 'المستعير (اسم أو رقم جامعي)', type: 'find', find: findBorrower, full: true }, { key: 'itemId', label: 'الكتاب', type: 'find', find: findItem, full: true }, { key: 'dueOn', label: 'موعد الإعادة', type: 'date', help: 'اتركه فارغاً لتُحسب المدة من السياسة' }, { key: 'note', label: 'ملاحظة' }]} />}
    </Block>
  );
}

function Requests({ onChange }: { onChange: () => void }) {
  const fb = useFeedback(); const [no, setNo] = useState<Req | null>(null); const { data, err, reload } = useApi<Req[]>('/library/requests');
  const decide = async (id: string, body: unknown) => { await call('post', `/library/requests/${id}/decide`, body); reload(); onChange(); };
  return (
    <Block title="طلبات الاستعارة">
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <Grid heads={['الكتاب', 'صاحب الطلب', 'التاريخ', 'المتاح', '']} count={data.length} empty="لا توجد طلبات جديدة.">{data.map((r) => <tr key={r.id}><td><b>{r.title}</b><Note>{[r.callNumber, r.location].filter(Boolean).join(' — ')}</Note></td><td>{r.borrower}<Note>{r.borrowerNo ?? 'موظف'}</Note></td><td>{r.on}</td><td>{r.available}</td><td><Bar><Button size="small" variant="contained" disabled={!r.available} onClick={() => void fb.run(() => decide(r.id, { accept: true }), 'سُلّم الكتاب وسُجّلت الإعارة.')}>تسليم</Button><Button size="small" color="error" onClick={() => setNo(r)}>رفض</Button></Bar></td></tr>)}</Grid>}
      {no && <FormDialog title={`رفض طلب «${no.title}»`} fields={[{ key: 'reply', label: 'السبب', type: 'area' }]} initial={{}} saveLabel="رفض" onClose={() => setNo(null)} onSave={(v) => decide(no.id, v)} />}
    </Block>
  );
}

function Catalog({ canEdit, onChange }: { canEdit: boolean; onChange: () => void }) {
  const fb = useFeedback(); const [f, setF] = useState({ search: '', category: '', digital: '', page: 1 }); const [form, setForm] = useState<Values | null>(null); const [filesOf, setFilesOf] = useState<string | null>(null);
  const { data, err, reload } = useApi<ItemPage>(`/library/items${query(f)}`); const open = data?.rows.find((r) => r.id === filesOf);
  return (
    <Block title="الفهرس" action={<>{canEdit && <Button size="small" variant="contained" onClick={() => setForm({ kind: 'BOOK', copies: 1, isActive: true })}>إضافة مادة</Button>}<Export title="فهرس المكتبة" heads={['العنوان', 'المؤلف', 'النوع', 'التصنيف', 'رقم التصنيف', 'الرف', 'النسخ', 'المتاح']} rows={async () => (await allRows<ItemPage['rows'][number]>((page) => `/library/items${query({ ...f, page })}`)).map((i) => [i.title, i.author ?? '', KIND[i.kind], i.category ?? '', i.callNumber ?? '', i.location ?? '', i.isDigital ? 'رقمي' : i.copies, i.isDigital ? '' : i.available])} /></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Search label="بحث بالعنوان أو المؤلف أو الرقم" onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Pick label="التصنيف" value={f.category} onChange={(category) => setF({ ...f, category, page: 1 })} options={(data?.categories ?? []).map((c) => [c, c])} /><Pick label="الشكل" value={f.digital} onChange={(digital) => setF({ ...f, digital, page: 1 })} options={[['0', 'ورقي'], ['1', 'رقمي']]} /></Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={['العنوان', 'التصنيف', 'المكان', 'المتاح', '']} count={data.rows.length} empty="الفهرس فارغ.">
        {data.rows.map((i) => <tr key={i.id}><td><b>{i.title}</b><Note>{[KIND[i.kind], i.author, i.year].filter(Boolean).join(' — ')}{i.isActive ? '' : ' — مخفي'}</Note></td><td>{i.category ?? '—'}</td><td>{[i.callNumber, i.location].filter(Boolean).join(' — ') || '—'}</td><td>{i.isDigital ? 'رقمي' : `${i.available} من ${i.copies}`}</td><td>{canEdit && <Bar><Button size="small" onClick={() => setForm({ ...i })}>تعديل</Button><Button size="small" onClick={() => setFilesOf(i.id)}>الملفات ({i.files.length})</Button></Bar>}</td></tr>)}
      </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {form && <FormDialog wide title={form.id ? 'تعديل مادة' : 'إضافة مادة'} fields={ITEM} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/library/items${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk('حُفظت المادة.'); reload(); onChange(); }} />}
      {open && <Dialog open fullWidth maxWidth="sm" onClose={() => setFilesOf(null)}><DialogTitle sx={{ fontWeight: 800 }}>ملفات «{open.title}»</DialogTitle><DialogContent><Attachments files={open.files} base="/library/files" uploadUrl={`/library/items/${open.id}/files`} canEdit onChange={reload} /><Note>يستطيع كل مستخدم مسجَّل تنزيل هذه الملفات. ارفع ما تملك الجامعة حق نشره فقط.</Note></DialogContent></Dialog>}
    </Block>
  );
}

function PolicyTab() {
  const fb = useFeedback(); const { data, reload } = useApi<Policy>('/library/policy'); const [edit, setEdit] = useState(false);
  if (!data) return <Busy />;
  return (
    <Block title="سياسة الإعارة" action={<Button size="small" variant="contained" onClick={() => setEdit(true)}>تعديل</Button>}>
      {fb.node}<Tiles><Tile label="مدة إعارة الطالب (يوم)" value={data.studentDays} /><Tile label="مدة إعارة الموظف (يوم)" value={data.staffDays} /><Tile label="أقصى عدد كتب معاً" value={data.maxLoans} /><Tile label="مرات التمديد" value={data.maxRenewals} /></Tiles>
      <Note>هذه قيم ابتدائية. عدّلها حسب نظام مكتبة الجامعة.</Note>
      {edit && <FormDialog title="سياسة الإعارة" initial={{ ...data }} onClose={() => setEdit(false)} onSave={async (v) => { await call('put', '/library/policy', v); fb.setOk('حُفظت السياسة.'); reload(); }} fields={[{ key: 'studentDays', label: 'مدة إعارة الطالب (يوم)', type: 'number' }, { key: 'staffDays', label: 'مدة إعارة الموظف (يوم)', type: 'number' }, { key: 'maxLoans', label: 'أقصى عدد كتب معاً', type: 'number' }, { key: 'maxRenewals', label: 'مرات التمديد', type: 'number' }]} />}
    </Block>
  );
}
