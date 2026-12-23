import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { hrApi, type HrRow, type HrType } from '../../api/hrRequests';
import { STATUS_TEXT } from '../../api/requests';
import { amountText, LEAVE_STATUS, periodText, useGet, type LeaveRow, type LeaveType } from '../hr-admin/hrApi';
import { LeaveDialog, LeaveForm } from '../hr-admin/LeavesTab';
import { printHrForm } from './hrPrint';
import { summary } from './hrUtil';

const COLOR = { SUBMITTED: 'warning', APPROVED: 'success', REJECTED: 'error', CANCELLED: 'default' } as const;

export function HrSteps({ r }: { r: HrRow }) {
  return <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.steps.map((s, i) => <Chip key={s.dept} size="small" variant={s.status === 'PENDING' ? 'outlined' : 'filled'} color={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'error' : 'default'} label={`${i + 1}. ${s.label}: ${s.status === 'PENDING' ? 'بالانتظار' : s.status === 'APPROVED' ? 'موافقة' : 'رفض'}`} />)}</Box>;
}

// الطلب مالي إن كانت المالية ضمن مسار موافقاته، وما عداه للموارد البشرية.
const isFinance = (t: HrType) => t.steps.some((s) => s.dept === 'FINANCE');
function RequestCard({ title, hint, onApply }: { title: string; hint: string; onApply: () => void }) {
  return <Card sx={{ p: 2 }}><Typography sx={{ fontWeight: 800, mb: 0.5 }}>{title}</Typography><Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{hint}</Typography><Button size="small" variant="outlined" onClick={onApply}>تقديم الطلب</Button></Card>;
}

export default function MyHrRequestsPage() {
  // إجازات من له ملف وظيفي: لها أرصدة ومسار اعتماد خاص، وتُقدَّم وتُتابَع من هنا مع باقي الطلبات.
  const { data: me, err: meErr, reload: reloadLeaves } = useGet<{ requests?: LeaveRow[]; types?: LeaveType[] }>('/me');
  const [params, setParams] = useSearchParams(); const [again, setAgain] = useState<LeaveRow | null>(null); const [leaveId, setLeaveId] = useState<string | null>(null);
  const leaves = me?.requests ?? []; const leaveTypes = me?.types ?? []; const adding = params.get('new') === 'leave' && leaveTypes.length > 0; const setAdding = (on: boolean) => setParams(on ? { new: 'leave' } : {}, { replace: true }); const leave = leaves.find((r) => r.id === leaveId);
  const [types, setTypes] = useState<HrType[]>([]); const [rows, setRows] = useState<HrRow[]>([]);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [sel, setSel] = useState<HrType | null>(null); const [vals, setVals] = useState<Record<string, string>>({}); const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const reload = useCallback(() => { hrApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => { hrApi.types().then(setTypes).catch((e) => setErr(accessError(e))); hrApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  const submit = async () => { if (!sel) return; setErr(''); try { await hrApi.create({ type: sel.type, fields: vals, amount: sel.amountLabel ? Number(amount) : undefined, note }); setSel(null); setOk('قُدّم طلبك، تابع حالته أدناه.'); reload(); } catch (e) { setErr(accessError(e)); } };
  const print = async (id: string) => { try { printHrForm(await hrApi.form(id)); } catch (e) { setErr(accessError(e)); } };
  const leaveCard = (r: LeaveRow) => (
    <Card key={r.id} sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 800 }}>{r.type} <Typography component="span" variant="caption" color="text.secondary">({r.number} — {new Date(r.createdAt).toLocaleDateString('en-GB')})</Typography></Typography>
        <Chip size="small" color={LEAVE_STATUS[r.status]?.[1] ?? 'default'} label={LEAVE_STATUS[r.status]?.[0] ?? '—'} />
      </Box>
      <Typography variant="body2" sx={{ my: 0.5 }}>{periodText(r)} — المدة: {amountText(r.amount, r.unit)}</Typography>
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.steps.map((s, i) => <Chip key={i} size="small" variant={s.status === 'APPROVED' || s.status === 'REJECTED' ? 'filled' : 'outlined'} color={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'error' : 'default'} label={`${i + 1}. ${s.label}: ${s.status === 'APPROVED' ? 'موافقة' : s.status === 'REJECTED' ? 'رفض' : 'بالانتظار'}`} />)}</Box>
      <Box sx={{ mt: 1 }}><Button size="small" onClick={() => setLeaveId(r.id)}>{r.status === 'RETURNED' ? 'استكمال الطلب' : 'التفاصيل والمرفقات'}</Button></Box>
    </Card>
  );
  const requestCard = (r: HrRow) => (
    <Card key={r.id} sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 800 }}>{r.typeLabel} <Typography component="span" variant="caption" color="text.secondary">({r.number} — {new Date(r.createdAt).toLocaleDateString('en-GB')})</Typography></Typography>
        <Chip size="small" color={COLOR[r.status]} label={STATUS_TEXT[r.status]} />
      </Box>
      <Typography variant="body2" sx={{ my: 0.5 }}>{summary(r)}</Typography>
      <HrSteps r={r} />
      {r.steps.filter((s) => s.note).map((s) => <Typography key={s.dept} variant="caption" color="error" sx={{ display: 'block' }}>{s.label}: {s.note}</Typography>)}
      {r.appliedNote && <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>{r.appliedNote}</Typography>}
      <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
        <Button size="small" onClick={() => void print(r.id)}>طباعة النموذج</Button>
        {r.status === 'SUBMITTED' && r.steps.every((s) => s.status === 'PENDING') && <Button size="small" color="error" onClick={() => void hrApi.cancel(r.id).then(reload).catch((e) => setErr(accessError(e)))}>إلغاء الطلب</Button>}
      </Box>
    </Card>
  );
  return (
    <Box>
      <PageHeader icon={<AssignmentRoundedIcon />} tone="gold">
        <Box><Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>طلباتي</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>طلبات الموارد البشرية والطلبات المالية في مكان واحد</Typography></Box>
      </PageHeader>
      {meErr && !me && <Alert inline severity="error">{meErr}</Alert>}
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      {[{ title: 'طلبات الموارد البشرية', list: types.filter((t) => !isFinance(t)), leave: leaveTypes.length > 0 }, { title: 'الطلبات المالية', list: types.filter(isFinance), leave: false }].map((g) => (g.list.length > 0 || g.leave) && (
        <Box key={g.title} component="section" sx={{ my: 2 }}>
          <Typography component="h2" sx={{ fontWeight: 800, fontSize: 17, mb: 1 }}>{g.title}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 1.5 }}>
            {g.leave && <RequestCard title="طلب إجازة أو إذن" hint="بحسب رصيدك، ومسار الموافقة يتبع نوع الإجازة" onApply={() => setAdding(true)} />}
            {g.list.map((t) => <RequestCard key={t.type} title={t.label} hint={`الموافقات بالتسلسل: ${t.steps.map((s) => s.label).join(' ← ')}`} onApply={() => { setSel(t); setVals({}); setAmount(''); setNote(''); }} />)}
          </Box>
        </Box>
      ))}
      <Typography component="h2" sx={{ fontWeight: 800, fontSize: 17, mb: 1 }}>طلباتي السابقة</Typography>
      <Stack spacing={1.2}>
        {[...leaves.map((r) => ({ at: r.createdAt, node: leaveCard(r) })), ...rows.map((r) => ({ at: r.createdAt, node: requestCard(r) }))].sort((x, y) => y.at.localeCompare(x.at)).map((x) => x.node)}
        {!rows.length && !leaves.length && <Typography color="text.secondary">لا توجد طلبات بعد.</Typography>}
      </Stack>
      <Dialog open={!!sel} onClose={() => setSel(null)} fullWidth maxWidth="sm">
        <DialogTitle>{sel?.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">{sel?.help}</Typography>
            {sel?.fields.map((f) => f.type === 'select'
              ? <TextField key={f.key} select label={f.label} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}>{f.options?.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField>
              : <TextField key={f.key} label={f.label} type={f.type === 'text' ? 'text' : f.type === 'money' ? 'number' : f.type} multiline={f.type === 'text'} minRows={f.type === 'text' ? 2 : undefined} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} slotProps={f.type === 'date' || f.type === 'time' ? { inputLabel: { shrink: true } } : undefined} />)}
            {sel?.amountLabel && <TextField label={sel.amountLabel} type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />}
            <TextField label="ملاحظات (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setSel(null)}>إلغاء</Button><Button variant="contained" onClick={() => void submit()}>تقديم</Button></DialogActions>
      </Dialog>
      {adding && <LeaveForm types={leaveTypes} onClose={() => setAdding(false)} onDone={(m, id) => { setOk(m); reloadLeaves(); setLeaveId(id); }} />}
      {again && <LeaveForm types={leaveTypes} row={again} onClose={() => setAgain(null)} onDone={(m) => { setOk(m); reloadLeaves(); }} />}
      {leave && <LeaveDialog row={leave} canEditFiles canCancel="own" onResubmit={() => { setAgain(leave); setLeaveId(null); }} onChanged={(m) => { if (m) setOk(m); reloadLeaves(); }} onClose={() => setLeaveId(null)} />}
    </Box>
  );
}
