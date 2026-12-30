import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, SvgIcon, TextField, Typography } from '@mui/material';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import Alert from '../../components/FeedbackAlert';
import SceneBanner from '../../components/SceneBanner';
import { accessError } from '../../api/access';
import { hrApi, type HrRow, type HrType } from '../../api/hrRequests';
import { getUnreadCount } from '../../api/affairs';
import { useLiveRefresh } from '../../api/liveNotifications';
import { amountText, periodText, useGet, type LeaveRow, type LeaveType } from '../hr-admin/hrApi';
import { LeaveDialog, LeaveForm } from '../hr-admin/LeavesTab';
import SelfServiceHome from './SelfServiceHome';
import StateChip from './StateChip';
import { isFinance, lastRows, stateOf } from './serviceRows';
import { printHrForm } from './hrPrint';
import { summary } from './hrUtil';

// يد ممدودة (وفوقها ترس في رأس الصفحة).
const HAND = 'M19 16h-2c0-1.2-.75-2.28-1.87-2.7L8.97 11H1v11h6v-1.44l7 1.94 8-2.5v-1c0-1.66-1.34-3-3-3M3 20v-7h2v7zm10.97.41L7 18.48V13h1.61l5.82 2.17c.34.13.57.46.57.83 0 0-1.99-.05-2.3-.15l-2.38-.79-.63 1.9 2.38.79c.51.17 1.04.26 1.58.26H19c.39 0 .74.23.9.56z';

export function HrSteps({ r }: { r: HrRow }) {
  return <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.steps.map((s, i) => <Chip key={s.dept} size="small" variant={s.status === 'PENDING' ? 'outlined' : 'filled'} color={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'error' : 'default'} label={`${i + 1}. ${s.label}: ${s.status === 'PENDING' ? tr('waiting') : s.status === 'APPROVED' ? tr('approve2') : tr('reject')}`} />)}</Box>;
}

const VIEWS = { finance: [tr('financialServices'), tr('advancesLoansExpensesAndPurchaseRequests')], hr: [tr('hrServices'), tr('leavesAssignmentsOvertimeAndCustody')], mine: [tr('myRequests'), tr('everythingYouSubmittedAndItsStatus')] } as const;
type View = keyof typeof VIEWS;
function RequestCard({ title, hint, onApply }: { title: string; hint: string; onApply: () => void }) {
  return <Card sx={{ p: 2 }}><Typography sx={{ fontWeight: 800, mb: 0.5 }}>{title}</Typography><Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{hint}</Typography><Button size="small" variant="outlined" onClick={onApply}>{tr('submitTheRequest')}</Button></Card>;
}

// «الخدمات الذاتية»: بطاقات الخدمات وآخر الطلبات، ومنها إلى الخدمات المالية وخدمات الموارد البشرية ومتابعة الطلبات (view).
export default function MyHrRequestsPage() {
  const navigate = useNavigate();
  // إجازات من له ملف وظيفي: لها أرصدة ومسار اعتماد خاص، وتُقدَّم وتُتابَع من هنا مع باقي الطلبات.
  const { data: me, err: meErr, reload: reloadLeaves } = useGet<{ requests?: LeaveRow[]; types?: LeaveType[] }>('/me');
  const [params, setParams] = useSearchParams(); const [again, setAgain] = useState<LeaveRow | null>(null); const [leaveId, setLeaveId] = useState<string | null>(null);
  const leaves = me?.requests ?? []; const leaveTypes = me?.types ?? []; const wantsLeave = params.get('new') === 'leave'; const adding = wantsLeave && leaveTypes.length > 0; const wanted = params.get('view') ?? (wantsLeave ? 'hr' : ''); const view = wanted in VIEWS ? wanted as View : null;
  const setAdding = (on: boolean) => setParams(on ? { view: 'hr', new: 'leave' } : { view: 'hr' }, { replace: true }); const submitted = useRef(false); const openView = (v: View) => setParams({ view: v }); const leave = leaves.find((r) => r.id === leaveId);
  const [types, setTypes] = useState<HrType[]>([]); const [mine, setRows] = useState<HrRow[] | null>(null); const rows = mine ?? []; const [unread, setUnread] = useState(0);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [sel, setSel] = useState<HrType | null>(null); const [vals, setVals] = useState<Record<string, string>>({}); const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const reload = useCallback(() => { hrApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => { hrApi.types().then(setTypes).catch((e) => setErr(accessError(e))); hrApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  const refreshUnread = useCallback(() => { getUnreadCount().then((r) => setUnread(r.unread)).catch(() => undefined); }, []);
  useEffect(refreshUnread, [refreshUnread]);
  // وصل قرار على طلب: يتحدث العدّاد والحالات دون تحديث الصفحة.
  useLiveRefresh(() => { refreshUnread(); reload(); reloadLeaves(); }, () => true);
  const submit = async () => { if (!sel) return; setErr(''); try { await hrApi.create({ type: sel.type, fields: vals, amount: sel.amountLabel ? Number(amount) : undefined, note }); setSel(null); setOk(tr('yourRequestWasSubmittedFollowIts')); reload(); openView('mine'); } catch (e) { setErr(accessError(e)); } };
  const print = async (id: string) => { try { printHrForm(await hrApi.form(id)); } catch (e) { setErr(accessError(e)); } };
  const leaveCard = (r: LeaveRow) => (
    <Card key={r.id} sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 800 }}>{tTerm(r.type)} <Typography component="span" variant="caption" color="text.secondary">({r.number} — {new Date(r.createdAt).toLocaleDateString('en-GB')})</Typography></Typography>
        <StateChip state={stateOf(r.status)} />
      </Box>
      <Typography variant="body2" sx={{ my: 0.5 }}>{tr('duration', { r: periodText(r), v1: amountText(r.amount, r.unit) })}</Typography>
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.steps.map((s, i) => <Chip key={i} size="small" variant={s.status === 'APPROVED' || s.status === 'REJECTED' ? 'filled' : 'outlined'} color={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'error' : 'default'} label={`${i + 1}. ${s.label}: ${s.status === 'APPROVED' ? tr('approve2') : s.status === 'REJECTED' ? tr('reject') : tr('waiting')}`} />)}</Box>
      <Box sx={{ mt: 1 }}><Button size="small" onClick={() => setLeaveId(r.id)}>{r.status === 'RETURNED' ? tr('completeTheRequest') : tr('detailsAndAttachments')}</Button></Box>
    </Card>
  );
  const requestCard = (r: HrRow) => (
    <Card key={r.id} sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 800 }}>{r.typeLabel} <Typography component="span" variant="caption" color="text.secondary">({r.number} — {new Date(r.createdAt).toLocaleDateString('en-GB')})</Typography></Typography>
        <StateChip state={stateOf(r.status)} />
      </Box>
      <Typography variant="body2" sx={{ my: 0.5 }}>{summary(r)}</Typography>
      <HrSteps r={r} />
      {r.steps.filter((s) => s.note).map((s) => <Typography key={s.dept} variant="caption" color="error" sx={{ display: 'block' }}>{s.label}: {s.note}</Typography>)}
      {r.appliedNote && <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>{r.appliedNote}</Typography>}
      <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
        <Button size="small" onClick={() => void print(r.id)}>{tr('printTheForm')}</Button>
        {r.status === 'SUBMITTED' && r.steps.every((s) => s.status === 'PENDING') && <Button size="small" color="error" onClick={() => void hrApi.cancel(r.id).then(reload).catch((e) => setErr(accessError(e)))}>{tr('cancelTheRequest')}</Button>}
      </Box>
    </Card>
  );
  const services = view === 'mine' || !view ? [] : types.filter((t) => isFinance(t) === (view === 'finance'));
  const ready = !!mine && (!!me || !!meErr);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <SceneBanner title={view ? VIEWS[view][0] : tr('selfService')} subtitle={view ? VIEWS[view][1] : tr('allYourServicesAndRequestsIn')} image="/self-service-banner.webp" icon={<><SvgIcon><path d={HAND} /></SvgIcon><SettingsRoundedIcon sx={{ top: 0, insetInlineStart: '26%', color: 'secondary.main' }} /></>} />
      {meErr && !me && <Alert inline severity="error">{meErr}</Alert>}
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      {!view && <SelfServiceHome unread={unread} rows={ready ? lastRows(leaves, rows) : null} onOpen={(v) => (v === 'notifications' ? navigate('/notifications') : openView(v))} />}
      {view && <Box><Button startIcon={<PreviousArrowIcon />} onClick={() => setParams({})}>{tr('backToSelfService')}</Button></Box>}
      {(view === 'hr' || view === 'finance') && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 1.5 }}>
          {view === 'hr' && leaveTypes.length > 0 && <RequestCard title={tr('leaveOrPermitRequest')} hint={tr('basedOnYourBalanceAndThe')} onApply={() => setAdding(true)} />}
          {services.map((t) => <RequestCard key={t.type} title={t.label} hint={tr('approvalsInOrder', { v0: t.steps.map((s) => s.label).join(' ${ARROW} ') })} onApply={() => { setSel(t); setVals({}); setAmount(''); setNote(''); }} />)}
        </Box>
      )}
      {view === 'mine' && (
        <Stack spacing={1.2}>
          {[...leaves.map((r) => ({ at: r.createdAt, node: leaveCard(r) })), ...rows.map((r) => ({ at: r.createdAt, node: requestCard(r) }))].sort((x, y) => y.at.localeCompare(x.at)).map((x) => x.node)}
          {ready && !rows.length && !leaves.length && <Typography color="text.secondary">{tr('thereAreNoRequestsYet')}</Typography>}
        </Stack>
      )}
      <Dialog open={!!sel} onClose={() => setSel(null)} fullWidth maxWidth="sm">
        <DialogTitle>{sel?.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">{sel?.help}</Typography>
            {sel?.fields.map((f) => f.type === 'select'
              ? <TextField key={f.key} select label={f.label} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}>{f.options?.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField>
              : <TextField key={f.key} label={f.label} type={f.type === 'text' ? 'text' : f.type === 'money' ? 'number' : f.type} multiline={f.type === 'text'} minRows={f.type === 'text' ? 2 : undefined} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} slotProps={f.type === 'date' || f.type === 'time' ? { inputLabel: { shrink: true } } : undefined} />)}
            {sel?.amountLabel && <TextField label={sel.amountLabel} type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />}
            <TextField label={tr('notesOptional')} value={note} onChange={(e) => setNote(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setSel(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void submit()}>{tr('submit')}</Button></DialogActions>
      </Dialog>
      {/* النموذج يستدعي onDone ثم onClose: بعد التقديم ننتقل إلى «طلباتي»، وعند الإلغاء نبقى في الخدمات. */}
      {adding && <LeaveForm types={leaveTypes} onClose={() => { if (submitted.current) openView('mine'); else setAdding(false); submitted.current = false; }} onDone={(m, id) => { submitted.current = true; setOk(m); reloadLeaves(); setLeaveId(id); }} />}
      {again && <LeaveForm types={leaveTypes} row={again} onClose={() => setAgain(null)} onDone={(m) => { setOk(m); reloadLeaves(); }} />}
      {leave && <LeaveDialog row={leave} canEditFiles canCancel="own" onResubmit={() => { setAgain(leave); setLeaveId(null); }} onChanged={(m) => { if (m) setOk(m); reloadLeaves(); }} onClose={() => setLeaveId(null)} />}
    </Box>
  );
}
