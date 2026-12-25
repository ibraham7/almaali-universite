import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment,
  List, ListItem, ListItemButton, ListItemIcon, ListItemText, MenuItem, Stack, Step, StepLabel, Stepper, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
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

const SHEET_LABEL: Record<string, string> = { NONE: 'بلا كشف', DRAFT: 'قيد الإدخال', RETURNED: 'معاد للتعديل', SUBMITTED: 'مرفوع', DEPT_APPROVED: 'معتمد من القسم', DEAN_APPROVED: 'معتمد من العمادة', FINAL_APPROVED: 'معتمد نهائيًا', PUBLISHED: 'منشور' };
const ENROLL_LABEL: Record<string, string> = { DRAFT: 'مسودة', PENDING: 'بانتظار الموافقة', APPROVED: 'موافق عليه', REJECTED: 'مرفوض', CONFIRMED: 'مثبّت', DROPPED: 'منسحب', CANCELLED: 'ملغى' };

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
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" disabled={busy || (required && !value.trim())} onClick={async () => { setBusy(true); setError(''); try { await onSubmit(value.trim()); } catch (e) { setError(accessError(e)); } finally { setBusy(false); } }}>{confirm}</Button>
      </DialogActions>
    </Dialog>
  );
}

// رسالة نتيجة إجراء المرحلة: نُفّذ مباشرة أو أُرسل طلبًا للاعتماد.
const stageMsg = (r: StageResult, done: string) => (r.requested ? 'أُرسل الطلب للاعتماد، ويُنفّذ بعد موافقة الجهة المختصة.' : done);

function PendingBox({ pending, reload, notify }: { pending: PendingStage; reload: () => void; notify: (ok: boolean, text: string) => void }) {
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    setBusy(true);
    try { await calendarApi.cancelStage(pending.id); notify(true, 'سُحب الطلب.'); reload(); } catch (e) { notify(false, accessError(e)); } finally { setBusy(false); }
  };
  return (
    <Alert severity="warning" icon={<HourglassTopRoundedIcon />} sx={{ mt: 2 }}>
      <Typography sx={{ fontWeight: 700 }}>طلب بانتظار الاعتماد: {pending.actionLabel} (إلى «{pending.toLabel}»)</Typography>
      <Typography variant="body2">قدّمه {pending.mine ? 'أنت' : pending.requestedByName} — {fmtDateTime(pending.requestedAt)}{pending.reason ? ` — السبب: ${pending.reason}` : ''}</Typography>
      {!pending.canDecide && !pending.canCancel && <Typography variant="body2" color="text.secondary">ينتظر قرار الجهة المختصة بالاعتماد.</Typography>}
      {pending.mine && <Typography variant="body2" color="text.secondary">يعتمده شخص آخر من الجهة المختصة، ولا يمكن تنفيذ أي إجراء آخر على مراحل الفصل حتى يُبتّ فيه.</Typography>}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
        {pending.canDecide && <Button size="small" variant="contained" color="success" onClick={() => setDialog('approve')}>اعتماد وتنفيذ</Button>}
        {pending.canDecide && <Button size="small" variant="outlined" color="error" onClick={() => setDialog('reject')}>رفض</Button>}
        {pending.canCancel && <Button size="small" variant="text" disabled={busy} onClick={cancel}>سحب الطلب</Button>}
      </Stack>
      <TextDialog key={`a${String(dialog === 'approve')}`} open={dialog === 'approve'} title={`اعتماد: ${pending.actionLabel}`} label="ملاحظة (اختياري)" confirm="اعتماد وتنفيذ" onClose={() => setDialog(null)} onSubmit={async (note) => { await calendarApi.approveStage(pending.id, note); setDialog(null); notify(true, `اعتُمد الطلب ونُفّذ: ${pending.actionLabel}.`); reload(); }}>
        <Typography variant="body2" color="text.secondary">تُفحص متطلبات الإجراء مجددًا الآن، ويُنفّذ فورًا إن كانت مستوفاة.</Typography>
      </TextDialog>
      <TextDialog key={`j${String(dialog === 'reject')}`} open={dialog === 'reject'} title={`رفض: ${pending.actionLabel}`} label="سبب الرفض" required confirm="رفض الطلب" onClose={() => setDialog(null)} onSubmit={async (note) => { await calendarApi.rejectStage(pending.id, note); setDialog(null); notify(true, 'رُفض الطلب وأُبلغ مقدّمه.'); reload(); }} />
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
      <DialogTitle>{isNew ? 'إضافة موعد' : 'تعديل الموعد أو تمديده'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField select label="نوع الموعد" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} disabled={!isNew} fullWidth>
            {types.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
          </TextField>
          <TextField label="العنوان (اختياري)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={types.find((t) => t.id === form.type)?.label} fullWidth />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField type="datetime-local" label="البداية" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
            <TextField type="datetime-local" label="النهاية" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
          </Stack>
          {universityOnly ? (
            <Alert severity="info" icon={false}>مواعيد التسجيل موحّدة لجميع الكليات، فنطاقها الجامعة كلها.</Alert>
          ) : (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select label="النطاق" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as Scope, scopeId: '' })} fullWidth>
                <MenuItem value="UNIVERSITY">الجامعة كلها</MenuItem>
                <MenuItem value="COLLEGE_TYPE">تصنيف كليات</MenuItem>
                <MenuItem value="COLLEGE">كلية محددة</MenuItem>
                <MenuItem value="PROGRAM">برنامج محدد</MenuItem>
              </TextField>
              {form.scope !== 'UNIVERSITY' && (
                <TextField select label="اختر" value={form.scopeId} onChange={(e) => setForm({ ...form, scopeId: e.target.value })} fullWidth>
                  {scopeChoices.map((c) => <MenuItem key={c.id} value={c.id}>{c.nameAr}</MenuItem>)}
                </TextField>
              )}
            </Stack>
          )}
          <TextField select label="الطلاب المعنيون" value={form.studentGroup} onChange={(e) => setForm({ ...form, studentGroup: e.target.value as StudentGroup })} fullWidth
            helperText={form.type === 'REGISTRATION' || form.type === 'ADD_DROP' ? 'إذا كان للمستجدين موعد مختلف عن القدامى، أضف موعدًا لكل فئة.' : 'تحدد من تصله إشعارات هذا الموعد من الطلاب.'}>
            {options.studentGroups.map((g) => <MenuItem key={g.id} value={g.id}>{g.label}</MenuItem>)}
          </TextField>
          <TextField label="وصف (اختياري)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} multiline minRows={2} fullWidth />
          {!isNew && <TextField label={extending ? 'سبب التمديد' : 'سبب التعديل (اختياري)'} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} fullWidth />}
          {extending && <Alert severity="warning" icon={false}>سيُسجَّل هذا التعديل تمديدًا للموعد، ويُعاد تذكير «قبل الانتهاء» حسب قواعد الإشعار.</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" onClick={submit} disabled={busy || !form.type || Boolean(extending && !form.reason.trim())}>{isNew ? 'إضافة' : 'حفظ'}</Button>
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
        {now > from && now < to && <Box title="اليوم" sx={{ position: 'absolute', top: 0, bottom: 0, insetInlineStart: `${pos(now)}%`, borderInlineStart: `2px dashed ${universityColors.goldDark}`, zIndex: 1 }} />}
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
      notify(true, `وُحّدت فترات التسجيل: عُدّلت ${r.updated} وأُنشئت ${r.created}.${r.skipped.length ? ` تعذّر إنشاء ${r.skipped.length} لعدم ضبط حدود الساعات في الإعدادات الأكاديمية.` : ''}`);
    } catch (e) { notify(false, accessError(e)); } finally { setSyncing(false); }
  };
  return (
    <CalPanel
      title="مواعيد الفصل"
      icon={<EventNoteRoundedIcon />}
      action={
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {term.can.manage && term.events.some((e) => e.type === 'REGISTRATION' && !e.isCancelled) && (
            <Tooltip title="يطبّق مواعيد التسجيل وانتهاء الإضافة والحذف على فترات التسجيل لكل فصول الخطط المشمولة، مع فترة مستقلة للمستجدين وأخرى للقدامى إن اختلفت مواعيدهم.">
              <Button size="small" variant="outlined" startIcon={<SyncRoundedIcon />} onClick={sync} disabled={syncing}>توحيد فترات التسجيل</Button>
            </Tooltip>
          )}
          {term.can.createTypes.length > 0 && <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEdit('new')}>إضافة موعد</Button>}
        </Stack>
      }
    >
      <Timeline term={term} events={term.events} />
      {term.events.length === 0 ? <PanelEmpty text="لا توجد مواعيد بعد. أضف موعد التسجيل وفترة التدريس على الأقل." /> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>الموعد</TableCell>
                <TableCell>من</TableCell>
                <TableCell>إلى</TableCell>
                <TableCell>النطاق</TableCell>
                <TableCell>ملاحظات</TableCell>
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
                    {e.isCancelled && <Chip size="small" color="error" variant="outlined" label={`ملغى: ${e.cancelReason ?? ''}`} />}
                    {!e.isCancelled && e.extendedCount > 0 && <Tooltip title={e.originalEndAt ? `النهاية الأصلية: ${fmtDateTime(e.originalEndAt)}` : ''}><Chip size="small" color="warning" variant="outlined" label={`مُمدّد ${e.extendedCount === 1 ? 'مرة' : `${e.extendedCount} مرات`}`} /></Tooltip>}
                  </TableCell>
                  <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>
                    {e.canUpdate && <Tooltip title="تعديل أو تمديد"><IconButton size="small" onClick={() => setEdit(e)}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>}
                    {e.canCancel && <Tooltip title="إلغاء الموعد"><IconButton size="small" onClick={() => setCancel(e)}><BlockRoundedIcon fontSize="small" /></IconButton></Tooltip>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {edit && <EventDialog term={term} options={options} event={edit} onClose={() => setEdit(null)} onSaved={(extended) => { setEdit(null); notify(true, extended ? 'مُدّد الموعد.' : 'حُفظ الموعد.'); reload(); }} />}
      <TextDialog key={cancel?.id ?? 'none'} open={Boolean(cancel)} title={`إلغاء «${cancel?.title ?? ''}»`} label="سبب الإلغاء" required confirm="إلغاء الموعد" onClose={() => setCancel(null)} onSubmit={async (reason) => { await calendarApi.cancelEvent(cancel!.id, reason); setCancel(null); notify(true, 'أُلغي الموعد.'); reload(); }} />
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
    try { const r = await calendarApi.setSemesters(term.id, [...picked]); setOpen(false); notify(true, `الفصل يشمل الآن ${r.count} فصلًا من الخطط.`); reload(); } catch (e) { notify(false, accessError(e)); } finally { setBusy(false); }
  };
  return (
    <CalPanel title={`فصول الخطط المشمولة (${term.semesters.length})`} icon={<EventNoteRoundedIcon />} action={term.can.manage ? <Button size="small" variant="contained" startIcon={<EditRoundedIcon />} onClick={start}>تعديل</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>الشعب والتسجيل والعلامات والنتائج في هذه الفصول تتبع هذا الفصل الأكاديمي: تُفحص عند الإغلاق، وتُحفظ عند الأرشفة، وتُقفل للتعديل بعد الإغلاق.</Typography>
      {term.semesters.length === 0 ? <PanelEmpty text="لم يُربط أي فصل من الخطط الدراسية بعد." /> : (
        <List dense>{term.semesters.map((s) => <ListItem key={s.id} divider><ListItemText primary={s.label} /></ListItem>)}</List>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>اختيار فصول الخطط المشمولة</DialogTitle>
        <DialogContent>
          <TextField value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالكلية أو البرنامج أو الخطة" fullWidth size="small" sx={{ my: 1 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
          <Stack direction="row" sx={{ gap: 1, mb: 1 }}>
            <Button size="small" onClick={() => setPicked((p) => new Set([...p, ...shown.filter((s) => !s.activeTerms.some((t) => t.id !== term.id)).map((s) => s.id)]))}>تحديد الظاهر</Button>
            <Button size="small" onClick={() => setPicked((p) => new Set([...p].filter((id) => !shown.some((s) => s.id === id))))}>إلغاء تحديد الظاهر</Button>
            <Typography variant="body2" sx={{ alignSelf: 'center', color: universityColors.textSecondary }}>المحدد: {picked.size}</Typography>
          </Stack>
          <List dense sx={{ maxHeight: 420, overflow: 'auto', border: `1px solid ${universityColors.border}`, borderRadius: 1 }}>
            {shown.map((s) => {
              const other = s.activeTerms.find((t) => t.id !== term.id);
              return (
                <ListItemButton key={s.id} disabled={Boolean(other)} onClick={() => setPicked((p) => { const n = new Set(p); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}>
                  <ListItemIcon sx={{ minWidth: 36 }}><Checkbox edge="start" size="small" checked={picked.has(s.id)} tabIndex={-1} disableRipple /></ListItemIcon>
                  <ListItemText primary={s.label} secondary={other ? `مرتبط حاليًا بـ«${other.nameAr}»` : s.superseded ? 'إصدار سابق من الخطة' : undefined} />
                </ListItemButton>
              );
            })}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>إلغاء</Button>
          <Button variant="contained" onClick={save} disabled={busy}>حفظ</Button>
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
    <CalPanel title="الإغلاق الأكاديمي" icon={<LockRoundedIcon />}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        انتهاء تاريخ الفصل لا يغلقه تلقائيًا. يُغلق الفصل أكاديميًا فقط بعد تحقق كل الشروط أدناه وباعتماد صاحب الصلاحية، وبعدها تصبح بيانات التسجيل والعلامات والنتائج للعرض فقط، ثم يمكن أرشفته.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {term.status === 'CLOSED' || term.status === 'ARCHIVED' ? (
        <Alert severity="success" icon={<LockRoundedIcon />} sx={{ mb: 2 }}>
          أُغلق الفصل أكاديميًا {term.closedAt ? `بتاريخ ${fmtDateTime(term.closedAt)}` : ''}{term.closeNote ? ` — ${term.closeNote}` : ''}.
        </Alert>
      ) : !data ? <CircularProgress size={24} /> : <Checks items={data.checks} />}
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 2 }}>
        {term.can.close && <Button variant="contained" startIcon={<LockRoundedIcon />} disabled={!data?.ready} onClick={() => setDialog('close')}>{term.approval.close ? 'طلب الإغلاق الأكاديمي' : 'اعتماد الإغلاق الأكاديمي'}</Button>}
        {term.can.archive && <Button variant="contained" color="secondary" startIcon={<Inventory2RoundedIcon />} onClick={() => setDialog('archive')}>{term.approval.archive ? 'طلب أرشفة الفصل' : 'أرشفة الفصل'}</Button>}
        {term.can.reopen && <Button variant="outlined" color="warning" onClick={() => setDialog('reopen')}>{term.approval.reopen ? 'طلب إعادة فتح الفصل' : 'إعادة فتح الفصل'}</Button>}
      </Stack>
      {term.pending && ['CLOSE', 'REOPEN', 'ARCHIVE'].includes(term.pending.action) && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>يوجد طلب «{term.pending.actionLabel}» بانتظار الاعتماد (أعلى الصفحة).</Typography>}
      <TextDialog key={`c${String(dialog === 'close')}`} open={dialog === 'close'} title={term.approval.close ? 'طلب الإغلاق الأكاديمي' : 'اعتماد الإغلاق الأكاديمي'} label="ملاحظة الإغلاق (اختياري)" confirm={term.approval.close ? 'إرسال الطلب' : 'إغلاق الفصل'} onClose={() => setDialog(null)} onSubmit={async (note) => { const r = await calendarApi.close(term.id, note); setDialog(null); notify(true, stageMsg(r, 'أُغلق الفصل أكاديميًا. بياناته الآن للعرض فقط.')); reload(); }}>
        <Alert severity="warning" sx={{ mb: 1 }}>بعد الإغلاق لا يمكن تعديل تسجيلات هذا الفصل ولا علاماته ولا نتائجه.{term.approval.close ? ' يُغلق الفصل بعد اعتماد الطلب من الجهة المختصة.' : ''}</Alert>
      </TextDialog>
      <TextDialog key={`r${String(dialog === 'reopen')}`} open={dialog === 'reopen'} title={term.approval.reopen ? 'طلب إعادة فتح الفصل' : 'إعادة فتح الفصل'} label="سبب إعادة الفتح" required confirm={term.approval.reopen ? 'إرسال الطلب' : 'إعادة الفتح'} onClose={() => setDialog(null)} onSubmit={async (reason) => { const r = await calendarApi.reopen(term.id, reason); setDialog(null); notify(true, stageMsg(r, 'أُعيد فتح الفصل إلى مرحلة رصد العلامات.')); reload(); }} />
      <Dialog open={dialog === 'archive'} onClose={() => setDialog(null)}>
        <DialogTitle>{term.approval.archive ? 'طلب أرشفة الفصل' : 'أرشفة الفصل'}</DialogTitle>
        <DialogContent><Typography>ستُحفظ لقطة ثابتة من بيانات الفصل (التسجيل والشعب والعلامات والنتائج)، ولا يمكن إعادة فتح الفصل بعد الأرشفة.{term.approval.archive ? ' تتم الأرشفة بعد اعتماد الطلب.' : ''} متابعة؟</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>إلغاء</Button>
          <Button variant="contained" onClick={async () => { try { const r = await calendarApi.archive(term.id); setDialog(null); notify(true, stageMsg(r, 'أُرشف الفصل.')); reload(); } catch (e) { setDialog(null); notify(false, accessError(e)); } }}>{term.approval.archive ? 'إرسال الطلب' : 'أرشفة'}</Button>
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
    if (view === 'results') downloadCsv(`نتائج ${data.term.nameAr}`, ['الفصل', 'الرقم الجامعي', 'الطالب', 'رمز المقرر', 'المقرر', 'الساعات', 'العلامة', 'التقدير', 'النقاط', 'النتيجة'], results.map((r) => [r.semester, r.universityId, r.studentName, shownCode(r.courseCode), r.courseName, r.credits, r.score, r.gradeLabel, r.gradePoint, r.passed ? 'ناجح' : 'راسب']));
    else if (view === 'sections') downloadCsv(`شعب ${data.term.nameAr}`, ['الفصل', 'رمز المقرر', 'المقرر', 'الشعبة', 'المدرّس', 'الطلاب', 'السعة', 'كشف العلامات'], sections.map((r) => [r.semester, shownCode(r.courseCode), r.courseName, r.section, r.teacher, r.students, r.capacity, SHEET_LABEL[r.sheetStatus ?? 'NONE'] ?? '']));
    else downloadCsv(`تسجيل ${data.term.nameAr}`, ['الفصل', 'الرقم الجامعي', 'الطالب', 'حالة التسجيل', 'المقررات', 'الساعات'], enrollments.map((r) => [r.semester, r.universityId, r.studentName, ENROLL_LABEL[r.status] ?? '', r.courses, r.credits]));
  };
  return (
    <CalPanel title="أرشيف الفصل" icon={<Inventory2RoundedIcon />}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>لقطة ثابتة حُفظت عند الأرشفة ({fmtDateTime(data.generatedAt)}). لا تتأثر بأي تعديل لاحق أو بإنشاء فصول جديدة.</Typography>
      <StatRow>
        <StatTile label="الطلاب" value={String(s.students)} tone="blue" icon={<EventNoteRoundedIcon />} />
        <StatTile label="الشعب" value={String(s.sections)} tone="navy" icon={<EventNoteRoundedIcon />} />
        <StatTile label="النتائج" value={String(s.results)} tone="gold" icon={<EventNoteRoundedIcon />} />
        <StatTile label="ناجح / راسب" value={`${s.passed} / ${s.failed}`} tone="green" icon={<EventNoteRoundedIcon />} />
      </StatRow>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', my: 2 }}>
        {Object.entries(s.enrollmentsByStatus).map(([k, v]) => <Chip key={k} size="small" label={`${ENROLL_LABEL[k] ?? 'أخرى'}: ${v}`} />)}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, alignItems: { sm: 'center' }, mb: 2 }}>
        <Tabs value={view} onChange={(_, v) => setView(v)} variant="scrollable" allowScrollButtonsMobile><Tab value="results" label="النتائج" /><Tab value="enrollments" label="التسجيل" /><Tab value="sections" label="الشعب" /></Tabs>
        <TextField value={q} onChange={(e) => setQ(e.target.value)} size="small" placeholder="بحث" sx={{ flex: 1 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
        <Button startIcon={<DownloadRoundedIcon />} variant="outlined" onClick={exportView}>تصدير</Button>
      </Stack>
      <TableContainer sx={{ maxHeight: 520 }}>
        {view === 'results' ? (
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>الرقم الجامعي</TableCell><TableCell>الطالب</TableCell><TableCell>المقرر</TableCell><TableCell align="center">العلامة</TableCell><TableCell align="center">التقدير</TableCell><TableCell align="center">النتيجة</TableCell></TableRow></TableHead>
            <TableBody>
              {results.slice(0, 500).map((r, i) => (
                <TableRow key={i}><TableCell><bdi dir="ltr">{r.universityId}</bdi></TableCell><TableCell>{r.studentName}</TableCell><TableCell>{courseLabel(r.courseCode, r.courseName)}</TableCell><TableCell align="center">{r.score}</TableCell><TableCell align="center">{r.gradeLabel}</TableCell><TableCell align="center">{r.passed ? 'ناجح' : 'راسب'}</TableCell></TableRow>
              ))}
              {results.length === 0 && <TableRow><TableCell colSpan={6}><PanelEmpty text="لا توجد نتائج." /></TableCell></TableRow>}
            </TableBody>
          </Table>
        ) : view === 'enrollments' ? (
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>الرقم الجامعي</TableCell><TableCell>الطالب</TableCell><TableCell>حالة التسجيل</TableCell><TableCell>المقررات</TableCell><TableCell align="center">الساعات</TableCell></TableRow></TableHead>
            <TableBody>
              {enrollments.slice(0, 500).map((r, i) => (
                <TableRow key={i}><TableCell><bdi dir="ltr">{r.universityId}</bdi></TableCell><TableCell>{r.studentName}</TableCell><TableCell>{ENROLL_LABEL[r.status] ?? ''}</TableCell><TableCell>{r.courses || '—'}</TableCell><TableCell align="center">{r.credits}</TableCell></TableRow>
              ))}
              {enrollments.length === 0 && <TableRow><TableCell colSpan={5}><PanelEmpty text={data.enrollments ? 'لا توجد تسجيلات.' : 'هذا الأرشيف حُفظ قبل إضافة تفاصيل التسجيل، وفيه الأعداد فقط.'} /></TableCell></TableRow>}
            </TableBody>
          </Table>
        ) : (
          <Table size="small" stickyHeader>
            <TableHead><TableRow><TableCell>المقرر</TableCell><TableCell>الشعبة</TableCell><TableCell>المدرّس</TableCell><TableCell align="center">الطلاب</TableCell><TableCell>كشف العلامات</TableCell></TableRow></TableHead>
            <TableBody>
              {sections.map((r, i) => (
                <TableRow key={i}><TableCell>{courseLabel(r.courseCode, r.courseName)}</TableCell><TableCell>{r.section}</TableCell><TableCell>{r.teacher || '—'}</TableCell><TableCell align="center">{r.students}</TableCell><TableCell>{SHEET_LABEL[r.sheetStatus ?? 'NONE'] ?? ''}</TableCell></TableRow>
              ))}
              {sections.length === 0 && <TableRow><TableCell colSpan={5}><PanelEmpty text="لا توجد شعب." /></TableCell></TableRow>}
            </TableBody>
          </Table>
        )}
      </TableContainer>
      {((view === 'results' && results.length > 500) || (view === 'enrollments' && enrollments.length > 500)) && <Typography variant="caption" color="text.secondary">يُعرض أول 500 سطر؛ استخدم البحث أو التصدير للبقية.</Typography>}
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
  const exportCsv = () => downloadCsv('سجل-مراحل-الفصل', ['الإجراء', 'من', 'إلى', 'مقدّم الطلب', 'تاريخ الطلب', 'السبب', 'يحتاج اعتمادًا', 'الحالة', 'صاحب القرار', 'تاريخ القرار', 'ملاحظة القرار'],
    rows.map((r) => [r.actionLabel, r.fromLabel, r.toLabel, r.requestedByName, fmtDateTime(r.requestedAt), r.reason ?? '', r.requiresApproval ? 'نعم' : 'لا', r.statusLabel, r.decidedByName ?? '', r.decidedAt ? fmtDateTime(r.decidedAt) : '', r.decisionNote ?? '']));
  return (
    <CalPanel title="سجل مراحل الفصل" icon={<EventNoteRoundedIcon />} action={rows.length ? <Button size="small" startIcon={<DownloadRoundedIcon />} onClick={exportCsv}>تصدير</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>كل انتقال بين المراحل وكل إغلاق وإعادة فتح وأرشفة: من طلبه، ومتى، وسببه، ومن اعتمده أو رفضه.</Typography>
      {rows.length === 0 ? <PanelEmpty text="لم يُنقل الفصل بين المراحل بعد." /> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>الإجراء</TableCell>
                <TableCell>الطلب</TableCell>
                <TableCell>الحالة</TableCell>
                <TableCell>القرار</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell sx={{ minWidth: 180 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{r.actionLabel}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.fromLabel} ← {r.toLabel}</Typography>
                  </TableCell>
                  <TableCell sx={{ minWidth: 200 }}>
                    <Typography variant="body2">{r.requestedByName}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{fmtDateTime(r.requestedAt)}</Typography>
                    {r.reason && <Typography variant="caption" sx={{ display: 'block' }}>السبب: {r.reason}</Typography>}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}><Chip size="small" color={STAGE_COLOR[r.status]} variant={r.status === 'PENDING' ? 'filled' : 'outlined'} label={r.statusLabel} /></TableCell>
                  <TableCell sx={{ minWidth: 180 }}>
                    {r.status === 'EXECUTED' ? <Typography variant="caption" color="text.secondary">بلا اعتماد</Typography> : r.decidedByName ? (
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
  const detail = (d: Record<string, unknown>) => [d.title, d.type, d.from && d.to ? `${typeof d.from === 'string' && d.from.includes('T') ? fmtDateTime(d.from) : d.from} ← ${typeof d.to === 'string' && d.to.includes('T') ? fmtDateTime(d.to) : d.to}` : null, d.reason ? `السبب: ${d.reason}` : null, d.note ? `ملاحظة: ${d.note}` : null, d.requestedBy ? `بطلب من: ${d.requestedBy}` : null].filter((x) => typeof x === 'string' && x).join(' — ');
  return (
    <CalPanel title="سجل الفصل" icon={<EventNoteRoundedIcon />}>
      {rows.length === 0 ? <PanelEmpty text="لا توجد عمليات بعد." /> : (
        <List dense>
          {rows.map((r) => (
            <ListItem key={r.id} divider>
              <ListItemText primary={CALENDAR_ACTIONS[r.action] ?? 'عملية أخرى'} secondary={`${fmtDateTime(r.at)} — ${r.by || '—'}${detail(r.details) ? ` — ${detail(r.details)}` : ''}`} />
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
      <DialogTitle>تعديل بيانات الفصل</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="الاسم" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} fullWidth />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField type="date" label="البداية" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
            <TextField type="date" label="النهاية" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
          </Stack>
          <TextField label="ملاحظات" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} multiline minRows={2} fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" onClick={async () => { try { await calendarApi.updateTerm(term.id, form); onSaved(); } catch (e) { setError(accessError(e)); } }}>حفظ</Button>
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
    try { const r = await calendarApi.move(term.id, term.next.id); notify(true, stageMsg(r, `انتقل الفصل إلى «${term.next.label}».`)); load(); } catch (e) { notify(false, accessError(e)); } finally { setMoving(false); }
  };
  const tabs = ['المواعيد', 'فصول الخطط المشمولة', 'الإغلاق الأكاديمي', 'سجل المراحل', ...(term.hasArchive ? ['الأرشيف'] : []), 'سجل الإشعارات', 'السجل'];
  const tabName = tabs[tab] ?? tabs[0];

  return (
    <Box>
      <Button startIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/academic-calendar')} sx={{ mb: 1 }}>التقويم الجامعي</Button>
      <PageHeader icon={<EventNoteRoundedIcon />}>
        <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{term.nameAr}</Typography>
          <StatusChip status={term.status} label={term.statusLabel} />
          {term.can.manage && <IconButton size="small" onClick={() => setEditing(true)} aria-label="تعديل بيانات الفصل"><EditRoundedIcon fontSize="small" /></IconButton>}
        </Stack>
        <Typography variant="body2" color="text.secondary">{fmtDate(term.startDate)} — {fmtDate(term.endDate)}{term.note ? ` · ${term.note}` : ''}</Typography>
      </PageHeader>

      {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}

      <CalPanel title="مراحل الفصل" icon={<EventNoteRoundedIcon />}>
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
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>متطلبات الانتقال إلى «{term.next.label}»</Typography>
                {term.next.checks.length ? <Checks items={term.next.checks} /> : <Typography variant="body2" color="text.secondary">لا متطلبات إضافية.</Typography>}
              </>
            )}
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
              {term.next && term.can.next && <Button variant="contained" disabled={nextBlocked || moving} onClick={goNext}>{term.approval.next ? 'طلب الانتقال' : 'الانتقال'} إلى «{term.next.label}»</Button>}
              {term.prev && term.can.prev && <Button variant="outlined" onClick={() => setBack(true)}>{term.approval.prev ? 'طلب الإرجاع' : 'إرجاع'} إلى «{term.prev.label}»</Button>}
            </Stack>
            {(term.approval.next || term.approval.prev) && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{term.approval.next && term.approval.prev ? 'الانتقال والإرجاع يحتاجان' : term.approval.next ? 'هذا الانتقال يحتاج' : 'الإرجاع يحتاج'} اعتماد الجهة المختصة، فيُرسل طلبًا ولا يُنفّذ إلا بعد موافقتها.</Typography>}
            {term.status === 'GRADING' && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>المرحلة التالية هي الإغلاق الأكاديمي من تبويب «الإغلاق الأكاديمي».</Typography>}
          </Box>
        )}
        {(term.status === 'CLOSED' || term.status === 'ARCHIVED') && <Alert severity="info" icon={<LockRoundedIcon />} sx={{ mt: 2 }}>بيانات هذا الفصل للعرض فقط.</Alert>}
      </CalPanel>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ my: 2 }}>
        {tabs.map((t) => <Tab key={t} label={t} />)}
      </Tabs>
      {tabName === 'المواعيد' && <EventsTab term={term} options={options} reload={load} notify={notify} />}
      {tabName === 'فصول الخطط المشمولة' && <SemestersTab term={term} options={options} reload={load} notify={notify} />}
      {tabName === 'الإغلاق الأكاديمي' && <ClosingTab term={term} reload={load} notify={notify} />}
      {tabName === 'سجل المراحل' && <StageLogTab termId={term.id} version={`${term.status}:${term.pending?.id ?? ''}`} />}
      {tabName === 'الأرشيف' && <ArchiveTab term={term} />}
      {tabName === 'سجل الإشعارات' && <NotificationLogTab termId={term.id} />}
      {tabName === 'السجل' && <HistoryTab termId={term.id} />}

      <TextDialog key={`b${String(back)}`} open={back} title={`${term.approval.prev ? 'طلب إرجاع' : 'إرجاع'} الفصل إلى «${term.prev?.label ?? ''}»`} label="السبب" required onClose={() => setBack(false)} confirm={term.approval.prev ? 'إرسال الطلب' : 'إرجاع'} onSubmit={async (reason) => { const r = await calendarApi.moveBack(term.id, reason); setBack(false); notify(true, stageMsg(r, `أُرجع الفصل إلى «${term.prev!.label}».`)); load(); }} />
      {editing && <EditTermDialog term={term} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); notify(true, 'حُفظت بيانات الفصل.'); load(); }} />}
    </Box>
  );
}
