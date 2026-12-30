import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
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

const TABS: Array<[string, string]> = [['', tc('all')], ['BOOK', tr('books')], ['REFERENCE', tr('references')], ['THESIS', tr('thesesAndDissertations')], ['RESEARCH', tr('research')], ['PERIODICAL', tr('periodicals')], ['DIGITAL', tr('digitalItems')]];
const itemFields = (o: Options | null): Field[] => { const l = (x?: string[]): Array<[string, string]> => (x ?? []).map((v) => [v, v]); return [
  { key: 'title', label: tr('title'), full: true }, { key: 'kind', label: tr('type'), type: 'select', none: null, options: pairs(KIND) }, { key: 'categoryId', label: tr('classification2'), type: 'select', options: categoryChoices(o) }, { key: 'year', label: tr('publicationYear'), type: 'number' },
  { key: 'author', label: tr('authors'), type: 'tags', options: l(o?.authors), full: true }, { key: 'publisher', label: tr('publisher2'), type: 'suggest', options: l(o?.publishers) }, { key: 'isbn', label: tr('isbn') }, { key: 'isDigital', label: tr('digitalItemLinkOrFile'), type: 'bool' },
  { key: 'keywords', label: tr('keywords'), type: 'tags', options: l(o?.keywords), full: true },
  { key: 'copies', label: tr('numberOfCopies'), type: 'number', show: (v) => !v.isDigital && !v.id, help: tr('eachCopyGetsItsOwnNumber') }, { key: 'callNumber', label: tr('classificationNumber'), show: (v) => !v.isDigital }, { key: 'location', label: tr('shelf2'), type: 'suggest', options: l(o?.shelves), show: (v) => !v.isDigital }, { key: 'lendable', label: tr('canBeBorrowedOutsideTheLibrary'), type: 'bool', show: (v) => !v.isDigital },
  { key: 'url', label: tr('link'), show: (v) => Boolean(v.isDigital), help: tr('startsWithHttpsOrAttachA') }, { key: 'access', label: tr('access'), type: 'select', none: null, options: [['OPEN', tr('openToAllUsers')], ['REQUEST', tr('byARequestTheLibraryApproves')]], show: (v) => Boolean(v.isDigital) },
  { key: 'summary', label: tr('about'), type: 'area' }, { key: 'isActive', label: tr('visibleInTheCatalogue'), type: 'bool' },
]; };

export default function HoldingsTab() {
  const [params] = useSearchParams(); const fb = useFeedback(); const [f, setF] = useState({ tab: params.get('digital') ? 'DIGITAL' : '', search: '', category: '', status: '', page: 1 });
  const options = useApi<Options>('/library/catalog/options'); const [form, setForm] = useState<Values | null>(params.get('new') ? { kind: 'BOOK', copies: 1, isActive: true, lendable: true, access: 'OPEN' } : null); const [open, setOpen] = useState<string | null>(null);
  const q = { search: f.search, category: f.category, status: f.status, ...(f.tab === 'DIGITAL' ? { digital: '1' } : { kind: f.tab }) }; const { data, err, reload } = useApi<ItemPage>(`/library/items${query({ ...q, page: f.page })}`); const done = () => { reload(); options.reload(); };
  return (
    <Block action={<><Box sx={{ flex: 1 }}><Tabs value={f.tab} onChange={(_, tab: string) => setF({ ...f, tab, page: 1 })} variant="scrollable">{TABS.map(([k, l]) => <Tab key={k} value={k} label={l} />)}</Tabs></Box><Button size="small" variant="contained" onClick={() => setForm({ kind: KIND[f.tab] ? f.tab : 'BOOK', isDigital: f.tab === 'DIGITAL', copies: 1, isActive: true, lendable: true, access: 'OPEN' })}>{tr('addAnItem')}</Button></>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Search label={tr('searchByTitleAuthorOrNumber')} onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Pick label={tr('classification2')} value={f.category} onChange={(category) => setF({ ...f, category, page: 1 })} options={categoryChoices(options.data)} /><Pick label={tr('visibility')} value={f.status} onChange={(status) => setF({ ...f, status, page: 1 })} options={[['ACTIVE', tr('visibleInTheCatalogue')], ['HIDDEN', tr('hidden')]]} />
        <Export title={tr('libraryHoldings')} heads={[tr('title'), tr('author2'), tr('type'), tr('classification2'), tr('classificationNumber'), tr('shelf2'), tr('copies'), tr('available')]} rows={async () => (await allRows<ItemPage['rows'][number]>((page) => `/library/items${query({ ...q, page })}`)).map((i) => [i.title, i.author ?? '', KIND[i.kind], i.category ?? '', i.callNumber ?? '', i.location ?? '', i.isDigital ? tr('digital') : i.copies, i.isDigital ? '' : i.available])} /></Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={[tr('item'), tr('classification2'), tr('place'), tr('availability'), '']} count={data.rows.length} empty={tr('thereAreNoItems')}>
        {data.rows.map((i) => <tr key={i.id}><td><Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}><Cover id={i.cover} title={i.title} width={32} /><Box><b>{i.title}</b><Note>{describe(i)}{i.isActive ? '' : ` ${tr('hidden2')}`}</Note></Box></Box></td><td>{tTerm(i.category) ?? '—'}</td><td>{[i.callNumber, i.location].filter(Boolean).join(' — ') || '—'}</td><td><Availability i={i} />{(i.damaged > 0 || i.missing > 0) && <Note>{joinList([i.damaged ? tr('damaged', { damaged: i.damaged }) : '', i.missing ? tr('missing', { missing: i.missing }) : ''].filter(Boolean))}</Note>}</td><td><Bar><Button size="small" variant="outlined" onClick={() => setOpen(i.id)}>{i.isDigital ? tr('details') : tr('detailsAndCopies')}</Button><Button size="small" onClick={() => setForm({ ...i })}>{tr('edit')}</Button></Bar></td></tr>)}
      </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {form && options.data && <FormDialog wide title={form.id ? tr('editAnItem') : tr('addAnItem')} fields={itemFields(options.data)} initial={form} onClose={() => setForm(null)} onSave={async (v) => { const r = await call<{ id: string }>(form.id ? 'put' : 'post', `/library/items${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk(tr('theItemWasSaved')); done(); if (!form.id) setOpen(r.id); }} />}
      {open && <ItemManager id={open} shelves={options.data?.shelves ?? []} onChange={done} onClose={() => setOpen(null)} />}
    </Block>
  );
}

// نافذة المادة: بياناتها وغلافها وملفاتها ونسخها.
function ItemManager({ id, shelves, onChange, onClose }: { id: string; shelves: string[]; onChange: () => void; onClose: () => void }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const cover = useRef<HTMLInputElement>(null); const { data: i, err, reload } = useApi<ItemDetail>(`/library/items/${id}`); const [add, setAdd] = useState(false); const [edit, setEdit] = useState<Copy | null>(null); const [moves, setMoves] = useState<string | null>(null); const done = () => { reload(); onChange(); };
  const pick = async (f?: File) => { if (f && (await fb.run(async () => { const d = new FormData(); d.append('file', f); await apiClient.post(`/library/items/${id}/cover`, d, { headers: { 'Content-Type': 'multipart/form-data' } }); }, tr('theCoverWasSaved')))) done(); if (cover.current) cover.current.value = ''; };
  const remove = async () => { if (i && (await sure({ title: tr('delete2', { title: i.title }), text: tr('theItemAndItsCopiesAre'), label: tc('delete'), danger: true })) && (await fb.run(() => call('delete', `/library/items/${id}`)))) { onChange(); onClose(); } };
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>{i?.title ?? tr('item')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}{!i && !err && <Busy />}
        {i && <>
          <ItemInfo i={i} />
          <Bar><input ref={cover} type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={(e) => void pick(e.target.files?.[0])} /><Button size="small" variant="outlined" onClick={() => cover.current?.click()}>{i.cover ? tr('changeTheCoverImage') : tr('addACoverImage')}</Button>{!i.isDigital && <Button size="small" variant="contained" onClick={() => setAdd(true)}>{tr('addCopies')}</Button>}<Button size="small" color="error" onClick={() => void remove()}>{tr('deleteTheItem')}</Button></Bar>
          {!i.isDigital && <><Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>{tr('copies2', { copyList: i.copyList.length })}</Typography><CopiesGrid staff list={i.copyList} action={(c) => <Bar><Button size="small" onClick={() => setEdit(c)}>{tr('edit')}</Button><Button size="small" onClick={() => setMoves(c.id)}>{tr('history')}</Button></Bar>} /></>}
          {i.isDigital && <><Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>{tr('files')}</Typography><Attachments files={i.files} base="/library/files" uploadUrl={`/library/items/${i.id}/files`} canEdit onChange={done} /><Note>{tr('uploadOnlyWhatTheUniversityHas', { v0: i.access === 'REQUEST' ? tr('onlyPeopleWhoseRequestTheLibrary') : tr('everyRegisteredUserCanDownloadIt') })}</Note></>}
        </>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
      {add && <FormDialog title={tr('addCopies')} saveLabel={tr('add2')} initial={{ count: 1 }} fields={[{ key: 'count', label: tr('numberOfCopies'), type: 'number' }, { key: 'shelf', label: tr('shelf2'), type: 'suggest', options: shelves.map((s) => [s, s]), help: tr('leaveItEmptyToUseThe') }]} onClose={() => setAdd(false)} onSave={async (v) => { const r = await call<{ added: number; offered: string[] }>('post', `/library/items/${id}/copies`, v); fb.setOk(tr('i0CopyWasAdded', { count: r.added, v1: r.offered.length ? ` ${tr('someWereKeptForReservations', { offered: joinList(r.offered) })}` : '' })); done(); }} />}
      {edit && <CopyForm copy={edit} shelves={shelves} onClose={() => setEdit(null)} onSaved={(m) => { fb.setOk(m); done(); }} />}
      {moves && <CopyMoves id={moves} onClose={() => setMoves(null)} />}
    </Dialog>
  );
}
export function CopyForm({ copy, shelves, onClose, onSaved }: { copy: Copy; shelves: string[]; onClose: () => void; onSaved: (m: string) => void }) {
  const busy = ['LOANED', 'HELD'].includes(copy.status);
  return <FormDialog title={tr('copy', { no: copy.no })} initial={{ ...copy, shelf: copy.ownShelf }} note={busy ? tr('theCopyIsAndItsStatus', { v0: COPY_STATE[copy.status][0] }) : undefined} onClose={onClose}
    fields={[{ key: 'barcode', label: tr('barcode') }, { key: 'shelf', label: tr('shelf2'), type: 'suggest', options: shelves.map((s) => [s, s]), help: tr('leaveItEmptyToUseThe') }, ...(busy ? [] : [{ key: 'status', label: tr('status'), type: 'select' as const, none: null, options: ['AVAILABLE', 'DAMAGED', 'MISSING', 'WITHDRAWN'].map((k) => [k, COPY_STATE[k][0]] as [string, string]) }]), { key: 'note', label: tr('note'), type: 'area' }]}
    onSave={async (v) => { const r = await call<{ offered: string | null }>('put', `/library/copies/${copy.id}`, v); onSaved(r.offered ? tr('theCopyWasSavedAndIs', { offered: r.offered }) : tr('theCopyWasSaved')); }} />;
}
