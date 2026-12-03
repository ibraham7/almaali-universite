import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import { useAuth } from '../../auth/AuthContext';
import { getColleges, getPrograms, type College, type Program } from '../../api/academicStructure';
import {
  getAcademicSettingHistory, getAcademicSettings, setAcademicSetting,
  type AcademicScope, type AcademicSettingDef, type AcademicSettingHistoryRow, type AcademicSettingsView, type AcademicSettingVersion, type AcademicValue,
} from '../../api/academicSettings';
import { errorText } from '../affairs/affairsUi';

const SCOPE_LABEL: Record<AcademicScope, string> = { UNIVERSITY: 'الجامعة كلها', COLLEGE: 'كلية محددة', PROGRAM: 'برنامج محدد' };
const todayIso = () => new Date().toISOString().slice(0, 10);

function show(def: AcademicSettingDef, value: AcademicValue) {
  if (def.type === 'boolean') return value ? 'نعم' : 'لا';
  return `${value}${def.unit ? ` ${def.unit}` : ''}`;
}

export default function AcademicSettingsPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'SYSTEM_ADMIN';
  const [view, setView] = useState<AcademicSettingsView | null>(null);
  const [colleges, setColleges] = useState<College[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [scope, setScope] = useState<AcademicScope>('UNIVERSITY');
  const [scopeId, setScopeId] = useState('');
  const [asOf, setAsOf] = useState('');
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<AcademicSettingDef | null>(null);
  const [historyFor, setHistoryFor] = useState<AcademicSettingDef | null>(null);

  const query = useMemo(() => {
    if (scope === 'COLLEGE' && scopeId) return { collegeId: scopeId, date: asOf || undefined };
    if (scope === 'PROGRAM' && scopeId) {
      const program = programs.find((p) => p.id === scopeId);
      return { programId: scopeId, collegeId: program?.collegeId ?? program?.department?.collegeId ?? undefined, date: asOf || undefined };
    }
    return { date: asOf || undefined };
  }, [scope, scopeId, asOf, programs]);

  const [reload, setReload] = useState(0);
  const load = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    getAcademicSettings(query)
      .then((data) => { if (alive) { setView(data); setError(''); } })
      .catch((cause) => { if (alive) setError(errorText(cause, 'تعذر تحميل الإعدادات.')); });
    return () => { alive = false; };
  }, [query, reload]);
  useEffect(() => {
    getColleges().then(setColleges).catch(() => undefined);
    getPrograms().then(setPrograms).catch(() => undefined);
  }, []);

  const scopeName = (v: AcademicSettingVersion) => {
    if (v.scope === 'UNIVERSITY') return 'الجامعة كلها';
    const list: Array<{ id: string; nameAr: string }> = v.scope === 'COLLEGE' ? colleges : programs;
    return list.find((x) => x.id === v.scopeId)?.nameAr ?? SCOPE_LABEL[v.scope];
  };

  if (!view) return error ? <Alert severity="error">{error}</Alert> : <Typography color="text.secondary">جارٍ التحميل...</Typography>;

  const group = view.groups[tab] ?? view.groups[0];
  const defs = view.definitions.filter((d) => d.group === group.id);
  const itemOf = (key: string) => view.items.find((i) => i.key === key);
  const pending = view.items.filter((i) => !i.current).length;

  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <TuneRoundedIcon color="primary" />
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>الإعدادات الأكاديمية</Typography>
          <Typography variant="body2" color="text.secondary">المكان المركزي لقواعد النظام الأكاديمي: نسبة النجاح، العبء الدراسي، الدوام، الانسحاب، الإعادة، التخرج وغيرها.</Typography>
        </Box>
        <Chip color={pending ? 'warning' : 'success'} label={pending ? `${pending} إعداداً بانتظار تحديد القيمة` : 'كل الإعدادات محددة'} />
      </Box>

      {!canEdit && <Alert severity="info">الاطلاع فقط. تعديل الإعدادات من مدير النظام بناءً على قرار الجامعة المعتمد.</Alert>}
      <Alert severity="info" sx={{ '& .MuiAlert-message': { width: '100%' } }}>
        كل تعديل يُحفظ كنسخة جديدة بتاريخ سريان وسبب، ولا يُطبَّق بأثر رجعي، والنسخ السابقة تبقى في «السجل». القيم غير المحددة لا تُفرض في النظام إلى أن تعتمدها الجامعة وتُدخَل هنا. سلّم الدرجات والتقديرات يُدار من صفحة «سلّم الدرجات».
      </Alert>
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>عرض القيم السارية لـ</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <TextField select size="small" label="النطاق" value={scope} onChange={(e) => { setScope(e.target.value as AcademicScope); setScopeId(''); }} sx={{ minWidth: 180 }}>
            {(Object.keys(SCOPE_LABEL) as AcademicScope[]).map((s) => <MenuItem key={s} value={s}>{SCOPE_LABEL[s]}</MenuItem>)}
          </TextField>
          {scope !== 'UNIVERSITY' && (
            <TextField select size="small" label={scope === 'COLLEGE' ? 'الكلية' : 'البرنامج'} value={scopeId} onChange={(e) => setScopeId(e.target.value)} sx={{ minWidth: 260 }}>
              {(scope === 'COLLEGE' ? colleges : programs).map((x) => <MenuItem key={x.id} value={x.id}>{x.nameAr}</MenuItem>)}
            </TextField>
          )}
          <TextField size="small" type="date" label="بتاريخ" value={asOf} onChange={(e) => setAsOf(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} helperText="اتركه فارغاً لليوم" />
        </Stack>
        {scope !== 'UNIVERSITY' && !scopeId && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>اختر {scope === 'COLLEGE' ? 'الكلية' : 'البرنامج'} لعرض قيمه (القيمة الخاصة تغلب قيمة الجامعة).</Typography>}
      </Paper>

      <Paper variant="outlined">
        <Tabs value={tab} onChange={(_, v: number) => setTab(v)} variant="scrollable" scrollButtons="auto">
          {view.groups.map((g) => <Tab key={g.id} label={g.label} />)}
        </Tabs>
        <Box sx={{ p: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{group.description}</Typography>
          <Stack spacing={1.25}>
            {defs.map((def) => {
              const item = itemOf(def.key);
              const current = item?.current ?? null;
              const upcoming = item?.upcoming ?? null;
              return (
                <Paper key={def.key} variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Box sx={{ flex: 1, minWidth: 240 }}>
                    <Typography sx={{ fontWeight: 700 }}>{def.label}</Typography>
                    <Typography variant="body2" color="text.secondary">{def.description}</Typography>
                    {current && <Typography variant="caption" color="text.secondary">النطاق: {scopeName(current)} · يسري من {current.effectiveFrom} · السبب: {current.reason}</Typography>}
                    {upcoming && <Box><Chip size="small" color="info" sx={{ mt: 0.5 }} label={`قادم: ${show(def, upcoming.value)} من ${upcoming.effectiveFrom} (${scopeName(upcoming)})`} /></Box>}
                  </Box>
                  {current ? <Chip color="primary" label={show(def, current.value)} sx={{ fontWeight: 700, fontSize: 15, px: 0.5 }} /> : <Chip variant="outlined" color="warning" label="لم يُحدَّد بعد" />}
                  <Stack direction="row" spacing={1}>
                    <Button size="small" startIcon={<HistoryRoundedIcon />} onClick={() => setHistoryFor(def)}>السجل</Button>
                    {canEdit && <Button size="small" variant="contained" startIcon={<EditRoundedIcon />} onClick={() => setEditing(def)}>{current ? 'تعديل' : 'تحديد'}</Button>}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </Box>
      </Paper>

      {editing && (
        <EditDialog
          def={editing} colleges={colleges} programs={programs}
          initialScope={scope} initialScopeId={scopeId} initialValue={itemOf(editing.key)?.current?.value}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setMessage('تم حفظ النسخة الجديدة من الإعداد.'); load(); }}
        />
      )}
      {historyFor && <HistoryDialog def={historyFor} onClose={() => setHistoryFor(null)} />}
    </Stack>
  );
}

function EditDialog({ def, colleges, programs, initialScope, initialScopeId, initialValue, onClose, onSaved }: {
  def: AcademicSettingDef; colleges: College[]; programs: Program[]; initialScope: AcademicScope; initialScopeId: string; initialValue?: AcademicValue; onClose: () => void; onSaved: () => void;
}) {
  const [scope, setScope] = useState<AcademicScope>(initialScope);
  const [scopeId, setScopeId] = useState(initialScopeId);
  const [value, setValue] = useState<string | boolean>(initialValue === undefined ? (def.type === 'boolean' ? false : '') : (def.type === 'boolean' ? Boolean(initialValue) : String(initialValue)));
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (def.type !== 'boolean' && (value === '' || Number.isNaN(Number(value)))) { setError('أدخل القيمة.'); return; }
    if (scope !== 'UNIVERSITY' && !scopeId) { setError('اختر الكلية أو البرنامج.'); return; }
    setBusy(true);
    try {
      await setAcademicSetting({ key: def.key, scope, scopeId: scope === 'UNIVERSITY' ? undefined : scopeId, value: def.type === 'boolean' ? Boolean(value) : Number(value), effectiveFrom, reason });
      onSaved();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{def.label}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">{def.description}</Typography>
          {error && <Alert severity="error">{error}</Alert>}
          {def.type === 'boolean'
            ? <FormControlLabel control={<Switch checked={Boolean(value)} onChange={(e) => setValue(e.target.checked)} />} label={value ? 'نعم' : 'لا'} />
            : <TextField label={`القيمة${def.unit ? ` (${def.unit})` : ''}`} type="number" value={value as string} onChange={(e) => setValue(e.target.value)} slotProps={{ htmlInput: { min: def.min, max: def.max, step: def.type === 'decimal' ? 'any' : 1 } }} helperText={`من ${def.min ?? 0} إلى ${def.max ?? 1000}`} />}
          <TextField select label="نطاق التطبيق" value={scope} onChange={(e) => { setScope(e.target.value as AcademicScope); setScopeId(''); }}>
            {(Object.keys(SCOPE_LABEL) as AcademicScope[]).map((s) => <MenuItem key={s} value={s}>{SCOPE_LABEL[s]}</MenuItem>)}
          </TextField>
          {scope !== 'UNIVERSITY' && (
            <TextField select label={scope === 'COLLEGE' ? 'الكلية' : 'البرنامج'} value={scopeId} onChange={(e) => setScopeId(e.target.value)}>
              {(scope === 'COLLEGE' ? colleges : programs).map((x) => <MenuItem key={x.id} value={x.id}>{x.nameAr}</MenuItem>)}
            </TextField>
          )}
          <TextField type="date" label="تاريخ السريان" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: todayIso() } }} helperText="لا يُطبَّق بأثر رجعي: اليوم أو بعده." />
          <TextField label="سبب التعديل أو القرار المرجعي" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} required />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>إلغاء</Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy}>حفظ كنسخة جديدة</Button>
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
      <DialogTitle>سجل: {def.label}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {!rows && !error && <Typography color="text.secondary">جارٍ التحميل...</Typography>}
        {rows && rows.length === 0 && <Typography color="text.secondary">لا توجد نسخ بعد. الإعداد لم يُحدَّد.</Typography>}
        {rows && rows.length > 0 && (
          <TableContainer>
            <Table size="small">
              <TableHead><TableRow><TableCell>القيمة</TableCell><TableCell>النطاق</TableCell><TableCell>يسري من</TableCell><TableCell>السبب</TableCell><TableCell>بواسطة</TableCell><TableCell>أُدخلت في</TableCell></TableRow></TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell sx={{ fontWeight: 700 }}>{show(def, r.value)}{r.state === 'UPCOMING' && <Chip size="small" color="info" label="قادم" sx={{ ml: 1 }} />}</TableCell>
                    <TableCell>{r.scope === 'UNIVERSITY' ? 'الجامعة كلها' : `${SCOPE_LABEL[r.scope]}: ${r.scopeName ?? '—'}`}</TableCell>
                    <TableCell>{r.effectiveFrom}</TableCell>
                    <TableCell>{r.reason}</TableCell>
                    <TableCell>{r.createdBy ?? '—'}</TableCell>
                    <TableCell>{new Date(r.createdAt).toLocaleString('ar')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions>
    </Dialog>
  );
}
