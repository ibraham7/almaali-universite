import { useState } from 'react';
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { apiClient } from '../../api/client';
import { AsyncPick, Bar, Block, Busy, DateInput, FormDialog, Grid, Note, Pager, Pick, Search, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { amountText, CATEGORY, query, send, useGet, WEEK, type AuditView, type HolidayList, type HrOptions, type LeaveType, type Lookup, type Schedule, type Values } from './hrApi';
import { AuditRows } from './EmployeeProfile';

/* ---------- القوائم ---------- */
export function ListsTab({ o, onChanged }: { o: HrOptions; onChanged: () => void }) {
  const [kind, setKind] = useState(o.kinds[0]?.kind ?? ''); const [form, setForm] = useState<{ row?: Lookup } | null>(null); const fb = useFeedback(); const def = o.kinds.find((k) => k.kind === kind)!; const rows = o.lookups.filter((l) => l.kind === kind);
  const fields: Field[] = [{ key: 'nameAr', label: 'الاسم', full: true }, ...def.meta.map((m): Field => (m.options ? { key: m.key, label: m.label, type: 'select', options: Object.entries(m.options), none: null } : m.bool ? { key: m.key, label: m.label, type: 'bool' } : { key: m.key, label: m.label, type: 'number' })), { key: 'isActive', label: 'فعّال (يظهر للاختيار)', type: 'bool' }];
  const show = (l: Lookup) => def.meta.map((m) => { const v = l.meta[m.key]; return m.options ? m.options[String(v)] ?? '—' : m.bool ? (v ? m.label : `لا ${m.label}`) : v === null || v === undefined ? '—' : String(v); });
  const act = async (fn: () => Promise<unknown>, done: string) => { if (await fb.run(fn, done)) onChanged(); };
  return (
    <Block>
      {fb.node}
      <Bar><Pick label="القائمة" value={kind} onChange={setKind} all={null} width={260} options={o.kinds.map((k) => [k.kind, k.label])} /><Box sx={{ flex: 1 }} /><Button variant="contained" onClick={() => setForm({})}>إضافة {def.one}</Button></Bar>
      <Note>القيمة المستخدمة في ملفات قائمة لا تُحذف، ويمكن تعطيلها فلا تظهر للاختيار وتبقى في الملفات السابقة.</Note>
      <Grid heads={['الاسم', ...def.meta.map((m) => m.label), 'الوضع', '']} count={rows.length} empty="القائمة فارغة.">
        {rows.map((l) => <tr key={l.id}><td><b>{l.nameAr}</b></td>{show(l).map((x, i) => <td key={i}>{x}</td>)}<td><Chip size="small" label={l.isActive ? 'فعّال' : 'معطّل'} color={l.isActive ? 'success' : 'default'} /></td><td><Button size="small" onClick={() => setForm({ row: l })}>تعديل</Button><Button size="small" color="error" onClick={() => { if (window.confirm(`حذف «${l.nameAr}»؟`)) void act(() => send('delete', `/settings/lookups/${l.id}`), 'حُذف.'); }}>حذف</Button></td></tr>)}
      </Grid>
      {form && <FormDialog title={form.row ? `تعديل ${form.row.nameAr}` : `إضافة ${def.one}`} fields={fields} initial={{ isActive: true, ...form.row?.meta, ...(form.row ? { nameAr: form.row.nameAr, isActive: form.row.isActive } : Object.fromEntries(def.meta.map((m) => [m.key, m.options ? Object.keys(m.options)[0] : m.bool ? true : '']))) }} onClose={() => setForm(null)}
        onSave={async (v) => { const { nameAr, isActive, ...meta } = v; await send(form.row ? 'put' : 'post', `/settings/lookups${form.row ? `/${form.row.id}` : ''}`, { kind, nameAr, isActive, meta }); onChanged(); }} />}
    </Block>
  );
}

/* ---------- أنواع الإجازات ---------- */
const BASIC: Array<[string, string]> = [['MANAGER', 'المدير المباشر'], ['HR', 'الموارد البشرية'], ['DIRECTOR', 'الإدارة']];
export function LeaveTypesTab({ onChanged }: { onChanged: () => void }) {
  const { data, err, reload } = useGet<LeaveType[]>('/settings/leave-types'); const [edit, setEdit] = useState<LeaveType | 'new' | null>(null);
  return (
    <Block>
      {err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Note>لكل نوع رصيده وشروطه ومن يعتمده بالترتيب.</Note><Box sx={{ flex: 1 }} /><Button variant="contained" onClick={() => setEdit('new')}>إضافة نوع</Button></Bar>
      {!data && !err ? <Busy /> : <Grid heads={['النوع', 'الرصيد السنوي', 'الشروط', 'الأجر', 'مسار الاعتماد', 'الوضع', '']} count={data?.length ?? 0}>
        {data?.map((t) => <tr key={t.id}><td><b>{t.nameAr}</b></td><td>{t.annualBalance === null ? 'بلا حد' : amountText(t.annualBalance, t.unit)}{t.maxCarryOver ? <Box sx={{ fontSize: 11.5 }}>يُرحَّل حتى {t.maxCarryOver}</Box> : null}</td>
          <td>{[t.category && `للكادر ال${CATEGORY[t.category]}`, t.gender && (t.gender === 'FEMALE' ? 'للموظفات' : 'للموظفين الذكور'), t.minServiceMonths ? `بعد ${t.minServiceMonths} شهر خدمة` : null, t.maxPerRequest ? `حتى ${amountText(t.maxPerRequest, t.unit)} للطلب` : null, t.maxTimesPerYear ? `${t.maxTimesPerYear} مرات بالسنة` : null, t.requiresAttachment && 'تتطلب مرفقاً', t.countHolidays && 'تشمل العطل'].filter(Boolean).join('، ') || '—'}</td>
          <td>{t.payPercent}%</td><td>{t.path.map((p) => p.label).join(' ← ')}</td><td><Chip size="small" label={t.isActive ? 'فعّال' : 'معطّل'} color={t.isActive ? 'success' : 'default'} /></td><td><Button size="small" onClick={() => setEdit(t)}>تعديل</Button></td></tr>)}
      </Grid>}
      {edit && <LeaveTypeDialog row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { reload(); onChanged(); }} />}
    </Block>
  );
}
function LeaveTypeDialog({ row, onClose, onSaved }: { row: LeaveType | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<Values>(row ? { ...row } : { unit: 'DAY', payPercent: 100, maxCarryOver: 0, minServiceMonths: 0, isActive: true }); const [path, setPath] = useState<Array<{ key: string; label: string }>>(row?.path ?? [{ key: 'MANAGER', label: 'المدير المباشر' }, { key: 'HR', label: 'الموارد البشرية' }]); const [err, setErr] = useState('');
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x })); const add = (s: { key: string; label: string }) => setPath((p) => (p.some((x) => x.key === s.key) ? p : [...p, s])); const move = (i: number) => setPath((p) => { const n = [...p]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; });
  const num = (k: string, label: string, help?: string) => <TextField size="small" type="number" label={label} helperText={help} value={v[k] ?? ''} onChange={(e) => set(k, e.target.value)} />; const bool = (k: string, label: string) => <FormControlLabel control={<Checkbox checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} />} label={label} />;
  const save = async () => { try { await send(row ? 'put' : 'post', `/settings/leave-types${row ? `/${row.id}` : ''}`, { ...v, approvalPath: path.map((p) => p.key) }); onSaved(); onClose(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>{row ? `تعديل ${row.nameAr}` : 'نوع إجازة جديد'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '10px !important' }}>
        <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
          <TextField size="small" label="اسم النوع" value={v.nameAr ?? ''} onChange={(e) => set('nameAr', e.target.value)} /><Pick label="تُحسب بـ" value={String(v.unit)} onChange={(x) => set('unit', x)} all={null} options={[['DAY', 'الأيام'], ['HOUR', 'الساعات (إذن)']]} />
          {num('annualBalance', 'الرصيد السنوي', 'فارغ = بلا حد')}{num('maxPerRequest', 'أقصى مدة للطلب الواحد')}{num('maxTimesPerYear', 'أقصى عدد مرات بالسنة')}{num('minServiceMonths', 'أشهر الخدمة المطلوبة قبل الاستحقاق')}{num('maxCarryOver', 'ما يُرحَّل للسنة التالية كحد أقصى')}{num('payPercent', 'نسبة الأجر خلالها %', '100 = مدفوعة، 0 = بلا راتب')}
          <Pick label="لمن" value={String(v.category ?? '')} onChange={(x) => set('category', x || null)} all="كل الكادر" options={Object.entries(CATEGORY).map(([k, l]) => [k, `الكادر ال${l}`])} /><Pick label="الجنس" value={String(v.gender ?? '')} onChange={(x) => set('gender', x || null)} all="الجميع" options={[['FEMALE', 'للموظفات'], ['MALE', 'للموظفين الذكور']]} />
        </Box>
        <Bar>{bool('requiresAttachment', 'تتطلب مرفقاً')}{bool('countHolidays', 'تُحتسب العطل ضمن المدة')}{bool('isActive', 'فعّال')}</Bar>
        <TextField size="small" label="شروط تظهر للموظف" multiline minRows={2} value={v.conditions ?? ''} onChange={(e) => set('conditions', e.target.value)} />
        <Box><Typography sx={{ fontWeight: 800, fontSize: 14, mb: 1 }}>من يعتمد الطلب بالترتيب</Typography>
          {path.map((p, i) => <Bar key={p.key}><Typography sx={{ fontSize: 14, minWidth: 200 }}>{i + 1}. {p.label}</Typography><Button size="small" disabled={!i} onClick={() => move(i)}>تقديم</Button><Button size="small" color="error" onClick={() => setPath((x) => x.filter((_, k) => k !== i))}>إزالة</Button></Bar>)}
          <Bar>{BASIC.filter(([k]) => !path.some((p) => p.key === k)).map(([key, label]) => <Button key={key} size="small" variant="outlined" onClick={() => add({ key, label })}>+ {label}</Button>)}<Box sx={{ minWidth: 240 }}><AsyncPick key={path.length} label="أو شخص محدد" min={2} value={null} onChange={(h) => { if (h) add({ key: `USER:${h.id}`, label: h.name }); }} find={async (q) => (await apiClient.get<Array<{ id: string; name: string }>>(`/hr/settings/approvers${query({ q })}`)).data} /></Box></Bar>
        </Box>
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
    </Dialog>
  );
}

/* ---------- أنظمة الدوام والعطل ---------- */
export function SchedulesTab({ o, onChanged }: { o: HrOptions; onChanged: () => void }) {
  const { data, err, reload } = useGet<Schedule[]>('/settings/schedules'); const hol = useGet<HolidayList>('/settings/holidays'); const [edit, setEdit] = useState<Schedule | 'new' | null>(null); const [adding, setAdding] = useState(false); const fb = useFeedback();
  const who = (s: Schedule) => (s.appliesTo.length ? s.appliesTo.map((x) => (CATEGORY[x] ? `الكادر ال${CATEGORY[x]}` : o.lookups.find((l) => l.id === x)?.nameAr ?? '')).filter(Boolean).join('، ') : s.isDefault ? 'كل من لا نظام خاصاً له' : 'من يُحدَّد له في ملفه');
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block title="أنظمة الدوام" action={<Button variant="contained" onClick={() => setEdit('new')}>إضافة نظام</Button>}>
        {!data && !err ? <Busy /> : <Grid heads={['النظام', 'أيام وساعات العمل', 'السماح', 'يشمل', 'الوضع', '']} count={data?.length ?? 0}>
          {data?.map((s) => <tr key={s.id}><td><b>{s.nameAr}</b> {s.isDefault && <Chip size="small" color="info" label="الافتراضي" />}</td><td>{s.days.map((d) => <Box key={d.day}>{WEEK[d.day]}: {d.start} – {d.end}</Box>)}</td><td>{s.graceMinutes} دقيقة</td><td>{who(s)}{s._count.employees ? ` + ${s._count.employees} محدد بملفه` : ''}</td><td>{s.isActive ? 'فعّال' : 'معطّل'}</td><td><Button size="small" onClick={() => setEdit(s)}>تعديل</Button></td></tr>)}
        </Grid>}
      </Block>
      <Block title="العطل الرسمية" action={<Button variant="contained" onClick={() => setAdding(true)}>إضافة عطلة</Button>}>
        <Note>العطل المسجّلة في التقويم الأكاديمي على مستوى الجامعة تُحتسب هنا تلقائياً.</Note>
        {hol.data && <Grid heads={['العطلة', 'من', 'إلى', 'المصدر', '']} count={hol.data.own.length + hol.data.calendar.length} empty="لا توجد عطل.">
          {hol.data.own.map((h) => <tr key={h.id}><td>{h.nameAr}</td><td>{h.from}</td><td>{h.to}</td><td>الموارد البشرية</td><td><Button size="small" color="error" onClick={() => { if (window.confirm(`حذف «${h.nameAr}»؟`)) void fb.run(() => send('delete', `/settings/holidays/${h.id}`), 'حُذفت العطلة.').then(hol.reload); }}>حذف</Button></td></tr>)}
          {hol.data.calendar.map((h) => <tr key={h.id}><td>{h.nameAr}</td><td>{h.from}</td><td>{h.to}</td><td>التقويم الأكاديمي</td><td /></tr>)}
        </Grid>}
      </Block>
      {adding && <FormDialog title="عطلة رسمية" fields={[{ key: 'nameAr', label: 'الاسم', full: true }, { key: 'from', label: 'من', type: 'date' }, { key: 'to', label: 'إلى', type: 'date', help: 'فارغ = يوم واحد' }]} initial={{}} onClose={() => setAdding(false)} onSave={async (v) => { await send('post', '/settings/holidays', v); hol.reload(); }} />}
      {edit && <ScheduleDialog o={o} row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { reload(); onChanged(); }} />}
    </Box>
  );
}
function ScheduleDialog({ o, row, onClose, onSaved }: { o: HrOptions; row: Schedule | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ nameAr: row?.nameAr ?? '', graceMinutes: String(row?.graceMinutes ?? 15), isDefault: row?.isDefault ?? false, isActive: row?.isActive ?? true }); const [days, setDays] = useState(row?.days ?? [0, 1, 2, 3, 4].map((day) => ({ day, start: '08:00', end: '15:00' }))); const [to, setTo] = useState<string[]>(row?.appliesTo ?? []); const [err, setErr] = useState('');
  const groups: Array<[string, string]> = [...Object.entries(o.categories), ...o.lookups.filter((l) => l.kind === 'CLASSIFICATION' && l.isActive).map((l): [string, string] => [l.id, l.nameAr])];
  const save = async () => { try { await send(row ? 'put' : 'post', `/settings/schedules${row ? `/${row.id}` : ''}`, { ...v, days, appliesTo: to }); onSaved(); onClose(); } catch (e) { setErr(accessError(e)); } };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{row ? `تعديل ${row.nameAr}` : 'نظام دوام جديد'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '10px !important' }}>
        <Bar><TextField size="small" label="اسم النظام" value={v.nameAr} onChange={(e) => setV({ ...v, nameAr: e.target.value })} /><TextField size="small" type="number" label="دقائق السماح بالتأخير" value={v.graceMinutes} onChange={(e) => setV({ ...v, graceMinutes: e.target.value })} /></Bar>
        {WEEK.map((name, day) => { const d = days.find((x) => x.day === day); const set = (p: Partial<{ start: string; end: string }>) => setDays((l) => l.map((x) => (x.day === day ? { ...x, ...p } : x))); return <Bar key={day}><FormControlLabel sx={{ minWidth: 110 }} control={<Checkbox checked={Boolean(d)} onChange={(e) => setDays((l) => (e.target.checked ? [...l, { day, start: '08:00', end: '15:00' }] : l.filter((x) => x.day !== day)))} />} label={name} />{d && <><DateInput type="time" label="من" value={d.start} onChange={(x) => set({ start: x })} width={145} /><DateInput type="time" label="إلى" value={d.end} onChange={(x) => set({ end: x })} width={145} /></>}</Bar>; })}
        <Typography sx={{ fontWeight: 800, fontSize: 14 }}>يشمل تلقائياً</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>{groups.map(([k, l]) => <Chip key={k} label={l} color={to.includes(k) ? 'primary' : 'default'} variant={to.includes(k) ? 'filled' : 'outlined'} onClick={() => setTo((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))} />)}</Box>
        <Bar><FormControlLabel control={<Checkbox checked={v.isDefault} onChange={(e) => setV({ ...v, isDefault: e.target.checked })} />} label="النظام الافتراضي" /><FormControlLabel control={<Checkbox checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} />} label="فعّال" /></Bar>
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>إلغاء</Button><Button variant="contained" onClick={() => void save()}>حفظ</Button></DialogActions>
    </Dialog>
  );
}

/* ---------- سجل التعديلات ---------- */
export function AuditTab() {
  const [f, setF] = useState({ search: '', from: '', to: '' }); const [page, setPage] = useState(1); const { data, err } = useGet<AuditView>(`/audit${query({ ...f, page })}`); const set = (k: keyof typeof f) => (v: string) => { setF((x) => (x[k] === v ? x : { ...x, [k]: v })); setPage(1); };
  return <Block>{err && <Alert inline severity="error">{err}</Alert>}<Bar><Search onChange={set('search')} label="بحث باسم الموظف أو المنفّذ أو العملية" /><DateInput label="من" value={f.from} onChange={set('from')} /><DateInput label="إلى" value={f.to} onChange={set('to')} /></Bar><Note>كل تعديل على بيانات الموارد البشرية: من قام به ومتى وماذا تغيّر. السجل للاطلاع ولا يُعدَّل. تعديلات الرواتب تظهر لمن يملك صلاحية الرواتب فقط.</Note>{!data && !err ? <Busy /> : data && <><AuditRows rows={data.rows} /><Pager page={data.page} pages={data.pages} total={data.total} onChange={setPage} /></>}</Block>;
}
