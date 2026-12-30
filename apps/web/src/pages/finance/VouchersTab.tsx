import { tr } from './i18n';
import { start, tTerm, tc } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useFinanceAccess } from './useFinanceAccess';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { budgetApi, financeFileApi, voucherApi, PARTY_KIND, VOUCHER_KIND, type Cashbox, type Party, type Voucher, type VoucherKind } from '../../api/finance';
import { printVoucher } from './voucherPrint';
import { isOverBudget } from './overBudget';

const today = () => new Date().toISOString().slice(0, 10);
// i18n-data-start: تصنيفات محفوظة، تُعرض عبر tTerm.
const CATS: Record<VoucherKind, string[]> = {
  RECEIPT: ['رسوم دراسية', 'تبرع', 'خدمات', 'تسديد سلفة', 'أخرى'],
  PAYMENT: ['راتب', 'أجور', 'مورّد', 'مصروف', 'ردّ مبلغ', 'أخرى'],
  DUE: ['راتب مستحق', 'مورّد', 'خدمات', 'أخرى'],
  ADVANCE: ['سلفة شهرية', 'قرض', 'عهدة', 'أخرى'],
};
// i18n-data-end
const EMPTY = { kind: 'RECEIPT' as VoucherKind, partyId: '', partyName: '', category: '', owedBy: 'PARTY', amount: '', method: 'CASH', cashboxId: '', unitId: '', date: today(), description: '' };

export default function VouchersTab() {
  const [rows, setRows] = useState<Voucher[]>([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(0);
  const [parties, setParties] = useState<Party[]>([]); const [boxes, setBoxes] = useState<Cashbox[]>([]);
  const [flt, setFlt] = useState({ kind: '', search: '', from: '', to: '' });
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [f, setF] = useState<typeof EMPTY | null>(null);
  const [pf, setPf] = useState<{ kind: string; name: string; phone: string; universityId: string } | null>(null);
  const [voidFor, setVoidFor] = useState<Voucher | null>(null); const [reason, setReason] = useState('');
  const load = useCallback(() => { voucherApi.list({ ...flt, page }).then((d) => { setRows(d.rows); setTotal(d.total); }).catch((e) => setErr(accessError(e))); }, [flt, page]);
  const loadParties = useCallback(() => { voucherApi.parties({}).then(setParties).catch(() => undefined); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadParties(); financeFileApi.cashboxes().then(setBoxes).catch(() => undefined); }, [loadParties]);
  const [bud, setBud] = useState<{ units: Array<{ id: string; name: string }>; exp: string[]; rev: string[] }>({ units: [], exp: [], rev: [] });
  const access = useFinanceAccess(); const seesBudget = Boolean(access?.keys.has('finance.budget.view'));
  useEffect(() => { if (seesBudget) budgetApi.budget(new Date().getFullYear()).then((b) => setBud({ units: b.units.filter((u) => u.isActive), exp: [...new Set(b.expense.rows.filter((r) => r.id).map((r) => r.category))], rev: [...new Set(b.revenue.rows.filter((r) => r.id).map((r) => r.category))] })).catch(() => undefined); }, [seesBudget]);
  const catsFor = (k: VoucherKind) => [...new Set([...CATS[k], ...(k === 'PAYMENT' ? bud.exp : k === 'RECEIPT' ? bud.rev : [])])];
  const save = async (overBudget = false): Promise<void> => { if (!f) return; try { const v = await voucherApi.create({ ...f, overBudget: overBudget || undefined, unitId: f.unitId || undefined, amount: Number(f.amount), partyId: f.partyId || undefined, cashboxId: f.cashboxId || undefined }); setF(null); setOk(tr('numberWasIssued', { v0: VOUCHER_KIND[v.kind], number: v.number })); load(); printVoucher({ ...v, amount: Number(v.amount) }); } catch (e) { const m = accessError(e); if (isOverBudget(m) && window.confirm(tr('doYouAllowTheExcessNeeds', { m }))) return save(true); setErr(m); } };
  const saveParty = async () => { if (!pf) return; try { const p = await voucherApi.saveParty(null, pf); setPf(null); loadParties(); if (f) setF({ ...f, partyId: p.id }); } catch (e) { setErr(accessError(e)); } };
  const doVoid = async () => { if (!voidFor) return; try { await voucherApi.void(voidFor.id, reason); setVoidFor(null); setReason(''); load(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          <Typography sx={{ fontWeight: 800, marginInlineStart: 1 }}>{tr('issueAVoucher')}</Typography>
          {(Object.keys(VOUCHER_KIND) as VoucherKind[]).map((k) => <Button key={k} variant="outlined" size="small" onClick={() => setF({ ...EMPTY, kind: k, category: CATS[k][0] })}>{VOUCHER_KIND[k]}</Button>)}
          <Button size="small" onClick={() => setPf({ kind: 'EMPLOYEE', name: '', phone: '', universityId: '' })}>{tr('newPartyEmployeeInstructorClientFunder')}</Button>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{tr('studentInstallmentsAreReceivedInThe')}</Typography>
      </Card>
      <Card sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
          <TextField size="small" select label={tr('type')} value={flt.kind} onChange={(e) => { setPage(0); setFlt({ ...flt, kind: e.target.value }); }} sx={{ minWidth: 130 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(VOUCHER_KIND).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
          <TextField size="small" label={tr('searchNameNumberDescription')} value={flt.search} onChange={(e) => { setPage(0); setFlt({ ...flt, search: e.target.value }); }} />
          <TextField size="small" type="date" label={tr('from2')} value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label={tr('to2')} value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
          <thead><tr><th>{tr('number')}</th><th>{tr('date')}</th><th>{tr('type')}</th><th>{tr('party2')}</th><th>{tr('description2')}</th><th>{tr('amount')}</th><th /></tr></thead>
          <tbody>{rows.map((v) => (
            <tr key={v.id} style={{ opacity: v.status === 'ACTIVE' ? 1 : 0.5 }}>
              <td>{v.number}</td><td>{v.date.slice(0, 10)}</td><td>{VOUCHER_KIND[v.kind]}{v.kind === 'DUE' ? (v.owedBy === 'UNIVERSITY' ? ` ${tr('fromTheUniversity')}` : ` ${tr('fromTheParty')}`) : ''}</td><td>{v.partyName}</td><td>{tTerm(v.category)} — {v.description}</td><td><b>{v.amount}</b></td>
              <td>{v.status === 'VOIDED' ? <Chip size="small" color="error" label={tr('cancelled5')} /> : <Stack direction="row"><Button size="small" onClick={() => void voucherApi.get(v.id).then(printVoucher)}>{tr('print')}</Button><Button size="small" color="error" onClick={() => setVoidFor(v)}>{tc('cancel')}</Button></Stack>}</td>
            </tr>))}{!rows.length && <tr><td colSpan={7}>{tr('thereAreNoVouchers')}</td></tr>}</tbody>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, mt: 1, alignItems: 'center' }}><Button size="small" disabled={page === 0} onClick={() => setPage(page - 1)}>{tr('previous')}</Button><Typography variant="caption">{tr('vouchersPage', { total, v1: page + 1 })}</Typography><Button size="small" disabled={(page + 1) * 25 >= total} onClick={() => setPage(page + 1)}>{tr('next')}</Button></Box>
      </Card>
      <Dialog open={!!f} onClose={() => setF(null)} fullWidth maxWidth="sm">
        <DialogTitle>{f ? VOUCHER_KIND[f.kind] : ''}</DialogTitle>
        {f && (
          <DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}>
            <TextField select label={tr('party2')} value={f.partyId} onChange={(e) => setF({ ...f, partyId: e.target.value })}><MenuItem value="">{tr('noRecordedPartyWriteTheName')}</MenuItem>{parties.filter((p) => p.isActive).map((p) => <MenuItem key={p.id} value={p.id}>{p.name} ({PARTY_KIND[p.kind]})</MenuItem>)}</TextField>
            {!f.partyId && <TextField label={f.kind === 'RECEIPT' ? tr('receivedFrom') : tr('beneficiaryName')} value={f.partyName} onChange={(e) => setF({ ...f, partyName: e.target.value })} />}
            {f.kind === 'DUE' && <TextField select label={tr('due4')} value={f.owedBy} onChange={(e) => setF({ ...f, owedBy: e.target.value })}><MenuItem value="PARTY">{tr('thePartyOwesTheUniversity')}</MenuItem><MenuItem value="UNIVERSITY">{tr('theUniversityOwesTheParty')}</MenuItem></TextField>}
            <TextField select label={tr('classification')} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{catsFor(f.kind).map((c) => <MenuItem key={c} value={c}>{tTerm(c)}</MenuItem>)}</TextField>
            {(f.kind === 'PAYMENT' || f.kind === 'RECEIPT') && <TextField select label={tr('unitCollegeDepartment')} value={f.unitId} onChange={(e) => setF({ ...f, unitId: e.target.value })}><MenuItem value="">{tr('universityGeneral')}</MenuItem>{bud.units.map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}</TextField>}
            <TextField label={tr('amount')} type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            <TextField label={tr('date')} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            {f.kind !== 'DUE' && <TextField select label={tr('cashbox')} value={f.cashboxId} onChange={(e) => setF({ ...f, cashboxId: e.target.value })}><MenuItem value="">—</MenuItem>{boxes.filter((b) => b.isActive).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>}
            {f.kind !== 'DUE' && <TextField select label={tr('paymentMethod2')} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><MenuItem value="CASH">{tr('cash')}</MenuItem><MenuItem value="TRANSFER">{tr('moneyTransfer')}</MenuItem><MenuItem value="CHEQUE">{tr('cheque')}</MenuItem></TextField>}
            <TextField label={tr('description2')} multiline minRows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Stack></DialogContent>
        )}
        <DialogActions><Button onClick={() => setF(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!f?.amount || !f?.description.trim()} onClick={() => void save()}>{tr('issueAndPrint')}</Button></DialogActions>
      </Dialog>
      <Dialog open={!!pf} onClose={() => setPf(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('newFinancialParty')}</DialogTitle>
        {pf && <DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}>
          <TextField select label={tr('type')} value={pf.kind} onChange={(e) => setPf({ ...pf, kind: e.target.value })}>{Object.entries(PARTY_KIND).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
          {pf.kind === 'STUDENT' ? <TextField label={tr('universityId')} value={pf.universityId} onChange={(e) => setPf({ ...pf, universityId: e.target.value })} /> : <TextField label={tr('name')} value={pf.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} />}
          <TextField label={tr('phone')} value={pf.phone} onChange={(e) => setPf({ ...pf, phone: e.target.value })} />
        </Stack></DialogContent>}
        <DialogActions><Button onClick={() => setPf(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void saveParty()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      <Dialog open={!!voidFor} onClose={() => setVoidFor(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('cancelVoucher', { number: voidFor?.number })}</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth label={tr('cancellationReason2')} sx={{ mt: 1 }} value={reason} onChange={(e) => setReason(e.target.value)} /></DialogContent>
        <DialogActions><Button onClick={() => setVoidFor(null)}>{tc('back')}</Button><Button color="error" variant="contained" disabled={!reason.trim()} onClick={() => void doVoid()}>{tr('cancelTheVoucher')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
