import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { AsyncPick, Bar, Block, Busy, DateInput, Export, FormDialog, Grid, HrFiles, Info, Note, Pick, Search, Tag } from './HrKit';
import { useFeedback } from './useFeedback';
import { amountText, LEAVE_STATUS, localDay, periodText, query, send, useGet, type BalanceRow, type HrOptions, type LeaveRow, type Values, findEmployees, type Hit } from './hrApi';

/* ---------- الأرصدة ---------- */
export function BalanceGrid({ rows, onEdit }: { rows: BalanceRow[]; onEdit?: (b: BalanceRow) => void }) {
  return (
    <Grid heads={['نوع الإجازة', 'الممنوح', 'المرحَّل', 'المستهلك', 'قيد الاعتماد', 'المتبقي', ...(onEdit ? [''] : [])]} count={rows.length} empty="لا توجد أنواع إجازات متاحة.">
      {rows.map((b) => <tr key={b.typeId}><td>{b.type}</td><td>{b.granted === null ? 'بلا حد' : amountText(b.granted, b.unit)}{b.custom ? ' (خاص به)' : ''}</td><td>{b.carried || '—'}</td><td>{b.taken || '—'}</td><td>{b.pending || '—'}</td><td><b>{b.remaining === null ? 'بلا حد' : amountText(b.remaining, b.unit)}</b></td>{onEdit && <td><Button size="small" onClick={() => onEdit(b)}>تعديل الرصيد</Button></td>}</tr>)}
    </Grid>
  );
}
export function BalancesPanel({ can, employee }: { can: (k: string) => boolean; employee: Hit }) {
  const now = new Date().getFullYear(); const [year, setYear] = useState(String(now)); const [edit, setEdit] = useState<BalanceRow | null>(null); const { data, err, reload } = useGet<BalanceRow[]>(`/leaves/balances/${employee.id}${query({ year })}`);
  return (
    <Block title={`أرصدة ${employee.name}`} action={<Pick label="السنة" value={year} onChange={setYear} all={null} width={110} options={[now + 1, now, now - 1, now - 2].map((y) => [String(y), String(y)])} />}>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : data && <BalanceGrid rows={data} onEdit={can('hr.leaves.manage') ? setEdit : undefined} />}
      {edit && <FormDialog title={`رصيد ${edit.type} — ${year}`} fields={[{ key: 'granted', label: 'الرصيد الممنوح للسنة', type: 'number' }, { key: 'carried', label: 'المرحَّل من السنة السابقة', type: 'number' }, { key: 'note', label: 'سبب التعديل', type: 'area' }]} initial={{ granted: edit.granted ?? '', carried: edit.carried }} onClose={() => setEdit(null)} onSave={async (v) => { await send('put', `/leaves/balances/${employee.id}`, { ...v, typeId: edit.typeId, year: Number(year) }); reload(); }} />}
    </Block>
  );
}
export function BalancesTab({ can }: { can: (k: string) => boolean }) {
  const [who, setWho] = useState<Hit | null>(null); const fb = useFeedback(); const last = new Date().getFullYear() - 1;
  const carry = async () => { if (window.confirm(`ترحيل المتبقي من أرصدة ${last} إلى ${last + 1} لكل الموظفين ضمن الحد المسموح لكل نوع؟`)) await fb.run(async () => { const r = await send<{ count: number }>('post', '/leaves/carry-over', { year: last }); fb.setOk(r.count ? `رُحّل ${r.count} رصيد.` : 'لا يوجد ما يُرحَّل (رُحّل سابقاً أو لا رصيد متبقٍ).'); }); };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}
      <Block><Bar><Box sx={{ flex: 1, minWidth: 240, maxWidth: 420 }}><AsyncPick label="اختر الموظف" find={findEmployees} value={who} onChange={setWho} /></Box><Box sx={{ flex: 1 }} />{can('hr.leaves.manage') && <Button variant="outlined" onClick={() => void carry()}>ترحيل أرصدة {last}</Button>}</Bar><Note>الرصيد السنوي يأتي من نوع الإجازة، ويمكن تخصيص رصيد مختلف لأي موظف.</Note></Block>
      {who && <BalancesPanel key={who.id} can={can} employee={who} />}
    </Box>
  );
}

/* ---------- تقديم طلب ---------- */
type TypeOpt = { id: string; nameAr: string; unit: string; requiresAttachment?: boolean; conditions?: string | null };
export function LeaveForm({ types, row, employee, onDone, onClose }: { types: TypeOpt[]; row?: LeaveRow; employee?: boolean; onDone: (msg: string, id: string | null) => void; onClose: () => void }) {
  const [v, setV] = useState({ typeId: row?.typeId ?? types[0]?.id ?? '', from: row?.from ?? '', to: row?.to ?? '', fromTime: row?.fromTime ?? '', toTime: row?.toTime ?? '', reason: row?.reason ?? '' }); const [who, setWho] = useState<Hit | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [calc, setCalc] = useState<{ amount: number | null; unit: string | null; error: string | null } | null>(null);
  const type = types.find((t) => t.id === v.typeId); const hourly = (type?.unit ?? row?.unit) === 'HOUR'; const set = (k: keyof typeof v) => (x: string) => { setV((o) => ({ ...o, [k]: x })); setCalc(null); };
  const body = { ...v, to: hourly ? v.from : v.to || v.from, ...(hourly ? {} : { fromTime: undefined, toTime: undefined }), ...(employee ? { employeeId: who?.id } : {}) };
  const go = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); setCalc(null); try { await fn(); } catch (e) { setErr(accessError(e)); } finally { setBusy(false); } };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{row ? `استكمال الطلب ${row.number}` : employee ? 'تسجيل إجازة لموظف' : 'طلب إجازة أو إذن'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.75, pt: '10px !important' }}>
        {employee && <AsyncPick label="الموظف" find={findEmployees} value={who} onChange={setWho} />}
        {!row && <Pick label="النوع" value={v.typeId} onChange={set('typeId')} all={null} options={types.map((t) => [t.id, t.nameAr])} />}
        <Bar><DateInput label={hourly ? 'اليوم' : 'من تاريخ'} value={v.from} onChange={set('from')} width={175} />{hourly ? <><DateInput type="time" label="من الساعة" value={v.fromTime} onChange={set('fromTime')} width={140} /><DateInput type="time" label="إلى الساعة" value={v.toTime} onChange={set('toTime')} width={140} /></> : <DateInput label="إلى تاريخ" value={v.to} onChange={set('to')} width={175} />}</Bar>
        <TextField size="small" label="السبب" multiline minRows={2} value={v.reason} onChange={(e) => set('reason')(e.target.value)} />
        {type?.conditions && <Note>شروط هذا النوع: {type.conditions}</Note>}
        {type?.requiresAttachment && !row && <Alert inline severity="info">هذا النوع يتطلب مرفقاً. بعد الإرسال افتح الطلب وأرفق الملف.</Alert>}
        {calc && (calc.error ? <Alert inline severity="warning">{calc.error}</Alert> : <Alert inline severity="success">المدة المحتسبة: {amountText(calc.amount ?? 0, calc.unit ?? 'DAY')} (دون العطل حسب نوع الإجازة).</Alert>)}
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>إلغاء</Button>
        {!employee && !row && <Button disabled={busy || !v.from} onClick={() => void go(async () => setCalc(await send('post', '/me/leaves/preview', body)))}>احسب المدة</Button>}
        <Button variant="contained" disabled={busy || !v.from || (employee && !who)} onClick={() => void go(async () => { if (row) { await send('post', `/leaves/${row.id}/resubmit`, body); onDone('أُعيد تقديم الطلب.', null); } else { const r = await send<{ id: string; number: string }>('post', employee ? '/leaves' : '/me/leaves', body); onDone(`قُدّم الطلب رقم ${r.number}.`, r.id); } onClose(); })}>{row ? 'إعادة التقديم' : 'تقديم'}</Button>
      </DialogActions>
    </Dialog>
  );
}

/* ---------- تفاصيل طلب وقراره ---------- */
export function LeaveDialog({ row, canEditFiles, canCancel, onResubmit, onChanged, onClose }: { row: LeaveRow; canEditFiles: boolean; canCancel?: 'own' | 'manager'; onResubmit?: () => void; onChanged: (msg: string) => void; onClose: () => void }) {
  const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const post = async (url: string, body: Values, msg: string) => { setBusy(true); setErr(''); try { await send('post', `/leaves/${row.id}/${url}`, body); onChanged(msg); onClose(); } catch (e) { setErr(accessError(e)); } finally { setBusy(false); } };
  const openStatus = row.status === 'SUBMITTED' || row.status === 'RETURNED';
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{row.type} — طلب رقم {row.number}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Info items={[['الموظف', row.employee], ['الفترة', periodText(row)], ['المدة', amountText(row.amount, row.unit)], ['الحالة', <Tag key="t" of={row.status} map={LEAVE_STATUS} />]]} />
        {row.reason && <Typography sx={{ fontSize: 14 }}><b>السبب:</b> {row.reason}</Typography>}
        <Box><Typography sx={{ fontWeight: 800, fontSize: 14, mb: 0.5 }}>مسار الاعتماد</Typography>{row.steps.map((s, i) => <Typography key={i} sx={{ fontSize: 13.5 }}>{i + 1}. {s.label}: {s.status === 'APPROVED' ? `وافق${s.by ? ` (${s.by})` : ''}` : s.status === 'REJECTED' ? `رفض${s.by ? ` (${s.by})` : ''}` : s.current ? 'بانتظار القرار' : 'لم يصله بعد'}</Typography>)}</Box>
        <Box><Typography sx={{ fontWeight: 800, fontSize: 14, mb: 0.5 }}>المرفقات{row.requiresAttachment ? ' (مطلوبة لهذا النوع)' : ''}</Typography><HrFiles kind="leaves" id={row.id} canEdit={canEditFiles && openStatus} onChange={() => onChanged('')} /></Box>
        <Box><Typography sx={{ fontWeight: 800, fontSize: 14, mb: 0.5 }}>ما جرى على الطلب</Typography>{row.history.map((h, i) => <Typography key={i} sx={{ fontSize: 13 }}>{h.at.slice(0, 10)} — {h.by}: {h.action}{h.note ? ` — ${h.note}` : ''}</Typography>)}</Box>
        {(row.canDecide || canCancel === 'manager') && row.status !== 'CANCELLED' && row.status !== 'REJECTED' && <TextField size="small" label="ملاحظة (مطلوبة للرفض أو الإعادة أو الإلغاء)" multiline minRows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap' }}>
        <Button onClick={onClose} disabled={busy}>إغلاق</Button>
        {canCancel === 'own' && openStatus && <Button color="error" disabled={busy} onClick={() => { if (window.confirm('إلغاء الطلب؟')) void post('cancel', {}, 'أُلغي الطلب.'); }}>إلغاء الطلب</Button>}
        {canCancel === 'manager' && (openStatus || row.status === 'APPROVED') && <Button color="error" disabled={busy} onClick={() => void post('cancel', { note }, 'أُلغي الطلب.')}>إلغاء الإجازة</Button>}
        {onResubmit && row.status === 'RETURNED' && <Button variant="contained" disabled={busy} onClick={onResubmit}>استكمال وإعادة التقديم</Button>}
        {row.canDecide && <><Button disabled={busy} onClick={() => void post('decide', { action: 'RETURN', note }, 'أُعيد الطلب للاستكمال.')}>إعادة للاستكمال</Button><Button color="error" disabled={busy} onClick={() => void post('decide', { action: 'REJECT', note }, 'رُفض الطلب.')}>رفض</Button><Button variant="contained" color="success" disabled={busy} onClick={() => void post('decide', { action: 'APPROVE', note }, 'سُجّلت الموافقة.')}>موافقة</Button></>}
      </DialogActions>
    </Dialog>
  );
}
export function LeaveGrid({ rows, onOpen, own, empty = 'لا توجد طلبات.' }: { rows: LeaveRow[]; onOpen: (r: LeaveRow) => void; own?: boolean; empty?: string }) {
  return (
    <Grid heads={['الرقم', ...(own ? [] : ['الموظف']), 'النوع', 'الفترة', 'المدة', 'الحالة', 'عند', '']} count={rows.length} empty={empty}>
      {rows.map((r) => <tr key={r.id}><td>{r.number}</td>{!own && <td><b>{r.employee}</b></td>}<td>{r.type}</td><td>{periodText(r)}</td><td>{amountText(r.amount, r.unit)}</td><td><Tag of={r.status} map={LEAVE_STATUS} /></td><td>{r.steps.find((s) => s.current)?.label ?? '—'}</td><td><Button size="small" variant={r.canDecide ? 'contained' : 'text'} onClick={() => onOpen(r)}>{r.canDecide ? 'اتخاذ قرار' : 'التفاصيل'}</Button></td></tr>)}
    </Grid>
  );
}

export default function LeavesTab({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [f, setF] = useState({ status: '', typeId: '', search: '', from: '', to: '' }); const [openId, setOpenId] = useState<string | null>(null); const [adding, setAdding] = useState(false); const fb = useFeedback();
  const { data, err, reload } = useGet<LeaveRow[]>(`/leaves${query(f)}`); const set = (k: keyof typeof f) => (v: string) => setF((x) => (x[k] === v ? x : { ...x, [k]: v })); const row = data?.find((r) => r.id === openId); const today = localDay();
  const heads = ['الرقم', 'الموظف', 'النوع', 'الفترة', 'المدة', 'الحالة'];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar><Search onChange={set('search')} /><Pick label="الحالة" value={f.status} onChange={set('status')} options={Object.entries(LEAVE_STATUS).map(([k, v]) => [k, v[0]])} /><Pick label="النوع" value={f.typeId} onChange={set('typeId')} options={o.leaveTypes.map((t) => [t.id, t.nameAr])} /><DateInput label="من" value={f.from} onChange={set('from')} /><DateInput label="إلى" value={f.to} onChange={set('to')} /><Button size="small" onClick={() => setF((x) => ({ ...x, status: 'APPROVED', from: today, to: today }))}>المجازون اليوم</Button>
          <Box sx={{ flex: 1 }} />{data && <Export title="طلبات الإجازات" heads={heads} rows={() => data.map((r) => [r.number, r.employee, r.type, periodText(r), amountText(r.amount, r.unit), LEAVE_STATUS[r.status][0]])} />}{can('hr.leaves.manage') && <Button variant="contained" onClick={() => setAdding(true)}>تسجيل إجازة لموظف</Button>}</Bar>
        {!data && !err ? <Busy /> : <LeaveGrid rows={data ?? []} onOpen={(r) => setOpenId(r.id)} />}
      </Block>
      {adding && <LeaveForm types={o.leaveTypes} employee onClose={() => setAdding(false)} onDone={(m, id) => { fb.setOk(m); setF({ status: '', typeId: '', search: '', from: '', to: '' }); reload(); setOpenId(id); }} />}
      {row && <LeaveDialog row={row} canEditFiles={can('hr.leaves.manage')} canCancel={can('hr.leaves.manage') ? 'manager' : undefined} onChanged={(m) => { if (m) fb.setOk(m); reload(); }} onClose={() => setOpenId(null)} />}
    </Box>
  );
}
