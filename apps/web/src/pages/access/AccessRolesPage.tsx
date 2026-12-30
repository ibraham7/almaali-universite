import { tr } from './i18n';
import { dir, isRtl, tc, tTerm } from '../../i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Checkbox, Chip, CircularProgress, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, InputAdornment, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import { PageHeader, Panel, PanelGrid, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import {
  ACCESS_ACTION_LABELS, accessApi, accessError, type AccessOverview, type AuditRow, type ConflictsView, type DelegationRow, type PermissionRow, type RoleDetails, type RolePreview, type RoleRow, type UserHit, type UserProfile,
} from '../../api/access';
import { fmtDate, fmtDateTime, userName } from './accessFormat';
import { ScopePicker, UserPicker, type ScopeValue } from './accessParts';
import AccessAuditDialog from './AccessAuditDialog';
import { useAuth } from '../../auth/AuthContext';
import { ACCOUNT_TYPES, type RoleCode } from '../../api/users';

// الأدوار النظامية المقابلة لأنواع الحسابات (مدير، موظف، طالب...) لا تُسند؛ تتحدد من نوع الحساب.
const isAccountTypeRole = (r: { isSystem: boolean; code: string }) => r.isSystem && ACCOUNT_TYPES.includes(r.code as RoleCode);

const UNI: ScopeValue = { scopeType: 'UNIVERSITY', scopeId: '' };

function StatusChip({ active }: { active: boolean }) {
  return <Chip size="small" label={active ? tr('active') : tr('disabled')} sx={{ fontWeight: 700, bgcolor: active ? TONES.green.soft : '#F1F3F5', color: active ? TONES.green.main : universityColors.textSecondary }} />;
}

export default function AccessRolesPage() {
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const [overview, setOverview] = useState<AccessOverview | null>(null);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [perms, setPerms] = useState<PermissionRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [conflicts, setConflicts] = useState<ConflictsView | null>(null);
  const [delegations, setDelegations] = useState<DelegationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<string>('');
  const [detail, setDetail] = useState<RoleDetails | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [permQ, setPermQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<RolePreview | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newRole, setNewRole] = useState({ code: '', nameAr: '', description: '' });

  const [asgUser, setAsgUser] = useState<UserHit | null>(null);
  const [asgRole, setAsgRole] = useState('');
  const [asgScope, setAsgScope] = useState<ScopeValue>(UNI);
  const [asgEnd, setAsgEnd] = useState('');
  const [asgProfile, setAsgProfile] = useState<UserProfile | null>(null);

  const [delOpen, setDelOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [del, setDel] = useState({ kind: 'PERMISSION', permissionKey: '', jobRoleId: '', endsAt: '', reason: '' });
  const [delUser, setDelUser] = useState<UserHit | null>(null);
  const [delScope, setDelScope] = useState<ScopeValue>(UNI);

  // التحميل العام (يُعاد عند أي تعديل).
  useEffect(() => {
    let alive = true;
    Promise.all([accessApi.overview(), accessApi.roles(), accessApi.permissions(), accessApi.audit(8), accessApi.conflicts(), accessApi.delegations()])
      .then(([o, r, p, a, c, d]) => { if (!alive) return; setOverview(o); setRoles(r); setPerms(p); setAudit(a); setConflicts(c); setDelegations(d); setError(''); setSelected((cur) => cur || r[0]?.id || ''); })
      .catch((e) => { if (alive) setError(accessError(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tick]);

  // تفاصيل الدور المختار.
  useEffect(() => {
    if (!selected) return undefined;
    let alive = true;
    accessApi.role(selected).then((d) => { if (!alive) return; setDetail(d); setName(d.nameAr); setDesc(d.description ?? ''); setDraft(new Set(d.permissionKeys)); }).catch((e) => { if (alive) setError(accessError(e)); });
    return () => { alive = false; };
  }, [selected, tick]);

  // الإسنادات الحالية للمستخدم المختار.
  useEffect(() => {
    if (!asgUser) return undefined;
    let alive = true;
    accessApi.profile(asgUser.id).then((p) => { if (alive) setAsgProfile(p); }).catch(() => { if (alive) setAsgProfile(null); });
    return () => { alive = false; };
  }, [asgUser, tick]);

  const visibleRoles = useMemo(() => roles.filter((r) => (status === 'all' || (status === 'active') === r.isActive) && (!q.trim() || `${r.nameAr} ${r.code} ${r.description ?? ''}`.includes(q.trim()))), [roles, q, status]);
  const groups = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const p of perms) { if (permQ.trim() && !`${p.nameAr} ${p.key} ${p.description}`.includes(permQ.trim())) continue; map.set(p.moduleLabel, [...(map.get(p.moduleLabel) ?? []), p]); }
    return [...map.entries()];
  }, [perms, permQ]);
  const assignable = roles.filter((r) => r.isActive && !isAccountTypeRole(r));
  const changed = detail ? draft.size !== detail.permissionKeys.length || detail.permissionKeys.some((k) => !draft.has(k)) : false;
  const metaChanged = detail ? name.trim() !== detail.nameAr || desc.trim() !== (detail.description ?? '') : false;
  // تعريف الأدوار وصلاحياتها لمدير النظام الأعلى فقط (الخادم يفرض ذلك أيضاً).
  const isSuper = useAuth().user?.accountType === 'SUPER_ADMIN';
  const locked = Boolean(detail?.locked) || !isSuper;

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setSuccess('');
    try { await action(); setSuccess(message); reload(); return true; } catch (e) { setError(accessError(e)); return false; } finally { setBusy(false); }
  };
  const toggle = (key: string) => setDraft((cur) => { const next = new Set(cur); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const startSave = async () => {
    if (!detail) return;
    if (metaChanged && !detail.isSystem) { const ok = await run(() => accessApi.updateRole(detail.id, { nameAr: name, description: desc }), tr('theRolesDetailsWereSaved')); if (!ok) return; }
    if (changed) {
      setBusy(true); setError('');
      try { setPreview(await accessApi.previewPermissions(detail.id, [...draft])); } catch (e) { setError(accessError(e)); } finally { setBusy(false); }
    }
  };
  const confirmPermissions = async () => { if (!detail) return; const ok = await run(() => accessApi.setPermissions(detail.id, [...draft]), tr('thePermissionChangeWasApprovedAnd')); if (ok) setPreview(null); };

  const createRole = async () => {
    const ok = await run(async () => { const { id } = await accessApi.createRole({ ...newRole, code: `ROLE_${Date.now().toString(36).toUpperCase()}`, permissionKeys: [] }); setSelected(id); }, tr('theRoleWasCreatedChooseIts'));
    if (ok) { setCreateOpen(false); setNewRole({ code: '', nameAr: '', description: '' }); }
  };
  const doAssign = async () => {
    if (!asgUser || !asgRole) return;
    await run(() => accessApi.assign({ userId: asgUser.id, jobRoleId: asgRole, scopeType: asgScope.scopeType, scopeId: asgScope.scopeId || undefined, endsAt: asgEnd || undefined }), tr('theRoleWasAssigned'));
  };
  const doDelegate = async () => {
    if (!delUser) return;
    const ok = await run(() => accessApi.delegate({ toUserId: delUser.id, kind: del.kind, permissionKey: del.kind === 'PERMISSION' ? del.permissionKey : undefined, jobRoleId: del.kind === 'ROLE' ? del.jobRoleId : undefined, scopeType: delScope.scopeType, scopeId: delScope.scopeId || undefined, endsAt: del.endsAt ? new Date(del.endsAt).toISOString() : undefined, reason: del.reason }), tr('theDelegationWasCreated'));
    if (ok) setDelOpen(false);
  };

  return (
    <Box dir={dir} sx={{ width: '100%' }}>
      <PageHeader icon={<AdminPanelSettingsRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h4" component="h1">{tr('rolesAndPermissionsManagement')}</Typography>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>{tr('manageJobRolesGivePermissionsAnd')}</Typography>
        </Box>
        {isSuper && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateOpen(true)} sx={{ borderRadius: '10px', px: 3 }}>{tr('createANewRole')}</Button>}
      </PageHeader>

      {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>{success}</Alert>}
      <Alert severity="info" sx={{ mb: 2, fontSize: 12.5 }}>{tr('theServerEnforcesThePermissionsMarked')}</Alert>

      {loading ? <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 240 }}><CircularProgress /></Box> : (
        <>
          <StatRow>
            <StatTile label={tr('jobRoles')} value={overview?.roles} hint={tr('activeRoles')} icon={<GroupsRoundedIcon />} tone="blue" />
            <StatTile label={tr('permissions')} value={overview?.permissions} hint={tr('definedPermissions')} icon={<KeyRoundedIcon />} tone="green" />
            <StatTile label={tr('activeDelegations')} value={overview?.delegations} hint={tr('currentDelegations')} icon={<ScheduleRoundedIcon />} tone="gold" />
            <StatTile label={tr('permissionConflicts')} value={overview?.conflicts} hint={tr('needReview')} icon={<ReportProblemRoundedIcon />} tone="red" />
          </StatRow>

          <PanelGrid>
            <Panel title={tr('jobRoleList')} icon={<GroupsRoundedIcon />}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1.5 }}>
                <TextField size="small" placeholder={tr('searchTheRoles')} value={q} onChange={(e) => setQ(e.target.value)} fullWidth slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
                <TextField size="small" select value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 130 }}>
                  <MenuItem value="all">{tr('allStatuses')}</MenuItem><MenuItem value="active">{tr('active')}</MenuItem><MenuItem value="inactive">{tr('disabled')}</MenuItem>
                </TextField>
              </Stack>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead><TableRow>{[tr('jobRole'), tr('permissions'), tr('users'), tr('status')].map((h) => <TableCell key={h} sx={{ fontWeight: 800, color: universityColors.textSecondary, whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
                  <TableBody>
                    {visibleRoles.map((r) => (
                      <TableRow key={r.id} hover selected={r.id === selected} onClick={() => setSelected(r.id)} sx={{ cursor: 'pointer' }}>
                        <TableCell sx={{ fontWeight: 700, color: universityColors.navyDark }}>{tTerm(r.nameAr)}{r.isSystem && <Chip size="small" label={isAccountTypeRole(r) ? tr('accountType') : tr('system')} sx={{ ms: 0.75, height: 18, fontSize: 10.5 }} />}</TableCell>
                        <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>{r.permissionsCount}</TableCell>
                        <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>{r.usersCount}</TableCell>
                        <TableCell><StatusChip active={r.isActive} /></TableCell>
                      </TableRow>
                    ))}
                    {!visibleRoles.length && <TableRow><TableCell colSpan={4} align="center" sx={{ color: universityColors.textSecondary, py: 3 }}>{tr('noMatchingRoles')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              <Typography sx={{ mt: 1.5, fontSize: 12, color: universityColors.textSecondary }}>{tr('showingOfRoles', { count: visibleRoles.length, count1: roles.length })}</Typography>
            </Panel>

            <Panel title={detail ? tr('roleDetails', { nameAr: tTerm(detail.nameAr) }) : tr('roleDetails2')} icon={<AdminPanelSettingsRoundedIcon />}>
              {!detail ? <Typography sx={{ color: universityColors.textSecondary }}>{tr('chooseARoleFromTheList')}</Typography> : (
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    {detail.isSystem && <Chip size="small" label={tr('systemRoleCannotBeDeleted')} sx={{ bgcolor: TONES.blue.soft, color: TONES.blue.main }} />}
                    <Box sx={{ flex: 1 }} />
                    {!locked && isSuper && <FormControlLabel control={<Switch size="small" checked={detail.isActive} disabled={busy} onChange={(_, v) => void run(() => accessApi.updateRole(detail.id, { isActive: v }), v ? tr('theRoleWasActivated') : tr('theRoleWasDisabledNotDeleted'))} />} label={<Typography sx={{ fontSize: 13 }}>{detail.isActive ? tr('enabled') : tr('disabled')}</Typography>} />}
                  </Stack>
                  <TextField size="small" label={tr('roleName')} value={name} onChange={(e) => setName(e.target.value)} disabled={detail.isSystem} fullWidth />
                  <TextField size="small" label={tr('roleDescription')} value={desc} onChange={(e) => setDesc(e.target.value)} disabled={detail.isSystem} multiline minRows={2} fullWidth />
                  <Typography sx={{ fontWeight: 800, fontSize: 14, color: universityColors.navyDark }}>{tr('permissionsLinkedToTheRole')} <Box component="span" sx={{ color: universityColors.textSecondary, fontWeight: 600 }}>{tr('of2', { size: draft.size, count: perms.length })}</Box></Typography>
                  {detail.locked && <Alert severity="info" sx={{ fontSize: 12.5 }}>{tr('theSystemAdministratorAlwaysHasAll')}</Alert>}
                  {!detail.locked && !isSuper && <Alert severity="info" sx={{ fontSize: 12.5 }}>{tr('editingRolesAndTheirPermissionsIs')}</Alert>}
                  <TextField size="small" placeholder={tr('searchTheCentralPermissionRegister')} value={permQ} onChange={(e) => setPermQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
                  <Box sx={{ maxHeight: 320, overflowY: 'auto', border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
                    {groups.map(([module, items]) => {
                      const count = items.filter((i) => draft.has(i.key)).length;
                      const isOpen = open === module || Boolean(permQ.trim());
                      return (
                        <Box key={module} sx={{ borderBottom: `1px solid ${universityColors.border}`, '&:last-child': { borderBottom: 0 } }}>
                          <Box onClick={() => setOpen(isOpen && !permQ.trim() ? null : module)} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1, cursor: 'pointer', '&:hover': { bgcolor: '#F7F9FC' } }}>
                            <ExpandMoreRoundedIcon sx={{ fontSize: 20, transform: isOpen ? 'none' : isRtl ? 'rotate(90deg)' : 'rotate(-90deg)', transition: '.2s', color: universityColors.textSecondary }} />
                            <Typography sx={{ flex: 1, fontWeight: 700, fontSize: 13.5 }}>{module}</Typography>
                            <Chip size="small" label={`${count}/${items.length}`} sx={{ bgcolor: TONES.blue.soft, color: TONES.blue.main, fontWeight: 700 }} />
                          </Box>
                          <Collapse in={isOpen}>
                            <Box sx={{ px: 2, pb: 1 }}>
                              {items.map((i) => (
                                <Tooltip key={i.key} title={`${i.description} — ${i.key}`} placement="top-start">
                                  <FormControlLabel sx={{ display: 'flex', marginInlineStart: 0 }} control={<Checkbox size="small" checked={draft.has(i.key)} disabled={locked || busy} onChange={() => toggle(i.key)} />}
                                    label={<Typography component="span" sx={{ fontSize: 13 }}>{tTerm(i.nameAr)}
                                      {i.sensitive && <Chip size="small" label={tr('sensitive')} sx={{ ms: 0.75, height: 18, fontSize: 10.5, bgcolor: TONES.red.soft, color: TONES.red.main, fontWeight: 700 }} />}
                                      {i.enforced && <Chip size="small" label={tr('enforced')} sx={{ ms: 0.75, height: 18, fontSize: 10.5, bgcolor: TONES.green.soft, color: TONES.green.main, fontWeight: 700 }} />}
                                    </Typography>} />
                                </Tooltip>
                              ))}
                            </Box>
                          </Collapse>
                        </Box>
                      );
                    })}
                  </Box>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Button variant="contained" disabled={busy || locked || (!changed && !(metaChanged && !detail.isSystem))} onClick={() => void startSave()} sx={{ borderRadius: '10px' }}>{changed ? tr('reviewTheEffectAndSave') : tc('save')}</Button>
                    <Button variant="outlined" disabled={busy || (!changed && !metaChanged)} onClick={() => { setName(detail.nameAr); setDesc(detail.description ?? ''); setDraft(new Set(detail.permissionKeys)); }} sx={{ borderRadius: '10px' }}>{tr('discardTheChanges')}</Button>
                    <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tr('usersHaveThisRole', { users: detail.users.length })}</Typography>
                  </Stack>
                  {detail.users.length > 0 && (
                    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                      {detail.users.slice(0, 12).map((u) => <Chip key={`${u.id}-${u.assignmentId}`} size="small" component={RouterLink} to={`/access/users/${u.id}`} clickable label={`${userName(u)} · ${u.scopeLabel}`} />)}
                    </Stack>
                  )}
                </Stack>
              )}
            </Panel>

            <Panel title={tr('assignRolesToTheUser')} icon={<PersonRoundedIcon />}>
              <Stack spacing={1.5}>
                <Alert severity="info" sx={{ fontSize: 12.5 }}>{tr('oneUserCanHaveMoreThan')}</Alert>
                <UserPicker value={asgUser} onChange={(u) => { setAsgUser(u); setAsgProfile(null); }} />
                {asgProfile?.assignments.map((a) => (
                  <Paper key={a.id} elevation={0} sx={{ p: 1.25, border: `1px solid ${universityColors.border}`, borderRadius: '12px', display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{tTerm(a.roleName)}</Typography><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tr('scope', { scopeLabel: a.scopeLabel, v1: a.endsAt ? ` ${tr('until', { endsAt: fmtDate(a.endsAt) })}` : '' })}</Typography></Box>
                    <Button size="small" color="error" disabled={busy} onClick={() => void run(() => accessApi.unassign(a.id), tr('theAssignmentWasWithdrawn'))}>{tr('withdraw')}</Button>
                  </Paper>
                ))}
                {asgUser && asgProfile && !asgProfile.assignments.length && <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>{tr('noRolesAreAssignedToThis')}</Typography>}
                <TextField size="small" select label={tr('role')} value={asgRole} onChange={(e) => setAsgRole(e.target.value)} fullWidth helperText={assignable.length ? undefined : tr('createAJobRoleFirstAccount')}>
                  {assignable.map((r) => <MenuItem key={r.id} value={r.id}>{tTerm(r.nameAr)}</MenuItem>)}
                </TextField>
                <ScopePicker value={asgScope} onChange={setAsgScope} />
                <TextField size="small" type="date" label={tr('endsOnOptional')} value={asgEnd} onChange={(e) => setAsgEnd(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                <Stack direction="row" spacing={1}>
                  <Button variant="contained" startIcon={<AddRoundedIcon />} disabled={busy || !asgUser || !asgRole || (asgScope.scopeType !== 'UNIVERSITY' && !asgScope.scopeId)} onClick={() => void doAssign()} sx={{ borderRadius: '10px' }}>{tr('saveTheAssignment')}</Button>
                  {asgUser && <Button component={RouterLink} to={`/access/users/${asgUser.id}`} variant="outlined" sx={{ borderRadius: '10px' }}>{tr('viewThePermissionFile')}</Button>}
                </Stack>
              </Stack>
            </Panel>

            <Panel title={tr('temporaryDelegations')} icon={<ScheduleRoundedIcon />}>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead><TableRow>{[tr('delegatedTo'), tr('permissionRole'), tr('scope2'), tr('period'), tr('status'), ''].map((h, i) => <TableCell key={i} sx={{ fontWeight: 800, color: universityColors.textSecondary, whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
                  <TableBody>
                    {delegations.slice(0, 8).map((d) => (
                      <TableRow key={d.id}>
                        <TableCell sx={{ fontWeight: 700 }}>{d.toName}</TableCell><TableCell>{d.what}</TableCell><TableCell>{d.scopeLabel}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12 }}>{fmtDate(d.startsAt)} – {fmtDate(d.endsAt)}</TableCell>
                        <TableCell><Chip size="small" label={{ ACTIVE: tr('inEffect'), PENDING: tr('notStarted'), ENDED: tr('ended'), REVOKED: tr('cancelled') }[d.state]} sx={{ fontWeight: 700, bgcolor: d.state === 'ACTIVE' ? TONES.green.soft : '#F1F3F5', color: d.state === 'ACTIVE' ? TONES.green.main : universityColors.textSecondary }} /></TableCell>
                        <TableCell>{(d.state === 'ACTIVE' || d.state === 'PENDING') && <Button size="small" color="error" disabled={busy} onClick={() => void run(() => accessApi.revokeDelegation(d.id), tr('theDelegationWasCancelled'))}>{tc('cancel')}</Button>}</TableCell>
                      </TableRow>
                    ))}
                    {!delegations.length && <TableRow><TableCell colSpan={6} align="center" sx={{ color: universityColors.textSecondary, py: 3 }}>{tr('thereAreNoDelegationsYet')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              <Button size="small" startIcon={<AddRoundedIcon />} sx={{ mt: 1.5 }} onClick={() => { setDel({ kind: 'PERMISSION', permissionKey: '', jobRoleId: '', endsAt: '', reason: '' }); setDelUser(null); setDelScope(UNI); setDelOpen(true); }}>{tr('newDelegation')}</Button>
              <Typography sx={{ mt: 1, fontSize: 12, color: universityColors.textSecondary }}>{tr('temporaryDelegationsEndAutomaticallyOnTheir')}</Typography>
            </Panel>

            <Panel title={tr('operationsLog')} icon={<HistoryRoundedIcon />}>
              <Stack spacing={1.25}>
                {audit.map((l) => {
                  const meta = ACCESS_ACTION_LABELS[l.action] ?? { label: tr('otherOperation'), tone: 'navy' as const };
                  const t = TONES[meta.tone];
                  return (
                    <Box key={l.id} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                      <Chip size="small" label={meta.label} sx={{ bgcolor: t.soft, color: t.main, fontWeight: 700, minWidth: 110 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontSize: 13 }}>{l.target ? tr('on2', { target: l.target }) : '—'}</Typography>
                        <Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{l.actor} · {fmtDateTime(l.createdAt)}</Typography>
                      </Box>
                    </Box>
                  );
                })}
                {!audit.length && <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('thereAreNoRecordedOperationsYet')}</Typography>}
              </Stack>
              <Button size="small" startIcon={<HistoryRoundedIcon />} sx={{ mt: 1.5 }} onClick={() => setAuditOpen(true)}>{tr('viewAllOperations')}</Button>
            </Panel>

            <Panel title={tr('permissionConflicts')} icon={<VerifiedUserRoundedIcon />}>
              <Stack spacing={1.25}>
                {conflicts?.roleConflicts.map((c, i) => <Alert key={`r${i}`} severity="warning" sx={{ fontSize: 13 }}>{tr('inRoleUsers', { label: c.label, roleName: tTerm(c.roleName), usersCount: c.usersCount })}</Alert>)}
                {conflicts?.userConflicts.map((c, i) => <Alert key={`u${i}`} severity="warning" sx={{ fontSize: 13 }} action={<Button size="small" color="inherit" component={RouterLink} to={`/access/users/${c.userId}`}>{tr('review')}</Button>}>{c.label} — {c.userName}</Alert>)}
                {conflicts && !conflicts.total && <Alert severity="success" sx={{ fontSize: 13 }}>{tr('thereAreNoConflictsAtPresent')}</Alert>}
              </Stack>
            </Panel>
          </PanelGrid>
          <AccessAuditDialog open={auditOpen} onClose={() => setAuditOpen(false)} />
        </>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('createANewJobRole')}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label={tr('roleName')} value={newRole.nameAr} onChange={(e) => setNewRole({ ...newRole, nameAr: e.target.value })} fullWidth autoFocus />
          <TextField label={tr('shortDescription')} value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} multiline minRows={2} fullWidth />
          <Alert severity="info" sx={{ fontSize: 12.5 }}>{tr('aRoleIsDefinedOnceWithout')}</Alert>
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setCreateOpen(false)}>{tc('cancel')}</Button><Button variant="contained" disabled={busy || newRole.nameAr.trim().length < 3} onClick={() => void createRole()}>{tr('create')}</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('reviewTheEffectOfThePermission')}</DialogTitle>
        <DialogContent>{preview && (
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Alert severity="warning" sx={{ fontSize: 13 }}>{tr('theChangeWillApplyToUsers', { affectedCount: preview.affectedCount })}</Alert>
            {preview.added.length > 0 && <Box><Typography sx={{ fontWeight: 800, fontSize: 13, color: TONES.green.main }}>{tr('toBeAdded', { added: preview.added.length })}</Typography><Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 0.5 }}>{preview.added.map((p) => <Chip key={p.key} size="small" label={tTerm(p.nameAr)} sx={{ bgcolor: TONES.green.soft, color: TONES.green.main }} />)}</Stack></Box>}
            {preview.removed.length > 0 && <Box><Typography sx={{ fontWeight: 800, fontSize: 13, color: TONES.red.main }}>{tr('toBeWithdrawn', { removed: preview.removed.length })}</Typography><Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 0.5 }}>{preview.removed.map((p) => <Chip key={p.key} size="small" label={tTerm(p.nameAr)} sx={{ bgcolor: TONES.red.soft, color: TONES.red.main }} />)}</Stack></Box>}
            {preview.affectedUsers.length > 0 && <Box><Typography sx={{ fontWeight: 800, fontSize: 13 }}>{tr('affectedUsers')}</Typography><Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 0.5 }}>{preview.affectedUsers.map((u) => <Chip key={u.id} size="small" label={userName(u)} variant="outlined" />)}</Stack></Box>}
          </Stack>
        )}</DialogContent>
        <DialogActions><Button onClick={() => setPreview(null)}>{tc('back')}</Button><Button variant="contained" disabled={busy} onClick={() => void confirmPermissions()}>{tr('approveTheChange')}</Button></DialogActions>
      </Dialog>

      <Dialog open={delOpen} onClose={() => setDelOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('newDelegation')}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          <UserPicker value={delUser} onChange={setDelUser} label={tr('delegate')} />
          <TextField size="small" select label={tr('delegationType')} value={del.kind} onChange={(e) => setDel({ ...del, kind: e.target.value })} fullWidth><MenuItem value="PERMISSION">{tr('specificPermission')}</MenuItem><MenuItem value="ROLE">{tr('allTasksOfARole')}</MenuItem></TextField>
          {del.kind === 'PERMISSION'
            ? <TextField size="small" select label={tr('permission')} value={del.permissionKey} onChange={(e) => setDel({ ...del, permissionKey: e.target.value })} fullWidth>{perms.map((p) => <MenuItem key={p.key} value={p.key}>{p.moduleLabel} — {tTerm(p.nameAr)}</MenuItem>)}</TextField>
            : <TextField size="small" select label={tr('role')} value={del.jobRoleId} onChange={(e) => setDel({ ...del, jobRoleId: e.target.value })} fullWidth>{roles.filter((r) => r.isActive).map((r) => <MenuItem key={r.id} value={r.id}>{tTerm(r.nameAr)}</MenuItem>)}</TextField>}
          <ScopePicker value={delScope} onChange={setDelScope} />
          <TextField size="small" type="date" label={tr('endsOn')} value={del.endsAt} onChange={(e) => setDel({ ...del, endsAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} helperText={tr('aDelegationCanLastAYear')} />
          <TextField size="small" label={tr('delegationReason')} value={del.reason} onChange={(e) => setDel({ ...del, reason: e.target.value })} fullWidth />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setDelOpen(false)}>{tc('cancel')}</Button><Button variant="contained" disabled={busy || !delUser || !del.endsAt || del.reason.trim().length < 3 || (del.kind === 'PERMISSION' ? !del.permissionKey : !del.jobRoleId)} onClick={() => void doDelegate()}>{tc('delegation')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
