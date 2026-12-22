import { Fragment, useMemo, useRef, useState } from 'react';
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Select, Stack, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import CoveragePanel from './CoveragePanel';
import { addLecture, linkLectures, splitLecture } from './sharedLectures';
import WeekGrid from './WeekGrid';
import Alert from '../../components/FeedbackAlert';
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded';
import { Card as Panel } from '@mui/material';
import { accessError } from '../../api/access';
import { schedulingApi, type ConstraintMode, type Placement, type Problem, type RelaxableKind, type Report, type Rules, type SavedScenario, type ScenarioResult } from '../../api/scheduling';
import { safeLabel } from '../../api/safeLabel';

const PEN_TEXT: Record<string, string> = { hard: 'مخالفات إلزامية', unplaced: 'بلا توزيع', gaps: 'فراغات', balance: 'عدم توازن الأيام', roomWaste: 'هدر سعة', teacherLoad: 'تكدّس محاضر', spread: 'تقارب الامتحانات', preference: 'أيام غير مفضلة', relaxed: 'قيود مرنة مكسورة' };
const penaltyText = (r?: { penalties?: Record<string, number> }) => Object.entries(r?.penalties ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${PEN_TEXT[k] ?? safeLabel(k)} −${v}`).join(' · ') || 'لا خصم';
const KIND_TEXT: Record<string, string> = { AUDIENCE: 'تعارض طلاب', TEACHER: 'تعارض محاضر', ROOM: 'تعارض قاعة', CAPACITY: 'سعة', ROOM_TYPE: 'نوع قاعة', FEATURES: 'تجهيزات', UNAVAILABLE: 'محاضر غير متاح', WORKDAY: 'خارج الدوام', DAY_LIMIT: 'حد يومي', GAP: 'فاصل', DAYS_BETWEEN: 'أيام فاصلة', DURATION: 'مدة', UNKNOWN: 'غير معروف' };
// التعارض الحقيقي = طلاب/محاضر/قاعة في وقتين متداخلين؛ الباقي مخالفات لإعدادات (دوام، سعة، توافر…) تُعرض منفصلة.
const CLASH = ['AUDIENCE', 'TEACHER', 'ROOM'];
const clashCount = (r?: { hard: Array<{ kind: string }> } | null) => r?.hard.filter((v) => CLASH.includes(v.kind)).length ?? 0;
const ruleCount = (r?: { hard: Array<{ kind: string }> } | null) => (r?.hard.length ?? 0) - clashCount(r);
const MODE_ROWS: Array<{ kind: RelaxableKind; label: string; only?: 'LECTURES' | 'EXAMS' }> = [
  { kind: 'DAY_LIMIT', label: 'الحد الأقصى باليوم للطالب/الشعبة' },
  { kind: 'GAP', label: 'الفاصل بين محاضرتين متتاليتين', only: 'LECTURES' },
  { kind: 'DAYS_BETWEEN', label: 'الأيام الفاصلة بين الامتحانات', only: 'EXAMS' },
  { kind: 'UNAVAILABLE', label: 'أوقات عدم توفر المحاضر', only: 'LECTURES' },
];
// أسماء المحاضرين كما وردت في الملف (بألقابها)؛ المفاتيح المطبّعة للمطابقة فقط وليست للعرض.
const teacherLabel = (e: { teachers?: string[]; meta?: Record<string, unknown> }) => {
  const parts = (e.meta as { parts?: Array<{ teacherNames?: string[] }> } | undefined)?.parts;
  const names = [...new Set((parts ?? []).flatMap((p) => p.teacherNames ?? []))];
  return (names.length ? names : e.teachers ?? []).join('، ');
};
const scoreColor = (s: number) => (s >= 85 ? 'success' : s >= 60 ? 'warning' : 'error');

interface Props {
  kind: 'LECTURES' | 'EXAMS';
  problem: Problem; setProblem: (p: Problem) => void;
  placements: Placement[]; setPlacements: (p: Placement[]) => void;
  semesterId: string | null;
  saved: SavedScenario[]; reloadSaved: () => void;
  scenarioId: string | null; setScenarioId: (id: string | null) => void;
  name: string; setName: (n: string) => void;
  initialReport?: Report | null;
}

// مساحة العمل المشتركة: توليد سيناريوهات ومقارنتها، تثبيت، تعديل يدوي مع فحص فوري، إعادة جدولة المتأثر، تقرير جودة، حفظ ونشر.
function CriteriaTable({ results }: { results: ScenarioResult[] }) {
  const base = results[0]?.report.criteria ?? [];
  if (!base.length) return null;
  const best = results[0];
  const groups: Array<['MANDATORY' | 'QUALITY', string]> = [['MANDATORY', 'شروط الصلاحية (إلزامية: أي مخالفة تخصم بقوة وتمنع النشر بلا إجبار)'], ['QUALITY', 'معايير الجودة (تفاضل بين الجداول الصالحة)']];
  return (
    <Box sx={{ mt: 2, overflowX: 'auto' }}>
      <Typography sx={{ fontWeight: 800, mb: 0.5 }}>تفصيل التقييم لكل معيار (الخصم من 100)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>الدرجة = 100 − مجموع الخصم. الأفضل: «{best.name}» ({best.report.score}/100){best.report.hard.length ? ` — لكن فيه ${best.report.hard.length} مخالفة إلزامية` : ' — بلا مخالفات إلزامية'}.</Typography>
      <Table size="small">
        <TableHead><TableRow><TableCell>المعيار</TableCell><TableCell>الوزن</TableCell>{results.map((r) => <TableCell key={r.name} align="center" sx={{ fontWeight: 800 }}>{r.name}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {groups.map(([g, title]) => (
            <Fragment key={g}>
              <TableRow><TableCell colSpan={2 + results.length} sx={{ bgcolor: 'action.hover', fontWeight: 800 }}>{title}</TableCell></TableRow>
              {base.filter((c) => c.group === g).map((c) => (
                <TableRow key={c.key}>
                  <TableCell><b>{c.label}</b><Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{c.note}</Typography></TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{c.weight}</TableCell>
                  {results.map((r) => { const x = r.report.criteria?.find((k) => k.key === c.key); return <TableCell key={r.name} align="center" sx={{ color: x && x.deduction > 0 ? 'error.main' : 'success.main', fontWeight: 700 }}>{x ? `${x.value} → −${x.deduction}` : '—'}</TableCell>; })}
                </TableRow>
              ))}
            </Fragment>
          ))}
          <TableRow><TableCell colSpan={2} sx={{ fontWeight: 800 }}>الدرجة النهائية</TableCell>{results.map((r) => <TableCell key={r.name} align="center" sx={{ fontWeight: 800 }}>{r.report.score}/100</TableCell>)}</TableRow>
        </TableBody>
      </Table>
    </Box>
  );
}

export default function SchedulingWorkbench({ kind, problem, setProblem, placements, setPlacements, semesterId, saved, reloadSaved, scenarioId, setScenarioId, name, setName, initialReport }: Props) {
  const [report, setReport] = useState<Report | null>(initialReport ?? null);
  const [view, setView] = useState<'list' | 'week'>('list');
  const [results, setResults] = useState<ScenarioResult[]>([]);
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const [page, setPage] = useState(0);
  const [onlyBad, setOnlyBad] = useState(false);
  const [q, setQ] = useState('');
  const [confirmForce, setConfirmForce] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState('');

  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(''); setOk(''); try { await fn(); } catch (e) { setMsg(accessError(e)); } finally { setBusy(false); } };
  const slotName = (id: string) => problem.slots.find((s) => s.id === id)?.label ?? id;
  const roomName = (id: string) => problem.rooms.find((r) => r.id === id)?.name ?? id;
  const placementOf = useMemo(() => new Map(placements.map((p) => [p.eventId, p])), [placements]);
  const badIds = useMemo(() => new Set([...(report?.hard.flatMap((v) => v.eventIds) ?? []), ...(report?.unplaced.map((u) => u.eventId) ?? [])]), [report]);
  const titleOf = useMemo(() => new Map(problem.events.map((e) => [e.id, e.title])), [problem.events]);
  // سبب كل محاضرة حمراء: نوع التعارض، والمحاضرة الأخرى، وما هو المشترك (محاضر/شعبة/قاعة).
  const reasons = useMemo(() => {
    const m = new Map<string, string[]>();
    const add = (id: string, t: string) => m.set(id, [...(m.get(id) ?? []), t]);
    for (const v of report?.hard ?? []) for (const id of v.eventIds) {
      const others = v.eventIds.filter((x) => x !== id).map((x) => `«${titleOf.get(x) ?? x}»`);
      const shared = v.shared?.length ? ` (${v.kind === 'AUDIENCE' && !v.shared.every((x) => x.includes('|')) ? `${v.shared.length} طالب مشترك` : v.shared.slice(0, 3).map((x) => { const [g, y] = x.split('|'); return v.kind === 'ROOM' ? problem.rooms.find((r) => r.id === x)?.name ?? x : v.kind === 'AUDIENCE' && y ? `${g} سنة ${y}` : g; }).join('، ')})` : '';
      add(id, `${KIND_TEXT[v.kind] ?? safeLabel(v.kind)}${others.length && ['AUDIENCE', 'TEACHER', 'ROOM', 'GAP'].includes(v.kind) ? ` مع ${others.join('، ')}` : ''}${shared}`);
    }
    for (const u of report?.unplaced ?? []) add(u.eventId, 'بلا توزيع');
    return m;
  }, [report, titleOf, problem.rooms]);
  const rows = useMemo(() => problem.events.filter((e) => (!onlyBad || badIds.has(e.id)) && (!q.trim() || `${e.title} ${teacherLabel(e)} ${e.audience.map((a) => a.split('|')[0]).join(' ')}`.includes(q.trim()))), [problem.events, onlyBad, badIds, q]);
  const pageRows = rows.slice(page * 20, page * 20 + 20);

  const adopt = (p: Placement[], r: Report) => { setPlacements(p); setReport(r); };
  // أحدث طلب تحليل فقط هو الذي يُعرض: الردود القديمة (بعد تعديلات سريعة متتالية) تُهمل كي لا تظهر تعارضات لحالة سابقة.
  const analyzeSeq = useRef(0);
  const analyzeNow = (p: Placement[]) => { analyzeSeq.current += 1; const my = analyzeSeq.current; return schedulingApi.analyze(problem, p).then((r) => { if (my === analyzeSeq.current) setReport(r); }); };

  const setRules = (patch: Partial<Rules>) => {
    const next = { ...problem, rules: { ...problem.rules, ...patch } };
    setProblem(next);
    if (placements.length) { analyzeSeq.current += 1; const my = analyzeSeq.current; void schedulingApi.analyze(next, placements).then((r) => { if (my === analyzeSeq.current) setReport(r); }).catch((e) => setMsg(accessError(e))); }
  };
  // تغيير قائمة المحاضرات نفسها (ربط، فصل، إضافة) ثم إعادة الفحص على القائمة الجديدة.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const change = (next: { problem: Problem; placements: Placement[] }, done: string) => {
    setProblem(next.problem); setPlacements(next.placements); setResults([]); setPicked(new Set()); setMsg(''); setOk(done);
    const alive = new Set(next.problem.events.map((e) => e.id)); setPinned((o) => new Set([...o].filter((x) => alive.has(x))));
    analyzeSeq.current += 1; const my = analyzeSeq.current;
    if (next.placements.length) void schedulingApi.analyze(next.problem, next.placements).then((r) => { if (my === analyzeSeq.current) setReport(r); }).catch((e) => setMsg(accessError(e)));
  };
  const setMode = (kind: RelaxableKind, mode: ConstraintMode) => setRules({ modes: { ...problem.rules?.modes, [kind]: mode } });
  const dayKeys = useMemo(() => [...new Set(problem.slots.map((s) => s.dayKey))], [problem.slots]);
  const teacherList = useMemo(() => [...new Set(problem.events.flatMap((e) => e.teachers ?? []))].sort(), [problem.events]);
  const nameOfKey = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of problem.events) for (const part of ((e.meta as { parts?: Array<{ teacherNames?: string[]; teacherKeys?: string[] }> } | undefined)?.parts ?? [])) (part.teacherKeys ?? []).forEach((k, i) => { if (part.teacherNames?.[i] && !m.has(k)) m.set(k, part.teacherNames[i]); });
    return m;
  }, [problem.events]);
  const pretty = (text: string) => { let out = text.replace(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g, '\u2066$1–$2\u2069'); for (const [k, n] of nameOfKey) if (k.length > 3) out = out.split(k).join(n); return out; };
  const [teacher, setTeacher] = useState('');
  const toggleDay = (field: 'preferredDays' | 'unavailable', day: string) => {
    if (!teacher) return;
    const cur = problem.rules?.[field]?.[teacher] ?? [];
    const slotIds = (d: string) => problem.slots.filter((s) => s.dayKey === d).map((s) => s.id);
    const has = field === 'preferredDays' ? cur.includes(day) : slotIds(day).every((id) => cur.includes(id));
    const next = field === 'preferredDays' ? (has ? cur.filter((x) => x !== day) : [...cur, day]) : (has ? cur.filter((x) => !slotIds(day).includes(x)) : [...new Set([...cur, ...slotIds(day)])]);
    setRules({ [field]: { ...problem.rules?.[field], [teacher]: next } });
  };

  const generate = () => run(async () => {
    const locked = placements.filter((p) => pinned.has(p.eventId));
    const out = await schedulingApi.scenarios(problem, locked);
    setResults(out);
    setOk(`تم توليد ${out.length} سيناريوهات. قارن واختر.`);
  });

  const editEvent = (eventId: string, patch: Partial<Placement>) => {
    const cur = placementOf.get(eventId) ?? { eventId, slotId: problem.slots[0]?.id ?? '', roomIds: [] };
    const next = [...placements.filter((p) => p.eventId !== eventId), { ...cur, ...patch }];
    setPlacements(next);
    void analyzeNow(next).catch((e) => setMsg(accessError(e)));
  };

  const fixAffected = () => run(async () => {
    const ids = [...badIds];
    if (!ids.length) { setOk('لا توجد محاضرات متأثرة.'); return; }
    const r = await schedulingApi.reschedule(problem, placements, ids);
    adopt(r.placements, r.report);
    setOk(`أُعيدت جدولة ${r.moved.length} فقط وبقي الباقي كما هو.`);
  });

  const save = () => run(async () => {
    if (!name.trim()) { setMsg('اكتب اسماً للسيناريو.'); return; }
    if (scenarioId) await schedulingApi.update(scenarioId, { placements, name, rules: problem.rules, ...(kind === 'LECTURES' ? { events: problem.events } : {}) });
    else { const r = await schedulingApi.save({ kind, name, semesterId, problem, placements }); setScenarioId(r.id); }
    reloadSaved(); setOk('تم حفظ السيناريو.');
  });

  const publish = (force: boolean) => run(async () => {
    let id = scenarioId;
    if (!id) { if (!name.trim()) { setMsg('اكتب اسماً للسيناريو أولاً.'); return; } id = (await schedulingApi.save({ kind, name, semesterId, problem, placements })).id; setScenarioId(id); }
    else await schedulingApi.update(id, { placements, name, rules: problem.rules, ...(kind === 'LECTURES' ? { events: problem.events } : {}) });
    if (kind === 'LECTURES') { const r = await schedulingApi.publishLectures(id, force); setOk(`نُشر البرنامج (${r.published} سطراً) وصار ظاهراً للطلاب والمدرسين.`); }
    else { const r = await schedulingApi.applyExams(id, force); setOk(`طُبّق: ${r.created} جلسة جديدة، ${r.updated} محدّثة، أُشعر ${r.notified} طالب. وزّع الطلاب على المقاعد وانشر من «جدول الامتحانات».`); }
    setConfirmForce(false); reloadSaved();
  });

  const hasBlockers = !!report && (report.hard.length > 0 || report.unplaced.length > 0);

  return (
    <Stack spacing={2}>
      {msg && <Alert severity="error" onClose={() => setMsg('')}>{msg}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}

      <Panel>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <Typography sx={{ fontWeight: 800 }}>{problem.events.length} {kind === 'LECTURES' ? 'محاضرة' : 'امتحاناً'} · {problem.slots.length} فترة · {problem.rooms.length} قاعة</Typography>
          <Button variant="contained" startIcon={<AutoFixHighRoundedIcon />} disabled={busy || !problem.events.length} onClick={() => void generate()}>ولّد سيناريوهات</Button>
          <Button variant="outlined" disabled={busy || !problem.events.length} onClick={() => void run(async () => adopt(placements, await schedulingApi.analyze(problem, placements)))}>حلّل الجودة</Button>
          <Button variant="outlined" disabled={busy || !badIds.size} onClick={() => void fixAffected()}>إعادة جدولة المتأثر فقط ({badIds.size})</Button>
          <Typography variant="caption" color="text.secondary">ثبّت ما لا يجب تحريكه (✓ تثبيت) قبل التوليد.</Typography>
        </Box>
      </Panel>

      <Panel>
        <Box sx={{ p: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 0.5 }}>القواعد والقيود (قابلة للتحكم)</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>«مرن» يعني يقدر المحرك يكسر القيد إذا لزم لصالح قيد أهم، وبيظهر كتنبيه بالتقرير. «إلزامي» ما بيُكسر أبداً.</Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 1.5 }}>
            <TextField size="small" type="number" label={kind === 'EXAMS' ? 'أقصى عدد امتحانات للطالب باليوم' : 'أقصى عدد محاضرات للشعبة باليوم'} value={problem.rules?.maxPerDayAudience ?? ''} onChange={(e) => setRules({ maxPerDayAudience: e.target.value ? Math.max(1, Math.min(10, Number(e.target.value))) : undefined })} sx={{ width: 260 }} />
            {kind === 'LECTURES' && <TextField size="small" type="number" label="أدنى فاصل بين محاضرتين (فترات)" value={problem.rules?.minGapSlots ?? ''} onChange={(e) => setRules({ minGapSlots: e.target.value ? Math.max(0, Math.min(5, Number(e.target.value))) : undefined })} sx={{ width: 230 }} />}
            {kind === 'EXAMS' && <TextField size="small" type="number" label="أيام فاصلة بين امتحانَي الطالب" value={problem.rules?.minDaysBetweenAudience ?? ''} onChange={(e) => setRules({ minDaysBetweenAudience: e.target.value ? Math.max(0, Math.min(5, Number(e.target.value))) || undefined : undefined })} sx={{ width: 240 }} />}
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 1.5 }}>
            {MODE_ROWS.filter((m) => !m.only || m.only === kind).map((m) => (
              <TextField key={m.kind} select size="small" label={m.label} value={problem.rules?.modes?.[m.kind] ?? 'hard'} onChange={(e) => setMode(m.kind, e.target.value as ConstraintMode)} sx={{ minWidth: 230 }}>
                <MenuItem value="hard">إلزامي</MenuItem><MenuItem value="soft">مرن (يمكن التضحية به)</MenuItem><MenuItem value="off">معطّل</MenuItem>
              </TextField>
            ))}
          </Box>
          {kind === 'LECTURES' && teacherList.length > 0 && (
            <Box>
              <Typography sx={{ fontWeight: 700, mb: 0.7 }}>المحاضرون: أيام الدوام المفضلة وأيام عدم التوفر</Typography>
              <TextField select size="small" label="اختر محاضراً" value={teacher} onChange={(e) => setTeacher(e.target.value)} sx={{ minWidth: 240, mb: 1 }}>
                {teacherList.map((t) => <MenuItem key={t} value={t}>{nameOfKey.get(t) ?? t}{problem.rules?.preferredDays?.[t]?.length ? ' ★' : ''}{problem.rules?.unavailable?.[t]?.length ? ' ⛔' : ''}</MenuItem>)}
              </TextField>
              {teacher && (
                <Stack spacing={0.8}>
                  <Box sx={{ display: 'flex', gap: 0.7, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ minWidth: 110 }}>أيام مفضلة ★</Typography>
                    {dayKeys.map((d) => <Chip key={d} label={d} clickable color={problem.rules?.preferredDays?.[teacher]?.includes(d) ? 'primary' : 'default'} variant={problem.rules?.preferredDays?.[teacher]?.includes(d) ? 'filled' : 'outlined'} onClick={() => toggleDay('preferredDays', d)} />)}
                  </Box>
                  <Box sx={{ display: 'flex', gap: 0.7, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ minWidth: 110 }}>غير متاح ⛔</Typography>
                    {dayKeys.map((d) => { const on = problem.slots.filter((s) => s.dayKey === d).every((s) => problem.rules?.unavailable?.[teacher]?.includes(s.id)); return <Chip key={d} label={d} clickable color={on ? 'error' : 'default'} variant={on ? 'filled' : 'outlined'} onClick={() => toggleDay('unavailable', d)} />; })}
                  </Box>
                </Stack>
              )}
            </Box>
          )}
        </Box>
      </Panel>

      {kind === 'LECTURES' && problem.events.length > 0 && <CoveragePanel problem={problem} teachers={teacherList.map((k) => ({ key: k, name: nameOfKey.get(k) ?? k }))} onAdd={(input) => change(addLecture({ problem, placements }, input), `أُضيفت «${input.courseName}» بلا موعد. اضغط «ولّد سيناريوهات» أو حدّد موعدها من القائمة.`)} />}

      {results.length > 0 && (
        <Panel>
          <Box sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 800, mb: 1 }}>مقارنة السيناريوهات</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fit, minmax(240px, 1fr))' }, gap: 1.5 }}>
              {results.map((r) => (
                <Box key={r.name} sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: '14px' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography sx={{ fontWeight: 800 }}>{r.name}</Typography>
                    <Chip size="small" color={scoreColor(r.report.score)} label={`${r.report.score}/100`} />
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>
                    تعارضات: {clashCount(r.report)}{ruleCount(r.report) ? ` · مخالفات إعدادات: ${ruleCount(r.report)}` : ''} · بلا توزيع: {r.report.unplaced.length}<br />
                    فراغات: {r.report.metrics.gaps} · عدم توازن الأيام: {r.report.metrics.maxDayImbalance} · أقصى حمل محاضر: {r.report.metrics.teacherPeak}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>الخصم من 100: {penaltyText(r.report)}</Typography>
                  {r.report.adherence && <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>الالتزام: أيام دوام {r.report.adherence.workdayViolations ? `${r.report.adherence.workdayViolations} مخالفة` : 'ملتزم'} · توافر المحاضرين {r.report.adherence.availabilityViolations ? `${r.report.adherence.availabilityViolations} مخالفة` : 'ملتزم'} · تفضيلات الأيام {r.report.adherence.prefDaysMet}/{r.report.adherence.prefDaysTotal} · الأوقات {r.report.adherence.prefSlotsMet}/{r.report.adherence.prefSlotsTotal}</Typography>}
                  {r.sameAs && <Typography variant="caption" color="warning.main" sx={{ display: 'block', mb: 1 }}>مطابق تماماً لسيناريو «{r.sameAs}» (المسألة لا تتحمل ترتيباً مختلفاً بهذه الأولويات).</Typography>}
                  <Button size="small" variant="outlined" onClick={() => { adopt(r.placements, r.report); setOk(`اعتُمد «${r.name}» للتعديل.`); }}>استخدم هذا السيناريو</Button>
                </Box>
              ))}
            </Box>
            <CriteriaTable results={results} />
          </Box>
        </Panel>
      )}

      {report && (
        <Panel>
          <Box sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
              <Typography sx={{ fontWeight: 800 }}>تحليل الجودة</Typography>
              <Chip color={scoreColor(report.score)} label={`${report.score}/100`} />
              <Chip variant="outlined" label={`تعارضات ${clashCount(report)}`} color={clashCount(report) ? 'error' : 'success'} />
              {ruleCount(report) > 0 && <Tooltip title="ليست تعارضاً بين محاضرتين، بل مخالفة لإعداد محفوظ: ساعات/أيام الدوام، سعة قاعة، أوقات عدم توفر محاضر، أو الحد اليومي. راجع الإعدادات إن كان البرنامج صحيحاً."><Chip variant="outlined" color="warning" label={`مخالفات إعدادات ${ruleCount(report)}`} /></Tooltip>}
              <Chip variant="outlined" label={`بلا توزيع ${report.unplaced.length}`} color={report.unplaced.length ? 'error' : 'success'} />
              <Tooltip title="قيود جعلتها «مرنة» وكسرها المحرك عمداً لصالح قيد أهم. ليست تعارضات ولا تمنع النشر."><Chip variant="outlined" label={`قيود مرنة مكسورة ${report.relaxed?.length ?? 0}`} color={report.relaxed?.length ? 'warning' : 'default'} /></Tooltip>
              <Tooltip title="عدد الفترات الفارغة بين محاضرات الشعبة الواحدة في اليوم نفسه (كلما قلّ أفضل)."><Chip variant="outlined" label={`فراغات ${report.metrics.gaps}`} /></Tooltip>
              <Tooltip title="مقياس لاستعمال قاعات أكبر من حاجة المحاضرة (0 = القاعات على قد الطلاب تماماً). لا يمنع النشر."><Chip variant="outlined" label={`هدر سعة ${report.metrics.roomWaste}`} /></Tooltip>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>الخصم من 100: {penaltyText(report)}</Typography>
            {report.hard.slice(0, 8).map((v, i) => <Typography key={i} variant="body2" color="error">• {KIND_TEXT[v.kind] ?? safeLabel(v.kind)}: {pretty(v.message)}</Typography>)}
            {(report.relaxed ?? []).slice(0, 6).map((v, i) => <Typography key={`r${i}`} variant="body2" sx={{ color: 'warning.main' }}>• قيد مرن تم كسره ({KIND_TEXT[v.kind] ?? safeLabel(v.kind)}): {pretty(v.message)}</Typography>)}
            {report.hard.length > 8 && <Typography variant="caption" color="text.secondary">و{report.hard.length - 8} غيرها…</Typography>}
          </Box>
        </Panel>
      )}

      <Panel>
        <Box sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="list">قائمة وتعديل</ToggleButton>
              <ToggleButton value="week">عرض أسبوعي</ToggleButton>
            </ToggleButtonGroup>
            {view === 'list' && <>
              <TextField size="small" label="بحث (مقرر، محاضر، شعبة)" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} sx={{ minWidth: 220 }} />
              <FormControlLabel control={<Checkbox checked={onlyBad} onChange={(e) => { setOnlyBad(e.target.checked); setPage(0); }} />} label={`المتعارضة فقط (${badIds.size})`} />
              {kind === 'LECTURES' && <Button variant="outlined" size="small" disabled={picked.size < 2} onClick={() => change(linkLectures({ problem, placements }, [...picked]), `رُبطت ${picked.size} محاضرات لتصير محاضرة واحدة مشتركة بالموعد والقاعة نفسيهما.`)}>ربط المحدَّد كمحاضرة مشتركة ({picked.size})</Button>}
            </>}
          </Box>
          {view === 'week' && <WeekGrid problem={problem} placements={placements} badIds={badIds} reasons={reasons} teacherName={(k) => nameOfKey.get(k) ?? k} />}
          {view === 'list' && <>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow>{kind === 'LECTURES' && <TableCell padding="checkbox" />}<TableCell>{kind === 'LECTURES' ? 'المحاضرة' : 'الامتحان'}</TableCell><TableCell>{kind === 'LECTURES' ? 'الشعبة' : 'عدد الطلاب'}</TableCell><TableCell>الفترة</TableCell><TableCell>القاعة</TableCell><TableCell>تثبيت</TableCell></TableRow></TableHead>
              <TableBody>
                {pageRows.map((e) => {
                  const p = placementOf.get(e.id);
                  const bad = badIds.has(e.id);
                  return (
                    <TableRow key={e.id} sx={bad ? { bgcolor: 'rgba(211,47,47,.07)' } : undefined}>
                      {kind === 'LECTURES' && <TableCell padding="checkbox"><Checkbox size="small" checked={picked.has(e.id)} onChange={() => setPicked((o) => { const n = new Set(o); if (!n.delete(e.id)) n.add(e.id); return n; })} slotProps={{ input: { 'aria-label': `تحديد ${e.title} للربط` } }} /></TableCell>}
                      <TableCell sx={{ fontWeight: 700, minWidth: 180 }}>{e.title}{teacherLabel(e) ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{teacherLabel(e)}</Typography> : null}{(e.meta as { categoryLabel?: string | null } | undefined)?.categoryLabel ? <Chip size="small" variant="outlined" sx={{ mr: 0.5, height: 20 }} label={(e.meta as { categoryLabel: string }).categoryLabel} /> : null}{e.audience.length > 1 ? <Chip size="small" color="info" variant="outlined" sx={{ mr: 0.5, height: 20 }} label={`مشتركة بين ${e.audience.length} شعب`} /> : null}{bad ? <Typography variant="caption" color="error" sx={{ display: 'block' }}>السبب: {[...new Set(reasons.get(e.id) ?? [])].join('، ')}</Typography> : null}</TableCell>
                      <TableCell>{kind === 'LECTURES' ? <>{e.audience.map((a) => a.split('|')[0]).join('، ')}{e.audience.length > 1 && <Button size="small" sx={{ display: 'block', p: 0, minWidth: 0 }} onClick={() => change(splitLecture({ problem, placements }, e.id), `فُصلت «${e.title}» إلى محاضرة مستقلة لكل شعبة. غيّر موعد أو قاعة كل واحدة كما يلزم.`)}>فصل الشعب</Button>}</> : `${e.size} طالب`}</TableCell>
                      <TableCell>
                        <Select size="small" displayEmpty value={p?.slotId ?? ''} onChange={(ev) => editEvent(e.id, { slotId: ev.target.value })} sx={{ minWidth: 150 }}>
                          <MenuItem value="" disabled>غير موزّع</MenuItem>
                          {problem.slots.map((s) => <MenuItem key={s.id} value={s.id}>{s.dayKey && !s.label?.includes(s.dayKey) ? `${s.dayKey} · ` : ''}<bdi dir="ltr">{slotName(s.id)}</bdi></MenuItem>)}
                        </Select>
                      </TableCell>
                      <TableCell>
                        {e.allowSplitRooms
                          ? (
                            <Select size="small" multiple displayEmpty disabled={!p} value={p?.roomIds ?? []} onChange={(ev) => { const v = ev.target.value; editEvent(e.id, { roomIds: typeof v === 'string' ? v.split(',') : v }); }} renderValue={(ids) => (ids.length ? ids.map(roomName).join('، ') : '—')} sx={{ minWidth: 140, maxWidth: 260 }}>
                              {problem.rooms.map((r) => <MenuItem key={r.id} value={r.id}><Checkbox size="small" checked={!!p?.roomIds.includes(r.id)} sx={{ p: 0.3, ml: 0.5 }} />{r.name ?? r.id} ({r.capacity})</MenuItem>)}
                            </Select>
                          )
                          : (
                            <Select size="small" displayEmpty value={p?.roomIds[0] ?? ''} onChange={(ev) => editEvent(e.id, { roomIds: ev.target.value ? [ev.target.value] : [] })} sx={{ minWidth: 120 }}>
                              <MenuItem value="">—</MenuItem>
                              {problem.rooms.map((r) => <MenuItem key={r.id} value={r.id}>{r.name ?? r.id} ({r.capacity})</MenuItem>)}
                            </Select>
                          )}
                      </TableCell>
                      <TableCell><Checkbox checked={pinned.has(e.id)} disabled={!p} onChange={(ev) => { const n = new Set(pinned); if (ev.target.checked) n.add(e.id); else n.delete(e.id); setPinned(n); }} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
          <TablePagination component="div" count={rows.length} page={page} onPageChange={(_, n) => setPage(n)} rowsPerPage={20} rowsPerPageOptions={[20]} labelRowsPerPage="" labelDisplayedRows={({ from, to, count }) => `${from}–${to} من ${count}`} />
          </>}
        </Box>
      </Panel>

      <Panel>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField size="small" label="اسم السيناريو" value={name} onChange={(e) => setName(e.target.value)} sx={{ minWidth: 240 }} />
          <Button variant="outlined" disabled={busy || !placements.length} onClick={() => void save()}>حفظ السيناريو</Button>
          <Button variant="contained" color="success" disabled={busy || !placements.length} onClick={() => (hasBlockers ? setConfirmForce(true) : void publish(false))}>{kind === 'LECTURES' ? 'اعتماد ونشر البرنامج' : 'اعتماد وتطبيق على جدول الامتحانات'}</Button>
        </Box>
        {kind === 'EXAMS' && semesterId && (
          <Box sx={{ p: 2, pt: 0, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">تغيير طارئ: اختر امتحاناً من الجدول ثم أرسل إشعاراً لطلاب مقرره.</Typography>
            <TextField size="small" label="نص الإشعار" value={notifyMsg} onChange={(e) => setNotifyMsg(e.target.value)} sx={{ minWidth: 260 }} />
            <Select size="small" displayEmpty value="" onChange={(ev) => { const id = ev.target.value; if (!id || !notifyMsg.trim()) { setMsg('اكتب نص الإشعار ثم اختر المقرر.'); return; } void run(async () => { const r = await schedulingApi.notifyChange({ courseId: id, semesterId, message: notifyMsg }); setOk(`أُشعر ${r.notified} طالب.`); }); }} sx={{ minWidth: 200 }}>
              <MenuItem value="" disabled>أرسل لطلاب مقرر…</MenuItem>
              {problem.events.map((e) => <MenuItem key={e.id} value={e.id}>{e.title}</MenuItem>)}
            </Select>
          </Box>
        )}
      </Panel>

      {saved.length > 0 && (
        <Panel>
          <Box sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 800, mb: 1 }}>السيناريوهات المحفوظة</Typography>
            {saved.map((s) => (
              <Box key={s.id} sx={{ display: 'flex', gap: 1, alignItems: 'center', py: 0.7, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography sx={{ flex: 1, fontWeight: 700 }}>{s.name}</Typography>
                <Chip size="small" label={s.status === 'PUBLISHED' ? 'منشور' : 'مسودة'} color={s.status === 'PUBLISHED' ? 'success' : 'default'} />
                <Chip size="small" variant="outlined" label={`${s.report?.score ?? 0}/100`} />
                <Button size="small" onClick={() => void run(async () => { const r = await schedulingApi.get(s.id); setProblem(r.problem); setPlacements(r.placements); setReport(r.report); setResults([]); setPinned(new Set()); setPage(0); setScenarioId(s.status === 'PUBLISHED' ? null : r.id); setName(s.status === 'PUBLISHED' ? `${r.name} (نسخة)` : r.name); })}>فتح</Button>
                {s.status !== 'PUBLISHED' && <Button size="small" color="error" onClick={() => void run(async () => { await schedulingApi.remove(s.id); if (scenarioId === s.id) setScenarioId(null); reloadSaved(); })}>حذف</Button>}
              </Box>
            ))}
          </Box>
        </Panel>
      )}

      <Dialog open={confirmForce} onClose={() => setConfirmForce(false)}>
        <DialogTitle>يوجد تعارضات أو عناصر غير موزّعة</DialogTitle>
        <DialogContent><Typography>التعارضات: {clashCount(report)} · مخالفات الإعدادات: {ruleCount(report)} · غير الموزّع: {report?.unplaced.length ?? 0}. يُنصح بمعالجتها أو «إعادة جدولة المتأثر» قبل النشر. هل تنشر رغم ذلك؟</Typography></DialogContent>
        <DialogActions><Button onClick={() => setConfirmForce(false)}>رجوع</Button><Button color="warning" onClick={() => void publish(true)}>انشر رغم ذلك</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
