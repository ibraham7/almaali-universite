import { tr } from './i18n';
import { ARROW, joinList, tc, tTerm } from '../../i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import { PageHeader, Panel } from '../../components/dashboard/DashboardKit';
import { universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { ENTRY_STATUS_LABELS, EVENT_LABELS, SHEET_STATUS_LABELS, examsApi, type Component, type EntryStatus, type SheetDetail } from '../../api/exams';
import { fmtDate, fmtDateTime } from '../access/accessFormat';
import { StatusChip } from './examParts';
import { safeLabel } from '../../api/safeLabel';
import { shownCode } from '../../api/courseCode';

interface Draft { status: EntryStatus; scores: Record<string, string> }

const toDraft = (d: SheetDetail): Record<string, Draft> => Object.fromEntries(d.entries.map((e) => [
  e.id, { status: e.status, scores: Object.fromEntries(d.components.map((c) => [c.id, e.scores[c.id] == null ? '' : String(e.scores[c.id])])) },
]));

function NoteDialog({ open, title, label, onClose, onConfirm }: { open: boolean; title: string; label: string; onClose: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent><TextField autoFocus fullWidth multiline minRows={3} sx={{ mt: 1 }} label={label} value={note} onChange={(e) => setNote(e.target.value)} /></DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{tc('cancel')}</Button>
        <Button variant="contained" disabled={note.trim().length < 3} onClick={() => { onConfirm(note.trim()); setNote(''); }}>{tc('confirm')}</Button>
      </DialogActions>
    </Dialog>
  );
}

function ComponentsDialog({ open, components, onClose, onSave }: { open: boolean; components: Component[]; onClose: () => void; onSave: (rows: Array<{ id?: string; nameAr: string; maxScore: number }>) => void }) {
  const [rows, setRows] = useState<Array<{ id?: string; nameAr: string; maxScore: string }>>(() => components.map((c) => ({ id: c.id, nameAr: c.nameAr, maxScore: String(c.maxScore) })));
  const sum = rows.reduce((a, r) => a + (Number(r.maxScore) || 0), 0);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{tr('markDistribution')}</DialogTitle>
      <DialogContent>
        <Alert severity={sum === 100 ? 'success' : 'warning'} sx={{ my: 1 }}>{tr('theCurrentTotalIsItMust', { sum })}</Alert>
        <Stack spacing={1.25} sx={{ mt: 1 }}>
          {rows.map((r, i) => (
            <Stack key={r.id ?? i} direction="row" spacing={1}>
              <TextField size="small" label={tr('component')} value={r.nameAr} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, nameAr: e.target.value } : x)))} sx={{ flex: 1 }} />
              <TextField size="small" label={tr('marks')} type="number" value={r.maxScore} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, maxScore: e.target.value } : x)))} sx={{ width: 100 }} />
              <IconButton aria-label={tc('delete')} disabled={rows.length <= 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}><DeleteOutlineRoundedIcon /></IconButton>
            </Stack>
          ))}
          <Box><Button size="small" disabled={rows.length >= 8} onClick={() => setRows([...rows, { nameAr: '', maxScore: '' }])}>{tr('addAComponent')}</Button></Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{tc('cancel')}</Button>
        <Button variant="contained" disabled={sum !== 100 || rows.some((r) => r.nameAr.trim().length < 2)} onClick={() => onSave(rows.map((r) => ({ id: r.id, nameAr: r.nameAr.trim(), maxScore: Number(r.maxScore) })))}>{tc('save')}</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function ExamSheetPage() {
  const { sheetId = '' } = useParams();
  const [data, setData] = useState<SheetDetail | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [dialog, setDialog] = useState<null | 'return' | 'unpublish' | 'components'>(null);
  const [resolving, setResolving] = useState<null | { id: string; name: string }>(null);
  const [rScores, setRScores] = useState<Record<string, string>>({});
  const [rNote, setRNote] = useState('');
  const [deadline, setDeadline] = useState('');
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    examsApi.detail(sheetId)
      .then((d) => {
        if (!alive) return;
        setData(d); setDrafts(toDraft(d)); setDirty(new Set()); setDeadline(d.entryDeadline ? d.entryDeadline.slice(0, 10) : ''); setLoading(false);
      })
      .catch((e) => { if (alive) { setErr(accessError(e)); setLoading(false); } });
    return () => { alive = false; };
  }, [sheetId, tick]);

  const caps = data?.caps;
  const editable = Boolean(caps?.canEnter);

  const mark = (id: string, next: Draft) => { setDrafts((d) => ({ ...d, [id]: next })); setDirty((s) => new Set(s).add(id)); };

  const payload = () => [...dirty].map((id) => {
    const d = drafts[id];
    return { id, status: d.status, scores: Object.fromEntries(Object.entries(d.scores).map(([k, v]) => [k, v.trim() === '' ? null : Number(v)])) };
  });

  const run = (p: () => Promise<unknown>, ok: string, { withSave = false } = {}) => {
    setBusy(true); setErr(''); setMsg('');
    const chain = withSave && dirty.size ? examsApi.saveEntries(sheetId, payload()).then(() => undefined) : Promise.resolve();
    chain.then(p).then(() => { setMsg(ok); reload(); }).catch((e) => setErr(accessError(e))).finally(() => setBusy(false));
  };

  const progress = useMemo(() => (data ? data.entries.filter((e) => e.complete).length : 0), [data]);

  if (loading) return <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>;
  if (!data || !caps) return <Alert severity="error">{err || tr('theSheetCouldNotBeLoaded')}</Alert>;

  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">{tr('section3', { name: data.course.name, sectionNumber: data.course.sectionNumber })}</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>
            {tr('instructor3', { v0: shownCode(data.course.code) && `${data.course.code} · `, v1: tTerm(data.programName) ?? '', semesterLabel: tTerm(data.semesterLabel), v3: data.teacherName ?? '—' })}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <StatusChip status={data.status} />
          <Button component={RouterLink} to="/exams/grades" startIcon={<PreviousArrowIcon />}>{tr('sheets')}</Button>
        </Stack>
      </PageHeader>

      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {caps.lockedTerm && <Alert severity="info" sx={{ mb: 2 }}>{tr('isAcademicallyClosedAndThisSheet', { lockedTerm: caps.lockedTerm })}</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      {data.status === 'RETURNED' && data.returnNote && <Alert severity="warning" sx={{ mb: 2 }}><b>{tr('theSheetWasReturnedForEditing')}</b> {data.returnNote}</Alert>}
      {(data.entryDeadline || caps.calendarDeadline) && (
        <Alert severity={caps.deadlinePassed ? 'warning' : 'info'} sx={{ mb: 2 }}>
          {tr('gradeEntryDeadline', { v0: fmtDate((data.entryDeadline || caps.calendarDeadline)!), v1: !data.entryDeadline ? ` ${tr('fromTheGradeEntryDateIn')}` : '', v2: caps.deadlinePassed && !caps.canManage ? ` ${tr('theDeadlineHasPassedContactThe')}` : '' })}
        </Alert>
      )}

      <Panel title={tr('actions')}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ p: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          {editable && <Button variant="outlined" disabled={busy || !dirty.size} onClick={() => run(() => Promise.resolve(), tr('theGradesWereSaved'), { withSave: true })}>{tr('save', { v0: dirty.size ? ` (${dirty.size})` : '' })}</Button>}
          {editable && data.entries.some((e) => !e.eligible && e.status === 'NORMAL') && <Button color="warning" variant="outlined" disabled={busy} onClick={() => run(() => examsApi.applyEligibility(sheetId), tr('theExclusionWasAppliedToIneligible'), { withSave: true })}>{tr('applyTheExclusion', { count: data.entries.filter((e) => !e.eligible && e.status === 'NORMAL').length })}</Button>}
          {caps.canSubmit && <Button variant="contained" disabled={busy} onClick={() => run(() => examsApi.submit(sheetId), tr('theSheetWasSubmittedForApproval'), { withSave: true })}>{tr('submitForApproval')}</Button>}
          {caps.canApprove && <Button variant="contained" color="success" disabled={busy || dirty.size > 0} onClick={() => run(() => examsApi.approve(sheetId), tr('approved'))}>{caps.approveLabel ?? tr('approve')}</Button>}
          {caps.canReturn && <Button color="warning" variant="outlined" disabled={busy} onClick={() => setDialog('return')}>{tr('returnForEditing')}</Button>}
          {caps.canPublish && <Button variant="contained" disabled={busy} onClick={() => run(() => examsApi.publish(sheetId), tr('theResultsWerePublishedAndNow'))}>{tr('publishTheResults')}</Button>}
          {caps.canUnpublish && <Button color="error" variant="outlined" disabled={busy} onClick={() => setDialog('unpublish')}>{tr('withdrawPublication')}</Button>}
          {caps.canEditStructure && <Button disabled={busy} onClick={() => setDialog('components')}>{tr('markDistribution')}</Button>}
          {caps.canManage && (
            <Stack direction="row" spacing={1} sx={{ ms: 'auto', alignItems: 'center' }}>
              <TextField size="small" type="date" label={tr('entryDeadline')} value={deadline} onChange={(e) => setDeadline(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
              <Button size="small" disabled={busy} onClick={() => run(() => examsApi.setDeadline(sheetId, deadline || null), tr('theDeadlineWasUpdated'))}>{tr('saveTheDeadline')}</Button>
            </Stack>
          )}
        </Stack>
        <Typography sx={{ px: 2, pb: 1.5, fontSize: 12, color: universityColors.textSecondary }}>
          {tr('completedOfStudentsSpecialCasesAbsent', { progress, entries: data.entries.length })}
        </Typography>
      </Panel>

      <Box sx={{ height: 16 }} />
      <Panel title={tr('gradesStudents', { entries: data.entries.length })}>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{tr('universityId')}</TableCell><TableCell>{tc('student')}</TableCell>
                <TableCell>{tr('status')}</TableCell>
                {data.components.map((c) => <TableCell key={c.id}>{tTerm(c.nameAr)} <Typography component="span" sx={{ color: universityColors.textSecondary, fontSize: 11 }}>/{c.maxScore}</Typography></TableCell>)}
                <TableCell>{tr('total')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.entries.map((e) => {
                const d = drafts[e.id];
                if (!d) return null;
                const special = d.status !== 'NORMAL';
                return (
                  <TableRow key={e.id} hover>
                    <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>{e.universityId}</TableCell>
                    <TableCell>{e.name}{!e.eligible && <Typography component="div" sx={{ fontSize: 11, color: universityColors.textSecondary }}>{tr('notEligible2', { eligibilityReasons: joinList(e.eligibilityReasons) })}</Typography>}</TableCell>
                    <TableCell>
                      {editable ? (
                        <TextField select size="small" value={d.status} onChange={(ev) => mark(e.id, { ...d, status: ev.target.value as EntryStatus })} sx={{ minWidth: 100 }}>
                          {(Object.keys(ENTRY_STATUS_LABELS) as EntryStatus[]).map((s) => <MenuItem key={s} value={s}>{ENTRY_STATUS_LABELS[s]}</MenuItem>)}
                        </TextField>
                      ) : ENTRY_STATUS_LABELS[e.status]}
                    </TableCell>
                    {data.components.map((c) => (
                      <TableCell key={c.id}>
                        {editable ? (
                          <TextField
                            size="small" type="number" disabled={special} value={d.scores[c.id] ?? ''} sx={{ width: 84 }}
                            slotProps={{ htmlInput: { min: 0, max: c.maxScore, step: 0.25, 'aria-label': `${c.nameAr} — ${e.name}` } }}
                            error={d.scores[c.id] !== '' && Number(d.scores[c.id]) > c.maxScore}
                            onChange={(ev) => mark(e.id, { ...d, scores: { ...d.scores, [c.id]: ev.target.value } })}
                          />
                        ) : (special ? '—' : (e.scores[c.id] ?? '—'))}
                      </TableCell>
                    ))}
                    <TableCell sx={{ fontWeight: 800 }}>
                      {special ? '—' : (e.total ?? '—')}
                      {caps.canResolveSpecial && e.status !== 'NORMAL' && <Button size="small" sx={{ marginInlineStart: 1 }} onClick={() => { setResolving({ id: e.id, name: e.name }); setRScores({}); setRNote(''); }}>{tr('complete')}</Button>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      </Panel>

      <Box sx={{ height: 16 }} />
      <Panel title={tr('sheetLog')}>
        <Stack spacing={0.75} sx={{ p: 2 }}>
          {data.events.map((ev) => (
            <Typography key={ev.id} sx={{ fontSize: 13 }}>
              <b>{EVENT_LABELS[ev.action] ?? safeLabel(ev.action)}</b>
              {ev.to ? ` ${ARROW} ${SHEET_STATUS_LABELS[ev.to]}` : ''} · {ev.by} · <span style={{ color: universityColors.textSecondary }}>{fmtDateTime(ev.at)}</span>
              {ev.note ? ` — «${ev.note}»` : ''}
            </Typography>
          ))}
          {!data.events.length && <Typography sx={{ color: universityColors.textSecondary }}>{tr('thereAreNoEvents')}</Typography>}
        </Stack>
      </Panel>

      <NoteDialog open={dialog === 'return'} title={tr('returnTheSheetForEditing')} label={tr('returnReasonTheInstructorSeesIt')} onClose={() => setDialog(null)} onConfirm={(n) => { setDialog(null); run(() => examsApi.returnSheet(sheetId, n), tr('theSheetWasReturnedForEditing2')); }} />
      <NoteDialog open={dialog === 'unpublish'} title={tr('withdrawThePublicationOfResults')} label={tr('reasonForWithdrawingThePublicationRecorded')} onClose={() => setDialog(null)} onConfirm={(n) => { setDialog(null); run(() => examsApi.unpublish(sheetId, n), tr('thePublicationWasWithdrawnAndThe')); }} />
      {dialog === 'components' && <ComponentsDialog open components={data.components} onClose={() => setDialog(null)} onSave={(rows) => { setDialog(null); run(() => examsApi.setComponents(sheetId, rows), tr('theMarkDistributionWasUpdated')); }} />}

      <Dialog open={Boolean(resolving)} onClose={() => setResolving(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('completeTheGradeOf', { name: resolving?.name })}</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ my: 1 }}>{tr('anOfficialResultIsIssuedFor')}</Alert>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            {data.components.map((c) => <TextField key={c.id} size="small" type="number" label={tr('outOf', { nameAr: tTerm(c.nameAr), maxScore: c.maxScore })} value={rScores[c.id] ?? ''} onChange={(ev) => setRScores({ ...rScores, [c.id]: ev.target.value })} slotProps={{ htmlInput: { min: 0, max: c.maxScore, step: 0.25 } }} />)}
            <TextField multiline minRows={2} label={tr('reasonForExampleMakeUpExam')} value={rNote} onChange={(ev) => setRNote(ev.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResolving(null)}>{tc('cancel')}</Button>
          <Button variant="contained" disabled={busy || rNote.trim().length < 3 || data.components.some((c) => (rScores[c.id] ?? '') === '')} onClick={() => {
            const r = resolving; if (!r) return; setResolving(null);
            run(() => examsApi.resolveEntry(sheetId, r.id, Object.fromEntries(data.components.map((c) => [c.id, Number(rScores[c.id])])), rNote.trim()), tr('theGradeWasCompletedAndThe'));
          }}>{tr('issueTheResult')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
