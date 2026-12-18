import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  MenuItem, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import { PageHeader, PanelEmpty } from '../../components/dashboard/DashboardKit';
import { calendarApi, type CalendarOptions, type Policy, type Rule, type RuleBody, type StagePolicy, type TermRow } from '../../api/calendar';
import { accessApi, accessError } from '../../api/access';
import { universityColors } from '../../theme/theme';
import { CalPanel, StatusChip } from './calendarUi';
import { fmtDate } from './calendarFormat';

const VIEW_KEYS = ['calendar.terms.view', 'calendar.terms.manage', 'academic.calendar.manage', 'calendar.stages.update', 'calendar.terms.approve', 'calendar.reopening.approve', 'calendar.archiving.approve', 'calendar.stage_requests.approve'];

function useMyPerms() {
  const [perms, setPerms] = useState<Set<string> | null>(null);
  useEffect(() => {
    let alive = true;
    accessApi.me().then((p) => { if (alive) setPerms(new Set(p.effective.filter((e) => !e.denied).map((e) => e.key))); }).catch(() => { if (alive) setPerms(new Set()); });
    return () => { alive = false; };
  }, []);
  return perms;
}

/* ---------- الفصول الأكاديمية ---------- */

function NewTermDialog({ open, options, onClose, onCreated }: { open: boolean; options: CalendarOptions | null; onClose: () => void; onCreated: (id: string, linked: number) => void }) {
  const y = new Date().getFullYear();
  const [form, setForm] = useState({ yearLabel: `${y}/${y + 1}`, term: 'FIRST', nameAr: '', startDate: '', endDate: '', note: '', autoLink: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async () => {
    setBusy(true); setError('');
    try { const r = await calendarApi.createTerm(form); onCreated(r.id, r.linked); } catch (e) { setError(accessError(e)); } finally { setBusy(false); }
  };
  const termLabel = options?.terms.find((t) => t.id === form.term)?.label ?? '';
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>فصل أكاديمي جديد</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="العام الجامعي" value={form.yearLabel} onChange={(e) => set('yearLabel', e.target.value)} helperText="مثل 2026/2027" fullWidth slotProps={{ htmlInput: { dir: 'ltr' } }} />
            <TextField select label="الفصل" value={form.term} onChange={(e) => set('term', e.target.value)} fullWidth>
              {options?.terms.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
            </TextField>
          </Stack>
          <TextField label="الاسم (اختياري)" value={form.nameAr} onChange={(e) => set('nameAr', e.target.value)} placeholder={`${termLabel} ${form.yearLabel}`} fullWidth />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField type="date" label="بداية الفصل" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
            <TextField type="date" label="نهاية الفصل" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
          </Stack>
          <TextField label="ملاحظات" value={form.note} onChange={(e) => set('note', e.target.value)} multiline minRows={2} fullWidth />
          <FormControlLabel control={<Checkbox checked={form.autoLink} onChange={(e) => set('autoLink', e.target.checked)} />} label={`ربط فصول الخطط الدراسية المطابقة تلقائيًا (كل «${termLabel}» في الخطط المعتمدة)`} />
          <Typography variant="body2" color="text.secondary">يبدأ الفصل بحالة «مسودة»، وتنقله أنت بين الحالات بعد استكمال متطلبات كل مرحلة.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" onClick={submit} disabled={busy}>إنشاء</Button>
      </DialogActions>
    </Dialog>
  );
}

function TermsTab({ canManage, options }: { canManage: boolean; options: CalendarOptions | null }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<TermRow[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const load = useCallback(() => { calendarApi.terms().then(setRows).catch((e) => setError(accessError(e))); }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <CalPanel title="الفصول الأكاديمية" icon={<EventNoteRoundedIcon />} action={canManage ? <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setOpen(true)}>فصل أكاديمي جديد</Button> : undefined}>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!rows ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : rows.length === 0 ? <PanelEmpty text="لا توجد فصول أكاديمية بعد. أنشئ الفصل الأول ثم أضف مواعيده." /> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>الفصل</TableCell>
                <TableCell>المدة</TableCell>
                <TableCell>الحالة</TableCell>
                <TableCell align="center">فصول الخطط</TableCell>
                <TableCell align="center">المواعيد</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/academic-calendar/${r.id}`)}>
                  <TableCell sx={{ fontWeight: 700 }}>{r.nameAr}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(r.startDate)} — {fmtDate(r.endDate)}</TableCell>
                  <TableCell><StatusChip status={r.status} label={r.statusLabel} /></TableCell>
                  <TableCell align="center">{r.semesters}</TableCell>
                  <TableCell align="center">{r.events}</TableCell>
                  <TableCell align="left"><ChevronLeftRoundedIcon sx={{ color: universityColors.textSecondary }} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <NewTermDialog key={String(open)} open={open} options={options} onClose={() => setOpen(false)} onCreated={(id) => { setOpen(false); navigate(`/academic-calendar/${id}`); }} />
    </CalPanel>
  );
}

/* ---------- إشعارات التقويم ---------- */

const EMPTY_RULE: RuleBody = { name: '', eventType: null, title: '', body: '', audiences: ['STUDENTS'], timing: 'BEFORE_START', offsetDays: 3, isActive: true };

function RuleDialog({ rule, options, onClose, onSaved }: { rule: Rule | 'new' | null; options: CalendarOptions | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<RuleBody>(rule && rule !== 'new' ? { name: rule.name, eventType: rule.eventType, title: rule.title, body: rule.body ?? '', audiences: rule.audiences, timing: rule.timing, offsetDays: rule.offsetDays, isActive: rule.isActive } : EMPTY_RULE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const needsDays = form.timing === 'BEFORE_START' || form.timing === 'BEFORE_END';
  const submit = async () => {
    setBusy(true); setError('');
    try {
      if (rule === 'new') await calendarApi.createRule(form); else if (rule) await calendarApi.updateRule(rule.id, form);
      onSaved();
    } catch (e) { setError(accessError(e)); } finally { setBusy(false); }
  };
  const toggle = (a: string) => setForm((f) => ({ ...f, audiences: f.audiences.includes(a) ? f.audiences.filter((x) => x !== a) : [...f.audiences, a] }));
  return (
    <Dialog open={Boolean(rule)} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{rule === 'new' ? 'قاعدة إشعار جديدة' : 'تعديل قاعدة الإشعار'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="اسم القاعدة" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثل: تذكير الطلاب قبل التسجيل" fullWidth />
          <TextField select label="نوع الموعد" value={form.eventType ?? ''} onChange={(e) => setForm({ ...form, eventType: e.target.value || null })} fullWidth>
            <MenuItem value="">كل المواعيد</MenuItem>
            {options?.eventTypes.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
          </TextField>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select label="توقيت الإرسال" value={form.timing} onChange={(e) => setForm({ ...form, timing: e.target.value })} fullWidth>
              {options?.timings.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
            </TextField>
            {needsDays && <TextField type="number" label="بكم يوم" value={form.offsetDays} onChange={(e) => setForm({ ...form, offsetDays: Number(e.target.value) })} slotProps={{ htmlInput: { min: 0, max: 60 } }} sx={{ minWidth: 120 }} />}
          </Stack>
          <Box>
            <Typography variant="body2" sx={{ mb: 0.5, fontWeight: 700 }}>الفئات المستهدفة</Typography>
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
              {options?.audiences.map((a) => <Chip key={a.id} label={a.label} color={form.audiences.includes(a.id) ? 'primary' : 'default'} variant={form.audiences.includes(a.id) ? 'filled' : 'outlined'} onClick={() => toggle(a.id)} />)}
            </Stack>
            <Typography variant="caption" color="text.secondary">الطلاب والمرشدون يُحدَّدون حسب نطاق الموعد (الجامعة أو الكلية أو البرنامج).</Typography>
          </Box>
          <TextField label="عنوان الإشعار" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="يبدأ {الموعد} بعد {الأيام} أيام" fullWidth />
          <TextField label="نص الإشعار" value={form.body ?? ''} onChange={(e) => setForm({ ...form, body: e.target.value })} multiline minRows={3} placeholder="يبدأ {الموعد} ضمن {الفصل} يوم {البداية} وينتهي يوم {النهاية}." fullWidth />
          <Alert severity="info" icon={false}>يمكنك استخدام: {'{الموعد}'} {'{الفصل}'} {'{البداية}'} {'{النهاية}'} {'{الأيام}'} (الأيام المتبقية)</Alert>
          <FormControlLabel control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} label="القاعدة مفعّلة" />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>إلغاء</Button>
        <Button variant="contained" onClick={submit} disabled={busy}>حفظ</Button>
      </DialogActions>
    </Dialog>
  );
}

function RulesTab({ canManage, options }: { canManage: boolean; options: CalendarOptions | null }) {
  const [rows, setRows] = useState<Rule[] | null>(null);
  const [edit, setEdit] = useState<Rule | 'new' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => { calendarApi.rules().then(setRows).catch((e) => setMsg({ ok: false, text: accessError(e) })); }, []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg({ ok: true, text: ok }); load(); } catch (e) { setMsg({ ok: false, text: accessError(e) }); }
  };
  return (
    <CalPanel title="إشعارات التقويم" icon={<SendRoundedIcon />} action={canManage ? <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEdit('new')}>قاعدة جديدة</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        تُرسل الإشعارات تلقائيًا داخل النظام حسب كل قاعدة، لمواعيد الفصول التي تجاوزت مرحلة «مسودة» ولم تُغلق بعد. لا يتكرر الإشعار للشخص نفسه، وتمديد الموعد يعيد تذكير «قبل الانتهاء».
      </Typography>
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      {!rows ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : rows.length === 0 ? <PanelEmpty text="لا توجد قواعد إشعار بعد." /> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>القاعدة</TableCell>
                <TableCell>نوع الموعد</TableCell>
                <TableCell>التوقيت</TableCell>
                <TableCell>الفئات</TableCell>
                <TableCell>الحالة</TableCell>
                {canManage && <TableCell />}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{r.name}</Typography><Typography variant="caption" color="text.secondary">{r.title}</Typography></TableCell>
                  <TableCell>{r.eventTypeLabel}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{r.timingLabel}{r.offsetDays ? ` بـ${r.offsetDays} يوم` : ''}</TableCell>
                  <TableCell>{r.audienceLabels.join('، ')}</TableCell>
                  <TableCell><Chip size="small" label={r.isActive ? 'مفعّلة' : 'موقوفة'} color={r.isActive ? 'success' : 'default'} variant="outlined" /></TableCell>
                  {canManage && (
                    <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="إرسال تجربة لي"><IconButton size="small" onClick={() => run(() => calendarApi.testRule(r.id), 'وصلك إشعار تجريبي. افتح جرس الإشعارات لمعاينته.')}><SendRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="تعديل"><IconButton size="small" onClick={() => setEdit(r)}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="حذف"><IconButton size="small" onClick={() => { if (window.confirm(`حذف القاعدة «${r.name}»؟`)) void run(() => calendarApi.deleteRule(r.id), 'حُذفت القاعدة.'); }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {edit && <RuleDialog rule={edit} options={options} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); setMsg({ ok: true, text: 'حُفظت القاعدة.' }); load(); }} />}
    </CalPanel>
  );
}

/* ---------- صلاحيات أنواع المواعيد ---------- */

const ACTIONS: Array<{ key: 'createRoleIds' | 'updateRoleIds' | 'cancelRoleIds'; label: string }> = [
  { key: 'createRoleIds', label: 'الإنشاء' },
  { key: 'updateRoleIds', label: 'التعديل والتمديد' },
  { key: 'cancelRoleIds', label: 'الإلغاء' },
];

function PoliciesTab({ canManage, options }: { canManage: boolean; options: CalendarOptions | null }) {
  const [rows, setRows] = useState<Policy[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { calendarApi.policies().then(setRows).catch((e) => setMsg({ ok: false, text: accessError(e) })); }, []);
  const roles = useMemo(() => options?.jobRoles ?? [], [options]);
  const roleName = useMemo(() => new Map(roles.map((r) => [r.id, r.nameAr])), [roles]);
  const setCell = (type: string, key: (typeof ACTIONS)[number]['key'], ids: string[]) => setRows((rs) => rs?.map((r) => (r.type === type ? { ...r, [key]: ids } : r)) ?? null);
  const save = async () => {
    if (!rows) return;
    setBusy(true);
    try { setRows(await calendarApi.savePolicies(rows)); setMsg({ ok: true, text: 'حُفظت صلاحيات المواعيد.' }); } catch (e) { setMsg({ ok: false, text: accessError(e) }); } finally { setBusy(false); }
  };
  return (
    <CalPanel title="صلاحيات أنواع المواعيد" icon={<EventNoteRoundedIcon />} action={canManage ? <Button size="small" variant="contained" onClick={save} disabled={busy || !rows}>حفظ</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        حدّد الأدوار الوظيفية المخوّلة بكل إجراء على كل نوع موعد. الخانة الفارغة تعني: كل من يملك صلاحية الإجراء العامة (من شاشة الأدوار والصلاحيات). مدير النظام يملك كل الإجراءات دائمًا.
      </Typography>
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      {!rows ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>نوع الموعد</TableCell>
                {ACTIONS.map((a) => <TableCell key={a.key}>{a.label}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.type}>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{r.label}</TableCell>
                  {ACTIONS.map((a) => (
                    <TableCell key={a.key} sx={{ minWidth: 200 }}>
                      {canManage ? (
                        <TextField
                          select size="small" fullWidth
                          slotProps={{ select: { multiple: true, displayEmpty: true, renderValue: (v) => ((v as string[]).length ? (v as string[]).map((id) => roleName.get(id) ?? '').filter(Boolean).join('، ') : 'كل من يملك الصلاحية') } }}
                          value={r[a.key]}
                          onChange={(e) => setCell(r.type, a.key, typeof e.target.value === 'string' ? e.target.value.split(',') : (e.target.value as unknown as string[]))}
                        >
                          {roles.map((role) => <MenuItem key={role.id} value={role.id}><Checkbox size="small" checked={r[a.key].includes(role.id)} />{role.nameAr}</MenuItem>)}
                        </TextField>
                      ) : (
                        <Typography variant="body2">{r[a.key].length ? r[a.key].map((id) => roleName.get(id) ?? '').filter(Boolean).join('، ') : 'كل من يملك الصلاحية'}</Typography>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </CalPanel>
  );
}

/* ---------- صلاحيات المراحل والاعتماد ---------- */

function RolesSelect({ value, roles, onChange, disabled, emptyText }: { value: string[]; roles: Array<{ id: string; nameAr: string }>; onChange: (ids: string[]) => void; disabled?: boolean; emptyText: string }) {
  const roleName = new Map(roles.map((r) => [r.id, r.nameAr]));
  return (
    <TextField
      select size="small" fullWidth disabled={disabled}
      slotProps={{ select: { multiple: true, displayEmpty: true, renderValue: (v) => ((v as string[]).length ? (v as string[]).map((id) => roleName.get(id) ?? '').filter(Boolean).join('، ') : emptyText) } }}
      value={value}
      onChange={(e) => onChange(typeof e.target.value === 'string' ? e.target.value.split(',') : (e.target.value as unknown as string[]))}
    >
      {roles.map((role) => <MenuItem key={role.id} value={role.id}><Checkbox size="small" checked={value.includes(role.id)} />{role.nameAr}</MenuItem>)}
    </TextField>
  );
}

function StagePoliciesTab({ canManage, options }: { canManage: boolean; options: CalendarOptions | null }) {
  const [rows, setRows] = useState<StagePolicy[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { calendarApi.stagePolicies().then(setRows).catch((e) => setMsg({ ok: false, text: accessError(e) })); }, []);
  const roles = useMemo(() => options?.jobRoles ?? [], [options]);
  const names = (ids: string[], empty: string) => (ids.length ? ids.map((id) => roles.find((r) => r.id === id)?.nameAr ?? '').filter(Boolean).join('، ') : empty);
  const setRow = (action: string, patch: Partial<StagePolicy>) => setRows((rs) => rs?.map((r) => (r.action === action ? { ...r, ...patch } : r)) ?? null);
  const save = async () => {
    if (!rows) return;
    setBusy(true);
    try { setRows(await calendarApi.saveStagePolicies(rows)); setMsg({ ok: true, text: 'حُفظت صلاحيات المراحل.' }); } catch (e) { setMsg({ ok: false, text: accessError(e) }); } finally { setBusy(false); }
  };
  return (
    <CalPanel title="مراحل الفصل والإغلاق: من ينفّذ ومن يعتمد" icon={<EventNoteRoundedIcon />} action={canManage ? <Button size="small" variant="contained" onClick={save} disabled={busy || !rows}>حفظ</Button> : undefined}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        لكل إجراء صلاحية مستقلة من شاشة الأدوار والصلاحيات (مذكورة تحت اسمه)، فإدارة الفصل وتجهيزه لا تعني امتلاك صلاحية نقله أو إغلاقه أو إعادة فتحه.
        هنا تحدّد الأدوار المخوّلة بكل إجراء، وإن فعّلت «يحتاج اعتمادًا» يصبح الإجراء طلبًا لا يُنفّذ إلا بعد موافقة أحد أدوار الاعتماد.
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        الخانة الفارغة تعني: كل من يملك الصلاحية. الاعتماد يحتاج أيضًا صلاحية «اعتماد طلبات المراحل والإغلاق»، ولا يعتمد أحد طلبًا قدّمه بنفسه. كل الطلبات والقرارات تظهر في «سجل المراحل» داخل كل فصل.
      </Typography>
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      {!rows ? <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box> : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>الإجراء</TableCell>
                <TableCell>من ينفّذه أو يطلبه</TableCell>
                <TableCell align="center">يحتاج اعتمادًا</TableCell>
                <TableCell>من يعتمده</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.action}>
                  <TableCell sx={{ minWidth: 190 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{r.label}</Typography>
                    <Typography variant="caption" color="text.secondary">الصلاحية: {r.permission}</Typography>
                  </TableCell>
                  <TableCell sx={{ minWidth: 200 }}>
                    {canManage ? <RolesSelect value={r.performRoleIds} roles={roles} emptyText="كل من يملك الصلاحية" onChange={(ids) => setRow(r.action, { performRoleIds: ids })} />
                      : <Typography variant="body2">{names(r.performRoleIds, 'كل من يملك الصلاحية')}</Typography>}
                  </TableCell>
                  <TableCell align="center">
                    {canManage ? <Switch checked={r.requiresApproval} onChange={(e) => setRow(r.action, { requiresApproval: e.target.checked })} slotProps={{ input: { 'aria-label': `اعتماد ${r.label}` } }} />
                      : <Typography variant="body2">{r.requiresApproval ? 'نعم' : 'لا'}</Typography>}
                  </TableCell>
                  <TableCell sx={{ minWidth: 200 }}>
                    {!r.requiresApproval ? <Typography variant="body2" color="text.secondary">يُنفّذ مباشرة</Typography>
                      : canManage ? <RolesSelect value={r.approveRoleIds} roles={roles} emptyText="كل من يملك صلاحية الاعتماد" onChange={(ids) => setRow(r.action, { approveRoleIds: ids })} />
                        : <Typography variant="body2">{names(r.approveRoleIds, 'كل من يملك صلاحية الاعتماد')}</Typography>}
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

/* ---------- الصفحة ---------- */

export default function AcademicCalendarPage() {
  const perms = useMyPerms();
  const [tab, setTab] = useState(0);
  const [options, setOptions] = useState<CalendarOptions | null>(null);
  const [error, setError] = useState('');
  const has = (...keys: string[]) => Boolean(perms && keys.some((k) => perms.has(k)));
  const canView = has(...VIEW_KEYS);
  useEffect(() => {
    if (!perms || !canView) return;
    calendarApi.options().then(setOptions).catch((e) => setError(accessError(e)));
  }, [perms, canView]);

  if (!perms) return <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>;
  if (!canView) return <Alert severity="warning">لا تملك صلاحية عرض التقويم الجامعي. اطلبها من مدير النظام.</Alert>;
  return (
    <Box>
      <PageHeader icon={<EventNoteRoundedIcon />}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>التقويم الجامعي</Typography>
        <Typography variant="body2" color="text.secondary">الفصول الأكاديمية وحالاتها، المواعيد المركزية، إشعاراتها، والإغلاق والأرشفة.</Typography>
      </PageHeader>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        <Tab label="الفصول الأكاديمية" />
        <Tab label="إشعارات التقويم" />
        <Tab label="صلاحيات المواعيد" />
        <Tab label="صلاحيات المراحل والاعتماد" />
      </Tabs>
      {tab === 0 && <TermsTab canManage={has('calendar.terms.manage', 'academic.calendar.manage')} options={options} />}
      {tab === 1 && <RulesTab canManage={has('calendar.notifications.manage')} options={options} />}
      {tab === 2 && <PoliciesTab canManage={has('calendar.policies.manage')} options={options} />}
      {tab === 3 && <StagePoliciesTab canManage={has('calendar.policies.manage')} options={options} />}
    </Box>
  );
}
