import { joinList } from '../../i18n';
import { useRef, useState } from 'react';
import { Box, Button, Checkbox, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, DateInput, Export, Grid, Info, Note, Pick, Search, Tag } from './HrKit';
import { useFeedback } from './useFeedback';
import { DAY_STATE, hh, hm, localDay, query, send, uploadTo, useGet, WEEK, type DayCell, type DayRow, type HrOptions, type MonthRow } from './hrApi';

type Draft = { checkIn: string; checkOut: string; absent: boolean; excused: boolean; note: string };
const SOURCE: Record<string, string> = { MANUAL: 'يدوي', IMPORT: 'من ملف', DEVICE: 'من جهاز البصمة' };
const Filters = ({ o, f, set }: { o: HrOptions; f: Record<'category' | 'collegeId' | 'unitId' | 'search', string>; set: (k: 'category' | 'collegeId' | 'unitId' | 'search') => (v: string) => void }) => (
  <><Pick label="الفئة" value={f.category} onChange={set('category')} options={Object.entries(o.categories)} /><Pick label="الكلية" value={f.collegeId} onChange={set('collegeId')} options={o.colleges.map((c) => [c.id, c.nameAr])} /><Pick label="الإدارة" value={f.unitId} onChange={set('unitId')} options={o.lookups.filter((l) => l.kind === 'UNIT').map((l) => [l.id, l.nameAr])} /><Search onChange={set('search')} /></>
);
const EMPTY = { category: '', collegeId: '', unitId: '', search: '' };

export function AttendanceDay({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [date, setDate] = useState(localDay()); const [f, setF] = useState(EMPTY); const [state, setState] = useState(''); const [draft, setDraft] = useState<Record<string, Draft>>({}); const fb = useFeedback(); const input = useRef<HTMLInputElement>(null); const [report, setReport] = useState<{ unknown: string[]; errors: string[] } | null>(null);
  const { data, err, reload } = useGet<{ date: string; holiday: boolean; rows: DayRow[] }>(date ? `/attendance/day${query({ date, ...f })}` : null); const manage = can('hr.attendance.manage'); const changed = Object.keys(draft).length;
  const guard = () => !changed || window.confirm('لديك تعديلات غير محفوظة. تجاهلها؟');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => (x[k] === v ? x : { ...x, [k]: v }));
  const cur = (r: DayRow): Draft => draft[r.employeeId] ?? { checkIn: r.checkIn ?? '', checkOut: r.checkOut ?? '', absent: r.absent, excused: r.excused, note: r.note ?? '' };
  const edit = (r: DayRow, p: Partial<Draft>) => setDraft((d) => { const n = { ...cur(r), ...p }; if (p.absent) { n.checkIn = ''; n.checkOut = ''; } if (p.checkIn || p.checkOut) { n.absent = false; n.excused = false; } if (p.absent === false) n.excused = false; return { ...d, [r.employeeId]: n }; });
  const save = async () => { if (await fb.run(() => send('put', '/attendance/day', { date, rows: Object.entries(draft).map(([employeeId, d]) => ({ employeeId, ...d })) }), 'حُفظ الدوام.')) { setDraft({}); reload(); } };
  const mark = async () => { if (!guard() || !window.confirm(`تسجيل غياب لكل من لا سجل له بتاريخ ${date}؟ يُستثنى المجازون والعطل ومن هذا اليوم ليس من أيام دوامه.`)) return; await fb.run(async () => { const r = await send<{ count: number }>('post', '/attendance/mark-absent', { date }); fb.setOk(r.count ? `سُجّل غياب ${r.count} موظف.` : 'لا يوجد من يُسجَّل غيابه.'); }); setDraft({}); reload(); };
  const load = async (file?: File) => { if (file) { setReport(null); await fb.run(async () => { const r = await uploadTo<{ saved: number; kept: number; unknown: string[]; errors: string[] }>('/attendance/import', file); fb.setOk(`استُورد ${r.saved} سجل${r.kept ? `، وتُرك ${r.kept} سجل يدوي كما هو` : ''}.`); setReport(r.unknown.length || r.errors.length ? r : null); }); reload(); } if (input.current) input.current.value = ''; };
  const rows = (data?.rows ?? []).filter((r) => !state || r.state === state); const n = (...s: string[]) => (data?.rows ?? []).filter((r) => s.includes(r.state)).length;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar><DateInput label="اليوم" value={date} onChange={(v) => { if (guard()) { setDraft({}); setDate(v); } }} /><Filters o={o} f={f} set={set} /><Pick label="الحالة" value={state} onChange={setState} options={Object.entries(DAY_STATE).map(([k, v]) => [k, v[0]])} /></Bar>
        <Bar><Box sx={{ flex: 1 }} />{data && <Export title={`دوام يوم ${data.date}`} heads={['الاسم', 'مكان العمل', 'الدخول', 'الخروج', 'الحالة', 'ساعات العمل', 'التأخير (دقيقة)']} rows={() => rows.map((r) => [r.fullName, r.place ?? '', r.checkIn ?? '', r.checkOut ?? '', DAY_STATE[r.state][0], hm(r.workedMinutes), r.lateMinutes])} />}
          {manage && <><input ref={input} type="file" hidden accept=".xlsx,.xls,.csv" onChange={(e) => void load(e.target.files?.[0])} /><Button variant="outlined" onClick={() => input.current?.click()}>استيراد من ملف البصمة</Button><Button variant="outlined" color="warning" onClick={() => void mark()}>تسجيل غياب الباقين</Button><Button variant="contained" disabled={!changed} onClick={() => void save()}>حفظ{changed ? ` (${changed})` : ''}</Button></>}</Bar>
        {manage && <Note>ملف الاستيراد: Excel أو CSV فيه أعمدة رقم الموظف (أو رقم البصمة) والتاريخ، ثم الدخول والخروج أو عمود الوقت. أول بصمة دخول وآخرها خروج، والمسجَّل يدوياً لا يُستبدل.</Note>}
        {report && <Alert inline severity="warning" onClose={() => setReport(null)}>{report.unknown.length > 0 && <Box>أرقام غير معروفة: {joinList(report.unknown)}. أضف رقم البصمة في ملف الموظف ثم أعد الاستيراد.</Box>}{report.errors.map((e) => <Box key={e}>{e}</Box>)}</Alert>}
        {data?.holiday && <Alert inline severity="info">هذا اليوم عطلة رسمية.</Alert>}
        {data && <Info items={[['حضور', n('PRESENT', 'LATE', 'EARLY', 'LATE_EARLY', 'INCOMPLETE')], ['تأخير', n('LATE', 'LATE_EARLY')], ['غياب', n('ABSENT', 'EXCUSED')], ['إجازة', n('LEAVE')]]} />}
      </Block>
      <Block>
        {!data && !err ? <Busy /> : <Grid heads={['الاسم', 'نظام الدوام', 'الدخول', 'الخروج', 'غائب', 'بعذر', 'الحالة', 'ساعات العمل', 'التأخير', 'ملاحظة', 'المصدر']} count={rows.length} empty="لا يوجد موظفون بهذه الشروط.">
          {rows.map((r) => { const d = cur(r); return (
            <tr key={r.employeeId} style={draft[r.employeeId] ? { background: '#FFF9EC' } : undefined}><td><b>{r.fullName}</b><Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>{r.place ?? r.number}</Box></td><td>{r.schedule ?? '—'}</td>
              <td>{manage ? <DateInput type="time" label="" value={d.checkIn} width={145} onChange={(v) => edit(r, { checkIn: v })} /> : r.checkIn ?? '—'}</td><td>{manage ? <DateInput type="time" label="" value={d.checkOut} width={145} onChange={(v) => edit(r, { checkOut: v })} /> : r.checkOut ?? '—'}</td>
              <td><Checkbox size="small" disabled={!manage} checked={d.absent} onChange={(e) => edit(r, { absent: e.target.checked })} slotProps={{ input: { 'aria-label': `غياب ${r.fullName}` } }} /></td><td><Checkbox size="small" disabled={!manage || !d.absent} checked={d.excused} onChange={(e) => edit(r, { excused: e.target.checked })} slotProps={{ input: { 'aria-label': `غياب بعذر ${r.fullName}` } }} /></td>
              <td>{draft[r.employeeId] ? 'غير محفوظ' : <Tag of={r.state} map={DAY_STATE} />}</td><td>{hm(r.workedMinutes)}</td><td>{r.lateMinutes ? `${r.lateMinutes} د` : '—'}</td><td>{manage ? <TextField size="small" value={d.note} onChange={(e) => edit(r, { note: e.target.value })} sx={{ width: 140 }} slotProps={{ htmlInput: { 'aria-label': `ملاحظة ${r.fullName}` } }} /> : r.note ?? ''}</td><td>{r.source ? SOURCE[r.source] ?? '' : '—'}</td></tr>
          ); })}
        </Grid>}
      </Block>
    </Box>
  );
}

export function DaysGrid({ days }: { days: DayCell[] }) {
  return <Grid heads={['اليوم', 'الدخول', 'الخروج', 'الحالة', 'ساعات العمل', 'التأخير', 'خروج مبكر', 'إضافي', 'ملاحظة']} count={days.length}>{days.map((d) => <tr key={d.date}><td>{WEEK[new Date(`${d.date}T00:00:00Z`).getUTCDay()]} {d.date}</td><td>{d.checkIn ?? '—'}</td><td>{d.checkOut ?? '—'}</td><td><Tag of={d.state} map={DAY_STATE} /></td><td>{hm(d.workedMinutes)}</td><td>{hm(d.lateMinutes)}</td><td>{hm(d.earlyMinutes)}</td><td>{hm(d.extraMinutes)}</td><td>{d.note ?? ''}</td></tr>)}</Grid>;
}
export const MonthInfo = ({ r }: { r: MonthRow }) => <Info items={[['أيام الحضور', r.present], ['أيام التأخير', `${r.late}${r.lateMinutes ? ` (${r.lateMinutes} دقيقة)` : ''}`], ['أيام الغياب', `${r.absent}${r.excused ? ` + ${r.excused} بعذر` : ''}`], ['أيام الإجازة', r.leave], ['ساعات العمل', hh(r.workedHours)], ['الساعات المطلوبة', hh(r.requiredHours)], ['ساعات إضافية', hh(r.extraHours)], ['أيام بلا تسجيل', r.missing]]} />;

export function AttendanceMonth({ o }: { o: HrOptions }) {
  const [month, setMonth] = useState(localDay().slice(0, 7)); const [f, setF] = useState(EMPTY); const [open, setOpen] = useState<MonthRow | null>(null);
  const { data, err } = useGet<{ month: string; rows: MonthRow[] }>(month ? `/attendance/month${query({ month, ...f })}` : null); const one = useGet<{ row: MonthRow | null }>(open && month ? `/attendance/employee/${open.employeeId}${query({ month })}` : null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => (x[k] === v ? x : { ...x, [k]: v }));
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {err && <Alert severity="error">{err}</Alert>}
      <Block><Bar><DateInput type="month" label="الشهر" value={month} onChange={setMonth} /><Filters o={o} f={f} set={set} /><Box sx={{ flex: 1 }} />{data && <Export title={`ملخص الدوام — ${data.month}`} heads={['الاسم', 'حضور', 'تأخير', 'دقائق التأخير', 'غياب', 'بعذر', 'إجازة', 'بلا تسجيل', 'ساعات العمل', 'المطلوبة', 'إضافي']} rows={() => data.rows.map((r) => [r.fullName, r.present, r.late, r.lateMinutes, r.absent, r.excused, r.leave, r.missing, hh(r.workedHours), hh(r.requiredHours), hh(r.extraHours)])} />}</Bar></Block>
      {open && <Block title={`دوام ${open.fullName} — ${month}`} action={<Button size="small" onClick={() => setOpen(null)}>إغلاق</Button>}>{one.data?.row ? <><MonthInfo r={one.data.row} /><DaysGrid days={one.data.row.days ?? []} /></> : <Busy />}</Block>}
      <Block>{!data && !err ? <Busy /> : <Grid heads={['الاسم', 'حضور', 'تأخير', 'غياب', 'بعذر', 'إجازة', 'بلا تسجيل', 'ساعات العمل', 'المطلوبة', 'إضافي', '']} count={data?.rows.length ?? 0} empty="لا يوجد موظفون بهذه الشروط.">
        {data?.rows.map((r) => <tr key={r.employeeId}><td><b>{r.fullName}</b></td><td>{r.present}</td><td>{r.late ? `${r.late} (${r.lateMinutes} د)` : 0}</td><td>{r.absent}</td><td>{r.excused}</td><td>{r.leave}</td><td>{r.missing}</td><td>{hh(r.workedHours)}</td><td>{hh(r.requiredHours)}</td><td>{hh(r.extraHours)}</td><td><Button size="small" onClick={() => { setOpen(r); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>الأيام</Button></td></tr>)}
      </Grid>}</Block>
    </Box>
  );
}
