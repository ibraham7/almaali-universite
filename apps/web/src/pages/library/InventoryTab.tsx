import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Checkbox, Chip, FormControlLabel, Tab, Tabs, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Tile, Tiles } from '../../components/PageHead';
import { useConfirm } from '../../components/useConfirm';
import { allRows, call, useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { CopyMoves } from './LibraryKit';
import { CopyForm } from './HoldingsTab';
import { categoryChoices, COPY_STATE, pairs, type Copy, type Options, type Page } from './libraryApi';

type CopyRow = Copy & { title: string; itemId: string };
interface Stock { id: string; title: string; scope: string; status: string; on: string; closedOn: string | null; by: string | null; counted: number; result: { summary: Summary } | null }
interface Summary { expected: number; seen: number; onLoan: number; missing: number; damaged: number; misplaced: number; marked?: number }
interface Detail { id: string; title: string; scope: string; shelf: string | null; status: string; on: string; closedOn: string | null; summary: Summary; missing: Array<{ no: string; title: string; shelf: string | null; status: string }>; lines: Array<{ copyId: string; no: string; title: string; damaged: boolean; shelf: string | null; home: string | null; misplaced: boolean; by: string | null }> }

export default function InventoryTab() {
  const [params] = useSearchParams(); const [tab, setTab] = useState(0); const [open, setOpen] = useState<string | null>(null); const options = useApi<Options>('/library/catalog/options').data;
  if (open) return <StockPage id={open} options={options} onBack={() => setOpen(null)} />;
  return <Box sx={{ display: 'grid', gap: 2 }}><Tabs value={tab} onChange={(_, v: number) => setTab(v)}><Tab label={tr('copies')} /><Tab label={tr('stocktakes')} /></Tabs>{tab === 0 ? <Copies start={params.get('state') ?? ''} options={options} /> : <Stocktakes options={options} onOpen={setOpen} />}</Box>;
}

function Copies({ start, options }: { start: string; options: Options | null }) {
  const fb = useFeedback(); const [f, setF] = useState({ status: start, shelf: '', search: '', page: 1 }); const { data, err, reload } = useApi<Page<CopyRow> & { counts: Record<string, number> }>(`/library/copies${query(f)}`); const [edit, setEdit] = useState<Copy | null>(null); const [moves, setMoves] = useState<string | null>(null);
  return (
    <>
      {data && <Tiles>{Object.keys(COPY_STATE).map((k) => <Tile key={k} label={tr('copies3', { v0: COPY_STATE[k][0] })} value={data.counts[k] ?? 0} bad={['MISSING', 'DAMAGED'].includes(k) && Boolean(data.counts[k])} />)}</Tiles>}
      <Block title={tr('copies')} action={<Export title={tr('libraryCopies')} heads={[tr('copyNumber'), tr('barcode'), tr('book'), tr('shelf2'), tr('status'), tr('with'), tr('lastStocktake'), tr('note')]} rows={async () => (await allRows<CopyRow>((page) => `/library/copies${query({ ...f, page })}`)).map((c) => [c.no, c.barcode ?? '', c.title, c.shelf ?? '', COPY_STATE[c.status][0], c.holder ?? '', c.seenOn ?? '', c.note ?? ''])} />}>
        {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
        <Bar><Pick label={tr('status')} value={f.status} onChange={(status) => setF({ ...f, status, page: 1 })} options={pairs(COPY_STATE)} /><Pick label={tr('shelf2')} value={f.shelf} onChange={(shelf) => setF({ ...f, shelf, page: 1 })} options={(options?.shelves ?? []).map((s) => [s, s])} /><Search label={tr('searchByCopyNumberBarcodeOr')} onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /></Bar>
        {!data && !err && <Busy />}
        {data && <><Grid heads={[tr('copy2'), tr('book'), tr('shelf2'), tr('status'), tr('lastStocktake'), '']} count={data.rows.length} empty={tr('thereAreNoCopies')}>{data.rows.map((c) => <tr key={c.id}><td><b dir="ltr">{c.no}</b>{c.barcode && <Note>{tr('barcode2', { barcode: c.barcode })}</Note>}</td><td>{c.title}</td><td>{c.shelf ?? '—'}</td><td><Tag of={c.status} map={COPY_STATE} />{(c.holder || c.note) && <Note>{c.holder ?? c.note}</Note>}</td><td>{c.seenOn ?? '—'}</td><td><Bar><Button size="small" onClick={() => setEdit(c)}>{tr('edit')}</Button><Button size="small" onClick={() => setMoves(c.id)}>{tr('history')}</Button></Bar></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
        {edit && <CopyForm copy={edit} shelves={options?.shelves ?? []} onClose={() => setEdit(null)} onSaved={(m) => { fb.setOk(m); reload(); }} />}{moves && <CopyMoves id={moves} onClose={() => setMoves(null)} />}
      </Block>
    </>
  );
}

function Stocktakes({ options, onOpen }: { options: Options | null; onOpen: (id: string) => void }) {
  const { data, err } = useApi<Stock[]>('/library/stocktakes'); const [form, setForm] = useState(false);
  return (
    <Block title={tr('stocktakes')} action={<Button size="small" variant="contained" onClick={() => setForm(true)}>{tr('startANewStocktake')}</Button>}>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <Grid heads={[tr('stocktake'), tr('scope'), tr('date'), tr('counted'), tr('status'), '']} count={data.length} empty={tr('noStocktakeHasBeenDoneYet')}>{data.map((s) => <tr key={s.id}><td><b>{s.title}</b>{s.by && <Note>{s.by}</Note>}</td><td>{s.scope}</td><td>{s.on}</td><td>{s.counted}{s.result && <Note>{tr('notFound', { missing: s.result.summary.missing })}</Note>}</td><td><Chip size="small" color={s.status === 'OPEN' ? 'info' : 'success'} label={s.status === 'OPEN' ? tr('inProgress') : tr('closed')} /></td><td><Button size="small" variant="outlined" onClick={() => onOpen(s.id)}>{s.status === 'OPEN' ? tr('continue') : tr('result')}</Button></td></tr>)}</Grid>}
      {form && <FormDialog title={tr('newStocktake')} note={tr('leaveTheClassificationAndShelfEmpty')} saveLabel={tr('start')} initial={{}} onClose={() => setForm(false)} onSave={async (v) => onOpen((await call<{ id: string }>('post', '/library/stocktakes', v)).id)} fields={[{ key: 'title', label: tr('stocktakeName'), full: true, help: tr('suchAsEndOfYearStocktake') }, { key: 'categoryId', label: tr('classification2'), type: 'select', none: tc('all'), options: categoryChoices(options) }, { key: 'shelf', label: tr('shelf2'), type: 'select', none: tc('all'), options: (options?.shelves ?? []).map((s) => [s, s]) }]} />}
    </Block>
  );
}

function StockPage({ id, options, onBack }: { id: string; options: Options | null; onBack: () => void }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data: d, err, reload } = useApi<Detail>(`/library/stocktakes/${id}`); const [code, setCode] = useState(''); const [shelf, setShelf] = useState(''); const [damaged, setDamaged] = useState(false); const [close, setClose] = useState(false); const [warn, setWarn] = useState(''); const open = d?.status === 'OPEN';
  const scan = async () => { setWarn(''); if (await fb.run(async () => { const r = await call<{ no: string; title: string; again: boolean; warn: string | null }>('post', `/library/stocktakes/${id}/lines`, { copy: code.trim(), shelf, damaged }); fb.setOk(`${r.again ? tr('alreadyCountedAndUpdated') : tr('counted2')}: ${r.no} «${r.title}».`); setWarn(r.warn ?? ''); })) { setCode(''); setDamaged(false); reload(); } };
  const s = d?.summary;
  return (
    <Block title={d ? `${d.title} — ${d.scope}` : tr('stocktake')} action={<>{open && <Button size="small" variant="contained" color="secondary" disabled={!s?.seen} onClick={() => setClose(true)}>{tr('closeTheStocktake')}</Button>}{d && <Export title={tr('notFound2', { title: d.title })} heads={[tr('copyNumber'), tr('book'), tr('shelf2'), tr('status')]} rows={() => d.missing.map((c) => [c.no, c.title, c.shelf ?? '', COPY_STATE[c.status]?.[0] ?? ''])} />}<Button size="small" onClick={onBack}>{tc('back')}</Button></>}>
      {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}{warn && <Alert inline severity="warning">{warn}</Alert>}{!d && !err && <Busy />}
      {d && s && <>
        <Tiles><Tile label={tr('expected')} value={s.expected} /><Tile label={tr('counted3')} value={s.seen} /><Tile label={tr('onLoanNotCounted')} value={s.onLoan} /><Tile label={open ? tr('notCountedYet') : tr('notFound3')} value={s.missing} bad={!open && s.missing > 0} /><Tile label={tr('damaged2')} value={s.damaged} bad={s.damaged > 0} /><Tile label={tr('outOfPlace')} value={s.misplaced} bad={s.misplaced > 0} /></Tiles>
        {open && <Bar><TextField size="small" autoFocus label={tr('copyNumberOrBarcode')} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && code.trim()) void scan(); }} sx={{ minWidth: 220 }} />{!d.shelf && <Pick label={tr('shelfIAmCounting')} all={tr('notSet')} value={shelf} onChange={setShelf} options={(options?.shelves ?? []).map((x) => [x, x])} />}<FormControlLabel control={<Checkbox checked={damaged} onChange={(e) => setDamaged(e.target.checked)} />} label={tr('damaged3')} /><Button variant="contained" size="small" disabled={!code.trim()} onClick={() => void scan()}>{tr('record')}</Button></Bar>}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
          <Block title={tr('counted4', { lines: d.lines.length })}><Grid heads={[tr('copy2'), tr('book'), tr('note2'), ...(open ? [''] : [])]} count={d.lines.length} empty={tr('startByScanningTheCopyNumbers')}>{d.lines.slice(0, 200).map((l) => <tr key={l.copyId}><td dir="ltr">{l.no}</td><td>{l.title}</td><td>{joinList([l.damaged ? tr('damaged3') : '', l.misplaced ? tr('belongsIn', { v0: l.home ?? tr('notSet2') }) : ''].filter(Boolean)) || tr('good')}</td>{open && <td><Button size="small" color="error" onClick={() => void (async () => { if (await sure({ title: tr('undoTheCountOfCopy', { no: l.no }), label: tr('undoItsCount'), danger: true }) && (await fb.run(() => call('delete', `/library/stocktakes/${id}/lines/${l.copyId}`)))) reload(); })()}>{tc('cancel')}</Button></td>}</tr>)}</Grid></Block>
          <Block title={open ? tr('notCountedYet2', { missing: d.missing.length }) : tr('notFound4', { missing: d.missing.length })}><Grid heads={[tr('copy2'), tr('book'), tr('shelf2'), tr('status')]} count={d.missing.length} empty={tr('allCopiesAreFound')}>{d.missing.slice(0, 200).map((c) => <tr key={c.no}><td dir="ltr">{c.no}</td><td>{c.title}</td><td>{c.shelf ?? '—'}</td><td><Tag of={c.status} map={COPY_STATE} /></td></tr>)}</Grid></Block>
        </Box>
      </>}
      {close && s && <FormDialog title={tr('closeTheStocktake')} note={tr('ofCountedOnLoanAndNot', { seen: s.seen, expected: s.expected, onLoan: s.onLoan, missing: s.missing })} saveLabel={tc('close')} initial={{ markMissing: false }} onClose={() => setClose(false)} onSave={async (v) => { const r = await call<Summary>('post', `/library/stocktakes/${id}/close`, v); fb.setOk(r.marked ? tr('theStocktakeWasClosedAndCopy', { count: r.marked }) : tr('theStocktakeWasClosed')); reload(); }} fields={[{ key: 'markMissing', label: tr('recordWhatWasNotCountedAs', { missing: s.missing }), type: 'bool', full: true }]} />}
    </Block>
  );
}
