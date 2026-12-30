import { useState } from 'react';
import { Box, Button, Tab, Tabs } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import type { Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import type { Category } from './libraryApi';

const LISTS: Array<[string, string, string]> = [['CATEGORY', 'التصنيفات', 'تصنيف'], ['AUTHOR', 'المؤلفون', 'مؤلف'], ['PUBLISHER', 'الناشرون', 'ناشر'], ['KEYWORD', 'الكلمات المفتاحية', 'كلمة مفتاحية'], ['SHELF', 'مواقع الرفوف', 'رف']];
export default function ClassifyTab() {
  const [tab, setTab] = useState('CATEGORY'); const cur = LISTS.find(([k]) => k === tab)!;
  return <Box sx={{ display: 'grid', gap: 2 }}><Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable">{LISTS.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs>{tab === 'CATEGORY' ? <Categories /> : <Terms key={tab} kind={tab} title={cur[1]} one={cur[2]} />}</Box>;
}

function Categories() {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data, err, reload } = useApi<Category[]>('/library/categories'); const [form, setForm] = useState<Values | null>(null);
  const del = async (c: Category) => { if (await sure({ title: `حذف تصنيف «${c.nameAr}»؟`, label: 'حذف', danger: true }) && (await fb.run(() => call('delete', `/library/categories/${c.id}`), 'حُذف التصنيف.'))) reload(); };
  const row = (c: Category, sub: boolean) => <tr key={c.id}><td>{sub ? <Box sx={{ paddingInlineStart: 3 }}>↲ {c.nameAr}</Box> : <b>{c.nameAr}</b>}</td><td>{c.code ?? '—'}</td><td>{c.items}</td><td><Bar><Button size="small" onClick={() => setForm({ ...c })}>تعديل</Button>{!sub && <Button size="small" onClick={() => setForm({ parentId: c.id })}>إضافة فرعي</Button>}{!c.items && !c.children?.length && <Button size="small" color="error" onClick={() => void del(c)}>حذف</Button>}</Bar></td></tr>;
  return (
    <Block title="التصنيفات الرئيسية والفرعية" action={<><Button size="small" variant="contained" onClick={() => setForm({})}>تصنيف رئيسي</Button><Export title="تصنيفات المكتبة" heads={['التصنيف', 'الفرعي', 'الرمز', 'المواد']} rows={() => (data ?? []).flatMap((c) => [[c.nameAr, '', c.code ?? '', c.items], ...c.children.map((x) => [c.nameAr, x.nameAr, x.code ?? '', x.items])])} /></>}>
      {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <Grid heads={['التصنيف', 'الرمز', 'المواد', '']} count={data.length} empty="لا توجد تصنيفات.">{data.flatMap((c) => [row(c, false), ...c.children.map((x) => row(x, true))])}</Grid>}
      {form && <FormDialog title={form.id ? 'تعديل تصنيف' : form.parentId ? 'تصنيف فرعي' : 'تصنيف رئيسي'} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/library/categories${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk('حُفظ التصنيف.'); reload(); }} fields={[{ key: 'nameAr', label: 'الاسم' }, { key: 'code', label: 'الرمز', help: 'مثل 370 للتربية' }, { key: 'parentId', label: 'يتبع لـ', type: 'select', none: 'تصنيف رئيسي', options: (data ?? []).filter((c) => c.id !== form.id).map((c) => [c.id, c.nameAr]) }]} />}
    </Block>
  );
}

function Terms({ kind, title, one }: { kind: string; title: string; one: string }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data, err, reload } = useApi<Array<{ nameAr: string; note: string | null; items: number }>>(`/library/terms/${kind}`); const [q, setQ] = useState(''); const [form, setForm] = useState<Values | null>(null); const all = (data ?? []).filter((t) => t.nameAr.includes(q)); const rows = all.slice(0, 300);
  return (
    <Block title={title} action={<><Button size="small" variant="contained" onClick={() => setForm({})}>إضافة {one}</Button><Export title={title} heads={['الاسم', 'المواد', 'ملاحظة']} rows={() => all.map((t) => [t.nameAr, t.items, t.note ?? ''])} /></>}>
      {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}<Bar><Search label="بحث بالاسم" onChange={setQ} /><Note>تغيير الاسم يصحّحه في كل المواد، وكتابة اسم موجود تدمج الاثنين.</Note></Bar>{!data && !err && <Busy />}
      {data && <Grid heads={['الاسم', 'المواد', 'ملاحظة', '']} count={rows.length}>{rows.map((t) => <tr key={t.nameAr}><td><b>{t.nameAr}</b></td><td>{t.items}</td><td>{t.note ?? '—'}</td><td><Bar><Button size="small" onClick={() => setForm({ ...t, old: t.nameAr })}>تعديل</Button>{!t.items && <Button size="small" color="error" onClick={() => void (async () => { if (await sure({ title: `حذف «${t.nameAr}»؟`, label: 'حذف', danger: true }) && (await fb.run(() => call('post', `/library/terms/${kind}/remove`, { nameAr: t.nameAr }), 'حُذف.'))) reload(); })()}>حذف</Button>}</Bar></td></tr>)}</Grid>}
      {all.length > rows.length && <Note>يظهر أول {rows.length} من {all.length}. استعمل البحث لتضييق القائمة.</Note>}
      {form && <FormDialog title={form.old ? `تعديل «${String(form.old)}»` : `إضافة ${one}`} initial={form} onClose={() => setForm(null)} onSave={async (v) => { const r = await call<{ changed: number }>('post', `/library/terms/${kind}`, { ...v, old: form.old }); fb.setOk(r.changed ? `حُفظ، وعُدّل في ${r.changed} مادة.` : 'حُفظ.'); reload(); }} fields={[{ key: 'nameAr', label: 'الاسم', full: true }, { key: 'note', label: 'ملاحظة', full: true }]} />}
    </Block>
  );
}
