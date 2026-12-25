import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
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
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" disabled={note.trim().length < 3} onClick={() => { onConfirm(note.trim()); setNote(''); }}>تأكيد</Button>
      </DialogActions>
    </Dialog>
  );
}

function ComponentsDialog({ open, components, onClose, onSave }: { open: boolean; components: Component[]; onClose: () => void; onSave: (rows: Array<{ id?: string; nameAr: string; maxScore: number }>) => void }) {
  const [rows, setRows] = useState<Array<{ id?: string; nameAr: string; maxScore: string }>>(() => components.map((c) => ({ id: c.id, nameAr: c.nameAr, maxScore: String(c.maxScore) })));
  const sum = rows.reduce((a, r) => a + (Number(r.maxScore) || 0), 0);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>توزيع الدرجات</DialogTitle>
      <DialogContent>
        <Alert severity={sum === 100 ? 'success' : 'warning'} sx={{ my: 1 }}>المجموع الحالي {sum} — يجب أن يكون 100.</Alert>
        <Stack spacing={1.25} sx={{ mt: 1 }}>
          {rows.map((r, i) => (
            <Stack key={r.id ?? i} direction="row" spacing={1}>
              <TextField size="small" label="المكوّن" value={r.nameAr} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, nameAr: e.target.value } : x)))} sx={{ flex: 1 }} />
              <TextField size="small" label="الدرجة" type="number" value={r.maxScore} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, maxScore: e.target.value } : x)))} sx={{ width: 100 }} />
              <IconButton aria-label="حذف" disabled={rows.length <= 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}><DeleteOutlineRoundedIcon /></IconButton>
            </Stack>
          ))}
          <Box><Button size="small" disabled={rows.length >= 8} onClick={() => setRows([...rows, { nameAr: '', maxScore: '' }])}>+ إضافة مكوّن</Button></Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" disabled={sum !== 100 || rows.some((r) => r.nameAr.trim().length < 2)} onClick={() => onSave(rows.map((r) => ({ id: r.id, nameAr: r.nameAr.trim(), maxScore: Number(r.maxScore) })))}>حفظ</Button>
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
  if (!data || !caps) return <Alert severity="error">{err || 'تعذّر تحميل الكشف.'}</Alert>;

  return (
    <Box>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h5">{data.course.name} — شعبة {data.course.sectionNumber}</Typography>
          <Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>
            {shownCode(data.course.code) && `${data.course.code} · `}{data.programName ?? ''} · {data.semesterLabel} · الأستاذ: {data.teacherName ?? '—'}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <StatusChip status={data.status} />
          <Button component={RouterLink} to="/exams/grades" startIcon={<ArrowForwardRoundedIcon />}>الكشوف</Button>
        </Stack>
      </PageHeader>

      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert>}
      {caps.lockedTerm && <Alert severity="info" sx={{ mb: 2 }}>«{caps.lockedTerm}» مغلق أكاديميًا، وهذا الكشف للعرض فقط.</Alert>}
      {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg('')}>{msg}</Alert>}
      {data.status === 'RETURNED' && data.returnNote && <Alert severity="warning" sx={{ mb: 2 }}><b>أُعيد الكشف للتعديل:</b> {data.returnNote}</Alert>}
      {(data.entryDeadline || caps.calendarDeadline) && (
        <Alert severity={caps.deadlinePassed ? 'warning' : 'info'} sx={{ mb: 2 }}>
          آخر موعد لإدخال العلامات: {fmtDate((data.entryDeadline || caps.calendarDeadline)!)}{!data.entryDeadline ? ' (حسب موعد «رصد العلامات» في التقويم الجامعي)' : ''}{caps.deadlinePassed && !caps.canManage ? ' — انتهى الموعد، تواصل مع قسم الامتحانات.' : ''}
        </Alert>
      )}

      <Panel title="الإجراءات">
        <Stack direction="row" spacing={1} useFlexGap sx={{ p: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          {editable && <Button variant="outlined" disabled={busy || !dirty.size} onClick={() => run(() => Promise.resolve(), `حُفظت العلامات.`, { withSave: true })}>حفظ{dirty.size ? ` (${dirty.size})` : ''}</Button>}
          {editable && data.entries.some((e) => !e.eligible && e.status === 'NORMAL') && <Button color="warning" variant="outlined" disabled={busy} onClick={() => run(() => examsApi.applyEligibility(sheetId), 'طُبّق الحرمان على غير المؤهلين.', { withSave: true })}>تطبيق الحرمان ({data.entries.filter((e) => !e.eligible && e.status === 'NORMAL').length})</Button>}
          {caps.canSubmit && <Button variant="contained" disabled={busy} onClick={() => run(() => examsApi.submit(sheetId), 'رُفع الكشف للاعتماد.', { withSave: true })}>رفع للاعتماد</Button>}
          {caps.canApprove && <Button variant="contained" color="success" disabled={busy || dirty.size > 0} onClick={() => run(() => examsApi.approve(sheetId), 'تم الاعتماد.')}>{caps.approveLabel ?? 'اعتماد'}</Button>}
          {caps.canReturn && <Button color="warning" variant="outlined" disabled={busy} onClick={() => setDialog('return')}>إعادة للتعديل</Button>}
          {caps.canPublish && <Button variant="contained" disabled={busy} onClick={() => run(() => examsApi.publish(sheetId), 'نُشرت النتائج وأصبحت ظاهرة في السجل الأكاديمي.')}>نشر النتائج</Button>}
          {caps.canUnpublish && <Button color="error" variant="outlined" disabled={busy} onClick={() => setDialog('unpublish')}>سحب النشر</Button>}
          {caps.canEditStructure && <Button disabled={busy} onClick={() => setDialog('components')}>توزيع الدرجات</Button>}
          {caps.canManage && (
            <Stack direction="row" spacing={1} sx={{ ms: 'auto', alignItems: 'center' }}>
              <TextField size="small" type="date" label="آخر موعد للإدخال" value={deadline} onChange={(e) => setDeadline(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
              <Button size="small" disabled={busy} onClick={() => run(() => examsApi.setDeadline(sheetId, deadline || null), 'حُدّث الموعد.')}>حفظ الموعد</Button>
            </Stack>
          )}
        </Stack>
        <Typography sx={{ px: 2, pb: 1.5, fontSize: 12, color: universityColors.textSecondary }}>
          مكتمل: {progress} من {data.entries.length} طالب. الحالات الخاصة (غائب/محروم/مؤجّل/منسحب) لا تحتاج علامات ولا تنتج نتيجة منشورة.
        </Typography>
      </Panel>

      <Box sx={{ height: 16 }} />
      <Panel title={`العلامات (${data.entries.length} طالب)`}>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>الرقم الجامعي</TableCell><TableCell>الطالب</TableCell>
                <TableCell>الحالة</TableCell>
                {data.components.map((c) => <TableCell key={c.id}>{c.nameAr} <Typography component="span" sx={{ color: universityColors.textSecondary, fontSize: 11 }}>/{c.maxScore}</Typography></TableCell>)}
                <TableCell>المجموع</TableCell>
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
                    <TableCell>{e.name}{!e.eligible && <Typography component="div" sx={{ fontSize: 11, color: universityColors.textSecondary }}>غير مؤهل: {e.eligibilityReasons.join('، ')}</Typography>}</TableCell>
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
                      {caps.canResolveSpecial && e.status !== 'NORMAL' && <Button size="small" sx={{ mr: 1 }} onClick={() => { setResolving({ id: e.id, name: e.name }); setRScores({}); setRNote(''); }}>استكمال</Button>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      </Panel>

      <Box sx={{ height: 16 }} />
      <Panel title="سجل الكشف">
        <Stack spacing={0.75} sx={{ p: 2 }}>
          {data.events.map((ev) => (
            <Typography key={ev.id} sx={{ fontSize: 13 }}>
              <b>{EVENT_LABELS[ev.action] ?? safeLabel(ev.action)}</b>
              {ev.to ? ` ← ${SHEET_STATUS_LABELS[ev.to]}` : ''} · {ev.by} · <span style={{ color: universityColors.textSecondary }}>{fmtDateTime(ev.at)}</span>
              {ev.note ? ` — «${ev.note}»` : ''}
            </Typography>
          ))}
          {!data.events.length && <Typography sx={{ color: universityColors.textSecondary }}>لا توجد أحداث.</Typography>}
        </Stack>
      </Panel>

      <NoteDialog open={dialog === 'return'} title="إعادة الكشف للتعديل" label="سبب الإعادة (يراه الأستاذ)" onClose={() => setDialog(null)} onConfirm={(n) => { setDialog(null); run(() => examsApi.returnSheet(sheetId, n), 'أُعيد الكشف للتعديل.'); }} />
      <NoteDialog open={dialog === 'unpublish'} title="سحب نشر النتائج" label="سبب سحب النشر (يُسجَّل في التدقيق)" onClose={() => setDialog(null)} onConfirm={(n) => { setDialog(null); run(() => examsApi.unpublish(sheetId, n), 'سُحب النشر وحُذفت النتائج المنشورة من السجل.'); }} />
      {dialog === 'components' && <ComponentsDialog open components={data.components} onClose={() => setDialog(null)} onSave={(rows) => { setDialog(null); run(() => examsApi.setComponents(sheetId, rows), 'حُدّث توزيع الدرجات.'); }} />}

      <Dialog open={Boolean(resolving)} onClose={() => setResolving(null)} fullWidth maxWidth="sm">
        <DialogTitle>استكمال علامة {resolving?.name}</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ my: 1 }}>تُصدر لهذا الطالب نتيجة رسمية بالعلامات التي تدخلها، ويُسجَّل الإجراء مع السبب في التدقيق.</Alert>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            {data.components.map((c) => <TextField key={c.id} size="small" type="number" label={`${c.nameAr} (من ${c.maxScore})`} value={rScores[c.id] ?? ''} onChange={(ev) => setRScores({ ...rScores, [c.id]: ev.target.value })} slotProps={{ htmlInput: { min: 0, max: c.maxScore, step: 0.25 } }} />)}
            <TextField multiline minRows={2} label="السبب (مثلاً: امتحان تكميلي بتاريخ ...)" value={rNote} onChange={(ev) => setRNote(ev.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResolving(null)}>إلغاء</Button>
          <Button variant="contained" disabled={busy || rNote.trim().length < 3 || data.components.some((c) => (rScores[c.id] ?? '') === '')} onClick={() => {
            const r = resolving; if (!r) return; setResolving(null);
            run(() => examsApi.resolveEntry(sheetId, r.id, Object.fromEntries(data.components.map((c) => [c.id, Number(rScores[c.id])])), rNote.trim()), 'استُكملت العلامة وصدرت النتيجة.');
          }}>إصدار النتيجة</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
