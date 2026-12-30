import { tr } from './i18n';
import { start, tc, tTerm } from '../../i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { financeFileApi, type PriceOptions, type PriceRow, type PriceScope } from '../../api/finance';

const SCOPE_LABEL: Record<PriceScope, string> = { UNIVERSITY: tr('wholeUniversity'), COLLEGE: tc('college'), DEPARTMENT: tc('department'), PROGRAM: tr('programMajor') };
const today = () => new Date().toISOString().slice(0, 10);

export default function PricesTab() {
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [opts, setOpts] = useState<PriceOptions | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [f, setF] = useState({ scopeType: 'UNIVERSITY' as PriceScope, scopeId: '', level: '', price: '', from: today(), note: '' });
  const [cancel, setCancel] = useState<PriceRow | null>(null); const [reason, setReason] = useState('');
  const reload = useCallback(() => { financeFileApi.prices().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => { reload(); financeFileApi.priceOptions().then(setOpts).catch(() => undefined); }, [reload]);
  const choices = useMemo(() => (!opts ? [] : f.scopeType === 'COLLEGE' ? opts.colleges : f.scopeType === 'DEPARTMENT' ? opts.departments : f.scopeType === 'PROGRAM' ? opts.programs : []), [opts, f.scopeType]);
  const save = async () => {
    try {
      await financeFileApi.createPrice({ scopeType: f.scopeType, scopeId: f.scopeType === 'UNIVERSITY' ? null : f.scopeId, levelNumber: f.level ? Number(f.level) : null, pricePerHour: Number(f.price), effectiveFrom: f.from, note: f.note });
      setOk(tr('thePriceWasAddedTheNew')); setErr(''); setF({ ...f, price: '', note: '' }); reload();
    } catch (e) { setErr(accessError(e)); }
  };
  const doCancel = async () => { if (!cancel) return; try { await financeFileApi.cancelPrice(cancel.id, reason); setCancel(null); setReason(''); reload(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('addACreditHourPrice')}</Typography>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <TextField select size="small" label={tr('appliesTo')} value={f.scopeType} onChange={(e) => setF({ ...f, scopeType: e.target.value as PriceScope, scopeId: '' })} sx={{ minWidth: 160 }}>
            {(Object.keys(SCOPE_LABEL) as PriceScope[]).map((k) => <MenuItem key={k} value={k}>{SCOPE_LABEL[k]}</MenuItem>)}
          </TextField>
          {f.scopeType !== 'UNIVERSITY' && (
            <TextField select size="small" label={SCOPE_LABEL[f.scopeType]} value={f.scopeId} onChange={(e) => setF({ ...f, scopeId: e.target.value })} sx={{ minWidth: 240 }}>
              {choices.map((c) => <MenuItem key={c.id} value={c.id}>{tTerm(c.nameAr)}</MenuItem>)}
            </TextField>
          )}
          <TextField size="small" type="number" label={tr('academicLevelOptional')} value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} sx={{ width: 190 }} />
          <TextField size="small" type="number" label={tr('hourPrice')} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} sx={{ width: 140 }} />
          <TextField size="small" type="date" label={tr('appliesFrom')} slotProps={{ inputLabel: { shrink: true } }} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          <TextField size="small" label={tr('note')} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <Button variant="contained" disabled={!f.price || (f.scopeType !== 'UNIVERSITY' && !f.scopeId)} onClick={save}>{tr('add')}</Button>
        </Box>
        <Typography variant="body2" color="text.secondary">{tr('theMostSpecificOneAppliesProgram')}</Typography>
      </Card>
      <Card>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 1, textAlign: start, borderBottom: '1px solid', borderColor: 'divider' } }}>
          <thead><tr><th>{tr('scope')}</th><th>{tr('level')}</th><th>{tr('hourPrice')}</th><th>{tr('startsFrom')}</th><th>{tr('status')}</th><th>{tr('addedBy')}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ opacity: r.cancelled ? 0.55 : 1 }}>
                <td>{SCOPE_LABEL[r.scopeType]}{r.scopeType !== 'UNIVERSITY' ? `: ${r.scopeName}` : ''}</td>
                <td>{r.levelNumber ?? tr('allLevels')}</td><td><b>{r.pricePerHour}</b></td><td>{r.effectiveFrom}</td>
                <td>{r.cancelled ? <Chip size="small" label={tr('cancelled6', { v0: r.cancelReason ?? '' })} /> : r.isCurrent ? <Chip size="small" color="success" label={tr('inEffect')} /> : r.isFuture ? <Chip size="small" color="info" label={tr('future')} /> : <Chip size="small" variant="outlined" label={tr('earlierReplaced')} />}</td>
                <td>{r.createdBy}</td>
                <td>{!r.cancelled && <Button size="small" color="error" onClick={() => setCancel(r)}>{tc('cancel')}</Button>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7}>{tr('thereAreNoPricesYetAdd')}</td></tr>}
          </tbody>
        </Box>
      </Card>
      <Dialog open={Boolean(cancel)} onClose={() => setCancel(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('cancelAPrice')}</DialogTitle>
        <DialogContent sx={{ pt: 1 }}><TextField fullWidth autoFocus label={tr('cancellationReason2')} value={reason} onChange={(e) => setReason(e.target.value)} /></DialogContent>
        <DialogActions><Button onClick={() => setCancel(null)}>{tc('back')}</Button><Button color="error" variant="contained" disabled={reason.trim().length < 3} onClick={doCancel}>{tr('cancelThePrice')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
