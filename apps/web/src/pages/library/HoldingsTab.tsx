import { joinList } from '../../i18n';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import Attachments from '../../components/Attachments';
import { useConfirm } from '../../components/useConfirm';
import { apiClient } from '../../api/client';
import { allRows, call, useApi } from '../../api/useApi';
import { query, type Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search, type Field } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { Availability, CopiesGrid, CopyMoves, Cover, ItemInfo } from './LibraryKit';
import { categoryChoices, COPY_STATE, describe, KIND, pairs, type Copy, type ItemDetail, type ItemPage, type Options } from './libraryApi';

const TABS: Array<[string, string]> = [['', 'الكل'], ['BOOK', 'الكتب'], ['REFERENCE', 'المراجع'], ['THESIS', 'الرسائل والأطروحات'], ['RESEARCH', 'الأبحاث'], ['PERIODICAL', 'الدوريات'], ['DIGITAL', 'المواد الرقمية']];
const itemFields = (o: Options | null): Field[] => { const l = (x?: string[]): Array<[string, string]> => (x ?? []).map((v) => [v, v]); return [
  { key: 'title', label: 'العنوان', full: true }, { key: 'kind', label: 'النوع', type: 'select', none: null, options: pairs(KIND) }, { key: 'categoryId', label: 'التصنيف', type: 'select', options: categoryChoices(o) }, { key: 'year', label: 'سنة النشر', type: 'number' },
  { key: 'author', label: 'المؤلفون', type: 'tags', options: l(o?.authors), full: true }, { key: 'publisher', label: 'الناشر', type: 'suggest', options: l(o?.publishers) }, { key: 'isbn', label: 'رقم ISBN' }, { key: 'isDigital', label: 'مادة رقمية (رابط أو ملف)', type: 'bool' },
  { key: 'keywords', label: 'الكلمات المفتاحية', type: 'tags', options: l(o?.keywords), full: true },
  { key: 'copies', label: 'عدد النسخ', type: 'number', show: (v) => !v.isDigital && !v.id, help: 'تأخذ كل نسخة رقماً خاصاً' }, { key: 'callNumber', label: 'رقم التصنيف', show: (v) => !v.isDigital }, { key: 'location', label: 'الرف', type: 'suggest', options: l(o?.shelves), show: (v) => !v.isDigital }, { key: 'lendable', label: 'تُعار خارج المكتبة', type: 'bool', show: (v) => !v.isDigital },
  { key: 'url', label: 'الرابط', show: (v) => Boolean(v.isDigital), help: 'يبدأ بـ https، أو أرفق ملفاً بعد الحفظ' }, { key: 'access', label: 'الوصول', type: 'select', none: null, options: [['OPEN', 'مفتوح لكل المستخدمين'], ['REQUEST', 'بطلب توافق عليه المكتبة']], show: (v) => Boolean(v.isDigital) },
  { key: 'summary', label: 'نبذة', type: 'area' }, { key: 'isActive', label: 'ظاهر في الفهرس', type: 'bool' },
]; };

export default function HoldingsTab() {
  const [params] = useSearchParams(); const fb = useFeedback(); const [f, setF] = useState({ tab: params.get('digital') ? 'DIGITAL' : '', search: '', category: '', status: '', page: 1 });
  const options = useApi<Options>('/library/catalog/options'); const [form, setForm] = useState<Values | null>(params.get('new') ? { kind: 'BOOK', copies: 1, isActive: true, lendable: true, access: 'OPEN' } : null); const [open, setOpen] = useState<string | null>(null);
  const q = { search: f.search, category: f.category, status: f.status, ...(f.tab === 'DIGITAL' ? { digital: '1' } : { kind: f.tab }) }; const { data, err, reload } = useApi<ItemPage>(`/library/items${query({ ...q, page: f.page })}`); const done = () => { reload(); options.reload(); };
  return (
    <Block action={<><Box sx={{ flex: 1 }}><Tabs value={f.tab} onChange={(_, tab: string) => setF({ ...f, tab, page: 1 })} variant="scrollable">{TABS.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs></Box><Button size="small" variant="contained" onClick={() => setForm({ kind: KIND[f.tab] ? f.tab : 'BOOK', isDigital: f.tab === 'DIGITAL', copies: 1, isActive: true, lendable: true, access: 'OPEN' })}>إضافة مادة</Button></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Search label="بحث بالعنوان أو المؤلف أو الرقم" onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Pick label="التصنيف" value={f.category} onChange={(category) => setF({ ...f, category, page: 1 })} options={categoryChoices(options.data)} /><Pick label="الظهور" value={f.status} onChange={(status) => setF({ ...f, status, page: 1 })} options={[['ACTIVE', 'ظاهر في الفهرس'], ['HIDDEN', 'مخفي']]} />
        <Export title="مقتنيات المكتبة" heads={['العنوان', 'المؤلف', 'النوع', 'التصنيف', 'رقم التصنيف', 'الرف', 'النسخ', 'المتاح']} rows={async () => (await allRows<ItemPage['rows'][number]>((page) => `/library/items${query({ ...q, page })}`)).map((i) => [i.title, i.author ?? '', KIND[i.kind], i.category ?? '', i.callNumber ?? '', i.location ?? '', i.isDigital ? 'رقمي' : i.copies, i.isDigital ? '' : i.available])} /></Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={['المادة', 'التصنيف', 'المكان', 'التوفر', '']} count={data.rows.length} empty="لا توجد مواد.">
        {data.rows.map((i) => <tr key={i.id}><td><Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}><Cover id={i.cover} title={i.title} width={32} /><Box><b>{i.title}</b><Note>{describe(i)}{i.isActive ? '' : ' — مخفي'}</Note></Box></Box></td><td>{i.category ?? '—'}</td><td>{[i.callNumber, i.location].filter(Boolean).join(' — ') || '—'}</td><td><Availability i={i} />{(i.damaged > 0 || i.missing > 0) && <Note>{joinList([i.damaged ? `تالف ${i.damaged}` : '', i.missing ? `مفقود ${i.missing}` : ''].filter(Boolean))}</Note>}</td><td><Bar><Button size="small" variant="outlined" onClick={() => setOpen(i.id)}>{i.isDigital ? 'التفاصيل' : 'التفاصيل والنسخ'}</Button><Button size="small" onClick={() => setForm({ ...i })}>تعديل</Button></Bar></td></tr>)}
      </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {form && options.data && <FormDialog wide title={form.id ? 'تعديل مادة' : 'إضافة مادة'} fields={itemFields(options.data)} initial={form} onClose={() => setForm(null)} onSave={async (v) => { const r = await call<{ id: string }>(form.id ? 'put' : 'post', `/library/items${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk('حُفظت المادة.'); done(); if (!form.id) setOpen(r.id); }} />}
      {open && <ItemManager id={open} shelves={options.data?.shelves ?? []} onChange={done} onClose={() => setOpen(null)} />}
    </Block>
  );
}

// نافذة المادة: بياناتها وغلافها وملفاتها ونسخها.
function ItemManager({ id, shelves, onChange, onClose }: { id: string; shelves: string[]; onChange: () => void; onClose: () => void }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const cover = useRef<HTMLInputElement>(null); const { data: i, err, reload } = useApi<ItemDetail>(`/library/items/${id}`); const [add, setAdd] = useState(false); const [edit, setEdit] = useState<Copy | null>(null); const [moves, setMoves] = useState<string | null>(null); const done = () => { reload(); onChange(); };
  const pick = async (f?: File) => { if (f && (await fb.run(async () => { const d = new FormData(); d.append('file', f); await apiClient.post(`/library/items/${id}/cover`, d, { headers: { 'Content-Type': 'multipart/form-data' } }); }, 'حُفظ الغلاف.'))) done(); if (cover.current) cover.current.value = ''; };
  const remove = async () => { if (i && (await sure({ title: `حذف «${i.title}»؟`, text: 'تُحذف المادة ونسخها نهائياً. متاح فقط لمادة أُضيفت خطأً ولم تُعَر أو تُطلب.', label: 'حذف', danger: true })) && (await fb.run(() => call('delete', `/library/items/${id}`)))) { onChange(); onClose(); } };
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>{i?.title ?? 'المادة'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}{!i && !err && <Busy />}
        {i && <>
          <ItemInfo i={i} />
          <Bar><input ref={cover} type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={(e) => void pick(e.target.files?.[0])} /><Button size="small" variant="outlined" onClick={() => cover.current?.click()}>{i.cover ? 'تغيير صورة الغلاف' : 'إضافة صورة الغلاف'}</Button>{!i.isDigital && <Button size="small" variant="contained" onClick={() => setAdd(true)}>إضافة نسخ</Button>}<Button size="small" color="error" onClick={() => void remove()}>حذف المادة</Button></Bar>
          {!i.isDigital && <><Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>النسخ ({i.copyList.length})</Typography><CopiesGrid staff list={i.copyList} action={(c) => <Bar><Button size="small" onClick={() => setEdit(c)}>تعديل</Button><Button size="small" onClick={() => setMoves(c.id)}>الحركة</Button></Bar>} /></>}
          {i.isDigital && <><Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>الملفات</Typography><Attachments files={i.files} base="/library/files" uploadUrl={`/library/items/${i.id}/files`} canEdit onChange={done} /><Note>{i.access === 'REQUEST' ? 'لا يفتحها إلا من وافقت المكتبة على طلبه.' : 'يستطيع كل مستخدم مسجَّل تنزيلها.'} ارفع ما تملك الجامعة حق نشره فقط.</Note></>}
        </>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions>
      {add && <FormDialog title="إضافة نسخ" saveLabel="إضافة" initial={{ count: 1 }} fields={[{ key: 'count', label: 'عدد النسخ', type: 'number' }, { key: 'shelf', label: 'الرف', type: 'suggest', options: shelves.map((s) => [s, s]), help: 'اتركه فارغاً لرف المادة نفسه' }]} onClose={() => setAdd(false)} onSave={async (v) => { const r = await call<{ added: number; offered: string[] }>('post', `/library/items/${id}/copies`, v); fb.setOk(`أُضيفت ${r.added} نسخة.${r.offered.length ? ` حُفظ منها لحجوزات: ${joinList(r.offered)}.` : ''}`); done(); }} />}
      {edit && <CopyForm copy={edit} shelves={shelves} onClose={() => setEdit(null)} onSaved={(m) => { fb.setOk(m); done(); }} />}
      {moves && <CopyMoves id={moves} onClose={() => setMoves(null)} />}
    </Dialog>
  );
}
export function CopyForm({ copy, shelves, onClose, onSaved }: { copy: Copy; shelves: string[]; onClose: () => void; onSaved: (m: string) => void }) {
  const busy = ['LOANED', 'HELD'].includes(copy.status);
  return <FormDialog title={`النسخة ${copy.no}`} initial={{ ...copy, shelf: copy.ownShelf }} note={busy ? `النسخة ${COPY_STATE[copy.status][0]}، وتتغيّر حالتها من الإعارة والحجز.` : undefined} onClose={onClose}
    fields={[{ key: 'barcode', label: 'الباركود' }, { key: 'shelf', label: 'الرف', type: 'suggest', options: shelves.map((s) => [s, s]), help: 'اتركه فارغاً لرف المادة نفسه' }, ...(busy ? [] : [{ key: 'status', label: 'الحالة', type: 'select' as const, none: null, options: ['AVAILABLE', 'DAMAGED', 'MISSING', 'WITHDRAWN'].map((k) => [k, COPY_STATE[k][0]] as [string, string]) }]), { key: 'note', label: 'ملاحظة', type: 'area' }]}
    onSave={async (v) => { const r = await call<{ offered: string | null }>('put', `/library/copies/${copy.id}`, v); onSaved(r.offered ? `حُفظت النسخة، وصارت محجوزة لـ ${r.offered}.` : 'حُفظت النسخة.'); }} />;
}
