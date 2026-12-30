import { tr } from './i18n';
import { dir, tc, tTerm } from '../../i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import { PageHeader, Panel, PanelGrid, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { ACCESS_ACTION_LABELS, accessApi, accessError, type PermissionRow, type UserProfile } from '../../api/access';
import { fmtDate, fmtDateTime, userName } from './accessFormat';
import { formatAuditDetails } from './auditFormat';
import { useCodeNames } from '../../api/codeNames';
import { ScopePicker, type ScopeValue } from './accessParts';
import { safeLabel } from '../../api/safeLabel';

const SOURCE_LABELS: Record<string, string> = { BASE: tr('accountRole'), ROLE: tr('jobRole2'), DELEGATION: tc('delegation'), GRANT: tr('directGrant') };

export default function AccessUserProfilePage() {
  const { id = '' } = useParams();
  const codeNames = useCodeNames();
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [perms, setPerms] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [ov, setOv] = useState<{ effect: 'GRANT' | 'DENY'; permissionKey: string; reason: string; expiresAt: string }>({ effect: 'GRANT', permissionKey: '', reason: '', expiresAt: '' });
  const [scope, setScope] = useState<ScopeValue>({ scopeType: 'UNIVERSITY', scopeId: '' });

  useEffect(() => {
    let alive = true;
    Promise.all([accessApi.profile(id), accessApi.permissions()])
      .then(([p, all]) => { if (!alive) return; setProfile(p); setPerms(all); setError(''); })
      .catch((e) => { if (alive) setError(accessError(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, tick]);

  const effective = useMemo(() => (profile?.effective ?? []).filter((e) => !filter.trim() || `${e.nameAr} ${e.key} ${e.moduleLabel}`.includes(filter.trim())), [profile, filter]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setSuccess('');
    try { await action(); setSuccess(message); reload(); return true; } catch (e) { setError(accessError(e)); return false; } finally { setBusy(false); }
  };
  const addOverride = async () => {
    const ok = await run(() => accessApi.addOverride({ userId: id, permissionKey: ov.permissionKey, effect: ov.effect, scopeType: ov.effect === 'DENY' ? 'UNIVERSITY' : scope.scopeType, scopeId: ov.effect === 'DENY' ? undefined : scope.scopeId || undefined, reason: ov.reason, expiresAt: ov.expiresAt || undefined }), ov.effect === 'GRANT' ? tr('thePermissionWasGivenDirectly') : tr('thePermissionWasBlockedForThe'));
    if (ok) setOpen(false);
  };

  const head = (labels: string[]) => <TableHead><TableRow>{labels.map((h, i) => <TableCell key={i} sx={{ fontWeight: 800, color: universityColors.textSecondary, whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>;

  return (
    <Box dir={dir} sx={{ width: '100%' }}>
      <PageHeader icon={<PersonRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h4" component="h1">{tr('userPermissionFile')}</Typography>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>{tr('actualPermissionsAndTheSourceOf')}</Typography>
        </Box>
        <Button component={RouterLink} to="/access" variant="outlined" startIcon={<PreviousArrowIcon />} sx={{ borderRadius: '10px' }}>{tr('rolesAndPermissions')}</Button>
      </PageHeader>

      {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>{success}</Alert>}

      {loading ? <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 240 }}><CircularProgress /></Box> : profile && (
        <>
          <Panel title={userName(profile.user)} icon={<PersonRoundedIcon />}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip size="small" label={profile.user.email} variant="outlined" />
              <Chip size="small" label={tr('accountType2', { roleName: tTerm(profile.user.roleName) })} sx={{ bgcolor: TONES.blue.soft, color: TONES.blue.main }} />
              <Chip size="small" label={profile.user.status === 'ACTIVE' ? tr('active') : tr('inactive')} sx={{ bgcolor: profile.user.status === 'ACTIVE' ? TONES.green.soft : '#F1F3F5', color: profile.user.status === 'ACTIVE' ? TONES.green.main : universityColors.textSecondary }} />
              <Chip size="small" label={tr('lastSignIn', { v0: profile.user.lastLoginAt ? fmtDateTime(profile.user.lastLoginAt) : '—' })} variant="outlined" />
            </Stack>
          </Panel>
          <Box sx={{ height: 16 }} />
          <StatRow>
            <StatTile label={tr('actualPermissions')} value={profile.effectiveCount} hint={tr('permissionsGiven')} icon={<KeyRoundedIcon />} tone="green" />
            <StatTile label={tr('blockedPermissions')} value={profile.deniedCount} hint={tr('directBlocks')} icon={<ReportProblemRoundedIcon />} tone="red" />
            <StatTile label={tr('assignedRoles')} value={profile.assignments.length} hint={tr('assign')} icon={<PersonRoundedIcon />} tone="blue" />
            <StatTile label={tr('delegationsReceived')} value={profile.delegationsReceived.length} hint={tc('delegation')} icon={<ScheduleRoundedIcon />} tone="gold" />
          </StatRow>

          <PanelGrid>
            <Panel title={tr('actualPermissionsAndTheirSource')} icon={<KeyRoundedIcon />}>
              <TextField size="small" placeholder={tc('search')} value={filter} onChange={(e) => setFilter(e.target.value)} fullWidth sx={{ mb: 1.5 }} />
              <Box sx={{ overflow: 'auto', maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  {head([tr('permission'), tr('source'), tr('status')])}
                  <TableBody>
                    {effective.map((e) => (
                      <TableRow key={e.key}>
                        <TableCell><Typography sx={{ fontWeight: 700, fontSize: 13 }}>{tTerm(e.nameAr)}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{e.moduleLabel}</Typography></TableCell>
                        <TableCell sx={{ fontSize: 12 }}>{e.sources.map((s, i) => <Box key={i}>{SOURCE_LABELS[s.type]}: {s.label} · {s.scopeLabel}{s.until ? ` ${tr('until2', { until: fmtDate(s.until) })}` : ''}</Box>)}</TableCell>
                        <TableCell>{e.denied ? <Chip size="small" label={tr('blocked')} sx={{ bgcolor: TONES.red.soft, color: TONES.red.main, fontWeight: 700 }} /> : <Chip size="small" label={tr('active2')} sx={{ bgcolor: TONES.green.soft, color: TONES.green.main, fontWeight: 700 }} />}</TableCell>
                      </TableRow>
                    ))}
                    {!effective.length && <TableRow><TableCell colSpan={3} align="center" sx={{ py: 3, color: universityColors.textSecondary }}>{tr('noMatchingPermissions')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
            </Panel>

            <Panel title={tr('assignedRoles')} icon={<PersonRoundedIcon />}>
              <Stack spacing={1}>
                {profile.assignments.map((a) => (
                  <Box key={a.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
                    <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{tTerm(a.roleName)}</Typography><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tr('scopeFrom', { scopeLabel: a.scopeLabel, startsAt: fmtDate(a.startsAt), v2: a.endsAt ? ` ${tr('until3', { endsAt: fmtDate(a.endsAt) })}` : '' })}</Typography></Box>
                    <Chip size="small" label={a.active ? tr('active') : tr('notInEffect')} />
                    <Button size="small" color="error" disabled={busy} onClick={() => void run(() => accessApi.unassign(a.id), tr('theAssignmentWasWithdrawn'))}>{tr('withdraw')}</Button>
                  </Box>
                ))}
                {!profile.assignments.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{tr('noJobRolesAreAssignedThe')}</Typography>}
                <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tr('toAssignANewRoleUse')}</Typography>
              </Stack>
            </Panel>

            <Panel title={tr('directExceptionsGiveBlock')} icon={<KeyRoundedIcon />}>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  {head([tr('permission'), tr('type'), tr('scope2'), tr('reason'), ''])}
                  <TableBody>
                    {profile.overrides.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell sx={{ fontWeight: 700 }}>{o.permissionName}</TableCell>
                        <TableCell><Chip size="small" label={o.effect === 'GRANT' ? tr('give') : tr('block')} sx={{ fontWeight: 700, bgcolor: o.effect === 'GRANT' ? TONES.green.soft : TONES.red.soft, color: o.effect === 'GRANT' ? TONES.green.main : TONES.red.main }} /></TableCell>
                        <TableCell>{o.scopeLabel}</TableCell><TableCell sx={{ fontSize: 12 }}>{o.reason ?? '—'}{o.expiresAt ? ` ${tr('until4', { expiresAt: fmtDate(o.expiresAt) })}` : ''}</TableCell>
                        <TableCell><Button size="small" color="error" disabled={busy} onClick={() => void run(() => accessApi.removeOverride(o.id), tr('theExceptionWasDeleted'))}>{tc('delete')}</Button></TableCell>
                      </TableRow>
                    ))}
                    {!profile.overrides.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: universityColors.textSecondary }}>{tr('thereAreNoExceptions')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              <Button size="small" startIcon={<AddRoundedIcon />} sx={{ mt: 1.5 }} onClick={() => { setOv({ effect: 'GRANT', permissionKey: '', reason: '', expiresAt: '' }); setScope({ scopeType: 'UNIVERSITY', scopeId: '' }); setOpen(true); }}>{tr('addAnException')}</Button>
              <Typography sx={{ mt: 1, fontSize: 12, color: universityColors.textSecondary }}>{tr('aBlockAlwaysOverridesAnythingGiven')}</Typography>
            </Panel>

            <Panel title={tr('delegations')} icon={<ScheduleRoundedIcon />}>
              <Stack spacing={1}>
                {[...profile.delegationsReceived.map((d) => ({ ...d, dir: tr('receivedFrom') })), ...profile.delegationsGiven.map((d) => ({ ...d, dir: tr('delegatedTo2') }))].map((d) => (
                  <Box key={d.id} sx={{ p: 1.25, border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>{d.what}</Typography>
                    <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{d.dir} {d.other} · {d.scopeLabel} · {fmtDate(d.startsAt)} – {fmtDate(d.endsAt)} · {({ ACTIVE: tr('inEffect'), PENDING: tr('notStarted'), ENDED: tr('ended'), REVOKED: tr('cancelled') } as Record<string, string>)[d.state] ?? safeLabel(d.state)}</Typography>
                  </Box>
                ))}
                {!profile.delegationsReceived.length && !profile.delegationsGiven.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{tr('thereAreNoDelegations')}</Typography>}
              </Stack>
            </Panel>

            <Panel title={tr('conflicts')} icon={<ReportProblemRoundedIcon />}>
              <Stack spacing={1}>
                {profile.conflicts.map((c) => <Alert key={c.id} severity="warning" sx={{ fontSize: 13 }}>{c.label}</Alert>)}
                {!profile.conflicts.length && <Alert severity="success" sx={{ fontSize: 13 }}>{tr('thisUserHasNoConflicts')}</Alert>}
              </Stack>
            </Panel>

            <Panel title={tr('latestOperations')} icon={<HistoryRoundedIcon />}>
              <Stack spacing={1.25}>
                {profile.audit.map((l) => {
                  const meta = ACCESS_ACTION_LABELS[l.action] ?? { label: tr('otherOperation'), tone: 'navy' as const };
                  return (
                    <Box key={l.id} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                      <Chip size="small" label={meta.label} sx={{ bgcolor: TONES[meta.tone].soft, color: TONES[meta.tone].main, fontWeight: 700, minWidth: 110 }} />
                      <Box sx={{ minWidth: 0, flex: 1 }}><Typography sx={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>{formatAuditDetails(l.details, codeNames)}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{l.actor} · {fmtDateTime(l.createdAt)}</Typography></Box>
                    </Box>
                  );
                })}
                {!profile.audit.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{tr('thereAreNoOperations')}</Typography>}
              </Stack>
            </Panel>
          </PanelGrid>
        </>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('directException')}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          <TextField size="small" select label={tr('type')} value={ov.effect} onChange={(e) => setOv({ ...ov, effect: e.target.value as 'GRANT' | 'DENY' })} fullWidth><MenuItem value="GRANT">{tc('permissionGranted')}</MenuItem><MenuItem value="DENY">{tr('blockAPermission')}</MenuItem></TextField>
          <TextField size="small" select label={tr('permission')} value={ov.permissionKey} onChange={(e) => setOv({ ...ov, permissionKey: e.target.value })} fullWidth>{perms.map((p) => <MenuItem key={p.key} value={p.key}>{p.moduleLabel} — {tTerm(p.nameAr)}</MenuItem>)}</TextField>
          {ov.effect === 'GRANT' ? <ScopePicker value={scope} onChange={setScope} /> : <Alert severity="info" sx={{ fontSize: 12.5 }}>{tr('theBlockAppliesToTheWhole')}</Alert>}
          <TextField size="small" type="date" label={tr('endsOnOptional')} value={ov.expiresAt} onChange={(e) => setOv({ ...ov, expiresAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" label={tr('reason')} value={ov.reason} onChange={(e) => setOv({ ...ov, reason: e.target.value })} fullWidth />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>{tc('cancel')}</Button><Button variant="contained" disabled={busy || !ov.permissionKey || ov.reason.trim().length < 3} onClick={() => void addOverride()}>{tc('save')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
