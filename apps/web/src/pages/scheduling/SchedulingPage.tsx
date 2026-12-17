import { useCallback, useEffect, useState } from 'react';
import { Box, Button, MenuItem, Tab, Tabs, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import { Card as Panel } from '@mui/material';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { schedulingApi, type Placement, type Problem, type Report, type RoomRow, type SavedScenario } from '../../api/scheduling';
import SchedulingWorkbench from './SchedulingWorkbench';
import SettingsTab from './SettingsTab';

const EMPTY: Problem = { slots: [], rooms: [], events: [] };

function useWorkbench(kind: 'LECTURES' | 'EXAMS') {
  const [problem, setProblem] = useState<Problem>(EMPTY);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [saved, setSaved] = useState<SavedScenario[]>([]);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [name, setName] = useState('');
  // كل تحميل جديد للمسألة يبدأ مساحة عمل نظيفة (بلا تقرير/سيناريوهات/تثبيت من المسألة السابقة).
  const [loadKey, setLoadKey] = useState(0);
  const [initialReport, setInitialReport] = useState<Report | null>(null);
  const reset = (r: Report | null) => { setInitialReport(r); setLoadKey((k) => k + 1); };
  const reloadSaved = useCallback(() => { schedulingApi.list(kind).then(setSaved).catch(() => setSaved([])); }, [kind]);
  useEffect(() => { reloadSaved(); }, [reloadSaved]);
  return { wb: { problem, setProblem, placements, setPlacements, saved, reloadSaved, scenarioId, setScenarioId, name, setName, initialReport }, loadKey, reset };
}

function Lectures() {
  const { wb, loadKey, reset } = useWorkbench('LECTURES');
  const [err, setErr] = useState('');
  const load = async (scratch: boolean) => {
    setErr('');
    try {
      const r = await schedulingApi.fromActive();
      wb.setProblem(r.problem); wb.setPlacements(scratch ? [] : r.current); wb.setScenarioId(null);
      wb.setName(scratch ? `برنامج جديد` : `${r.termLabel} (معدّل)`);
      reset(scratch ? null : r.report);
    } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Panel>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <Typography sx={{ fontWeight: 800 }}>نقطة الانطلاق:</Typography>
          <Button variant="outlined" onClick={() => void load(false)}>اعتماداً على البرنامج المنشور (فصل سابق)</Button>
          <Button variant="outlined" onClick={() => void load(true)}>من الصفر (نفس المحاضرات بلا توزيع)</Button>
        </Box>
      </Panel>
      <Box sx={{ mt: 2 }}><SchedulingWorkbench key={loadKey} kind="LECTURES" semesterId={null} {...wb} /></Box>
    </Box>
  );
}

const addDays = (d: string, n: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

function Exams() {
  const { wb, loadKey, reset } = useWorkbench('EXAMS');
  const [semesters, setSemesters] = useState<Array<{ id: string; nameAr: string; academicYear: { nameAr: string } }>>([]);
  const [semesterId, setSemesterId] = useState('');
  const [start, setStart] = useState('');
  const [days, setDays] = useState(7);
  const [periods, setPeriods] = useState('09:00-11:00, 12:00-14:00');
  const [minDays, setMinDays] = useState(0);
  const [title, setTitle] = useState('نهائي');
  const [maxPerDay, setMaxPerDay] = useState(1);
  const [err, setErr] = useState('');
  useEffect(() => { schedulingApi.semesters().then(setSemesters).catch(() => setSemesters([])); }, []);
  const build = async () => {
    setErr('');
    try {
      if (!semesterId || !start) { setErr('اختر الفصل وتاريخ البداية.'); return; }
      const dates: string[] = []; for (let i = 0; dates.length < days && i < 60; i += 1) { const d = addDays(start, i); if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 5) dates.push(d); }
      const ps = periods.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [a, b] = x.split('-'); return { start: a?.trim(), end: b?.trim() }; });
      const r = await schedulingApi.examsProblem({ semesterId, dates, periods: ps, title, minDaysBetween: minDays, maxPerDay });
      wb.setProblem(r.problem); wb.setPlacements([]); wb.setScenarioId(null); wb.setName(`امتحانات ${title}`); reset(r.report);
    } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Panel>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField select size="small" label="الفصل" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: 220 }}>
            {semesters.map((s) => <MenuItem key={s.id} value={s.id}>{s.nameAr} — {s.academicYear.nameAr}</MenuItem>)}
          </TextField>
          <TextField size="small" label="اسم الامتحان" value={title} onChange={(e) => setTitle(e.target.value)} sx={{ width: 120 }} />
          <TextField size="small" type="date" label="أول يوم امتحان" value={start} onChange={(e) => setStart(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="number" label="عدد الأيام" value={days} onChange={(e) => setDays(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} sx={{ width: 110 }} />
          <TextField size="small" label="الفترات (من-إلى، مفصولة بفاصلة)" value={periods} onChange={(e) => setPeriods(e.target.value)} sx={{ minWidth: 260 }} />
          <TextField size="small" type="number" label="أيام فاصلة بين امتحاني الطالب" value={minDays} onChange={(e) => setMinDays(Math.max(0, Math.min(5, Number(e.target.value) || 0)))} sx={{ width: 210 }} />
          <TextField size="small" type="number" label="أقصى امتحانات للطالب باليوم" value={maxPerDay} onChange={(e) => setMaxPerDay(Math.max(1, Math.min(5, Number(e.target.value) || 1)))} sx={{ width: 200 }} />
          <Button variant="outlined" onClick={() => void build()}>ابنِ المسألة من تسجيلات الفصل</Button>
          <Typography variant="caption" color="text.secondary" sx={{ width: '100%' }}>يُستثنى يوم الجمعة تلقائياً. القيود (الحد الأقصى باليوم، الفواصل) قابلة للتعديل وللتحويل إلى «مرن» بعد البناء.</Typography>
        </Box>
      </Panel>
      <Box sx={{ mt: 2 }}><SchedulingWorkbench key={loadKey} kind="EXAMS" semesterId={semesterId || null} {...wb} /></Box>
    </Box>
  );
}

function Rooms() {
  const [rows, setRows] = useState<RoomRow[]>([]);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState({ name: '', capacity: '', examCapacity: '', roomType: '', features: '' });
  const load = useCallback(() => { schedulingApi.rooms().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => { load(); }, [load]);
  const body = (r: { name: string; capacity: string | number | null; examCapacity: string | number | null; roomType: string | null; features: string | string[] }) => ({ name: r.name, capacity: r.capacity === '' || r.capacity == null ? null : Number(r.capacity), examCapacity: r.examCapacity === '' || r.examCapacity == null ? null : Number(r.examCapacity), roomType: r.roomType || null, features: Array.isArray(r.features) ? r.features : r.features.split(/[،,]/).map((x) => x.trim()).filter(Boolean) });
  const save = async (id: string | null, r: Parameters<typeof body>[0]) => { setErr(''); try { await schedulingApi.saveRoom(id, body(r)); setDraft({ name: '', capacity: '', examCapacity: '', roomType: '', features: '' }); load(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Panel>
      <Box sx={{ p: 2 }}>
        {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
        <Typography color="text.secondary" sx={{ mb: 1.5, fontSize: 14 }}>سعة القاعة (العادية وسعتها بأيام الامتحانات، وإذا تركتها فارغة تُستخدم العادية) ونوعها (مثلاً: مخبر، حاسوب) وتجهيزاتها (مفصولة بفاصلة) يعتمد عليها المحرك عند التوزيع.</Typography>
        {rows.map((r) => <RoomLine key={r.id} row={r} onSave={(v) => void save(r.id, v)} />)}
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 2, alignItems: 'center' }}>
          <TextField size="small" label="قاعة جديدة" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <TextField size="small" type="number" label="السعة العادية" value={draft.capacity} onChange={(e) => setDraft({ ...draft, capacity: e.target.value })} sx={{ width: 120 }} />
          <TextField size="small" type="number" label="سعة الامتحان" value={draft.examCapacity} onChange={(e) => setDraft({ ...draft, examCapacity: e.target.value })} sx={{ width: 120 }} />
          <TextField size="small" label="النوع" value={draft.roomType} onChange={(e) => setDraft({ ...draft, roomType: e.target.value })} sx={{ width: 130 }} />
          <TextField size="small" label="التجهيزات" value={draft.features} onChange={(e) => setDraft({ ...draft, features: e.target.value })} />
          <Button variant="contained" disabled={!draft.name.trim()} onClick={() => void save(null, draft)}>إضافة</Button>
        </Box>
      </Box>
    </Panel>
  );
}

function RoomLine({ row, onSave }: { row: RoomRow; onSave: (v: { name: string; capacity: string; examCapacity: string; roomType: string; features: string }) => void }) {
  const [v, setV] = useState({ name: row.name, capacity: String(row.capacity ?? ''), examCapacity: String(row.examCapacity ?? ''), roomType: row.roomType ?? '', features: row.features.join('، ') });
  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1, alignItems: 'center' }}>
      <TextField size="small" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <TextField size="small" type="number" value={v.capacity} placeholder="العادية" onChange={(e) => setV({ ...v, capacity: e.target.value })} sx={{ width: 110 }} />
      <TextField size="small" type="number" value={v.examCapacity} placeholder="الامتحان" onChange={(e) => setV({ ...v, examCapacity: e.target.value })} sx={{ width: 110 }} />
      <TextField size="small" value={v.roomType} placeholder="النوع" onChange={(e) => setV({ ...v, roomType: e.target.value })} sx={{ width: 130 }} />
      <TextField size="small" value={v.features} placeholder="التجهيزات" onChange={(e) => setV({ ...v, features: e.target.value })} />
      <Button size="small" onClick={() => onSave(v)}>حفظ</Button>
    </Box>
  );
}

// مولّد الجداول: المحاضرات والامتحانات والقاعات على محرك جدولة واحد.
export default function SchedulingPage() {
  const [tab, setTab] = useState('lectures');
  return (
    <Box>
      <PageHeader icon={<EventAvailableRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>مولّد الجداول</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>توليد البرنامج الأسبوعي والامتحاني آلياً دون تعارض، ومقارنة السيناريوهات ثم الاعتماد والنشر.</Typography>
        </Box>
      </PageHeader>
      <Tabs value={tab} onChange={(_, v: string) => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="lectures" label="البرنامج الأسبوعي" />
        <Tab value="exams" label="البرنامج الامتحاني" />
        <Tab value="rooms" label="القاعات" />
        <Tab value="settings" label="أيام الدوام وتوافر المحاضرين" />
      </Tabs>
      {/* تبقى مساحات العمل محمّلة عند التنقل بين التبويبات كي لا يضيع العمل غير المحفوظ. */}
      <Box sx={{ display: tab === 'lectures' ? 'block' : 'none' }}><Lectures /></Box>
      <Box sx={{ display: tab === 'exams' ? 'block' : 'none' }}><Exams /></Box>
      {tab === 'rooms' && <Rooms />}
      {tab === 'settings' && <SettingsTab />}
    </Box>
  );
}
