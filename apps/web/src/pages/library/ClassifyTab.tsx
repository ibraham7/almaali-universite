import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Tab, Tabs } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { call, useApi } from '../../api/useApi';
import type { Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import type { Category } from './libraryApi';

const LISTS: Array<[string, string, string]> = [['CATEGORY', tr('classifications'), tr('classification')], ['AUTHOR', tr('authors'), tr('author')], ['PUBLISHER', tr('publishers'), tr('publisher')], ['KEYWORD', tr('keywords'), tr('keyword')], ['SHELF', tr('shelfLocations'), tr('shelf')]];
export default function ClassifyTab() {
  const [tab, setTab] = useState('CATEGORY'); const cur = LISTS.find(([k]) => k === tab)!;
  return <Box sx={{ display: 'grid', gap: 2 }}><Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable">{LISTS.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs>{tab === 'CATEGORY' ? <Categories /> : <Terms key={tab} kind={tab} title={cur[1]} one={cur[2]} />}</Box>;
}

function Categories() {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data, err, reload } = useApi<Category[]>('/library/categories'); const [form, setForm] = useState<Values | null>(null);
  const del = async (c: Category) => { if (await sure({ title: tr('deleteClassification', { nameAr: tTerm(c.nameAr) }), label: tc('delete'), danger: true }) && (await fb.run(() => call('delete', `/library/categories/${c.id}`), tr('theClassificationWasDeleted')))) reload(); };
  const row = (c: Category, sub: boolean) => <tr key={c.id}><td>{sub ? <Box sx={{ paddingInlineStart: 3 }}>↲ {tTerm(c.nameAr)}</Box> : <b>{tTerm(c.nameAr)}</b>}</td><td>{c.code ?? '—'}</td><td>{c.items}</td><td><Bar><Button size="small" onClick={() => setForm({ ...c })}>{tr('edit')}</Button>{!sub && <Button size="small" onClick={() => setForm({ parentId: c.id })}>{tr('addASubClassification')}</Button>}{!c.items && !c.children?.length && <Button size="small" color="error" onClick={() => void del(c)}>{tc('delete')}</Button>}</Bar></td></tr>;
  return (
    <Block title={tr('mainAndSubClassifications')} action={<><Button size="small" variant="contained" onClick={() => setForm({})}>{tr('mainClassification')}</Button><Export title={tr('libraryClassifications')} heads={[tr('classification2'), tr('subClassification'), tr('code'), tr('items')]} rows={() => (data ?? []).flatMap((c) => [[c.nameAr, '', c.code ?? '', c.items], ...c.children.map((x) => [c.nameAr, x.nameAr, x.code ?? '', x.items])])} /></>}>
      {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <Grid heads={[tr('classification2'), tr('code'), tr('items'), '']} count={data.length} empty={tr('thereAreNoClassifications')}>{data.flatMap((c) => [row(c, false), ...c.children.map((x) => row(x, true))])}</Grid>}
      {form && <FormDialog title={form.id ? tr('editAClassification') : form.parentId ? tr('subClassification2') : tr('mainClassification')} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/library/categories${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk(tr('theClassificationWasSaved')); reload(); }} fields={[{ key: 'nameAr', label: tr('name') }, { key: 'code', label: tr('code'), help: tr('suchAs370ForEducation') }, { key: 'parentId', label: tr('under'), type: 'select', none: tr('mainClassification'), options: (data ?? []).filter((c) => c.id !== form.id).map((c) => [c.id, tTerm(c.nameAr)]) }]} />}
    </Block>
  );
}

function Terms({ kind, title, one }: { kind: string; title: string; one: string }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data, err, reload } = useApi<Array<{ nameAr: string; note: string | null; items: number }>>(`/library/terms/${kind}`); const [q, setQ] = useState(''); const [form, setForm] = useState<Values | null>(null); const all = (data ?? []).filter((t) => t.nameAr.includes(q)); const rows = all.slice(0, 300);
  return (
    <Block title={title} action={<><Button size="small" variant="contained" onClick={() => setForm({})}>{tr('add', { one })}</Button><Export title={title} heads={[tr('name'), tr('items'), tr('note')]} rows={() => all.map((t) => [t.nameAr, t.items, t.note ?? ''])} /></>}>
      {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}<Bar><Search label={tr('searchByName')} onChange={setQ} /><Note>{tr('changingANameCorrectsItIn')}</Note></Bar>{!data && !err && <Busy />}
      {data && <Grid heads={[tr('name'), tr('items'), tr('note'), '']} count={rows.length}>{rows.map((t) => <tr key={t.nameAr}><td><b>{tTerm(t.nameAr)}</b></td><td>{t.items}</td><td>{t.note ?? '—'}</td><td><Bar><Button size="small" onClick={() => setForm({ ...t, old: t.nameAr })}>{tr('edit')}</Button>{!t.items && <Button size="small" color="error" onClick={() => void (async () => { if (await sure({ title: tr('delete', { nameAr: tTerm(t.nameAr) }), label: tc('delete'), danger: true }) && (await fb.run(() => call('post', `/library/terms/${kind}/remove`, { nameAr: t.nameAr }), tr('deleted')))) reload(); })()}>{tc('delete')}</Button>}</Bar></td></tr>)}</Grid>}
      {all.length > rows.length && <Note>{tr('showingTheFirstOfUseSearch', { count: rows.length, count1: all.length })}</Note>}
      {form && <FormDialog title={form.old ? tr('edit2', { old: String(form.old) }) : tr('add', { one })} initial={form} onClose={() => setForm(null)} onSave={async (v) => { const r = await call<{ changed: number }>('post', `/library/terms/${kind}`, { ...v, old: form.old }); fb.setOk(r.changed ? tr('savedAndUpdatedInItem', { count: r.changed }) : tr('saved')); reload(); }} fields={[{ key: 'nameAr', label: tr('name'), full: true }, { key: 'note', label: tr('note'), full: true }]} />}
    </Block>
  );
}
