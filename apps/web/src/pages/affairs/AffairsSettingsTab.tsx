import { tc } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Chip, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getAffairsSettings, updateAffairsSettings, type SettingsView } from '../../api/affairs';
import { errorText } from './affairsUi';

const FIXED_RULES = [
  tr('theBasicRolesAreFixedStudent'),
  tr('theSystemAdministratorCanPerformAll'),
  tr('theUnitManagerAssignsAndRedistributes'),
  tr('anEmployeeWorksOnlyOnThe'),
  tr('aStudentSeesOnlyTheirOwn'),
  tr('noRecordIsEverPermanentlyDeleted'),
  tr('permissionsAreCheckedOnTheServer'),
];

export default function AffairsSettingsTab({ role }: { role: string }) {
  const isAdmin = role === 'SYSTEM_ADMIN';
  const [view, setView] = useState<SettingsView | null>(null);
  const [draft, setDraft] = useState<Record<string, boolean | number | string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { getAffairsSettings().then(setView).catch((cause) => setError(errorText(cause, tr('theSettingsCouldNotBeLoaded')))); }, []);

  if (!view) return error ? <Alert severity="error">{error}</Alert> : <Typography color="text.secondary">{tr('loading')}</Typography>;

  const value = (key: string) => (key in draft ? draft[key] : view.values[key]);
  const changed = Object.entries(draft).filter(([k, v]) => v !== view.values[k]);
  const general = view.definitions.filter((d) => d.group === 'general');
  const caps = view.definitions.filter((d) => d.group === 'capabilities');

  async function save() {
    if (!view) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const payload: Record<string, boolean | number> = {};
      for (const [k, v] of changed) {
        const def = view.definitions.find((d) => d.key === k);
        payload[k] = def?.type === 'int' ? Number(v) : (v as boolean);
      }
      setView(await updateAffairsSettings(payload)); setDraft({}); setMessage(tr('theSettingsWereSaved'));
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2}>
      {!isAdmin && <Alert severity="info">{tr('onlyTheSystemAdministratorCanEdit')}</Alert>}
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('generalSettings')}</Typography>
        <Stack spacing={1.5}>
          {general.map((d) => (
            <Box key={d.key} sx={{ display: 'flex', gap: 2, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <Box sx={{ flex: 1, minWidth: 220 }}>
                <Typography sx={{ fontWeight: 600 }}>{d.label}</Typography>
                <Typography variant="body2" color="text.secondary">{d.description}</Typography>
              </Box>
              {d.type === 'boolean'
                ? <Switch checked={Boolean(value(d.key))} disabled={!isAdmin || busy} onChange={(e) => setDraft({ ...draft, [d.key]: e.target.checked })} slotProps={{ input: { 'aria-label': d.label } }} />
                : <TextField size="small" type="number" label={d.label} sx={{ width: 120 }} disabled={!isAdmin || busy} value={String(value(d.key))} onChange={(e) => setDraft({ ...draft, [d.key]: e.target.value === '' ? '' : Number(e.target.value) })} slotProps={{ htmlInput: { min: d.min, max: d.max } }} />}
            </Box>
          ))}
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('rolePermissionsWithinTheFixedRoles')}</Typography>
        <TableContainer>
          <Table size="small" aria-label={tr('permissionMatrix')}>
            <TableHead><TableRow><TableCell>{tr('action')}</TableCell><TableCell>{tr('studentAffairsOfficerRegistrar')}</TableCell><TableCell>{tr('systemAdministrator')}</TableCell><TableCell>{tc('student')}</TableCell></TableRow></TableHead>
            <TableBody>
              {caps.map((d) => (
                <TableRow key={d.key}>
                  <TableCell><b>{d.label}</b><br /><Typography variant="caption" color="text.secondary">{d.description}</Typography></TableCell>
                  <TableCell><Switch checked={Boolean(value(d.key))} disabled={!isAdmin || busy} onChange={(e) => setDraft({ ...draft, [d.key]: e.target.checked })} slotProps={{ input: { 'aria-label': tr('forTheEmployee', { label: d.label }) } }} /></TableCell>
                  <TableCell><Chip size="small" color="success" label={tr('always')} /></TableCell>
                  <TableCell><Chip size="small" variant="outlined" label="—" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {isAdmin && (
        <Stack direction="row" spacing={1}>
          <Button variant="contained" disabled={busy || changed.length === 0} onClick={save}>{tr('saveTheChanges', { v0: changed.length ? ` (${changed.length})` : '' })}</Button>
          <Button disabled={busy || changed.length === 0} onClick={() => setDraft({})}>{tr('goBack')}</Button>
        </Stack>
      )}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('fixedRules')}</Typography>
        <Stack component="ul" spacing={0.5} sx={{ m: 0, ps: 2 }}>
          {FIXED_RULES.map((r) => <Typography component="li" variant="body2" key={r}>{r}</Typography>)}
        </Stack>
      </Paper>
    </Stack>
  );
}
