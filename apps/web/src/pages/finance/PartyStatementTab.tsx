import { tr } from './i18n';
import { start, tTerm, tc } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Card, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { voucherApi, PARTY_KIND, VOUCHER_KIND, type Party, type PartyStatement } from '../../api/finance';
import { printPartyStatement } from './voucherPrint';

export default function PartyStatementTab() {
  const [kind, setKind] = useState(''); const [parties, setParties] = useState<Party[]>([]);
  const [partyId, setPartyId] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [st, setSt] = useState<PartyStatement | null>(null); const [err, setErr] = useState('');
  useEffect(() => { voucherApi.parties({ kind: kind || undefined }).then(setParties).catch((e) => setErr(accessError(e))); }, [kind]);
  const show = async () => { setErr(''); try { setSt(await voucherApi.statement(partyId, { from: from || undefined, to: to || undefined })); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" select label={tr('partyType')} value={kind} onChange={(e) => { setKind(e.target.value); setPartyId(''); }} sx={{ minWidth: 130 }}><MenuItem value="">{tc('all')}</MenuItem>{Object.entries(PARTY_KIND).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
        <TextField size="small" select label={tr('party2')} value={partyId} onChange={(e) => setPartyId(e.target.value)} sx={{ minWidth: 220 }}>{parties.map((p) => <MenuItem key={p.id} value={p.id}>{p.name} ({PARTY_KIND[p.kind]})</MenuItem>)}</TextField>
        <TextField size="small" type="date" label={tr('from2')} value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label={tr('to2')} value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button variant="contained" disabled={!partyId} onClick={() => void show()}>{tr('showTheStatement')}</Button>
        {st && <Button onClick={() => printPartyStatement(st)}>{tr('print')}</Button>}
      </Card>
      {st && (
        <Card sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('accountStatementOf', { name: st.party.name })}</Typography>
          <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 1, fontSize: 13 }}>
            <span>{tr('received2')} <b>{st.totals.receipts}</b></span><span>{tr('paid5')} <b>{st.totals.payments}</b></span><span>{tr('advances')} <b>{st.totals.advances}</b></span><span>{tr('dueFromTheParty')} <b>{st.totals.duesOnParty}</b></span><span>{tr('dueFromTheUniversity')} <b>{st.totals.duesOnUniversity}</b></span>
          </Box>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
            <thead><tr><th>{tr('date')}</th><th>{tr('voucher')}</th><th>{tr('type')}</th><th>{tr('description2')}</th><th>{tr('amount')}</th><th>{tr('balance2')}</th></tr></thead>
            <tbody>
              <tr><td colSpan={5}>{tr('openingBalance2')}</td><td>{st.opening}</td></tr>
              {st.lines.map((l) => <tr key={l.id}><td>{l.date.slice(0, 10)}</td><td>{l.number}</td><td>{VOUCHER_KIND[l.kind]}{l.kind === 'DUE' ? (l.owedBy === 'UNIVERSITY' ? ` ${tr('fromTheUniversity')}` : ` ${tr('fromTheParty')}`) : ''}</td><td>{tTerm(l.category)} — {l.description}</td><td>{l.amount}</td><td>{l.balance}</td></tr>)}
              <tr><td colSpan={5}><b>{tr('closingBalance')}</b></td><td><b>{st.closing}</b></td></tr>
            </tbody>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{tr('aPositiveBalanceMeansTheParty', { v0: st.note ? ` ${st.note}` : '' })}</Typography>
        </Card>
      )}
    </Box>
  );
}
