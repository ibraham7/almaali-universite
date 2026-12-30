import { tr } from './i18n';
import { joinList, tc, ARROW, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { apiClient } from '../../api/client';
import { AsyncPick, Bar, Block, Busy, DateInput, FormDialog, Grid, Note, Pick, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { amountText, CATEGORY, query, send, useGet, WEEK, type HolidayList, type HrOptions, type LeaveType, type Lookup, type Schedule, type Values } from './hrApi';

/* ---------- القوائم ---------- */
export function ListsTab({ o, onChanged }: { o: HrOptions; onChanged: () => void }) {
  const [kind, setKind] = useState(o.kinds[0]?.kind ?? ''); const [form, setForm] = useState<{ row?: Lookup } | null>(null); const fb = useFeedback(); const def = o.kinds.find((k) => k.kind === kind)!; const rows = o.lookups.filter((l) => l.kind === kind);
  const fields: Field[] = [{ key: 'nameAr', label: tr('name'), full: true }, ...def.meta.map((m): Field => (m.options ? { key: m.key, label: m.label, type: 'select', options: Object.entries(m.options), none: null } : m.bool ? { key: m.key, label: m.label, type: 'bool' } : { key: m.key, label: m.label, type: 'number' })), { key: 'isActive', label: tr('activeCanBeChosen'), type: 'bool' }];
  const show = (l: Lookup) => def.meta.map((m) => { const v = l.meta[m.key]; return m.options ? m.options[String(v)] ?? '—' : m.bool ? (v ? m.label : tr('thereAreNo', { label: m.label })) : v === null || v === undefined ? '—' : String(v); });
  const act = async (fn: () => Promise<unknown>, done: string) => { if (await fb.run(fn, done)) onChanged(); };
  return (
    <Block>
      {fb.node}
      <Bar><Pick label={tr('list')} value={kind} onChange={setKind} all={null} width={260} options={o.kinds.map((k) => [k.kind, k.label])} /><Box sx={{ flex: 1 }} /><Button variant="contained" onClick={() => setForm({})}>{tr('add2', { one: def.one })}</Button></Bar>
      <Note>{tr('aValueUsedInExistingFiles')}</Note>
      <Grid heads={[tr('name'), ...def.meta.map((m) => m.label), tr('state'), '']} count={rows.length} empty={tr('theListIsEmpty')}>
        {rows.map((l) => <tr key={l.id}><td><b>{tTerm(l.nameAr)}</b></td>{show(l).map((x, i) => <td key={i}>{x}</td>)}<td><Chip size="small" label={l.isActive ? tr('active2') : tr('disabled')} color={l.isActive ? 'success' : 'default'} /></td><td><Button size="small" onClick={() => setForm({ row: l })}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => { if (window.confirm(tr('delete3', { nameAr: tTerm(l.nameAr) }))) void act(() => send('delete', `/settings/lookups/${l.id}`), tr('deleted')); }}>{tc('delete')}</Button></td></tr>)}
      </Grid>
      {form && <FormDialog title={form.row ? tr('edit2', { nameAr: tTerm(form.row.nameAr) }) : tr('add2', { one: def.one })} fields={fields} initial={{ isActive: true, ...form.row?.meta, ...(form.row ? { nameAr: form.row.nameAr, isActive: form.row.isActive } : Object.fromEntries(def.meta.map((m) => [m.key, m.options ? Object.keys(m.options)[0] : m.bool ? true : '']))) }} onClose={() => setForm(null)}
        onSave={async (v) => { const { nameAr, isActive, ...meta } = v; await send(form.row ? 'put' : 'post', `/settings/lookups${form.row ? `/${form.row.id}` : ''}`, { kind, nameAr, isActive, meta }); onChanged(); }} />}
    </Block>
  );
}

/* ---------- أنواع الإجازات ---------- */
const BASIC: Array<[string, string]> = [['MANAGER', tr('directManager')], ['HR', tr('humanResources2')], ['DIRECTOR', tr('administration')]];
export function LeaveTypesTab({ onChanged }: { onChanged: () => void }) {
  const { data, err, reload } = useGet<LeaveType[]>('/settings/leave-types'); const [edit, setEdit] = useState<LeaveType | 'new' | null>(null);
  return (
    <Block>
      {err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Note>{tr('eachTypeHasItsBalanceConditions')}</Note><Box sx={{ flex: 1 }} /><Button variant="contained" onClick={() => setEdit('new')}>{tr('addAType')}</Button></Bar>
      {!data && !err ? <Busy /> : <Grid heads={[tr('type'), tr('yearlyBalance'), tr('conditions'), tr('pay'), tr('approvalPath'), tr('state'), '']} count={data?.length ?? 0}>
        {data?.map((t) => <tr key={t.id}><td><b>{tTerm(t.nameAr)}</b></td><td>{t.annualBalance === null ? tr('noLimit') : amountText(t.annualBalance, t.unit)}{t.maxCarryOver ? <Box sx={{ fontSize: 11.5 }}>{tr('carriesOverUpTo', { maxCarryOver: t.maxCarryOver })}</Box> : null}</td>
          <td>{joinList([t.category && tr('forStaff', { v0: CATEGORY[t.category] }), t.gender && (t.gender === 'FEMALE' ? tr('forFemaleEmployees') : tr('forMaleEmployees')), t.minServiceMonths ? tr('afterMonthsOfService', { minServiceMonths: t.minServiceMonths }) : null, t.maxPerRequest ? tr('upToPerRequest', { v0: amountText(t.maxPerRequest, t.unit) }) : null, t.maxTimesPerYear ? tr('timesAYear', { maxTimesPerYear: t.maxTimesPerYear }) : null, t.requiresAttachment && tr('needsAnAttachment'), t.countHolidays && tr('includesHolidays')].filter(Boolean)) || '—'}</td>
          <td>{t.payPercent}%</td><td>{t.path.map((p) => p.label).join(` ${ARROW} `)}</td><td><Chip size="small" label={t.isActive ? tr('active2') : tr('disabled')} color={t.isActive ? 'success' : 'default'} /></td><td><Button size="small" onClick={() => setEdit(t)}>{tr('edit')}</Button></td></tr>)}
      </Grid>}
      {edit && <LeaveTypeDialog row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { reload(); onChanged(); }} />}
    </Block>
  );
}
function LeaveTypeDialog({ row, onClose, onSaved }: { row: LeaveType | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<Values>(row ? { ...row } : { unit: 'DAY', payPercent: 100, maxCarryOver: 0, minServiceMonths: 0, isActive: true }); const [path, setPath] = useState<Array<{ key: string; label: string }>>(row?.path ?? [{ key: 'MANAGER', label: tr('directManager') }, { key: 'HR', label: tr('humanResources2') }]); const [err, setErr] = useState('');
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x })); const add = (s: { key: string; label: string }) => setPath((p) => (p.some((x) => x.key === s.key) ? p : [...p, s])); const move = (i: number) => setPath((p) => { const n = [...p]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; });
  const num = (k: string, label: string, help?: string) => <TextField size="small" type="number" label={label} helperText={help} value={v[k] ?? ''} onChange={(e) => set(k, e.target.value)} />; const bool = (k: string, label: string) => <FormControlLabel control={<Checkbox checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} />} label={label} />;
  const save = async () => { try { await send(row ? 'put' : 'post', `/settings/leave-types${row ? `/${row.id}` : ''}`, { ...v, approvalPath: path.map((p) => p.key) }); onSaved(); onClose(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>{row ? tr('edit2', { nameAr: tTerm(row.nameAr) }) : tr('newLeaveType')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '10px !important' }}>
        <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
          <TextField size="small" label={tr('typeName')} value={v.nameAr ?? ''} onChange={(e) => set('nameAr', e.target.value)} /><Pick label={tr('countedIn')} value={String(v.unit)} onChange={(x) => set('unit', x)} all={null} options={[['DAY', tr('days')], ['HOUR', tr('hoursPermit')]]} />
          {num('annualBalance', tr('yearlyBalance'), tr('emptyNoLimit'))}{num('maxPerRequest', tr('longestDurationForOneRequest'))}{num('maxTimesPerYear', tr('maximumTimesAYear'))}{num('minServiceMonths', tr('monthsOfServiceRequiredFirst'))}{num('maxCarryOver', tr('maximumCarriedOverToTheNext'))}{num('payPercent', tr('payPercentageDuringIt'), tr('n100Paid0Unpaid'))}
          <Pick label={tr('for')} value={String(v.category ?? '')} onChange={(x) => set('category', x || null)} all={tr('allStaff')} options={Object.entries(CATEGORY).map(([k, l]) => [k, tr('staff', { l })])} /><Pick label={tr('gender')} value={String(v.gender ?? '')} onChange={(x) => set('gender', x || null)} all={tr('everyone')} options={[['FEMALE', tr('forFemaleEmployees')], ['MALE', tr('forMaleEmployees')]]} />
        </Box>
        <Bar>{bool('requiresAttachment', tr('needsAnAttachment'))}{bool('countHolidays', tr('holidaysCountInTheDuration'))}{bool('isActive', tr('active2'))}</Bar>
        <TextField size="small" label={tr('conditionsShownToTheEmployee')} multiline minRows={2} value={v.conditions ?? ''} onChange={(e) => set('conditions', e.target.value)} />
        <Box><Typography sx={{ fontWeight: 800, fontSize: 14, mb: 1 }}>{tr('whoApprovesTheRequestInOrder')}</Typography>
          {path.map((p, i) => <Bar key={p.key}><Typography sx={{ fontSize: 14, minWidth: 200 }}>{i + 1}. {p.label}</Typography><Button size="small" disabled={!i} onClick={() => move(i)}>{tr('submit')}</Button><Button size="small" color="error" onClick={() => setPath((x) => x.filter((_, k) => k !== i))}>{tr('remove')}</Button></Bar>)}
          <Bar>{BASIC.filter(([k]) => !path.some((p) => p.key === k)).map(([key, label]) => <Button key={key} size="small" variant="outlined" onClick={() => add({ key, label })}>+ {label}</Button>)}<Box sx={{ minWidth: 240 }}><AsyncPick key={path.length} label={tr('orASpecificPerson')} min={2} value={null} onChange={(h) => { if (h) add({ key: `USER:${h.id}`, label: h.name }); }} find={async (q) => (await apiClient.get<Array<{ id: string; name: string }>>(`/hr/settings/approvers${query({ q })}`)).data} /></Box></Bar>
        </Box>
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()}>{tc('save')}</Button></DialogActions>
    </Dialog>
  );
}

/* ---------- أنظمة الدوام والعطل ---------- */
export function SchedulesTab({ o, onChanged }: { o: HrOptions; onChanged: () => void }) {
  const { data, err, reload } = useGet<Schedule[]>('/settings/schedules'); const hol = useGet<HolidayList>('/settings/holidays'); const [edit, setEdit] = useState<Schedule | 'new' | null>(null); const [adding, setAdding] = useState(false); const fb = useFeedback();
  const who = (s: Schedule) => (s.appliesTo.length ? joinList(s.appliesTo.map((x) => (CATEGORY[x] ? tr('staff2', { v0: CATEGORY[x] }) : o.lookups.find((l) => l.id === x)?.nameAr ?? '')).filter(Boolean)) : s.isDefault ? tr('everyoneWithoutTheirOwnSchedule') : tr('peopleItIsSetForIn'));
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block title={tr('workingHoursSchedules')} action={<Button variant="contained" onClick={() => setEdit('new')}>{tr('addASchedule')}</Button>}>
        {!data && !err ? <Busy /> : <Grid heads={[tr('schedule'), tr('workingDaysAndHours'), tr('allowedDelay'), tr('appliesTo'), tr('state'), '']} count={data?.length ?? 0}>
          {data?.map((s) => <tr key={s.id}><td><b>{tTerm(s.nameAr)}</b> {s.isDefault && <Chip size="small" color="info" label={tr('default')} />}</td><td>{s.days.map((d) => <Box key={d.day}>{WEEK[d.day]}: {d.start} – {d.end}</Box>)}</td><td>{tr('minute', { count: s.graceMinutes })}</td><td>{who(s)}{s._count.employees ? ` ${tr('setInTheirFile', { employees: s._count.employees })}` : ''}</td><td>{s.isActive ? tr('active2') : tr('disabled')}</td><td><Button size="small" onClick={() => setEdit(s)}>{tr('edit')}</Button></td></tr>)}
        </Grid>}
      </Block>
      <Block title={tr('publicHolidays')} action={<Button variant="contained" onClick={() => setAdding(true)}>{tr('addAHoliday')}</Button>}>
        <Note>{tr('universityWideHolidaysRecordedInThe')}</Note>
        {hol.data && <Grid heads={[tr('holiday'), tr('from'), tr('to'), tr('source'), '']} count={hol.data.own.length + hol.data.calendar.length} empty={tr('thereAreNoHolidays')}>
          {hol.data.own.map((h) => <tr key={h.id}><td>{tTerm(h.nameAr)}</td><td>{h.from}</td><td>{h.to}</td><td>{tr('humanResources2')}</td><td><Button size="small" color="error" onClick={() => { if (window.confirm(tr('delete3', { nameAr: tTerm(h.nameAr) }))) void fb.run(() => send('delete', `/settings/holidays/${h.id}`), tr('theHolidayWasDeleted')).then(hol.reload); }}>{tc('delete')}</Button></td></tr>)}
          {hol.data.calendar.map((h) => <tr key={h.id}><td>{tTerm(h.nameAr)}</td><td>{h.from}</td><td>{h.to}</td><td>{tr('academicCalendar')}</td><td /></tr>)}
        </Grid>}
      </Block>
      {adding && <FormDialog title={tr('publicHoliday')} fields={[{ key: 'nameAr', label: tr('name'), full: true }, { key: 'from', label: tr('from'), type: 'date' }, { key: 'to', label: tr('to'), type: 'date', help: tr('emptyOneDay') }]} initial={{}} onClose={() => setAdding(false)} onSave={async (v) => { await send('post', '/settings/holidays', v); hol.reload(); }} />}
      {edit && <ScheduleDialog o={o} row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { reload(); onChanged(); }} />}
    </Box>
  );
}
function ScheduleDialog({ o, row, onClose, onSaved }: { o: HrOptions; row: Schedule | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ nameAr: row?.nameAr ?? '', graceMinutes: String(row?.graceMinutes ?? 15), isDefault: row?.isDefault ?? false, isActive: row?.isActive ?? true }); const [days, setDays] = useState(row?.days ?? [0, 1, 2, 3, 4].map((day) => ({ day, start: '08:00', end: '15:00' }))); const [to, setTo] = useState<string[]>(row?.appliesTo ?? []); const [err, setErr] = useState('');
  const groups: Array<[string, string]> = [...Object.entries(o.categories), ...o.lookups.filter((l) => l.kind === 'CLASSIFICATION' && l.isActive).map((l): [string, string] => [l.id, tTerm(l.nameAr)])];
  const save = async () => { try { await send(row ? 'put' : 'post', `/settings/schedules${row ? `/${row.id}` : ''}`, { ...v, days, appliesTo: to }); onSaved(); onClose(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{row ? tr('edit2', { nameAr: tTerm(row.nameAr) }) : tr('newWorkingHoursSchedule')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '10px !important' }}>
        <Bar><TextField size="small" label={tr('scheduleName')} value={v.nameAr} onChange={(e) => setV({ ...v, nameAr: e.target.value })} /><TextField size="small" type="number" label={tr('allowedLateMinutes')} value={v.graceMinutes} onChange={(e) => setV({ ...v, graceMinutes: e.target.value })} /></Bar>
        {WEEK.map((name, day) => { const d = days.find((x) => x.day === day); const set = (p: Partial<{ start: string; end: string }>) => setDays((l) => l.map((x) => (x.day === day ? { ...x, ...p } : x))); return <Bar key={day}><FormControlLabel sx={{ minWidth: 110 }} control={<Checkbox checked={Boolean(d)} onChange={(e) => setDays((l) => (e.target.checked ? [...l, { day, start: '08:00', end: '15:00' }] : l.filter((x) => x.day !== day)))} />} label={name} />{d && <><DateInput type="time" label={tr('from')} value={d.start} onChange={(x) => set({ start: x })} width={145} /><DateInput type="time" label={tr('to')} value={d.end} onChange={(x) => set({ end: x })} width={145} /></>}</Bar>; })}
        <Typography sx={{ fontWeight: 800, fontSize: 14 }}>{tr('appliesAutomaticallyTo')}</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>{groups.map(([k, l]) => <Chip key={k} label={l} color={to.includes(k) ? 'primary' : 'default'} variant={to.includes(k) ? 'filled' : 'outlined'} onClick={() => setTo((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))} />)}</Box>
        <Bar><FormControlLabel control={<Checkbox checked={v.isDefault} onChange={(e) => setV({ ...v, isDefault: e.target.checked })} />} label={tr('defaultSchedule')} /><FormControlLabel control={<Checkbox checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} />} label={tr('active2')} /></Bar>
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()}>{tc('save')}</Button></DialogActions>
    </Dialog>
  );
}
