import { tr } from './i18n';
import { locale, tc, tTerm } from '../../i18n';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import { useAuth } from '../../auth/AuthContext';
import { getColleges, getDepartments, getPrograms, type College, type Department, type Program } from '../../api/academicStructure';
import ScopePicker from './ScopePicker';
import { COLLEGE_TYPE_LABEL, SCOPE_LABEL, TERM_LABEL, TERM_TYPE_LABEL, localizeDef, termSuffix } from './scopeLabels';
import {
  decideAcademicProposal, getAcademicProposals, getReferralTargets, referAcademicProposal, type ReferralTarget, getAcademicSettingHistory, getAcademicSettings, getApprovalRules, setAcademicSetting, setApprovalRule,
  type AcademicProposal, type AcademicScope, type AcademicTerm, type AcademicSettingDef, type AcademicSettingHistoryRow, type AcademicSettingsView, type AcademicSettingVersion, type AcademicValue,
} from '../../api/academicSettings';
import { errorText } from '../affairs/affairsUi';
import { useLiveRefresh } from '../../api/liveNotifications';
import { safeLabel } from '../../api/safeLabel';

// جهات الاعتماد المتاحة للاختيار.
const ROLE_LABEL: Record<string, string> = { SYSTEM_ADMIN: tr('systemAdministrator'), ACADEMIC_AFFAIRS: tr('scientificAndAcademicAffairs') };
// للعرض فقط (يشمل القيم القديمة).
const ROLE_DISPLAY: Record<string, string> = { ...ROLE_LABEL, REGISTRAR: tr('registrar') };
const STATUS: Record<string, { label: string; color: 'warning' | 'success' | 'error' }> = { PENDING: { label: tr('waitingForApproval'), color: 'warning' }, APPROVED: { label: tr('approved'), color: 'success' }, REJECTED: { label: tr('rejected'), color: 'error' } };
const todayIso = () => new Date().toISOString().slice(0, 10);

function show(def: AcademicSettingDef, value: AcademicValue) {
  if (def.type === 'boolean') return value ? tr('yes') : tr('no');
  return `${value}${def.unit ? ` ${def.unit}` : ''}`;
}

// section: الإعدادات نفسها، أو القرارات والاعتمادات (الاقتراحات وجهات الاعتماد).
export default function AcademicSettingsPage({ section = 'settings' }: { section?: 'settings' | 'decisions' }) {
  const { user } = useAuth();
  const decisions = section === 'decisions';
  const canEdit = user?.role === 'SYSTEM_ADMIN' || user?.role === 'ACADEMIC_AFFAIRS';
  const isAdmin = user?.role === 'SYSTEM_ADMIN';
  const [main, setMain] = useState(decisions ? 1 : 0);
  const [proposals, setProposals] = useState<AcademicProposal[]>([]);
  const [rules, setRules] = useState<Record<string, string>>({});
  const [view, setView] = useState<AcademicSettingsView | null>(null);
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [scope, setScope] = useState<AcademicScope>('UNIVERSITY');
  const [scopeId, setScopeId] = useState('');
  const [term, setTerm] = useState<AcademicTerm>('FIRST');
  const [termType, setTermType] = useState<'MANDATORY' | 'OPTIONAL'>('MANDATORY');
  const [asOf, setAsOf] = useState('');
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<AcademicSettingDef | null>(null);
  const [historyFor, setHistoryFor] = useState<AcademicSettingDef | null>(null);

  const query = useMemo(() => {
    const t = term === 'ALL' ? undefined : term;
    if (scope === 'COLLEGE_TYPE' && scopeId) return { collegeType: scopeId, date: asOf || undefined, term: t };
    if (scope === 'COLLEGE' && scopeId) return { collegeId: scopeId, date: asOf || undefined, term: t };
    if (scope === 'PROGRAM' && scopeId) {
      const program = programs.find((p) => p.id === scopeId);
      return { programId: scopeId, collegeId: program?.collegeId ?? program?.department?.collegeId ?? undefined, date: asOf || undefined, term: t };
    }
    return { date: asOf || undefined, term: t };
  }, [scope, scopeId, term, asOf, programs]);

  const [reload, setReload] = useState(0);

  const load = useCallback(() => setReload((n) => n + 1), []);
  useLiveRefresh(load, (kind) => kind.startsWith('DECISION_'));

  useEffect(() => {
    let alive = true;
    getAcademicSettings(query)
      .then((data) => { if (alive) { setView(data); setError(''); } })
      .catch((cause) => { if (alive) setError(errorText(cause, tr('theSettingsCouldNotBeLoaded'))); });
    return () => { alive = false; };
  }, [query, reload]);
  useEffect(() => {
    let alive = true;
    getAcademicProposals().then((d) => { if (alive) setProposals(d); }).catch(() => undefined);
    getApprovalRules().then((d) => { if (alive) setRules(d); }).catch(() => undefined);
    return () => { alive = false; };
  }, [reload]);
  useEffect(() => {
    getColleges().then(setColleges).catch(() => undefined);
    getDepartments().then(setDepartments).catch(() => undefined);
    getPrograms().then(setPrograms).catch(() => undefined);
  }, []);

  const scopeName = (v: AcademicSettingVersion) => {
    if (v.scope === 'UNIVERSITY') return tr('theWholeUniversity', { term: termSuffix(v.term) });
    if (v.scope === 'COLLEGE_TYPE') return `${COLLEGE_TYPE_LABEL[v.scopeId ?? ''] ?? SCOPE_LABEL[v.scope]}${termSuffix(v.term)}`;
    const list: Array<{ id: string; nameAr: string }> = v.scope === 'COLLEGE' ? colleges : programs;
    return `${list.find((x) => x.id === v.scopeId)?.nameAr ?? SCOPE_LABEL[v.scope]}${termSuffix(v.term)}`;
  };

  if (!view) return error ? <Alert severity="error">{error}</Alert> : <Typography color="text.secondary">{tr('loading')}</Typography>;

  const group = view.groups[tab] ?? view.groups[0];
  const defs = view.definitions.filter((d) => d.group === group.id && (group.id !== 'load' || d.termType === termType));
  const itemOf = (key: string) => view.items.find((i) => i.key === key);
  const pending = view.items.filter((i) => !i.current && view.definitions.find((d) => d.key === i.key)?.whenUnset === undefined).length;

  return (
    <Stack spacing={2}>
      <PageHeader icon={<TuneRoundedIcon />} tone="blue">
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{decisions ? tr('decisionsAndApprovals') : tr('academicSettings')}</Typography>
          <Typography variant="body2" color="text.secondary">{tr('theCentralPlaceForTheRules')}</Typography>
        </Box>
        <Chip color={pending ? 'warning' : 'success'} label={pending ? tr('settingWaitingForAValue', { count: pending }) : tr('allSettingsHaveValues')} />
      </PageHeader>

      {!canEdit && <Alert severity="info">{tr('viewOnly')}</Alert>}
      <Alert severity="info" sx={{ '& .MuiAlert-message': { width: '100%' } }}>
        {tr('anyChangeStartsAsAProposal')}
      </Alert>
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

      {decisions && <Paper variant="outlined">
        <Tabs value={main} onChange={(_, v: number) => setMain(v)}>
          <Tab value={1} label={tr('requestsAndDecisions', { v0: proposals.filter((p) => p.status === 'PENDING').length ? ` (${proposals.filter((p) => p.status === 'PENDING').length})` : '' })} />
          <Tab value={2} label={tr('approvingParties')} />
        </Tabs>
      </Paper>}

      {main === 1 && <ProposalsPanel role={user?.role ?? ''} proposals={proposals} defs={view.definitions} onChanged={(text) => { setMessage(text); load(); }} onError={setError} />}
      {main === 2 && <RulesPanel groups={view.groups} rules={rules} canSet={isAdmin} onChanged={() => { setMessage(tr('theApprovingPartyWasUpdated')); load(); }} onError={setError} />}

      {main === 0 && <><Paper variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('showTheValuesInEffectFor')}</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <ScopePicker size="small" scopeLabel={tr('scope')} minWidth={200} colleges={colleges} departments={departments} programs={programs} scope={scope} scopeId={scopeId} onChange={(nextScope, nextId) => { setScope(nextScope); setScopeId(nextId); }} />
          <TextField size="small" type="date" label={tr('onDate')} value={asOf} onChange={(e) => setAsOf(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} helperText={tr('leaveItEmptyForToday')} />
        </Stack>
        {scope !== 'UNIVERSITY' && !scopeId && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('chooseToViewItsValuesA', { v0: scope === 'COLLEGE_TYPE' ? tr('classification') : scope === 'COLLEGE' ? tr('college') : tr('collegeThenDepartmentThenProgram') })}</Typography>}
      </Paper>

      <Paper variant="outlined">
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)} variant="scrollable" scrollButtons="auto">
          {view.groups.map((g) => <Tab key={g.id} label={g.label} />)}
        </Tabs>
        <Box sx={{ p: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{group.description}</Typography>
          {group.id === 'load' && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
              <TextField select size="small" label={tr('semesterType')} value={termType} onChange={(e) => setTermType(e.target.value as 'MANDATORY' | 'OPTIONAL')} sx={{ minWidth: 260 }}>
                {(Object.keys(TERM_TYPE_LABEL) as Array<'MANDATORY' | 'OPTIONAL'>).map((t) => <MenuItem key={t} value={t}>{TERM_TYPE_LABEL[t]}</MenuItem>)}
              </TextField>
              {termType === 'MANDATORY' && (
                <TextField select size="small" label={tr('semester')} value={term} onChange={(e) => setTerm(e.target.value as AcademicTerm)} sx={{ minWidth: 200 }}>
                  {(['FIRST', 'SECOND'] as AcademicTerm[]).map((t) => <MenuItem key={t} value={t}>{TERM_LABEL[t]}</MenuItem>)}
                </TextField>
              )}
            </Stack>
          )}
          <Stack spacing={1.25}>
            {defs.map((rawDef) => {
              const def = localizeDef(rawDef, term);
              const item = itemOf(def.key);
              const current = item?.current ?? null;
              const upcoming = item?.upcoming ?? null;
              return (
                <Paper key={def.key} variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Box sx={{ flex: 1, minWidth: 240 }}>
                    <Typography sx={{ fontWeight: 700 }}>{def.label}</Typography>
                    <Typography variant="body2" color="text.secondary">{def.description}</Typography>
                    {current && <Typography variant="caption" color="text.secondary">{tr('scopeEffectiveFromReason', { current: scopeName(current), effectiveFrom: current.effectiveFrom, reason: current.reason })}</Typography>}
                    {!!item?.pending && <Box><Chip size="small" color="warning" variant="outlined" sx={{ mt: 0.5 }} label={tr('proposalWaitingForApproval', { count: item.pending })} /></Box>}
                    {upcoming && <Box><Chip size="small" color="info" sx={{ mt: 0.5 }} label={tr('upcomingFrom', { v0: show(def, upcoming.value), effectiveFrom: upcoming.effectiveFrom, upcoming: scopeName(upcoming) })} /></Box>}
                  </Box>
                  {current ? <Chip color="primary" label={show(def, current.value)} sx={{ fontWeight: 700, fontSize: 15, px: 0.5 }} /> : def.whenUnset !== undefined ? <Chip variant="outlined" color="primary" label={def.whenUnsetYears ? tr('byDefaultForYears', { value: show(def, def.whenUnset), years: def.whenUnsetYears }) : tr('byDefault', { value: show(def, def.whenUnset) })} sx={{ fontWeight: 700 }} /> : <Chip variant="outlined" color="warning" label={tr('notSetYet')} />}
                  <Stack direction="row" spacing={1}>
                    <Button size="small" startIcon={<HistoryRoundedIcon />} onClick={() => setHistoryFor(rawDef)}>{tr('log')}</Button>
                    {canEdit && <Button size="small" variant="contained" startIcon={<EditRoundedIcon />} onClick={() => setEditing(rawDef)}>{current ? tr('proposeAChange') : tr('proposeAValue')}</Button>}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </Box>
      </Paper></>}

      {editing && (
        <EditDialog
          def={editing} colleges={colleges} departments={departments} programs={programs}
          initialScope={scope} initialScopeId={scopeId} initialTerm={term} initialValue={itemOf(editing.key)?.current?.value ?? editing.whenUnset}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setMessage(tr('theProposalWasSentForApproval')); load(); }}
        />
      )}
      {historyFor && <HistoryDialog def={historyFor} onClose={() => setHistoryFor(null)} />}
    </Stack>
  );
}

function EditDialog({ def, colleges, departments, programs, initialScope, initialScopeId, initialTerm, initialValue, onClose, onSaved }: {
  def: AcademicSettingDef; colleges: College[]; departments: Department[]; programs: Program[]; initialScope: AcademicScope; initialScopeId: string; initialTerm: AcademicTerm; initialValue?: AcademicValue; onClose: () => void; onSaved: () => void;
}) {
  const [scope, setScope] = useState<AcademicScope>(initialScope);
  const [scopeId, setScopeId] = useState(initialScopeId);
  const [editTerm, setEditTerm] = useState<AcademicTerm>(def.termAware ? (def.terms ? (def.terms.includes(initialTerm) ? initialTerm : def.terms[0]) : initialTerm) : 'ALL');
  const [value, setValue] = useState<string | boolean>(initialValue === undefined ? (def.type === 'boolean' ? false : '') : (def.type === 'boolean' ? Boolean(initialValue) : String(initialValue)));
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (def.type !== 'boolean' && (value === '' || Number.isNaN(Number(value)))) { setError(tr('enterTheValue')); return; }
    if (scope !== 'UNIVERSITY' && !scopeId) { setError(scope === 'PROGRAM' ? tr('chooseTheCollegeThenTheDepartment') : scope === 'COLLEGE_TYPE' ? tr('chooseTheCollegeClassification') : tr('chooseTheCollege')); return; }
    setBusy(true);
    try {
      await setAcademicSetting({ key: def.key, scope, scopeId: scope === 'UNIVERSITY' ? undefined : scopeId, term: def.termAware ? editTerm : undefined, value: def.type === 'boolean' ? Boolean(value) : Number(value), effectiveFrom, reason });
      onSaved();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{localizeDef(def, editTerm).label}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">{localizeDef(def, editTerm).description}</Typography>
          {error && <Alert severity="error">{error}</Alert>}
          {def.type === 'boolean'
            ? <FormControlLabel control={<Switch checked={Boolean(value)} onChange={(e) => setValue(e.target.checked)} />} label={value ? tr('yes') : tr('no')} />
            : <TextField label={tr('value', { v0: def.unit ? ` (${tTerm(def.unit)})` : '' })} type="number" value={value as string} onChange={(e) => setValue(e.target.value)} slotProps={{ htmlInput: { min: def.min, max: def.max, step: def.type === 'decimal' ? 'any' : 1 } }} helperText={tr('fromTo', { v0: def.min ?? 0, v1: def.max ?? 1000 })} />}
          <ScopePicker colleges={colleges} departments={departments} programs={programs} scope={scope} scopeId={scopeId} onChange={(nextScope, nextId) => { setScope(nextScope); setScopeId(nextId); }} />
          {def.termAware && (
            <TextField select label={tr('semester')} value={editTerm} onChange={(e) => setEditTerm(e.target.value as AcademicTerm)} helperText={tr('mandatorySemesterChooseTheFirstOr')}>
              {(def.terms ?? (Object.keys(TERM_LABEL) as AcademicTerm[])).map((t) => <MenuItem key={t} value={t}>{TERM_LABEL[t]}</MenuItem>)}
            </TextField>
          )}
          <TextField type="date" label={tr('effectiveDate')} value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: todayIso() } }} helperText={tr('notAppliedToThePastToday')} />
          <TextField label={tr('reasonForTheChangeOrReference')} value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} required />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy}>{tr('sendForApproval')}</Button>
      </DialogActions>
    </Dialog>
  );
}

function HistoryDialog({ def, onClose }: { def: AcademicSettingDef; onClose: () => void }) {
  const [rows, setRows] = useState<AcademicSettingHistoryRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { getAcademicSettingHistory(def.key).then(setRows).catch((cause) => setError(errorText(cause))); }, [def.key]);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{tr('log2', { label: def.label })}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {!rows && !error && <Typography color="text.secondary">{tr('loading')}</Typography>}
        {rows && rows.length === 0 && <Typography color="text.secondary">{tr('thereAreNoVersionsYetThe')}</Typography>}
        {rows && rows.length > 0 && (
          <TableContainer>
            <Table size="small">
              <TableHead><TableRow><TableCell>{tr('value2')}</TableCell><TableCell>{tr('scope')}</TableCell><TableCell>{tr('effectiveFrom')}</TableCell><TableCell>{tr('reason')}</TableCell><TableCell>{tr('by')}</TableCell><TableCell>{tr('enteredOn')}</TableCell></TableRow></TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell sx={{ fontWeight: 700 }}>{show(def, r.value)}{r.state === 'UPCOMING' && <Chip size="small" color="info" label={tr('upcoming')} sx={{ marginInlineEnd: 1 }} />}</TableCell>
                    <TableCell>{r.scope === 'UNIVERSITY' ? tr('theWholeUniversity2') : `${r.scope === 'COLLEGE_TYPE' ? tr('classification2') : SCOPE_LABEL[r.scope]}: ${r.scopeName ?? '—'}`}{termSuffix(r.term)}</TableCell>
                    <TableCell>{r.effectiveFrom}</TableCell>
                    <TableCell>{r.reason}</TableCell>
                    <TableCell>{r.createdBy ?? '—'}</TableCell>
                    <TableCell>{new Date(r.createdAt).toLocaleString(locale('ar'))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
    </Dialog>
  );
}

function ProposalsPanel({ role, proposals, defs, onChanged, onError }: { role: string; proposals: AcademicProposal[]; defs: AcademicSettingDef[]; onChanged: (text: string) => void; onError: (text: string) => void }) {
  const [deciding, setDeciding] = useState<{ p: AcademicProposal; approve: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const defOf = (key: string) => defs.find((d) => d.key === key);
  // إحالة قرار لا تملك الجهة اعتماده إلى الجهة المختصة (دور أو مستخدم).
  const [referring, setReferring] = useState<AcademicProposal | null>(null);
  const [targets, setTargets] = useState<ReferralTarget[]>([]);
  const [target, setTarget] = useState('');
  const [referNote, setReferNote] = useState('');
  async function openRefer(p: AcademicProposal) {
    setReferring(p); setReferNote(''); setTarget(`role:${p.approverRole}`);
    getReferralTargets().then(setTargets).catch(() => setTargets([]));
  }
  async function submitRefer() {
    if (!referring) return;
    setBusy(true);
    try {
      const [kind, value] = target.split(':');
      await referAcademicProposal(referring.id, { ...(kind === 'user' ? { toUserId: value } : { toRole: value }), note: referNote });
      setReferring(null);
      onChanged(tr('theDecisionWasReferredToThe'));
    } catch (cause) { onError(errorText(cause)); setReferring(null); } finally { setBusy(false); }
  }

  async function submit() {
    if (!deciding) return;
    setBusy(true);
    try {
      await decideAcademicProposal(deciding.p.id, deciding.approve, note);
      setDeciding(null); setNote('');
      onChanged(deciding.approve ? tr('theProposalWasApprovedAndBecame') : tr('theProposalWasRejected'));
    } catch (cause) { onError(errorText(cause)); setDeciding(null); } finally { setBusy(false); }
  }

  if (proposals.length === 0) return <Alert severity="info">{tr('thereAreNoProposalsYet')}</Alert>;
  return (
    <Paper variant="outlined">
      <TableContainer>
        <Table size="small">
          <TableHead><TableRow><TableCell>{tr('setting')}</TableCell><TableCell>{tr('proposedValue')}</TableCell><TableCell>{tr('scope')}</TableCell><TableCell>{tr('effectiveFrom')}</TableCell><TableCell>{tr('reason')}</TableCell><TableCell>{tr('proposedBy')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('approvedBy')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {proposals.map((p) => {
              const def = defOf(p.key);
              return (
                <TableRow key={p.id}>
                  <TableCell sx={{ fontWeight: 700 }}>{def?.label ?? p.key}</TableCell>
                  <TableCell>{def ? show(def, p.value) : String(p.value)}</TableCell>
                  <TableCell>{p.scope === 'UNIVERSITY' ? tr('theWholeUniversity2') : `${p.scope === 'COLLEGE_TYPE' ? tr('classification2') : SCOPE_LABEL[p.scope]}: ${p.scopeName ?? '—'}`}{termSuffix(p.term)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{p.effectiveFrom}</TableCell>
                  <TableCell>{p.reason}</TableCell>
                  <TableCell>{p.proposedBy ?? '—'}<Typography variant="caption" color="text.secondary" component="div">{new Date(p.createdAt).toLocaleDateString(locale('ar'))}</Typography></TableCell>
                  <TableCell>
                    <Chip size="small" color={STATUS[p.status].color} label={STATUS[p.status].label} />
                    {p.status !== 'PENDING' && <Typography variant="caption" color="text.secondary" component="div">{p.decidedBy ?? ''}{p.decisionNote ? ` — ${p.decisionNote}` : ''}</Typography>}
                    {p.status === 'PENDING' && p.referral && <Typography variant="caption" color="text.secondary" component="div">{tr('referredToBy', { v0: p.referral.toUser ?? ROLE_DISPLAY[p.referral.toRole ?? ''] ?? '—', v1: p.referral.by ?? '—', v2: p.referral.note ? ` — ${p.referral.note}` : '' })}</Typography>}
                  </TableCell>
                  <TableCell>{ROLE_DISPLAY[p.approverRole] ?? safeLabel(p.approverRole)}</TableCell>
                  <TableCell>
                    {p.canRefer && <Button size="small" variant="outlined" onClick={() => void openRefer(p)}>{tr('referToTheResponsibleParty')}</Button>}
                    {p.canDecide && (
                      <Stack direction="row" spacing={1}>
                        <Button size="small" variant="contained" color="success" onClick={() => { setNote(''); setDeciding({ p, approve: true }); }}>{tr('approve')}</Button>
                        <Button size="small" color="error" onClick={() => { setNote(''); setDeciding({ p, approve: false }); }}>{tr('reject')}</Button>
                      </Stack>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {referring && (
        <Dialog open onClose={busy ? undefined : () => setReferring(null)} fullWidth maxWidth="xs">
          <DialogTitle>{tr('referTheDecisionToTheResponsible')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Typography variant="body2">{tr('thisProposalIsApprovedByIn', { label: defOf(referring.key)?.label, v1: defOf(referring.key) ? show(defOf(referring.key)!, referring.value) : String(referring.value), v2: ROLE_DISPLAY[referring.approverRole] ?? safeLabel(referring.approverRole) })}</Typography>
              <TextField select label={tr('referredTo')} value={target} onChange={(e) => setTarget(e.target.value)}>
                {Object.entries(ROLE_LABEL).filter(([code]) => code !== role).map(([code, label]) => <MenuItem key={code} value={`role:${code}`}>{tr('role', { label })}</MenuItem>)}
                {targets.map((t) => <MenuItem key={t.id} value={`user:${t.id}`}>{t.name} — {ROLE_DISPLAY[t.role] ?? safeLabel(t.role)}</MenuItem>)}
              </TextField>
              <TextField label={tr('referralReason')} value={referNote} onChange={(e) => setReferNote(e.target.value)} multiline minRows={2} required />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setReferring(null)} disabled={busy}>{tc('cancel')}</Button>
            <Button variant="contained" onClick={() => void submitRefer()} disabled={busy || referNote.trim().length < 3 || !target}>{busy ? tr('referring') : tr('refer')}</Button>
          </DialogActions>
        </Dialog>
      )}
      {deciding && (
        <Dialog open onClose={busy ? undefined : () => setDeciding(null)} fullWidth maxWidth="xs">
          <DialogTitle>{deciding.approve ? tr('approveTheProposal') : tr('rejectTheProposal')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Typography variant="body2">{tr('effectiveFrom2', { label: defOf(deciding.p.key)?.label, v1: defOf(deciding.p.key) ? show(defOf(deciding.p.key)!, deciding.p.value) : String(deciding.p.value), effectiveFrom: deciding.p.effectiveFrom })}</Typography>
              <TextField label={deciding.approve ? tr('noteOptionalSuchAsTheDecision') : tr('rejectionReason')} value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} required={!deciding.approve} />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeciding(null)} disabled={busy}>{tc('cancel')}</Button>
            <Button variant="contained" color={deciding.approve ? 'success' : 'error'} onClick={() => void submit()} disabled={busy || (!deciding.approve && note.trim().length < 3)}>{deciding.approve ? tr('approve') : tr('reject')}</Button>
          </DialogActions>
        </Dialog>
      )}
    </Paper>
  );
}

function RulesPanel({ groups, rules, canSet, onChanged, onError }: { groups: Array<{ id: string; label: string }>; rules: Record<string, string>; canSet: boolean; onChanged: () => void; onError: (text: string) => void }) {
  async function change(groupId: string, role: string) {
    try { await setApprovalRule(groupId, role); onChanged(); } catch (cause) { onError(errorText(cause)); }
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{tr('thePartyThatApprovesTheProposals')}{!canSet && ` ${tr('viewOnlyTheSystemAdministratorMakes')}`}</Typography>
      <Stack spacing={1}>
        {groups.map((g) => (
          <Box key={g.id} sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Typography sx={{ flex: 1, minWidth: 220, fontWeight: 600 }}>{g.label}</Typography>
            <TextField select size="small" value={rules[g.id] ?? 'SYSTEM_ADMIN'} onChange={(e) => void change(g.id, e.target.value)} disabled={!canSet} sx={{ minWidth: 180 }}>
              {Object.entries(ROLE_LABEL).map(([code, label]) => <MenuItem key={code} value={code}>{label}</MenuItem>)}
            </TextField>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}
