import { tr } from './i18n';
import { ARROW, start, tTerm, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { assetApi, type AssetDetail, type AssetList, type AssetOptions, type AssetRow } from '../../api/finance';
import { printTable } from './tablePrint';
import { safeLabel } from '../../api/safeLabel';

const STATUS: Record<string, [string, 'success' | 'warning' | 'error' | 'default']> = { IN_USE: [tr('inUse'), 'success'], MAINTENANCE: [tr('underMaintenance'), 'warning'], OUT_OF_SERVICE: [tr('outOfService'), 'error'], DISPOSED: [tr('disposed'), 'default'] };
const EVENT: Record<string, string> = { CREATED: tr('record'), TRANSFER: tr('move'), STATUS: tr('changeStatusOf'), MAINTENANCE_OPEN: tr('startMaintenanceRepair'), MAINTENANCE_DONE: tr('endMaintenanceRepair'), DISPOSE: tr('dispose') };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } } as const;
const today = () => new Date().toISOString().slice(0, 10);
const EMPTY: Record<string, string> = { id: '', name: '', category: '', collegeId: '', departmentId: '', building: '', location: '', supplierId: '', custodian: '', serialNo: '', quantity: '1', unitCost: '', acquiredAt: today(), usefulLifeYears: '', requestNumber: '', note: '' };
type Act = { kind: 'TRANSFER' | 'STATUS' | 'MAINT' | 'CLOSE' | 'DISPOSE'; v: Record<string, string>; mid?: string };

function Detail({ id, opts, onBack }: { id: string; opts: AssetOptions | null; onBack: () => void }) {
  const [d, setD] = useState<AssetDetail | null>(null); const [err, setErr] = useState(''); const [act, setAct] = useState<Act | null>(null);
  useEffect(() => { assetApi.get(id).then(setD).catch((e) => setErr(accessError(e))); }, [id]);
  if (!d) return <Typography color="text.secondary">{err || tr('loading')}</Typography>;
  const st = STATUS[d.status]; const live = d.status !== 'DISPOSED'; const setV = (k: string, v: string) => act && setAct({ ...act, v: { ...act.v, [k]: v } });
  const depts = opts?.colleges.find((c) => c.id === act?.v.collegeId)?.departments ?? [];
  const submit = async () => {
    if (!act) return; setErr(''); const v = act.v;
    try {
      if (act.kind === 'TRANSFER') setD(await assetApi.transfer(id, { collegeId: v.collegeId, departmentId: v.departmentId, building: v.building, location: v.location, custodian: v.custodian, reason: v.reason }));
      else if (act.kind === 'STATUS') setD(await assetApi.setStatus(id, { status: v.status, note: v.note }));
      else if (act.kind === 'MAINT') setD(await assetApi.openMaintenance(id, { kind: v.kind, description: v.description, vendor: v.vendor, cost: v.cost || undefined, date: v.date }));
      else if (act.kind === 'CLOSE') setD(await assetApi.closeMaintenance(act.mid as string, { result: v.result, cost: v.cost || undefined, returnStatus: v.returnStatus }));
      else setD(await assetApi.dispose(id, v.reason));
      setAct(null);
    } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button onClick={onBack}>{tc('back')}</Button><Typography sx={{ fontWeight: 800 }}>{d.code} — {d.name}</Typography><Chip size="small" label={st[0]} color={st[1]} /><Box sx={{ flex: 1 }} />
          {live && <>
            <Button onClick={() => setAct({ kind: 'TRANSFER', v: { collegeId: d.collegeId ?? '', departmentId: d.departmentId ?? '', building: d.building ?? '', location: d.location ?? '', custodian: d.custodian ?? '' } })}>{tr('moveChangeCustody')}</Button>
            {d.status !== 'MAINTENANCE' && <Button onClick={() => setAct({ kind: 'MAINT', v: { kind: 'MAINTENANCE', date: today() } })}>{tr('maintenanceRepair')}</Button>}
            {d.status !== 'MAINTENANCE' && <Button onClick={() => setAct({ kind: 'STATUS', v: { status: d.status === 'OUT_OF_SERVICE' ? 'IN_USE' : 'OUT_OF_SERVICE' } })}>{d.status === 'OUT_OF_SERVICE' ? tr('returnToService') : tr('takeOutOfService')}</Button>}
            <Button color="error" onClick={() => setAct({ kind: 'DISPOSE', v: {} })}>{tr('dispose')}</Button></>}
        </Box>
        <Typography>{tr('categoryQuantityAcquiredOn', { category: tTerm(d.category), quantity: d.quantity, unitCost: fmt(d.unitCost), total: fmt(d.total), acquiredAt: d.acquiredAt, v5: d.supplier ? ` ${tr('supplier', { name: d.supplier.name })}` : '' })}</Typography>
        <Typography>{tr('placeAndCustody', { place: d.place })}</Typography>
        <Typography color="text.secondary" sx={{ fontSize: 13 }}>{tr('serialNumberPurchaseRequestTotalMaintenance', { v0: d.serialNo ?? '—', v1: d.requestNumber ?? '—', maintenanceCost: fmt(d.maintenanceCost), v3: d.disposeReason ? ` ${tr('disposalReason', { disposeReason: d.disposeReason })}` : '' })}</Typography>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('maintenanceAndRepairs')}</Typography>
        <Box component="table" sx={TH}><thead><tr><th>{tr('type')}</th><th>{tr('description')}</th><th>{tr('party')}</th><th>{tr('cost')}</th><th>{tr('started')}</th><th>{tr('ended')}</th><th>{tr('outcome')}</th><th /></tr></thead>
          <tbody>{d.maintenance.map((m) => <tr key={m.id}><td>{m.kind === 'REPAIR' ? tr('repair') : tr('maintenance')}</td><td>{m.description}</td><td>{m.vendor ?? '—'}</td><td>{m.cost === null ? '—' : fmt(m.cost)}</td><td>{m.openedAt}</td><td>{m.closedAt ?? <Chip size="small" color="warning" label={tr('open')} />}</td><td>{m.result ?? '—'}</td><td>{!m.closedAt && <Button size="small" onClick={() => setAct({ kind: 'CLOSE', mid: m.id, v: { returnStatus: 'IN_USE', cost: m.cost === null ? '' : String(m.cost) } })}>{tr('end')}</Button>}</td></tr>)}{!d.maintenance.length && <tr><td colSpan={8}>{tr('thereIsNoMaintenanceWork')}</td></tr>}</tbody></Box>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 0.7 }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('assetLogMovesStatusesMaintenance')}</Typography>
        {d.events.map((e) => <Typography key={e.id} sx={{ fontSize: 13 }}>{e.at} — <b>{EVENT[e.kind] ?? safeLabel(e.kind)}</b>{e.fromLabel && e.kind === 'TRANSFER' ? ` ${tr('from', { fromLabel: e.fromLabel })}` : ''}{e.toLabel && e.kind === 'TRANSFER' ? ` ${tr('to', { ARROW, toLabel: e.toLabel })}` : ''}{e.note ? ` — ${e.note}` : ''} ({e.byName ?? ''})</Typography>)}
        <Box><Button size="small" onClick={() => printTable(tr('assetLog', { code: d.code, name: d.name }), [tr('date'), tr('event'), tr('from2'), tr('to2'), tr('note'), tr('by')], d.events.map((e) => [e.at, EVENT[e.kind] ?? safeLabel(e.kind), e.kind === 'TRANSFER' ? e.fromLabel ?? '' : '', e.kind === 'TRANSFER' ? e.toLabel ?? '' : '', e.note ?? '', e.byName ?? '']), undefined, [tr('storekeeper'), tr('accountant')])}>{tr('printTheLog')}</Button></Box>
      </Card>
      <Dialog open={!!act} onClose={() => setAct(null)} fullWidth maxWidth="sm">
        <DialogTitle>{act?.kind === 'TRANSFER' ? tr('moveTheAsset') : act?.kind === 'STATUS' ? tr('changeTheStatus') : act?.kind === 'MAINT' ? tr('startMaintenanceRepair') : act?.kind === 'CLOSE' ? tr('endTheMaintenance') : tr('disposeOfTheAsset')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          {act?.kind === 'TRANSFER' && <>
            <TextField size="small" select label={tr('college')} value={act.v.collegeId ?? ''} onChange={(e) => setAct({ ...act, v: { ...act.v, collegeId: e.target.value, departmentId: '' } })}><MenuItem value="">—</MenuItem>{opts?.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" select label={tr('department')} value={act.v.departmentId ?? ''} onChange={(e) => setV('departmentId', e.target.value)}><MenuItem value="">—</MenuItem>{depts.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" label={tr('building')} value={act.v.building ?? ''} onChange={(e) => setV('building', e.target.value)} />
            <TextField size="small" label={tr('locationRoom')} value={act.v.location ?? ''} onChange={(e) => setV('location', e.target.value)} />
            <TextField size="small" label={tr('newPersonInCharge')} value={act.v.custodian ?? ''} onChange={(e) => setV('custodian', e.target.value)} />
            <TextField size="small" label={tr('moveReason')} value={act.v.reason ?? ''} onChange={(e) => setV('reason', e.target.value)} /></>}
          {act?.kind === 'STATUS' && <TextField size="small" label={act.v.status === 'OUT_OF_SERVICE' ? tr('reasonForTakingItOutOf') : tr('note')} value={act.v.note ?? ''} onChange={(e) => setV('note', e.target.value)} />}
          {act?.kind === 'MAINT' && <>
            <TextField size="small" select label={tr('type')} value={act.v.kind} onChange={(e) => setV('kind', e.target.value)}><MenuItem value="MAINTENANCE">{tr('routineMaintenance')}</MenuItem><MenuItem value="REPAIR">{tr('faultRepair')}</MenuItem></TextField>
            <TextField size="small" label={tr('workDescription')} value={act.v.description ?? ''} onChange={(e) => setV('description', e.target.value)} />
            <TextField size="small" label={tr('carriedOutBy')} value={act.v.vendor ?? ''} onChange={(e) => setV('vendor', e.target.value)} />
            <TextField size="small" type="number" label={tr('estimatedCostOptional')} value={act.v.cost ?? ''} onChange={(e) => setV('cost', e.target.value)} />
            <TextField size="small" type="date" label={tr('startDate')} value={act.v.date ?? ''} onChange={(e) => setV('date', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></>}
          {act?.kind === 'CLOSE' && <>
            <TextField size="small" label={tr('workResult')} value={act.v.result ?? ''} onChange={(e) => setV('result', e.target.value)} />
            <TextField size="small" type="number" label={tr('actualCost')} value={act.v.cost ?? ''} onChange={(e) => setV('cost', e.target.value)} />
            <TextField size="small" select label={tr('assetStatusAfterFinishing')} value={act.v.returnStatus} onChange={(e) => setV('returnStatus', e.target.value)}><MenuItem value="IN_USE">{tr('inUse')}</MenuItem><MenuItem value="OUT_OF_SERVICE">{tr('outOfServiceNotRepaired')}</MenuItem></TextField></>}
          {act?.kind === 'DISPOSE' && <TextField size="small" label={tr('disposalReasonDamageSaleLoss')} value={act.v.reason ?? ''} onChange={(e) => setV('reason', e.target.value)} />}
        </DialogContent>
        <DialogActions><Button onClick={() => setAct(null)}>{tc('cancel')}</Button><Button variant="contained" color={act?.kind === 'DISPOSE' ? 'error' : 'primary'} onClick={() => void submit()}>{tc('confirm')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

export default function AssetsTab() {
  const [data, setData] = useState<AssetList | null>(null); const [cats, setCats] = useState<string[]>([]); const [opts, setOpts] = useState<AssetOptions | null>(null);
  const [f, setF] = useState({ category: '', status: '', search: '', location: '', collegeId: '' });
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [open, setOpen] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Record<string, string> | null>(null);
  useEffect(() => { assetApi.categories().then(setCats).catch(() => undefined); assetApi.options().then(setOpts).catch(() => undefined); }, []);
  const load = useCallback(() => { assetApi.list({ category: f.category || undefined, status: f.status || undefined, search: f.search || undefined, location: f.location || undefined, collegeId: f.collegeId || undefined }).then(setData).catch((e) => setErr(accessError(e))); }, [f]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (!dlg) return; setErr('');
    const body = { ...dlg, quantity: Number(dlg.quantity), unitCost: Number(dlg.unitCost), usefulLifeYears: dlg.usefulLifeYears ? Number(dlg.usefulLifeYears) : null };
    try { if (dlg.id) await assetApi.update(dlg.id, body); else await assetApi.create(body); setDlg(null); setOk(tr('theAssetWasSaved')); load(); } catch (e) { setErr(accessError(e)); }
  };
  const edit = async (r: AssetRow) => { try { const d = await assetApi.get(r.id); setDlg({ id: d.id, name: d.name, category: d.category, collegeId: d.collegeId ?? '', departmentId: d.departmentId ?? '', building: d.building ?? '', location: d.location ?? '', supplierId: d.supplierId ?? '', custodian: d.custodian ?? '', serialNo: d.serialNo ?? '', quantity: String(d.quantity), unitCost: String(d.unitCost), acquiredAt: d.acquiredAt, usefulLifeYears: d.usefulLifeYears ? String(d.usefulLifeYears) : '', requestNumber: d.requestNumber ?? '', note: d.note ?? '' }); } catch (e) { setErr(accessError(e)); } };
  const set = (k: string, v: string) => dlg && setDlg({ ...dlg, [k]: v });
  const depts = opts?.colleges.find((c) => c.id === dlg?.collegeId)?.departments ?? [];
  if (open) return <Detail id={open} opts={opts} onBack={() => { setOpen(null); load(); }} />;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label={tr('searchNameCodeSerialCustody')} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ minWidth: 200 }} />
        <TextField size="small" select label={tr('college')} value={f.collegeId} onChange={(e) => setF({ ...f, collegeId: e.target.value })} sx={{ minWidth: 150 }}><MenuItem value="">{tc('all')}</MenuItem>{opts?.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
        <TextField size="small" select label={tr('category')} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} sx={{ minWidth: 140 }}><MenuItem value="">{tc('all')}</MenuItem>{cats.map((c) => <MenuItem key={c} value={c}>{tTerm(c)}</MenuItem>)}</TextField>
        <TextField size="small" label={tr('buildingLocation')} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} sx={{ width: 130 }} />
        <TextField size="small" select label={tr('status')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} sx={{ minWidth: 130 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
        <Button variant="contained" onClick={() => setDlg({ ...EMPTY })}>{tr('recordAnAsset')}</Button>
        {data && <Button onClick={() => printTable(tr('universityAssetList'), [tr('code'), tr('asset'), tr('category'), tr('collegeDepartment'), tr('location'), tr('custody'), tr('quantity'), tr('totalCost'), tr('bookValue'), tr('status')], data.rows.map((r) => [r.code, r.name, tTerm(r.category), [r.collegeName, r.departmentName].filter(Boolean).join(' / '), [r.building && tr('building2', { building: r.building }), r.location].filter(Boolean).join(' — '), r.custodian ?? '', r.quantity, r.total, r.book, STATUS[r.status][0]]), ['', tr('totalWithoutDisposedAssets'), '', '', '', '', data.totals.items, data.totals.cost, data.totals.book, ''], [tr('storekeeper'), tr('accountant'), tr('financeManager')])}>{tr('printTheList')}</Button>}
      </Card>
      {data && (
        <>
          <Card sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 800 }}>{tr('numberOfItems', { items: data.totals.items })}</Typography><Typography sx={{ fontWeight: 800 }}>{tr('cost2', { cost: fmt(data.totals.cost) })}</Typography><Typography sx={{ fontWeight: 800 }}>{tr('bookValue2', { book: fmt(data.totals.book) })}</Typography>
            {data.byCollege.map((c) => <Chip key={c.name} color="primary" variant="outlined" label={`${c.name}: ${c.items} — ${fmt(c.total)}`} />)}
            {data.byCategory.map((c) => <Chip key={c.category} label={`${tTerm(c.category)}: ${c.items} — ${fmt(c.total)}`} />)}
          </Card>
          <Card sx={{ p: 2, overflowX: 'auto' }}>
            <Box component="table" sx={TH}>
              <thead><tr><th>{tr('code')}</th><th>{tr('asset')}</th><th>{tr('category')}</th><th>{tr('collegeDepartment')}</th><th>{tr('location')}</th><th>{tr('custody')}</th><th>{tr('quantity')}</th><th>{tr('total')}</th><th>{tr('bookValue3')}</th><th>{tr('status')}</th><th /></tr></thead>
              <tbody>{data.rows.map((r) => <tr key={r.id}><td>{r.code}</td><td>{r.name}{r.supplierName ? <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> — {r.supplierName}</Typography> : null}</td><td>{tTerm(r.category)}</td><td>{[r.collegeName, r.departmentName].filter(Boolean).join(' / ') || '—'}</td><td>{[r.building && tr('building2', { building: r.building }), r.location].filter(Boolean).join(' — ') || '—'}</td><td>{r.custodian ?? '—'}</td><td>{r.quantity}</td><td>{fmt(r.total)}</td><td>{fmt(r.book)}</td><td><Chip size="small" label={STATUS[r.status][0]} color={STATUS[r.status][1]} /></td>
                <td><Button size="small" onClick={() => setOpen(r.id)}>{tr('open2')}</Button>{r.status !== 'DISPOSED' && <Button size="small" onClick={() => void edit(r)}>{tr('edit')}</Button>}</td></tr>)}
                {!data.rows.length && <tr><td colSpan={11}>{tr('thereAreNoRecordedAssets')}</td></tr>}</tbody>
            </Box>
          </Card>
        </>
      )}
      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg?.id ? tr('editAnAssetsDetailsMoveIt') : tr('recordAnAsset')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important', gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <TextField size="small" label={tr('assetName')} value={dlg?.name ?? ''} onChange={(e) => set('name', e.target.value)} />
          <TextField size="small" select label={tr('category')} value={dlg?.category ?? ''} onChange={(e) => set('category', e.target.value)}>{cats.map((c) => <MenuItem key={c} value={c}>{tTerm(c)}</MenuItem>)}</TextField>
          <TextField size="small" type="number" label={tr('quantity')} value={dlg?.quantity ?? ''} onChange={(e) => set('quantity', e.target.value)} />
          <TextField size="small" type="number" label={tr('unitCost')} value={dlg?.unitCost ?? ''} onChange={(e) => set('unitCost', e.target.value)} />
          <TextField size="small" type="date" label={tr('purchaseDate')} value={dlg?.acquiredAt ?? ''} onChange={(e) => set('acquiredAt', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="number" label={tr('usefulLifeYearsOptional')} value={dlg?.usefulLifeYears ?? ''} onChange={(e) => set('usefulLifeYears', e.target.value)} />
          <TextField size="small" select label={tr('supplier2')} value={dlg?.supplierId ?? ''} onChange={(e) => set('supplierId', e.target.value)}><MenuItem value="">—</MenuItem>{opts?.suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('serialNumber')} value={dlg?.serialNo ?? ''} onChange={(e) => set('serialNo', e.target.value)} />
          {!dlg?.id && <>
            <TextField size="small" select label={tr('college')} value={dlg?.collegeId ?? ''} onChange={(e) => dlg && setDlg({ ...dlg, collegeId: e.target.value, departmentId: '' })}><MenuItem value="">—</MenuItem>{opts?.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" select label={tr('department')} value={dlg?.departmentId ?? ''} onChange={(e) => set('departmentId', e.target.value)}><MenuItem value="">—</MenuItem>{depts.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" label={tr('building')} value={dlg?.building ?? ''} onChange={(e) => set('building', e.target.value)} />
            <TextField size="small" label={tr('locationRoom')} value={dlg?.location ?? ''} onChange={(e) => set('location', e.target.value)} />
            <TextField size="small" label={tr('personInCharge')} value={dlg?.custodian ?? ''} onChange={(e) => set('custodian', e.target.value)} /></>}
          <TextField size="small" label={tr('purchaseRequestNumberOptional')} value={dlg?.requestNumber ?? ''} onChange={(e) => set('requestNumber', e.target.value)} />
          <TextField size="small" label={tr('note')} value={dlg?.note ?? ''} onChange={(e) => set('note', e.target.value)} sx={{ gridColumn: { sm: '1 / -1' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()}>{tc('save')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
