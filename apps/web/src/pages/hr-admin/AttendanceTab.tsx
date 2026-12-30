import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useRef, useState } from 'react';
import { Box, Button, Checkbox, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, DateInput, Export, Grid, Info, Note, Pick, Search, Tag } from './HrKit';
import { useFeedback } from './useFeedback';
import { DAY_STATE, hh, hm, localDay, query, send, uploadTo, useGet, WEEK, type DayCell, type DayRow, type HrOptions, type MonthRow } from './hrApi';

type Draft = { checkIn: string; checkOut: string; absent: boolean; excused: boolean; note: string };
const SOURCE: Record<string, string> = { MANUAL: tr('manual'), IMPORT: tr('fromAFile'), DEVICE: tr('fromTheFingerprintDevice') };
const Filters = ({ o, f, set }: { o: HrOptions; f: Record<'category' | 'collegeId' | 'unitId' | 'search', string>; set: (k: 'category' | 'collegeId' | 'unitId' | 'search') => (v: string) => void }) => (
  <><Pick label={tr('category')} value={f.category} onChange={set('category')} options={Object.entries(o.categories)} /><Pick label={tr('college')} value={f.collegeId} onChange={set('collegeId')} options={o.colleges.map((c) => [c.id, tTerm(c.nameAr)])} /><Pick label={tr('administration')} value={f.unitId} onChange={set('unitId')} options={o.lookups.filter((l) => l.kind === 'UNIT').map((l) => [l.id, tTerm(l.nameAr)])} /><Search onChange={set('search')} /></>
);
const EMPTY = { category: '', collegeId: '', unitId: '', search: '' };

export function AttendanceDay({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [date, setDate] = useState(localDay()); const [f, setF] = useState(EMPTY); const [state, setState] = useState(''); const [draft, setDraft] = useState<Record<string, Draft>>({}); const fb = useFeedback(); const input = useRef<HTMLInputElement>(null); const [report, setReport] = useState<{ unknown: string[]; errors: string[] } | null>(null);
  const { data, err, reload } = useGet<{ date: string; holiday: boolean; rows: DayRow[] }>(date ? `/attendance/day${query({ date, ...f })}` : null); const manage = can('hr.attendance.manage'); const changed = Object.keys(draft).length;
  const guard = () => !changed || window.confirm(tr('youHaveUnsavedChangesDiscardThem'));
  const set = (k: keyof typeof f) => (v: string) => setF((x) => (x[k] === v ? x : { ...x, [k]: v }));
  const cur = (r: DayRow): Draft => draft[r.employeeId] ?? { checkIn: r.checkIn ?? '', checkOut: r.checkOut ?? '', absent: r.absent, excused: r.excused, note: r.note ?? '' };
  const edit = (r: DayRow, p: Partial<Draft>) => setDraft((d) => { const n = { ...cur(r), ...p }; if (p.absent) { n.checkIn = ''; n.checkOut = ''; } if (p.checkIn || p.checkOut) { n.absent = false; n.excused = false; } if (p.absent === false) n.excused = false; return { ...d, [r.employeeId]: n }; });
  const save = async () => { if (await fb.run(() => send('put', '/attendance/day', { date, rows: Object.entries(draft).map(([employeeId, d]) => ({ employeeId, ...d })) }), tr('theAttendanceWasSaved'))) { setDraft({}); reload(); } };
  const mark = async () => { if (!guard() || !window.confirm(tr('recordAnAbsenceForEveryoneWith', { date }))) return; await fb.run(async () => { const r = await send<{ count: number }>('post', '/attendance/mark-absent', { date }); fb.setOk(r.count ? tr('absenceRecordedForEmployee', { count: r.count }) : tr('thereIsNoOneToMark')); }); setDraft({}); reload(); };
  const load = async (file?: File) => { if (file) { setReport(null); await fb.run(async () => { const r = await uploadTo<{ saved: number; kept: number; unknown: string[]; errors: string[] }>('/attendance/import', file); fb.setOk(tr('i0RecordWasImported', { count: r.saved, v1: r.kept ? tr('andManualRecordsWereLeftAs', { kept: r.kept }) : '' })); setReport(r.unknown.length || r.errors.length ? r : null); }); reload(); } if (input.current) input.current.value = ''; };
  const rows = (data?.rows ?? []).filter((r) => !state || r.state === state); const n = (...s: string[]) => (data?.rows ?? []).filter((r) => s.includes(r.state)).length;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar><DateInput label={tr('day')} value={date} onChange={(v) => { if (guard()) { setDraft({}); setDate(v); } }} /><Filters o={o} f={f} set={set} /><Pick label={tr('status')} value={state} onChange={setState} options={Object.entries(DAY_STATE).map(([k, v]) => [k, v[0]])} /></Bar>
        <Bar><Box sx={{ flex: 1 }} />{data && <Export title={tr('attendanceOn', { date: data.date })} heads={[tr('name'), tr('workplace'), tr('timeIn'), tr('timeOut'), tr('status'), tr('workingHours'), tr('lateMinutes')]} rows={() => rows.map((r) => [r.fullName, r.place ?? '', r.checkIn ?? '', r.checkOut ?? '', DAY_STATE[r.state][0], hm(r.workedMinutes), r.lateMinutes])} />}
          {manage && <><input ref={input} type="file" hidden accept=".xlsx,.xls,.csv" onChange={(e) => void load(e.target.files?.[0])} /><Button variant="outlined" onClick={() => input.current?.click()}>{tr('importFromTheFingerprintFile')}</Button><Button variant="outlined" color="warning" onClick={() => void mark()}>{tr('markTheRestAsAbsent')}</Button><Button variant="contained" disabled={!changed} onClick={() => void save()}>{tr('save', { v0: changed ? ` (${changed})` : '' })}</Button></>}</Bar>
        {manage && <Note>{tr('importFileExcelOrCsvWith')}</Note>}
        {report && <Alert inline severity="warning" onClose={() => setReport(null)}>{report.unknown.length > 0 && <Box>{tr('unknownNumbersAddTheFingerprintNumber', { unknown: joinList(report.unknown) })}</Box>}{report.errors.map((e) => <Box key={e}>{e}</Box>)}</Alert>}
        {data?.holiday && <Alert inline severity="info">{tr('thisDayIsAPublicHoliday')}</Alert>}
        {data && <Info items={[[tr('attendance'), n('PRESENT', 'LATE', 'EARLY', 'LATE_EARLY', 'INCOMPLETE')], [tr('lateness'), n('LATE', 'LATE_EARLY')], [tr('absence'), n('ABSENT', 'EXCUSED')], [tr('leave'), n('LEAVE')]]} />}
      </Block>
      <Block>
        {!data && !err ? <Busy /> : <Grid heads={[tr('name'), tr('workingHoursSchedule'), tr('timeIn'), tr('timeOut'), tr('absent'), tr('excused'), tr('status'), tr('workingHours'), tr('late'), tr('note'), tr('source')]} count={rows.length} empty={tr('noEmployeesMatchTheseConditions')}>
          {rows.map((r) => { const d = cur(r); return (
            <tr key={r.employeeId} style={draft[r.employeeId] ? { background: '#FFF9EC' } : undefined}><td><b>{r.fullName}</b><Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>{r.place ?? r.number}</Box></td><td>{tTerm(r.schedule) ?? '—'}</td>
              <td>{manage ? <DateInput type="time" label="" value={d.checkIn} width={145} onChange={(v) => edit(r, { checkIn: v })} /> : r.checkIn ?? '—'}</td><td>{manage ? <DateInput type="time" label="" value={d.checkOut} width={145} onChange={(v) => edit(r, { checkOut: v })} /> : r.checkOut ?? '—'}</td>
              <td><Checkbox size="small" disabled={!manage} checked={d.absent} onChange={(e) => edit(r, { absent: e.target.checked })} slotProps={{ input: { 'aria-label': tr('absenceOf', { fullName: r.fullName }) } }} /></td><td><Checkbox size="small" disabled={!manage || !d.absent} checked={d.excused} onChange={(e) => edit(r, { excused: e.target.checked })} slotProps={{ input: { 'aria-label': tr('excusedAbsenceOf', { fullName: r.fullName }) } }} /></td>
              <td>{draft[r.employeeId] ? tr('notSaved') : <Tag of={r.state} map={DAY_STATE} />}</td><td>{hm(r.workedMinutes)}</td><td>{r.lateMinutes ? tr('min', { lateMinutes: r.lateMinutes }) : '—'}</td><td>{manage ? <TextField size="small" value={d.note} onChange={(e) => edit(r, { note: e.target.value })} sx={{ width: 140 }} slotProps={{ htmlInput: { 'aria-label': tr('noteOn', { fullName: r.fullName }) } }} /> : r.note ?? ''}</td><td>{r.source ? SOURCE[r.source] ?? '' : '—'}</td></tr>
          ); })}
        </Grid>}
      </Block>
    </Box>
  );
}

export function DaysGrid({ days }: { days: DayCell[] }) {
  return <Grid heads={[tr('day'), tr('timeIn'), tr('timeOut'), tr('status'), tr('workingHours'), tr('late'), tr('earlyLeave'), tr('overtime'), tr('note')]} count={days.length}>{days.map((d) => <tr key={d.date}><td>{WEEK[new Date(`${d.date}T00:00:00Z`).getUTCDay()]} {d.date}</td><td>{d.checkIn ?? '—'}</td><td>{d.checkOut ?? '—'}</td><td><Tag of={d.state} map={DAY_STATE} /></td><td>{hm(d.workedMinutes)}</td><td>{hm(d.lateMinutes)}</td><td>{hm(d.earlyMinutes)}</td><td>{hm(d.extraMinutes)}</td><td>{d.note ?? ''}</td></tr>)}</Grid>;
}
export const MonthInfo = ({ r }: { r: MonthRow }) => <Info items={[[tr('daysPresent'), r.present], [tr('daysLate'), `${r.late}${r.lateMinutes ? ` ${tr('minutes', { lateMinutes: r.lateMinutes })}` : ''}`], [tr('daysAbsent'), `${r.absent}${r.excused ? ` ${tr('excused2', { excused: r.excused })}` : ''}`], [tr('leaveDays'), r.leave], [tr('workingHours'), hh(r.workedHours)], [tr('requiredHours'), hh(r.requiredHours)], [tr('extraHours'), hh(r.extraHours)], [tr('daysNotRecorded'), r.missing]]} />;

export function AttendanceMonth({ o }: { o: HrOptions }) {
  const [month, setMonth] = useState(localDay().slice(0, 7)); const [f, setF] = useState(EMPTY); const [open, setOpen] = useState<MonthRow | null>(null);
  const { data, err } = useGet<{ month: string; rows: MonthRow[] }>(month ? `/attendance/month${query({ month, ...f })}` : null); const one = useGet<{ row: MonthRow | null }>(open && month ? `/attendance/employee/${open.employeeId}${query({ month })}` : null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => (x[k] === v ? x : { ...x, [k]: v }));
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {err && <Alert severity="error">{err}</Alert>}
      <Block><Bar><DateInput type="month" label={tr('month')} value={month} onChange={setMonth} /><Filters o={o} f={f} set={set} /><Box sx={{ flex: 1 }} />{data && <Export title={tr('attendanceSummary', { month: data.month })} heads={[tr('name'), tr('attendance'), tr('lateness'), tr('minutesLate'), tr('absence'), tr('excused'), tr('leave'), tr('notRecorded'), tr('workingHours'), tr('required'), tr('overtime')]} rows={() => data.rows.map((r) => [r.fullName, r.present, r.late, r.lateMinutes, r.absent, r.excused, r.leave, r.missing, hh(r.workedHours), hh(r.requiredHours), hh(r.extraHours)])} />}</Bar></Block>
      {open && <Block title={tr('attendanceOf', { fullName: open.fullName, month })} action={<Button size="small" onClick={() => setOpen(null)}>{tc('close')}</Button>}>{one.data?.row ? <><MonthInfo r={one.data.row} /><DaysGrid days={one.data.row.days ?? []} /></> : <Busy />}</Block>}
      <Block>{!data && !err ? <Busy /> : <Grid heads={[tr('name'), tr('attendance'), tr('lateness'), tr('absence'), tr('excused'), tr('leave'), tr('notRecorded'), tr('workingHours'), tr('required'), tr('overtime'), '']} count={data?.rows.length ?? 0} empty={tr('noEmployeesMatchTheseConditions')}>
        {data?.rows.map((r) => <tr key={r.employeeId}><td><b>{r.fullName}</b></td><td>{r.present}</td><td>{r.late ? tr('min2', { late: r.late, lateMinutes: r.lateMinutes }) : 0}</td><td>{r.absent}</td><td>{r.excused}</td><td>{r.leave}</td><td>{r.missing}</td><td>{hh(r.workedHours)}</td><td>{hh(r.requiredHours)}</td><td>{hh(r.extraHours)}</td><td><Button size="small" onClick={() => { setOpen(r); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{tr('days')}</Button></td></tr>)}
      </Grid>}</Block>
    </Box>
  );
}
