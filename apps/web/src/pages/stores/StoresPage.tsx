import { tr } from './i18n';
import { ARROW, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Switch, Tab, Tabs, TextField } from '@mui/material';
import WarehouseRoundedIcon from '@mui/icons-material/WarehouseRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead, Tile, Tiles } from '../../components/PageHead';
import { allRows, call, useApi } from '../../api/useApi';
import { usePerms } from '../../routes/usePerms';
import { printTable } from '../finance/tablePrint';
import { query, type Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, DateInput, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import LinesEditor from './LinesEditor';
import { linesText, REQUEST, toLines, VOUCHER, type Line, type Overview, type StoreRequest, type Voucher } from './storesApi';

export default function StoresPage() {
  const can = usePerms(); const items = can('stores.items.manage'); const vouch = can('stores.vouchers.create'); const approve = can('stores.requests.approve'); const view = can('stores.stock.view', 'stores.vouchers.create');
  const o = useApi<Overview>('/stores'); const tabs = [['stock', tr('stock')], ...(view ? [['vouchers', tr('warehouseVouchers')]] : []), ...(view || approve ? [['requests', tr('supplyRequests')]] : []), ['warehouses', tr('warehouses')]]; const [tab, setTab] = useState('stock'); const low = o.data?.items.filter((i) => i.low).length ?? 0;
  return (
    <Box>
      <PageHead icon={<WarehouseRoundedIcon />} title={tr('warehouses')} note={tr('itemsStockReceiptAndIssueVouchers')} />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {o.err && <Alert inline severity="error">{o.err}</Alert>}{!o.data && !o.err && <Busy />}
        {o.data && <>
          <Tiles><Tile label={tr('warehouses')} value={o.data.warehouses.filter((w) => w.isActive).length} /><Tile label={tr('items')} value={o.data.items.filter((i) => i.isActive).length} /><Tile label={tr('itemsAtTheMinimumStock')} value={low} bad={low > 0} /></Tiles>
          <Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable">{tabs.map(([id, label]) => <Tab key={id} value={id} label={label} />)}</Tabs>
          {tab === 'stock' && <Stock data={o.data} canEdit={items} onChange={o.reload} />}
          {tab === 'vouchers' && <Vouchers data={o.data} canEdit={vouch} onChange={o.reload} />}
          {tab === 'requests' && <Requests data={o.data} canIssue={vouch} canApprove={approve} onChange={o.reload} />}
          {tab === 'warehouses' && <Warehouses data={o.data} canEdit={items} onChange={o.reload} />}
        </>}
      </Box>
    </Box>
  );
}
interface P { data: Overview; canEdit: boolean; onChange: () => void }

function Stock({ data, canEdit, onChange }: P) {
  const fb = useFeedback(); const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [low, setLow] = useState(false); const [form, setForm] = useState<Values | null>(null); const wh = data.warehouses.filter((w) => w.isActive);
  const rows = data.items.filter((i) => (!q || i.nameAr.includes(q) || i.code.includes(q)) && (!cat || i.category === cat) && (!low || i.low));
  return (
    <Block title={tr('itemStock')} action={<>{canEdit && <Button size="small" variant="contained" onClick={() => setForm({ minQty: 0, isActive: true })}>{tr('addAnItem')}</Button>}<Export title={tr('warehouseStock')} heads={[tr('code'), tr('item'), tr('unit'), tr('minimumStock'), ...wh.map((w) => w.nameAr), tr('total')]} rows={() => rows.map((i) => [i.code, i.nameAr, i.unit, i.minQty, ...wh.map((w) => i.balances[w.id] ?? 0), i.total])} /></>}>
      {fb.node}<Bar><Search label={tr('searchByNameOrCode')} onChange={setQ} /><Pick label={tr('classification')} value={cat} onChange={setCat} options={data.categories.map((c) => [c, c])} /><FormControlLabel control={<Switch checked={low} onChange={(e) => setLow(e.target.checked)} />} label={tr('lowStockOnly')} /></Bar>
      <Grid heads={[tr('item'), ...wh.map((w) => w.nameAr), tr('total'), tr('minimumStock'), '']} count={rows.length} empty={tr('thereAreNoItems')}>
        {rows.map((i) => <tr key={i.id}><td><b>{tTerm(i.nameAr)}</b><Note>{[i.code, i.category].filter(Boolean).join(' — ')}{i.isActive ? '' : ` ${tr('inactive')}`}</Note></td>{wh.map((w) => <td key={w.id}>{i.balances[w.id] ?? 0}</td>)}<td><b>{i.total}</b> {i.unit} {i.low && <Chip size="small" color="error" label={tr('low')} />}</td><td>{i.minQty}</td><td>{canEdit && <Button size="small" onClick={() => setForm({ ...i })}>{tr('edit')}</Button>}</td></tr>)}
      </Grid>
      {form && <FormDialog title={form.id ? tr('editAnItem') : tr('addAnItem')} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/stores/items${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk(tr('theItemWasSaved')); onChange(); }} fields={[{ key: 'code', label: tr('itemCode') }, { key: 'nameAr', label: tr('itemName') }, { key: 'unit', label: tr('unit'), help: tr('pieceBoxKg') }, { key: 'category', label: tr('classification') }, { key: 'minQty', label: tr('minimumStock'), type: 'number', help: tr('anAlertAppearsWhenItIs') }, { key: 'isActive', label: tr('activeItem'), type: 'bool' }]} />}
    </Block>
  );
}

function Vouchers({ data, canEdit, onChange }: P) {
  const fb = useFeedback(); const [f, setF] = useState({ kind: '', warehouseId: '', from: '', to: '', page: 1 }); const [form, setForm] = useState(false); const [rev, setRev] = useState<Voucher | null>(null); const v = useApi<{ page: number; pages: number; total: number; rows: Voucher[] }>(`/stores/vouchers${query(f)}`); const done = () => { v.reload(); onChange(); };
  const print = (x: Voucher) => { if (!printTable(tr('voucherNumber', { v0: VOUCHER[x.kind][0], number: x.number, date: x.date }), [tr('code'), tr('item'), tr('unit'), x.kind === 'COUNT' ? tr('counted') : tr('quantity')], [...x.lines.map((l) => [l.code, l.name, l.unit, x.kind === 'COUNT' ? l.counted ?? Math.abs(l.qty) : Math.abs(l.qty)]), ['', tr('warehouse', { warehouse: x.warehouse, v1: x.toWarehouse ? ` ${tr('to', { toWarehouse: x.toWarehouse })}` : '' }), '', x.party ? tr('party', { party: x.party }) : '']], undefined, [tr('storekeeper'), tr('recipient'), tr('manager')])) fb.setErr(tr('allowPopUpsToPrint')); };
  return (
    <Block title={tr('warehouseVouchers')} action={<>{canEdit && <Button size="small" variant="contained" onClick={() => setForm(true)}>{tr('newVoucher')}</Button>}<Export title={tr('warehouseVouchers2')} heads={[tr('number'), tr('type'), tr('date'), tr('warehouse2'), tr('party2'), tr('items')]} rows={async () => (await allRows<Voucher>((page) => `/stores/vouchers${query({ ...f, page })}`)).map((x) => [x.number, VOUCHER[x.kind][0], x.date, x.warehouse, x.party ?? '', linesText(x.lines)])} /></>}>
      {fb.node}{v.err && <Alert inline severity="error">{v.err}</Alert>}
      <Bar><Pick label={tr('type')} value={f.kind} onChange={(kind) => setF({ ...f, kind, page: 1 })} options={Object.entries(VOUCHER).map(([k, x]) => [k, x[0]])} /><Pick label={tr('warehouse2')} value={f.warehouseId} onChange={(warehouseId) => setF({ ...f, warehouseId, page: 1 })} options={data.warehouses.map((w) => [w.id, tTerm(w.nameAr)])} /><DateInput label={tr('from')} value={f.from} onChange={(from) => setF({ ...f, from, page: 1 })} /><DateInput label={tr('to2')} value={f.to} onChange={(to) => setF({ ...f, to, page: 1 })} /></Bar>
      {!v.data && !v.err && <Busy />}
      {v.data && <><Grid heads={[tr('number'), tr('type'), tr('warehouseAndParty'), tr('items'), '']} count={v.data.rows.length} empty={tr('thereAreNoVouchers')}>
        {v.data.rows.map((x) => <tr key={x.id}><td><b>{x.number}</b><Note>{x.date}</Note></td><td><Tag of={x.kind} map={VOUCHER} />{x.reverses && <Note>{tr('reversalOfVoucher', { reverses: x.reverses })}</Note>}{x.reversedBy && <Note>{tr('reversedByVoucher', { reversedBy: x.reversedBy })}</Note>}</td><td>{x.warehouse}{x.toWarehouse && ` ${ARROW} ${x.toWarehouse}`}<Note>{[x.party, x.requestNumber && tr('requestNumber', { requestNumber: x.requestNumber }), x.refNo && tr('reference', { refNo: x.refNo })].filter(Boolean).join(' — ')}</Note></td><td>{x.lines.map((l) => <Box key={l.itemId}>{l.name}: {x.kind === 'COUNT' ? tr('difference', { v0: l.counted ?? '—', qty: l.qty }) : Math.abs(l.qty)} {l.unit}</Box>)}{x.note && <Note>{x.note}</Note>}</td><td><Bar><Button size="small" onClick={() => print(x)}>{tr('print')}</Button>{canEdit && !x.reverses && !x.reversedBy && <Button size="small" color="error" onClick={() => setRev(x)}>{tr('reverse')}</Button>}</Bar></td></tr>)}
      </Grid><Pager page={v.data.page} pages={v.data.pages} total={v.data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {form && <VoucherForm data={data} onClose={() => setForm(false)} onSaved={(n) => { fb.setOk(tr('voucherNumberWasSaved', { n })); done(); }} />}
      {rev && <FormDialog title={tr('reverseVoucherNumber', { number: rev.number })} note={tr('aVoucherWithTheOppositeEffect')} saveLabel={tr('reverseTheVoucher')} initial={{}} fields={[{ key: 'note', label: tr('reason'), type: 'area' }]} onClose={() => setRev(null)} onSave={async (b) => { await call('post', `/stores/vouchers/${rev.id}/reverse`, b); fb.setOk(tr('theVoucherWasReversed')); done(); }} />}
    </Block>
  );
}

function VoucherForm({ data, onClose, onSaved }: { data: Overview; onClose: () => void; onSaved: (n: number) => void }) {
  const wh = data.warehouses.filter((w) => w.isActive).map((w): [string, string] => [w.id, tTerm(w.nameAr)]); const fb = useFeedback(); const [busy, setBusy] = useState(false);
  const [v, setV] = useState({ kind: 'IN', warehouseId: wh.length === 1 ? wh[0][0] : '', toWarehouseId: '', date: '', party: '', refNo: '', note: '' }); const [lines, setLines] = useState<Line[]>([{ itemId: '', qty: '' }]); const set = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const save = async () => { setBusy(true); let n = 0; const ok = await fb.run(async () => { n = (await call<Voucher>('post', '/stores/vouchers', { ...v, date: v.date || undefined, lines: toLines(lines) })).number; }); setBusy(false); if (ok) { onSaved(n); onClose(); } };
  return (
    <Dialog open fullWidth maxWidth="md" onClose={busy ? undefined : onClose}>
      <DialogTitle sx={{ fontWeight: 800 }}>{tr('newVoucher')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '10px !important' }}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' } }}>
          <Pick label={tr('type')} all={null} value={v.kind} onChange={(kind) => set({ kind })} options={Object.entries(VOUCHER).map(([k, x]) => [k, x[0]])} />
          <Pick label={v.kind === 'TRANSFER' ? tr('fromWarehouse') : tr('warehouse2')} all={tr('choose')} value={v.warehouseId} onChange={(warehouseId) => set({ warehouseId })} options={wh} />
          {v.kind === 'TRANSFER' && <Pick label={tr('toWarehouse')} all={tr('choose')} value={v.toWarehouseId} onChange={(toWarehouseId) => set({ toWarehouseId })} options={wh.filter(([k]) => k !== v.warehouseId)} />}
          <DateInput label={tr('dateEmptyToday')} value={v.date} onChange={(date) => set({ date })} width={220} />
          {(v.kind === 'IN' || v.kind === 'OUT') && <TextField size="small" label={v.kind === 'IN' ? tr('supplierOrSource') : tr('receivingParty')} value={v.party} onChange={(e) => set({ party: e.target.value })} />}
          {v.kind === 'IN' && <TextField size="small" label={tr('invoiceOrReferenceNumber')} value={v.refNo} onChange={(e) => set({ refNo: e.target.value })} />}
          <TextField size="small" label={tr('note')} value={v.note} onChange={(e) => set({ note: e.target.value })} />
        </Box>
        {v.kind === 'COUNT' && <Note>{tr('enterTheQuantityActuallyCountedAnd')}</Note>}
        <LinesEditor items={data.items.filter((i) => i.isActive || v.kind !== 'IN')} lines={lines} onChange={setLines} qtyLabel={v.kind === 'COUNT' ? tr('counted') : tr('quantity')} hint={(id) => (v.warehouseId ? tr('stock2', { v0: data.items.find((i) => i.id === id)?.balances[v.warehouseId] ?? 0 }) : undefined)} />
        {fb.node}
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" disabled={busy} onClick={() => void save()}>{tr('saveTheVoucher')}</Button></DialogActions>
    </Dialog>
  );
}

function Requests({ data, canIssue, canApprove, onChange }: { data: Overview; canIssue: boolean; canApprove: boolean; onChange: () => void }) {
  const fb = useFeedback(); const [status, setStatus] = useState(''); const [no, setNo] = useState<StoreRequest | null>(null); const [out, setOut] = useState<StoreRequest | null>(null); const r = useApi<StoreRequest[]>(`/stores/requests${query({ status })}`);
  const go = async (id: string, path: string, body: unknown) => { await call('post', `/stores/requests/${id}/${path}`, body); r.reload(); onChange(); };
  return (
    <Block title={tr('supplyRequests')}>
      {fb.node}{r.err && <Alert inline severity="error">{r.err}</Alert>}<Bar><Pick label={tr('status')} value={status} onChange={setStatus} options={Object.entries(REQUEST).map(([k, x]) => [k, x[0]])} width={230} /></Bar>{!r.data && !r.err && <Busy />}
      {r.data && <Grid heads={[tr('number'), tr('requestedBy'), tr('items'), tr('status'), '']} count={r.data.length} empty={tr('thereAreNoRequests')}>
        {r.data.map((x) => <tr key={x.id}><td><b>{x.number}</b><Note>{x.on}</Note></td><td>{x.requester}<Note>{x.purpose}</Note></td><td>{linesText(x.lines)}</td><td><Tag of={x.status} map={REQUEST} /><Note>{[x.decidedBy, x.reply, x.voucherNumber && tr('voucher', { voucherNumber: x.voucherNumber })].filter(Boolean).join(' — ')}</Note></td><td><Bar>{x.status === 'PENDING' && canApprove && <><Button size="small" variant="contained" onClick={() => void fb.run(() => go(x.id, 'decide', { approve: true }), tr('theRequestWasApproved'))}>{tr('approve')}</Button><Button size="small" color="error" onClick={() => setNo(x)}>{tr('reject')}</Button></>}{x.status === 'APPROVED' && canIssue && <Button size="small" variant="contained" onClick={() => setOut(x)}>{tr('issue')}</Button>}</Bar></td></tr>)}
      </Grid>}
      {no && <FormDialog title={tr('rejectRequestNumber', { number: no.number })} saveLabel={tr('reject')} initial={{}} fields={[{ key: 'reply', label: tr('reason'), type: 'area' }]} onClose={() => setNo(null)} onSave={(v) => go(no.id, 'decide', { ...v, approve: false })} />}
      {out && <FormDialog title={tr('issueRequestNumber', { number: out.number })} note={linesText(out.lines)} saveLabel={tr('issueTheItems')} initial={{ warehouseId: data.warehouses.find((w) => w.isActive)?.id }} fields={[{ key: 'warehouseId', label: tr('fromWarehouse'), type: 'select', none: null, options: data.warehouses.filter((w) => w.isActive).map((w) => [w.id, tTerm(w.nameAr)]) }]} onClose={() => setOut(null)} onSave={async (v) => { await go(out.id, 'issue', v); fb.setOk(tr('theItemsWereIssuedAndAn')); }} />}
    </Block>
  );
}

function Warehouses({ data, canEdit, onChange }: P) {
  const fb = useFeedback(); const [form, setForm] = useState<Values | null>(null);
  return (
    <Block title={tr('warehouses')} action={canEdit && <Button size="small" variant="contained" onClick={() => setForm({ isActive: true })}>{tr('addAWarehouse')}</Button>}>
      {fb.node}<Grid heads={[tr('warehouse2'), tr('place'), tr('status'), '']} count={data.warehouses.length} empty={tr('addAWarehouseToStart')}>{data.warehouses.map((w) => <tr key={w.id}><td><b>{tTerm(w.nameAr)}</b></td><td>{w.location ?? '—'}</td><td>{w.isActive ? tr('active') : tr('inactive2')}</td><td>{canEdit && <Button size="small" onClick={() => setForm({ ...w })}>{tr('edit')}</Button>}</td></tr>)}</Grid>
      {form && <FormDialog title={form.id ? tr('editAWarehouse') : tr('addAWarehouse')} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/stores/warehouses${form.id ? `/${String(form.id)}` : ''}`, v); fb.setOk(tr('theWarehouseWasSaved')); onChange(); }} fields={[{ key: 'nameAr', label: tr('warehouseName') }, { key: 'location', label: tr('place') }, { key: 'isActive', label: tr('active'), type: 'bool' }]} />}
    </Block>
  );
}
