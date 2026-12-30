import { tr } from './i18n';
import { ARROW, end, tc, tTerm } from '../../i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment,
  List, ListItem, ListItemButton, ListItemIcon, ListItemText, MenuItem, Stack, Step, StepLabel, Stepper, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import HourglassTopRoundedIcon from '@mui/icons-material/HourglassTopRounded';
import { PageHeader, PanelEmpty, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { CALENDAR_ACTIONS, calendarApi, type ArchiveSnapshot, type CalEvent, type CalendarOptions, type Check, type EventBody, type HistoryRow, type PendingStage, type Scope, type StageLogRow, type StageResult, type StudentGroup, type TermDetail } from '../../api/calendar';
import { accessError } from '../../api/access';
import { universityColors } from '../../theme/theme';
import { CalPanel, StatusChip } from './calendarUi';
import NotificationLogTab from './NotificationLogTab';
import { EVENT_COLOR, downloadCsv, fmtDate, fmtDateTime, toLocalInput } from './calendarFormat';
import { courseLabel, shownCode } from '../../api/courseCode';

const SHEET_LABEL: Record<string, string> = { NONE: tr('noSheet'), DRAFT: tr('beingEntered'), RETURNED: tr('returnedForEditing'), SUBMITTED: tr('submitted'), DEPT_APPROVED: tr('approvedByTheDepartment'), DEAN_APPROVED: tr('approvedByTheDeansOffice'), FINAL_APPROVED: tr('finallyApproved'), PUBLISHED: tr('published') };
const ENROLL_LABEL: Record<string, string> = { DRAFT: tr('draft'), PENDING: tr('waitingForApproval'), APPROVED: tr('approved'), REJECTED: tr('rejected'), CONFIRMED: tr('confirmed'), DROPPED: tr('withdrawn'), CANCELLED: tr('cancelled') };

function Checks({ items }: { items: Check[] }) {
  return (
    <List dense disablePadding>
      {items.map((c) => (
        <ListItem key={c.key} disableGutters>
          <ListItemIcon sx={{ minWidth: 32 }}>{c.ok ? <CheckCircleRoundedIcon sx={{ color: universityColors.green }} fontSize="small" /> : <CancelRoundedIcon color="error" fontSize="small" />}</ListItemIcon>
          <ListItemText primary={c.label} secondary={c.detail} sx={{ textAlign: 'start' }} />
        </ListItem>
      ))}
    </List>
  );
}

function TextDialog({ open, title, label, required, confirm, onClose, onSubmit, children }: { open: boolean; title: string; label: string; required?: boolean; confirm: string; onClose: () => void; onSubmit: (v: string) => Promise<void>; children?: React.ReactNode }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {children}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField autoFocus label={label} value={value} onChange={(e) => setValue(e.target.value)} multiline minRows={2} fullWidth sx={{ mt: 1 }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{tc('cancel')}</Button>
        <Button variant="contained" disabled={busy || (required && !value.trim())} onClick={async () => { setBusy(true); setError(''); try { await onSubmit(value.trim()); } catch (e) { setError(accessError(e)); } finally { setBusy(false); } }}>{confirm}</Button>
      </DialogActions>
    </Dialog>
  );
}

// رسالة نتيجة إجراء المرحلة: نُفّذ مباشرة أو أُرسل طلبًا للاعتماد.
const stageMsg = (r: StageResult, done: string) => (r.requested ? tr('theRequestWasSentForApproval') : done);

function PendingBox({ pending, reload, notify }: { pending: PendingStage; reload: () => void; notify: (ok: boolean, text: string) => void }) {
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    setBusy(true);
    try { await calendarApi.cancelStage(pending.id); notify(true, tr('theRequestWasWithdrawn')); reload(); } catch (e) { notify(false, accessError(e)); } finally { setBusy(false); }
  };
  return (
    <Alert severity="warning" icon={<HourglassTopRoundedIcon />} sx={{ mt: 2 }}>
      <Typography sx={{ fontWeight: 700 }}>{tr('requestWaitingForApprovalTo', { actionLabel: pending.actionLabel, toLabel: pending.toLabel })}</Typography>
      <Typography variant="body2">{tr('submittedBy', { v0: pending.mine ? tr('you') : pending.requestedByName, requestedAt: fmtDateTime(pending.requestedAt), v2: pending.reason ? ` ${tr('reason', { reason: pending.reason })}` : '' })}</Typography>
      {!pending.canDecide && !pending.canCancel && <Typography variant="body2" color="text.secondary">{tr('itIsWaitingForTheDecision')}</Typography>}
      {pending.mine && <Typography variant="body2" color="text.secondary">{tr('anotherPersonFromTheResponsibleParty')}</Typography>}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
        {pending.canDecide && <Button size="small" variant="contained" color="success" onClick={() => setDialog('approve')}>{tr('approveAndCarryOut')}</Button>}
        {pending.canDecide && <Button size="small" variant="outlined" color="error" onClick={() => setDialog('reject')}>{tr('reject')}</Button>}
        {pending.canCancel && <Button size="small" variant="text" disabled={busy} onClick={cancel}>{tr('withdrawTheRequest')}</Button>}
      </Stack>
      <TextDialog key={`a${String(dialog === 'approve')}`} open={dialog === 'approve'} title={tr('approve2', { actionLabel: pending.actionLabel })} label={tr('noteOptional')} confirm={tr('approveAndCarryOut')} onClose={() => setDialog(null)} onSubmit={async (note) => { await calendarApi.approveStage(pending.id, note); setDialog(null); notify(true, tr('theRequestWasApprovedAndCarried', { actionLabel: pending.actionLabel })); reload(); }}>
        <Typography variant="body2" color="text.secondary">{tr('theRequirementsOfTheActionAre')}</Typography>
      </TextDialog>
      <TextDialog key={`j${String(dialog === 'reject')}`} open={dialog === 'reject'} title={tr('reject2', { actionLabel: pending.actionLabel })} label={tr('rejectionReason')} required confirm={tr('rejectTheRequest')} onClose={() => setDialog(null)} onSubmit={async (note) => { await calendarApi.rejectStage(pending.id, note); setDialog(null); notify(true, tr('theRequestWasRejectedAndIts')); reload(); }} />
    </Alert>
  );
}

/* ---------- المواعيد ---------- */

function EventDialog({ term, options, event, onClose, onSaved }: { term: TermDetail; options: CalendarOptions; event: CalEvent | 'new'; onClose: () => void; onSaved: (extended: boolean) => void }) {
  const isNew = event === 'new';
  const types = options.eventTypes.filter((t) => (isNew ? term.can.createTypes.includes(t.id) : t.id === event.type));
  const [form, setForm] = useState<Required<Omit<EventBody, 'reason'>> & { reason: string }>(isNew
    ? { type: types[0]?.id ?? '', title: '', description: '', startAt: `${term.startDate}T08:00`, endAt: `${term.startDate}T23:59`, scope: 'UNIVERSITY', scopeId: '', studentGroup: 'ALL', reason: '' }
    : { type: event.type, title: event.title, description: event.description ?? '', startAt: toLocalInput(event.startAt), endAt: toLocalInput(event.endAt), scope: event.scope, scopeId: event.scopeId, studentGroup: event.studentGroup, reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const universityOnly = options.eventTypes.find((t) => t.id === form.type)?.universityOnly;
  const extending = !isNew && form.endAt && new Date(form.endAt).getTime() > new Date(event.endAt).getTime();
  const scopeChoices = form.scope === 'COLLEGE' ? options.colleges : form.scope === 'PROGRAM' ? options.programs : form.scope === 'COLLEGE_TYPE' ? options.collegeTypes : [];
  const submit = async () => {
    setBusy(true); setError('');
    const body: EventBody = { title: form.title, description: form.description, startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString(), scope: universityOnly ? 'UNIVERSITY' : form.scope, scopeId: form.scopeId, studentGroup: form.studentGroup, reason: form.reason };
    try {
      if (isNew) { await calendarApi.createEvent(term.id, { ...body, type: form.type }); onSaved(false); } else { const r = await calendarApi.updateEvent(event.id, body); onSaved(r.extended); }
    } catch (e) { setError(accessError(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isNew ? tr('addADate') : tr('editOrExtendTheDate')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField select label={tr('dateType')} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} disabled={!isNew} fullWidth>
            {types.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
          </TextField>
          <TextField label={tr('titleOptional')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={types.find((t) => t.id === form.type)?.label} fullWidth />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField type="datetime-local" label={tr('start')} value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
            <TextField type="datetime-local" label={tr('end')} value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
          </Stack>
          {universityOnly ? (
            <Alert severity="info" icon={false}>{tr('registrationDatesAreTheSameFor')}</Alert>
          ) : (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select label={tr('scope')} value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as Scope, scopeId: '' })} fullWidth>
                <MenuItem value="UNIVERSITY">{tr('theWholeUniversity')}</MenuItem>
                <MenuItem value="COLLEGE_TYPE">{tr('collegeClassification')}</MenuItem>
                <MenuItem value="COLLEGE">{tr('specificCollege')}</MenuItem>
                <MenuItem value="PROGRAM">{tr('specificProgram')}</MenuItem>
              </TextField>
              {form.scope !== 'UNIVERSITY' && (
                <TextField select label={tr('choose')} value={form.scopeId} onChange={(e) => setForm({ ...form, scopeId: e.target.value })} fullWidth>
                  {scopeChoices.map((c) => <MenuItem key={c.id} value={c.id}>{tTerm(c.nameAr)}</MenuItem>)}
                </TextField>
              )}
            </Stack>
          )}
          <TextField select label={tr('studentsConcerned')} value={form.studentGroup} onChange={(e) => setForm({ ...form, studentGroup: e.target.value as StudentGroup })} fullWidth
            helperText={form.type === 'REGISTRATION' || form.type === 'ADD_DROP' ? tr('ifNewStudentsHaveADifferent') : tr('decidesWhichStudentsReceiveTheNotifications')}>
            {options.studentGroups.map((g) => <MenuItem key={g.id} value={g.id}>{g.label}</MenuItem>)}
          </TextField>
          <TextField label={tr('descriptionOptional')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} multiline minRows={2} fullWidth />
          {!isNew && <TextField label={extending ? tr('extensionReason') : tr('editReasonOptional')} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} fullWidth />}
          {extending && <Alert severity="warning" icon={false}>{tr('thisEditWillBeRecordedAs')}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{tc('cancel')}</Button>
        <Button variant="contained" onClick={submit} disabled={busy || !form.type || Boolean(extending && !form.reason.trim())}>{isNew ? tr('add') : tc('save')}</Button>
      </DialogActions>
    </Dialog>
  );
}

// خط زمني مبسّط: موقع كل موعد ضمن مدة الفصل.
function Timeline({ term, events }: { term: TermDetail; events: CalEvent[] }) {
  const [now] = useState(() => Date.now());
  const live = events.filter((e) => !e.isCancelled);
  if (!live.length) return null;
  const from = Math.min(new Date(term.startDate).getTime(), ...live.map((e) => new Date(e.startAt).getTime()));
  const to = Math.max(new Date(term.endDate).getTime() + 86_400_000, ...live.map((e) => new Date(e.endAt).getTime()));
  const span = Math.max(1, to - from);
  const pos = (t: number) => ((t - from) / span) * 100;
  return (
    <Box sx={{ mb: 3, p: 2, border: `1px solid ${universityColors.border}`, borderRadius: 2 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 1, fontSize: 12, color: universityColors.textSecondary }}>
        <span>{fmtDate(new Date(from))}</span><span>{fmtDate(new Date(to))}</span>
      </Stack>
      <Box sx={{ position: 'relative' }}>
        {now > from && now < to && <Box title={tr('today')} sx={{ position: 'absolute', top: 0, bottom: 0, insetInlineStart: `${pos(now)}%`, borderInlineStart: `2px dashed ${universityColors.goldDark}`, zIndex: 1 }} />}
        {live.map((e) => (
          <Box key={e.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.6 }}>
            <Typography noWrap sx={{ fontSize: 12, width: { xs: 90, sm: 150 }, flexShrink: 0 }}>{e.title}</Typography>
            <Box sx={{ position: 'relative', flex: 1, height: 14, bgcolor: '#F3F5F8', borderRadius: 1 }}>
              <Tooltip title={`${e.typeLabel}: ${fmtDateTime(e.startAt)} — ${fmtDateTime(e.endAt)}`}>
                <Box sx={{ position: 'absolute', top: 0, bottom: 0, insetInlineStart: `${pos(new Date(e.startAt).getTime())}%`, width: `${Math.max(1, pos(new Date(e.endAt).getTime()) - pos(new Date(e.startAt).getTime()))}%`, bgcolor: EVENT_COLOR[e.type] ?? '#6B7785', borderRadius: 1 }} />
              </Tooltip>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function EventsTab({ term, options, reload, notify }: { term: TermDetail; options: CalendarOptions; reload: () => void; notify: (ok: boolean, text: string) => void }) {
  const [edit, setEdit] = useState<CalEvent | 'new' | null>(null);
  const [cancel, setCancel] = useState<CalEvent | null>(null);
  const [syncing, setSyncing] = useState(false);
  const sync = async () => {
    setSyncing(true);
    try {
      const r = await calendarApi.applyRegistration(term.id);
      notify(true, tr('theRegistrationPeriodsWereUnifiedEdited', { updated: r.updated, created: r.created, v2: r.skipped.length ? ` ${tr('couldNotBeCreatedBecauseThe', { skipped: r.skipped.length })}` : '' }));
    } catch (e) { notify(false, accessError(e)); } finally { setSyncing(false); }
  };
  return (
    <CalPanel
      title={tr('termDates')}
      icon={<EventNoteRoundedIcon />}
      action={
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {term.can.manage && term.events.some((e) => e.type === 'REGISTRATION' && !e.isCancelled) && (
            <Tooltip title={tr('appliesTheRegistrationAndAddDrop')}>
              <Button size="small" variant="outlined" startIcon={<SyncRoundedIcon />} onClick={sync} disabled={syncing}>{tr('unifyTheRegistrationPeriods')}</Button>
            </Tooltip>
          )}
          {term.can.createTypes.length > 0 && <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEdit('new')}>{tr('addADate')}</Button>}
        </Stack>
      }
    >
      <Timeline term={term} events={term.events} />
      {term.events.length === 0 ? <PanelEmpty text={tr('thereAreNoDatesYetAdd')} /> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{tr('date')}</TableCell>
                <TableCell>{tr('from')}</TableCell>
                <TableCell>{tr('to')}</TableCell>
                <TableCell>{tr('scope')}</TableCell>
                <TableCell>{tr('notes')}</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {term.events.map((e) => (
                <TableRow key={e.id} sx={{ opacity: e.isCancelled ? 0.55 : 1 }}>
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: EVENT_COLOR[e.type] ?? '#6B7785', flexShrink: 0 }} />
                      <Box>
                        <Typography sx={{ fontWeight: 700, fontSize: 14, textDecoration: e.isCancelled ? 'line-through' : 'none' }}>{e.title}</Typography>
                        <Typography variant="caption" color="text.secondary">{e.typeLabel}</Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(e.startAt)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(e.endAt)}</TableCell>
                  <TableCell>
                    {e.scopeLabel}
                    {e.studentGroup !== 'ALL' && <Typography variant="caption" color="text.secondary" component="div">{e.studentGroupLabel}</Typography>}
                  </TableCell>
                  <TableCell>
                    {e.isCancelled && <Chip size="small" color="error" variant="outlined" label={tr('cancelled2', { v0: e.cancelReason ?? '' })} />}
                    {!e.isCancelled && e.extendedCount > 0 && <Tooltip title={e.originalEndAt ? tr('originalEnd', { originalEndAt: fmtDateTime(e.originalEndAt) }) : ''}><Chip size="small" color="warning" variant="outlined" label={tr('extended2', { v0: e.extendedCount === 1 ? tr('once') : tr('times', { extendedCount: e.extendedCount }) })} /></Tooltip>}
                  </TableCell>
                  <TableCell align={end} sx={{ whiteSpace: 'nowrap' }}>
                    {e.canUpdate && <Tooltip title={tr('editOrExtend')}><IconButton size="small" onClick={() => setEdit(e)}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>}
                    {e.canCancel && <Tooltip title={tr('cancelTheDate')}><IconButton size="small" onClick={() => setCancel(e)}><BlockRoundedIcon fontSize="small" /></IconButton></Tooltip>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {edit && <EventDialog term={term} options={options} event={edit} onClose={() => setEdit(null)} onSaved={(extended) => { setEdit(null); notify(true, extended ? tr('theDateWasExtended') : tr('theDateWasSaved')); reload(); }} />}
      <TextDialog key={cancel?.id ?? 'none'} open={Boolean(cancel)} title={tr('cancel2', { v0: cancel?.title ?? '' })} label={tr('cancellationReason')} required confirm={tr('cancelTheDate')} onClose={() => setCancel(null)} onSubmit={async (reason) => { await calendarApi.cancelEvent(cancel!.id, reason); setCancel(null); notify(true, tr('theDateWasCancelled')); reload(); }} />
    </CalPanel>
  );
}

/* ---------- فصول الخطط المشمولة ---------- */

function SemestersTab({ term, options, reload, notify }: { term: TermDetail; options: CalendarOptions; reload: () => void; notify: (ok: boolean, text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const start = () => { setPicked(new Set(term.semesters.map((s) => s.id))); setQ(''); setOpen(true); };
  const all = useMemo(() => {
    const extra = term.semesters.filter((s) => !options.semesters.some((o) => o.id === s.id)).map((s) => ({ id: s.id, label: s.label, activeTerms: [], superseded: false }));
    return [...options.semesters, ...extra];
  }, [options.semesters, term.semesters]);
  const shown = all.filter((s) => !q.trim() || s.label.includes(q.trim()));
  const save = async () => {
    setBusy(true);
    try { const r = await calendarApi.setSemesters(term.id, [...picked]); setOpen(false); notify(true, tr('theTermNowIncludesPlanSemester', { count: r.count })); reload(); } catch (e) { notify(false, accessError(e)); } finally { setBusy(false); }
  };
  return (
    <CalPanel title={tr('includedPlanSemesters', { semesters: term.semesters.length })} icon={<EventNoteRoundedIcon />} action={term.can.manage ? <Button size="small" variant="contained" startIcon={<EditRoundedIcon />} onClick={start}>{tr('edit')}</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{tr('theSectionsRegistrationsGradesAndResults')}</Typography>
      {term.semesters.length === 0 ? <PanelEmpty text={tr('noStudyPlanSemestersHaveBeen')} /> : (
        <List dense>{term.semesters.map((s) => <ListItem key={s.id} divider><ListItemText primary={s.label} /></ListItem>)}</List>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{tr('chooseTheIncludedPlanSemesters')}</DialogTitle>
        <DialogContent>
          <TextField value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('searchByCollegeProgramOrPlan')} fullWidth size="small" sx={{ my: 1 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
          <Stack direction="row" sx={{ gap: 1, mb: 1 }}>
            <Button size="small" onClick={() => setPicked((p) => new Set([...p, ...shown.filter((s) => !s.activeTerms.some((t) => t.id !== term.id)).map((s) => s.id)]))}>{tr('selectTheShownOnes')}</Button>
            <Button size="small" onClick={() => setPicked((p) => new Set([...p].filter((id) => !shown.some((s) => s.id === id))))}>{tr('clearTheShownOnes')}</Button>
            <Typography variant="body2" sx={{ alignSelf: 'center', color: universityColors.textSecondary }}>{tr('selected', { size: picked.size })}</Typography>
          </Stack>
          <List dense sx={{ maxHeight: 420, overflow: 'auto', border: `1px solid ${universityColors.border}`, borderRadius: 1 }}>
            {shown.map((s) => {
              const other = s.activeTerms.find((t) => t.id !== term.id);
              return (
                <ListItemButton key={s.id} disabled={Boolean(other)} onClick={() => setPicked((p) => { const n = new Set(p); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}>
                  <ListItemIcon sx={{ minWidth: 36 }}><Checkbox edge="start" size="small" checked={picked.has(s.id)} tabIndex={-1} disableRipple /></ListItemIcon>
                  <ListItemText primary={s.label} secondary={other ? tr('currentlyLinkedTo', { nameAr: tTerm(other.nameAr) }) : s.superseded ? tr('earlierVersionOfThePlan') : undefined} />
                </ListItemButton>
              );
            })}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={save} disabled={busy}>{tc('save')}</Button>
        </DialogActions>
      </Dialog>
    </CalPanel>
  );
}

/* ---------- الإغلاق الأكاديمي ---------- */

function ClosingTab({ term, reload, notify }: { term: TermDetail; reload: () => void; notify: (ok: boolean, text: string) => void }) {
  const [data, setData] = useState<{ checks: Check[]; ready: boolean } | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'close' | 'reopen' | 'archive' | null>(null);
  useEffect(() => { calendarApi.closing(term.id).then(setData).catch((e) => setError(accessError(e))); }, [term.id, term.status]);
  return (
    <CalPanel title={tr('academicClosing')} icon={<LockRoundedIcon />}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {tr('theEndOfTheTermsDate')}
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {term.status === 'CLOSED' || term.status === 'ARCHIVED' ? (
        <Alert severity="success" icon={<LockRoundedIcon />} sx={{ mb: 2 }}>
          {tr('theTermWasAcademicallyClosed', { v0: term.closedAt ? tr('on', { closedAt: fmtDateTime(term.closedAt) }) : '', v1: term.closeNote ? ` — ${term.closeNote}` : '' })}
        </Alert>
      ) : !data ? <CircularProgress size={24} /> : <Checks items={data.checks} />}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 2 }}>
        {term.can.close && <Button variant="contained" startIcon={<LockRoundedIcon />} disabled={!data?.ready} onClick={() => setDialog('close')}>{term.approval.close ? tr('requestTheAcademicClosing') : tr('approveTheAcademicClosing')}</Button>}
        {term.can.archive && <Button variant="contained" color="secondary" startIcon={<Inventory2RoundedIcon />} onClick={() => setDialog('archive')}>{term.approval.archive ? tr('requestArchivingTheTerm') : tr('archiveTheTerm')}</Button>}
        {term.can.reopen && <Button variant="outlined" color="warning" onClick={() => setDialog('reopen')}>{term.approval.reopen ? tr('requestReopeningTheTerm') : tr('reopenTheTerm')}</Button>}
      </Stack>
      {term.pending && ['CLOSE', 'REOPEN', 'ARCHIVE'].includes(term.pending.action) && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('thereIsARequestWaitingFor', { actionLabel: term.pending.actionLabel })}</Typography>}
      <TextDialog key={`c${String(dialog === 'close')}`} open={dialog === 'close'} title={term.approval.close ? tr('requestTheAcademicClosing') : tr('approveTheAcademicClosing')} label={tr('closingNoteOptional')} confirm={term.approval.close ? tr('sendTheRequest') : tr('closeTheTerm')} onClose={() => setDialog(null)} onSubmit={async (note) => { const r = await calendarApi.close(term.id, note); setDialog(null); notify(true, stageMsg(r, tr('theTermWasAcademicallyClosedIts'))); reload(); }}>
        <Alert severity="warning" sx={{ mb: 1 }}>{tr('afterClosingTheRegistrationsGradesAnd', { v0: term.approval.close ? ` ${tr('theTermIsClosedAfterThe')}` : '' })}</Alert>
      </TextDialog>
      <TextDialog key={`r${String(dialog === 'reopen')}`} open={dialog === 'reopen'} title={term.approval.reopen ? tr('requestReopeningTheTerm') : tr('reopenTheTerm')} label={tr('reopeningReason')} required confirm={term.approval.reopen ? tr('sendTheRequest') : tr('reopen')} onClose={() => setDialog(null)} onSubmit={async (reason) => { const r = await calendarApi.reopen(term.id, reason); setDialog(null); notify(true, stageMsg(r, tr('theTermWasReopenedToThe'))); reload(); }} />
      <Dialog open={dialog === 'archive'} onClose={() => setDialog(null)}>
        <DialogTitle>{term.approval.archive ? tr('requestArchivingTheTerm') : tr('archiveTheTerm')}</DialogTitle>
        <DialogContent><Typography>{tr('aFixedCopyOfTheTerm', { v0: term.approval.archive ? ` ${tr('archivingHappensAfterTheRequestIs')}` : '' })}</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>{tc('cancel')}</Button>
          <Button variant="contained" onClick={async () => { try { const r = await calendarApi.archive(term.id); setDialog(null); notify(true, stageMsg(r, tr('theTermWasArchived'))); reload(); } catch (e) { setDialog(null); notify(false, accessError(e)); } }}>{term.approval.archive ? tr('sendTheRequest') : tr('archive')}</Button>
        </DialogActions>
      </Dialog>
    </CalPanel>
  );
}

/* ---------- الأرشيف ---------- */

function ArchiveTab({ term }: { term: TermDetail }) {
  const [data, setData] = useState<ArchiveSnapshot | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState<'results' | 'sections' | 'enrollments'>('results');
  useEffect(() => { calendarApi.archiveData(term.id).then(setData).catch((e) => setError(accessError(e))); }, [term.id]);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box>;
  const s = data.summary;
  const term_ = q.trim();
  const results = data.results.filter((r) => !term_ || r.universityId.includes(term_) || r.studentName.includes(term_) || shownCode(r.courseCode).includes(term_) || r.courseName.includes(term_));
  const sections = data.sections.filter((r) => !term_ || shownCode(r.courseCode).includes(term_) || r.courseName.includes(term_) || r.teacher.includes(term_));
  const enrollments = (data.enrollments ?? []).filter((r) => !term_ || r.universityId.includes(term_) || r.studentName.includes(term_) || r.courses.includes(term_));
  const exportView = () => {
    if (view === 'results') downloadCsv(tr('resultsOf', { nameAr: tTerm(data.term.nameAr) }), [tr('term'), tr('universityId'), tc('student'), tr('courseCode'), tr('course'), tr('hours'), tr('grade'), tr('rating'), tr('points'), tr('result')], results.map((r) => [r.semester, r.universityId, r.studentName, shownCode(r.courseCode), r.courseName, r.credits, r.score, r.gradeLabel, r.gradePoint, r.passed ? tr('sent') : tr('failed2')]));
    else if (view === 'sections') downloadCsv(tr('sectionsOf', { nameAr: tTerm(data.term.nameAr) }), [tr('term'), tr('courseCode'), tr('course'), tr('section'), tr('instructor'), tr('students'), tr('capacity'), tr('gradeSheet')], sections.map((r) => [r.semester, shownCode(r.courseCode), r.courseName, r.section, r.teacher, r.students, r.capacity, SHEET_LABEL[r.sheetStatus ?? 'NONE'] ?? '']));
    else downloadCsv(tr('registrationOf', { nameAr: tTerm(data.term.nameAr) }), [tr('term'), tr('universityId'), tc('student'), tr('registrationStatus'), tr('courses'), tr('hours')], enrollments.map((r) => [r.semester, r.universityId, r.studentName, ENROLL_LABEL[r.status] ?? '', r.courses, r.credits]));
  };
  return (
    <CalPanel title={tr('termArchive')} icon={<Inventory2RoundedIcon />}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{tr('aFixedCopySavedAtArchiving', { generatedAt: fmtDateTime(data.generatedAt) })}</Typography>
      <StatRow>
        <StatTile label={tr('students')} value={String(s.students)} tone="blue" icon={<EventNoteRoundedIcon />} />
        <StatTile label={tr('sections')} value={String(s.sections)} tone="navy" icon={<EventNoteRoundedIcon />} />
        <StatTile label={tr('results')} value={String(s.results)} tone="gold" icon={<EventNoteRoundedIcon />} />
        <StatTile label={tr('passedFailed')} value={`${s.passed} / ${s.failed}`} tone="green" icon={<EventNoteRoundedIcon />} />
      </StatRow>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', my: 2 }}>
        {Object.entries(s.enrollmentsByStatus).map(([k, v]) => <Chip key={k} size="small" label={`${ENROLL_LABEL[k] ?? tr('other')}: ${v}`} />)}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, alignItems: { sm: 'center' }, mb: 2 }}>
        <Tabs value={view} onChange={(_, v) => setView(v)} variant="scrollable" allowScrollButtonsMobile><Tab value="results" label={tr('results')} /><Tab value="enrollments" label={tc('registration')} /><Tab value="sections" label={tr('sections')} /></Tabs>
        <TextField value={q} onChange={(e) => setQ(e.target.value)} size="small" placeholder={tr('search')} sx={{ flex: 1 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
        <Button startIcon={<DownloadRoundedIcon />} variant="outlined" onClick={exportView}>{tr('export')}</Button>
      </Stack>
      <TableContainer sx={{ maxHeight: 520 }}>
        {view === 'results' ? (
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>{tr('universityId')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('course')}</TableCell><TableCell align="center">{tr('grade')}</TableCell><TableCell align="center">{tr('rating')}</TableCell><TableCell align="center">{tr('result')}</TableCell></TableRow></TableHead>
            <TableBody>
              {results.slice(0, 500).map((r, i) => (
                <TableRow key={i}><TableCell><bdi dir="ltr">{r.universityId}</bdi></TableCell><TableCell>{r.studentName}</TableCell><TableCell>{courseLabel(r.courseCode, r.courseName)}</TableCell><TableCell align="center">{r.score}</TableCell><TableCell align="center">{tTerm(r.gradeLabel)}</TableCell><TableCell align="center">{r.passed ? tr('sent') : tr('failed2')}</TableCell></TableRow>
              ))}
              {results.length === 0 && <TableRow><TableCell colSpan={6}><PanelEmpty text={tr('thereAreNoResults')} /></TableCell></TableRow>}
            </TableBody>
          </Table>
        ) : view === 'enrollments' ? (
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>{tr('universityId')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('registrationStatus')}</TableCell><TableCell>{tr('courses')}</TableCell><TableCell align="center">{tr('hours')}</TableCell></TableRow></TableHead>
            <TableBody>
              {enrollments.slice(0, 500).map((r, i) => (
                <TableRow key={i}><TableCell><bdi dir="ltr">{r.universityId}</bdi></TableCell><TableCell>{r.studentName}</TableCell><TableCell>{ENROLL_LABEL[r.status] ?? ''}</TableCell><TableCell>{r.courses || '—'}</TableCell><TableCell align="center">{r.credits}</TableCell></TableRow>
              ))}
              {enrollments.length === 0 && <TableRow><TableCell colSpan={5}><PanelEmpty text={data.enrollments ? tr('thereAreNoRegistrations') : tr('thisArchiveWasSavedBeforeThe')} /></TableCell></TableRow>}
            </TableBody>
          </Table>
        ) : (
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>{tr('course')}</TableCell><TableCell>{tr('section')}</TableCell><TableCell>{tr('instructor')}</TableCell><TableCell align="center">{tr('students')}</TableCell><TableCell>{tr('gradeSheet')}</TableCell></TableRow></TableHead>
            <TableBody>
              {sections.map((r, i) => (
                <TableRow key={i}><TableCell>{courseLabel(r.courseCode, r.courseName)}</TableCell><TableCell>{r.section}</TableCell><TableCell>{r.teacher || '—'}</TableCell><TableCell align="center">{r.students}</TableCell><TableCell>{SHEET_LABEL[r.sheetStatus ?? 'NONE'] ?? ''}</TableCell></TableRow>
              ))}
              {sections.length === 0 && <TableRow><TableCell colSpan={5}><PanelEmpty text={tr('thereAreNoSections')} /></TableCell></TableRow>}
            </TableBody>
          </Table>
        )}
      </TableContainer>
      {((view === 'results' && results.length > 500) || (view === 'enrollments' && enrollments.length > 500)) && <Typography variant="caption" color="text.secondary">{tr('theFirst500RowsAreShown')}</Typography>}
    </CalPanel>
  );
}

/* ---------- سجل المراحل ---------- */

const STAGE_COLOR: Record<StageLogRow['status'], 'warning' | 'success' | 'error' | 'default' | 'info'> = { PENDING: 'warning', APPROVED: 'success', EXECUTED: 'info', REJECTED: 'error', CANCELLED: 'default' };

function StageLogTab({ termId, version }: { termId: string; version: string }) {
  const [rows, setRows] = useState<StageLogRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { calendarApi.stageLog(termId).then(setRows).catch((e) => setError(accessError(e))); }, [termId, version]);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!rows) return <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box>;
  const exportCsv = () => downloadCsv(tr('termStageLog'), [tr('action'), tr('from'), tr('to'), tr('submittedBy2'), tr('requestDate'), tr('reason2'), tr('needsApproval'), tr('status'), tr('decidedBy'), tr('decisionDate'), tr('decisionNote')],
    rows.map((r) => [r.actionLabel, r.fromLabel, r.toLabel, r.requestedByName, fmtDateTime(r.requestedAt), r.reason ?? '', r.requiresApproval ? tr('yes') : tr('no'), r.statusLabel, r.decidedByName ?? '', r.decidedAt ? fmtDateTime(r.decidedAt) : '', r.decisionNote ?? '']));
  return (
    <CalPanel title={tr('termStageLog2')} icon={<EventNoteRoundedIcon />} action={rows.length ? <Button size="small" startIcon={<DownloadRoundedIcon />} onClick={exportCsv}>{tr('export')}</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{tr('everyMoveBetweenStagesClosingReopening')}</Typography>
      {rows.length === 0 ? <PanelEmpty text={tr('theTermHasNotBeenMoved')} /> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{tr('action')}</TableCell>
                <TableCell>{tr('request')}</TableCell>
                <TableCell>{tr('status')}</TableCell>
                <TableCell>{tr('decision')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell sx={{ minWidth: 180 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{r.actionLabel}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.fromLabel} {ARROW} {r.toLabel}</Typography>
                  </TableCell>
                  <TableCell sx={{ minWidth: 200 }}>
                    <Typography variant="body2">{r.requestedByName}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{fmtDateTime(r.requestedAt)}</Typography>
                    {r.reason && <Typography variant="caption" sx={{ display: 'block' }}>{tr('reason3', { reason: r.reason })}</Typography>}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}><Chip size="small" color={STAGE_COLOR[r.status]} variant={r.status === 'PENDING' ? 'filled' : 'outlined'} label={r.statusLabel} /></TableCell>
                  <TableCell sx={{ minWidth: 180 }}>
                    {r.status === 'EXECUTED' ? <Typography variant="caption" color="text.secondary">{tr('noApproval')}</Typography> : r.decidedByName ? (
                      <>
                        <Typography variant="body2">{r.decidedByName}</Typography>
                        {r.decidedAt && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{fmtDateTime(r.decidedAt)}</Typography>}
                        {r.decisionNote && <Typography variant="caption" sx={{ display: 'block' }}>{r.decisionNote}</Typography>}
                      </>
                    ) : <Typography variant="caption" color="text.secondary">—</Typography>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </CalPanel>
  );
}

/* ---------- السجل ---------- */

function HistoryTab({ termId }: { termId: string }) {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { calendarApi.history(termId).then(setRows).catch((e) => setError(accessError(e))); }, [termId]);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!rows) return <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box>;
  const detail = (d: Record<string, unknown>) => [d.title, d.type, d.from && d.to ? `${typeof d.from === 'string' && d.from.includes('T') ? fmtDateTime(d.from) : d.from} ${ARROW} ${typeof d.to === 'string' && d.to.includes('T') ? fmtDateTime(d.to) : d.to}` : null, d.reason ? tr('reason3', { reason: String(d.reason) }) : null, d.note ? tr('note2', { note: String(d.note) }) : null, d.requestedBy ? tr('requestedBy', { requestedBy: String(d.requestedBy) }) : null].filter((x) => typeof x === 'string' && x).join(' — ');
  return (
    <CalPanel title={tr('termLog')} icon={<EventNoteRoundedIcon />}>
      {rows.length === 0 ? <PanelEmpty text={tr('thereAreNoOperationsYet')} /> : (
        <List dense>
          {rows.map((r) => (
            <ListItem key={r.id} divider>
              <ListItemText primary={CALENDAR_ACTIONS[r.action] ?? tr('otherOperation')} secondary={`${fmtDateTime(r.at)} — ${r.by || '—'}${detail(r.details) ? ` — ${detail(r.details)}` : ''}`} />
            </ListItem>
          ))}
        </List>
      )}
    </CalPanel>
  );
}

/* ---------- الصفحة ---------- */

function EditTermDialog({ term, onClose, onSaved }: { term: TermDetail; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ nameAr: term.nameAr, startDate: term.startDate, endDate: term.endDate, note: term.note ?? '' });
  const [error, setError] = useState('');
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{tr('editTheTermDetails')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label={tr('name')} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} fullWidth />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField type="date" label={tr('start')} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
            <TextField type="date" label={tr('end')} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
          </Stack>
          <TextField label={tr('notes')} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} multiline minRows={2} fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{tc('cancel')}</Button>
        <Button variant="contained" onClick={async () => { try { await calendarApi.updateTerm(term.id, form); onSaved(); } catch (e) { setError(accessError(e)); } }}>{tc('save')}</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function TermDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [term, setTerm] = useState<TermDetail | null>(null);
  const [options, setOptions] = useState<CalendarOptions | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState(0);
  const [back, setBack] = useState(false);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const load = useCallback(() => {
    calendarApi.term(id).then(setTerm).catch((e) => setError(accessError(e)));
    calendarApi.options().then(setOptions).catch(() => undefined);
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const notify = (ok: boolean, text: string) => setMsg({ ok, text });

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!term || !options) return <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>;
  const active = term.status === 'ARCHIVED' ? term.steps.length : term.steps.findIndex((s) => s.id === term.status);
  const nextBlocked = term.next ? term.next.checks.some((c) => !c.ok) : true;
  const goNext = async () => {
    if (!term.next) return;
    setMoving(true);
    try { const r = await calendarApi.move(term.id, term.next.id); notify(true, stageMsg(r, tr('theTermMovedTo', { label: term.next.label }))); load(); } catch (e) { notify(false, accessError(e)); } finally { setMoving(false); }
  };
  const tabs = [['events', tr('dates')], ['semesters', tr('includedPlanSemesters2')], ['closing', tr('academicClosing')], ['stages', tr('stageLog')], ...(term.hasArchive ? [['archive', tr('archive2')]] : []), ['notifications', tr('notificationsLog')], ['history', tr('log')]];
  const tabId = (tabs[tab] ?? tabs[0])[0];

  return (
    <Box>
      <Button startIcon={<PreviousArrowIcon />} onClick={() => navigate('/academic-calendar')} sx={{ mb: 1 }}>{tr('universityCalendar')}</Button>
      <PageHeader icon={<EventNoteRoundedIcon />}>
        <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{tTerm(term.nameAr)}</Typography>
          <StatusChip status={term.status} label={term.statusLabel} />
          {term.can.manage && <IconButton size="small" onClick={() => setEditing(true)} aria-label={tr('editTheTermDetails')}><EditRoundedIcon fontSize="small" /></IconButton>}
        </Stack>
        <Typography variant="body2" color="text.secondary">{fmtDate(term.startDate)} — {fmtDate(term.endDate)}{term.note ? ` · ${term.note}` : ''}</Typography>
      </PageHeader>

      {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}

      <CalPanel title={tr('termStages')} icon={<EventNoteRoundedIcon />}>
        <Box sx={{ overflowX: 'auto', pb: 1 }}>
          <Stepper activeStep={active} alternativeLabel sx={{ minWidth: 720 }}>
            {term.steps.map((s) => <Step key={s.id} completed={term.steps.findIndex((x) => x.id === s.id) < active}><StepLabel>{s.label}</StepLabel></Step>)}
          </Stepper>
        </Box>
        {term.pending && <PendingBox pending={term.pending} reload={load} notify={notify} />}
        {(term.can.next || term.can.prev) && (
          <Box sx={{ mt: 2 }}>
            {term.next && (
              <>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>{tr('requirementsForMovingTo', { label: term.next.label })}</Typography>
                {term.next.checks.length ? <Checks items={term.next.checks} /> : <Typography variant="body2" color="text.secondary">{tr('noAdditionalRequirements')}</Typography>}
              </>
            )}
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
              {term.next && term.can.next && <Button variant="contained" disabled={nextBlocked || moving} onClick={goNext}>{tr('to2', { v0: term.approval.next ? tr('requestToMove') : tr('move'), label: term.next.label })}</Button>}
              {term.prev && term.can.prev && <Button variant="outlined" onClick={() => setBack(true)}>{tr('to2', { v0: term.approval.prev ? tr('requestToReturn') : tr('return'), label: term.prev.label })}</Button>}
            </Stack>
            {(term.approval.next || term.approval.prev) && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('theApprovalOfTheResponsibleParty', { v0: term.approval.next && term.approval.prev ? tr('movingAndReturningNeed') : term.approval.next ? tr('thisMoveNeeds') : tr('returningNeeds') })}</Typography>}
            {term.status === 'GRADING' && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{tr('theNextStageIsTheAcademic')}</Typography>}
          </Box>
        )}
        {(term.status === 'CLOSED' || term.status === 'ARCHIVED') && <Alert severity="info" icon={<LockRoundedIcon />} sx={{ mt: 2 }}>{tr('theDataOfThisTermIs')}</Alert>}
      </CalPanel>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ my: 2 }}>
        {tabs.map(([id, label]) => <Tab key={id} label={label} />)}
      </Tabs>
      {tabId === 'events' && <EventsTab term={term} options={options} reload={load} notify={notify} />}
      {tabId === 'semesters' && <SemestersTab term={term} options={options} reload={load} notify={notify} />}
      {tabId === 'closing' && <ClosingTab term={term} reload={load} notify={notify} />}
      {tabId === 'stages' && <StageLogTab termId={term.id} version={`${term.status}:${term.pending?.id ?? ''}`} />}
      {tabId === 'archive' && <ArchiveTab term={term} />}
      {tabId === 'notifications' && <NotificationLogTab termId={term.id} />}
      {tabId === 'history' && <HistoryTab termId={term.id} />}

      <TextDialog key={`b${String(back)}`} open={back} title={tr('to3', { v0: term.approval.prev ? tr('requestToReturnTheTerm') : tr('return'), v1: term.prev?.label ?? '' })} label={tr('reason2')} required onClose={() => setBack(false)} confirm={term.approval.prev ? tr('sendTheRequest') : tr('return')} onSubmit={async (reason) => { const r = await calendarApi.moveBack(term.id, reason); setBack(false); notify(true, stageMsg(r, tr('theTermWasReturnedTo', { label: term.prev!.label }))); load(); }} />
      {editing && <EditTermDialog term={term} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); notify(true, tr('theTermDetailsWereSaved')); load(); }} />}
    </Box>
  );
}
