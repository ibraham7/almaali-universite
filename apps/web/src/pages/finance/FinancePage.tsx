import { tr } from './i18n';
import { start, tc, tTerm } from '../../i18n';
import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Box, Button, Card, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import InventoryRoundedIcon from '@mui/icons-material/InventoryRounded';
import HandshakeRoundedIcon from '@mui/icons-material/HandshakeRounded';
import SavingsRoundedIcon from '@mui/icons-material/SavingsRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import FinanceDashboardPage from './FinanceDashboardPage';
import { resolveFinancePath } from './financeSections';
import { canOpenDashboard, useFinanceAccess } from './useFinanceAccess';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { printReceipt } from './receipt';
import PaymentExceptionsPanel from './PaymentExceptionsPanel';
import PricesTab from './PricesTab';
import AccountTab from './AccountTab';
import AdjustmentsTab from './AdjustmentsTab';
import ReportsTab from './ReportsTab';
import ReceivablesTab from './ReceivablesTab';
import VouchersTab from './VouchersTab';
import PartyStatementTab from './PartyStatementTab';
import SupplyTab from './SupplyTab';
import OrdersTab from './OrdersTab';
import BudgetTab from './BudgetTab';
import PayrollTab from './PayrollTab';
import AssetsTab from './AssetsTab';
import SuppliersTab from './SuppliersTab';
import ContractsTab from './ContractsTab';
import ExpensesTab from './ExpensesTab';
import CustodyTab from './CustodyTab';
import { limitsText } from './payLimits';
import { financeApi, financeFileApi, PAY_METHODS, semLabel, type Cashbox, type FinSemester, type Installment, type PayList, type PayRow } from '../../api/finance';

const DEFAULT_PLAN: Installment[] = [
  { number: 1, minAmount: 0, dueDate: '', requiredForRegistration: true },
  { number: 2, minAmount: 0, dueDate: '', requiredForRegistration: false },
];

function PlanTab({ semesters, reload }: { semesters: FinSemester[]; reload: () => void }) {
  const [plan, setPlan] = useState<Installment[]>(DEFAULT_PLAN);
  const [picked, setPicked] = useState<string[]>([]);
  const [programId, setProgramId] = useState('');
  const programs = useMemo(() => [...new Map(semesters.filter((x) => x.programId).map((x) => [x.programId as string, [x.collegeName, x.departmentName, tTerm(x.programName)].filter(Boolean).join(" — ")])).entries()], [semesters]);
  const shown = useMemo(() => (programId ? semesters.filter((x) => x.programId === programId) : semesters), [semesters, programId]);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const loadFrom = async (id: string) => {
    const p = await financeApi.plan(id);
    if (p.length) setPlan(p);
  };
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const set = (i: number, patch: Partial<Installment>) => setPlan((cur) => cur.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const save = async () => {
    setErr(''); setMsg('');
    try { const r = await financeApi.savePlan(picked, plan); setMsg(tr('thePaymentPlanWasSavedFor', { count: r.semesters })); reload(); } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" onClose={() => setMsg('')}>{msg}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('paymentsMinimumAndMaximumAmountAnd')}</Typography>
        {plan.map((p, i) => (
          <Box key={p.number} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip label={tr('payment5', { number: p.number })} color="primary" />
            {i === 0 || i < plan.length - 1
              ? <TextField size="small" type="number" label={tr('minimum')} value={p.minAmount || ''} onChange={(e) => set(i, { minAmount: Number(e.target.value) })} sx={{ width: 220 }} />
              : <Typography sx={{ width: 220, fontWeight: 700 }}>{tr('allThatRemains')}</Typography>}
            <TextField size="small" type="date" label={tr('paymentDeadline')} slotProps={{ inputLabel: { shrink: true } }} value={p.dueDate} onChange={(e) => set(i, { dueDate: e.target.value })} />
            {(i === 0 || i < plan.length - 1) && <FormControlLabel control={<Checkbox checked={i === 0 || p.requiredForRegistration} disabled={i === 0} onChange={(e) => set(i, { requiredForRegistration: e.target.checked })} />} label={tr('requiredToConfirmRegistration')} />}
          </Box>
        ))}
        <Typography variant="body2" color="text.secondary">{tr('installmentAmountsRule')}</Typography>
        <Typography variant="body2" color="text.secondary">{tr('studentsWhoHaveNotPaidA')}</Typography>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>{tr('applyToSemestersSelectedPaymentsDiffer', { count: picked.length })}</Typography>
        <TextField select size="small" label={tr('major')} value={programId} onChange={(e) => setProgramId(e.target.value)} sx={{ maxWidth: 320 }}>
          <MenuItem value="">{tr('allMajors')}</MenuItem>
          {programs.map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </TextField>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button size="small" onClick={() => setPicked(shown.map((s) => s.id))}>{tr('selectTheShownOnes')}</Button>
          <Button size="small" onClick={() => setPicked([])}>{tr('clearTheSelection')}</Button>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', maxHeight: 280, overflow: 'auto' }}>
          {shown.map((s) => (
            <FormControlLabel key={s.id} control={<Checkbox size="small" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />}
              label={<span>{semLabel(s)} {s.hasPlan && <Chip size="small" label={tr('hasAPlan')} onClick={(e) => { e.preventDefault(); void loadFrom(s.id); }} />}</span>} />
          ))}
        </Box>
        <Button variant="contained" disabled={!picked.length} onClick={save}>{tr('saveThePaymentPlan')}</Button>
      </Card>
    </Box>
  );
}

function PaymentsTab({ semesters }: { semesters: FinSemester[] }) {
  const withPlan = useMemo(() => semesters.filter((s) => s.hasPlan), [semesters]);
  const [semesterId, setSemesterId] = useState('');
  const [installmentNo, setInstallmentNo] = useState(0);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<PayList | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [dlg, setDlg] = useState<{ row: PayRow; no: number } | null>(null);
  const [form, setForm] = useState({ amount: '', receiptNo: '', note: '', allowLate: false, method: 'CASH', cashboxId: '' });
  const [boxes, setBoxes] = useState<Cashbox[]>([]);
  useEffect(() => { financeFileApi.cashboxes().then((b) => setBoxes(b.filter((x) => x.isActive))).catch(() => undefined); }, []);
  const [voidFor, setVoidFor] = useState<{ id: string; label: string } | null>(null);
  const [reason, setReason] = useState('');
  const load = useCallback(() => {
    if (!semesterId) return Promise.resolve();
    return financeApi.list({ semesterId, installmentNo: installmentNo || undefined, status: status || undefined, search: search || undefined }).then(setData).catch((e) => setErr(accessError(e)));
  }, [semesterId, installmentNo, status, search]);
  useEffect(() => { load(); }, [load]);
  const pay = async () => {
    if (!dlg) return;
    try {
      const r = await financeApi.record({ studentId: dlg.row.id, semesterId, installmentNo: dlg.no, amount: Number(form.amount), receiptNo: form.receiptNo, note: form.note, allowLate: form.allowLate, method: form.method, cashboxId: form.cashboxId || undefined });
      const recorded = r.late ? tr('thePaymentWasRecordedLate') : tr('thePaymentWasRecorded');
      setOk(r.activated ? `${recorded} ${tr('studentActivated')}` : r.reason ? `${recorded} ${tr('studentNotActivated', { reason: r.reason })}` : recorded); setDlg(null); await reprint(r.id); setErr(''); await load();
    } catch (e) { setErr(accessError(e)); }
  };
  const reprint = async (id: string) => { try { if (!printReceipt(await financeApi.receipt(id))) setErr(tr('theBrowserBlockedThePrintWindow')); } catch (e) { setErr(accessError(e)); } };
  const doVoid = async () => {
    if (!voidFor) return;
    try { await financeApi.voidPayment(voidFor.id, reason); setVoidFor(null); setReason(''); setOk(tr('thePaymentWasCancelled')); await load(); } catch (e) { setErr(accessError(e)); }
  };
  const planOf = (n: number) => data?.plan.find((p) => p.number === n);
  const limits = dlg?.row.installments.find((c) => c.number === dlg.no)?.limits;
  const exact = Boolean(limits && limits.max !== null && limits.min === limits.max);
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <PaymentExceptionsPanel onDecided={() => void load()} />
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField select size="small" label={tr('semester')} value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: 280 }}>
          {withPlan.map((s) => <MenuItem key={s.id} value={s.id}>{semLabel(s)}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={tr('payment4')} value={installmentNo} onChange={(e) => setInstallmentNo(Number(e.target.value))} sx={{ minWidth: 120 }}>
          <MenuItem value={0}>{tc('all')}</MenuItem>
          {data?.plan.map((p) => <MenuItem key={p.number} value={p.number}>{tr('payment5', { number: p.number })}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={tr('status')} value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="">{tc('all')}</MenuItem><MenuItem value="paid">{tr('paid4')}</MenuItem><MenuItem value="unpaid">{tr('notPaid')}</MenuItem>
        </TextField>
        <TextField size="small" label={tr('searchByNameOrUniversityId')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </Card>
      {!withPlan.length && <Alert severity="info">{tr('noSemesterHasAPaymentPlan')}</Alert>}
      {data && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {data.summary.map((s) => <Chip key={s.number} color="primary" variant="outlined" label={tr('paymentOfPaid', { number: s.number, paid: s.paid, total: s.total })} />)}
        </Box>
      )}
      {data && (
        <Card>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 1, textAlign: start, borderBottom: '1px solid', borderColor: 'divider' } }}>
            <thead><tr><th>{tr('universityId')}</th><th>{tr('name')}</th>{data.plan.map((p) => <th key={p.number}>{tr('payment5', { number: p.number })}<br /><small>{tr('until', { dueDate: p.dueDate })}</small></th>)}<th>{tr('confirmation')}</th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.universityId}</td><td>{r.name}</td>
                  {r.installments.map((c) => (
                    <td key={c.number}>
                      {c.paid
                        ? <Chip size="small" color={c.late ? 'warning' : 'success'} label={`${c.amount}${c.late ? ` ${tr('late2')}` : ''} 🖨`} onClick={c.paymentId ? () => void reprint(c.paymentId!) : undefined} onDelete={c.paymentId ? () => setVoidFor({ id: c.paymentId!, label: tr('payment6', { name: r.name, number: c.number }) }) : undefined} />
                        : c.settled ? <Chip size="small" color="success" variant="outlined" label={tr('nothingLeftToPay')} />
                        : <Button size="small" onClick={() => { setForm({ amount: !c.limits.blocked && c.limits.max !== null && c.limits.min === c.limits.max ? String(c.limits.max) : '', receiptNo: '', note: '', allowLate: false, method: 'CASH', cashboxId: '' }); setDlg({ row: r, no: c.number }); }}>{tr('recordAPayment')}</Button>}
                      {c.excepted && <Chip size="small" color="warning" variant="outlined" label={tr('specialCase')} />}
                    </td>
                  ))}
                  <td>{r.cleared ? <Chip size="small" color="success" label={tr('financiallyConfirmed')} /> : <Chip size="small" color="error" label={tr('notConfirmedNotPaid')} />}</td>
                </tr>
              ))}
              {!data.rows.length && <tr><td colSpan={data.plan.length + 3}>{tr('thereAreNoStudentsInThis')}</td></tr>}
            </tbody>
          </Box>
          <Typography variant="caption" sx={{ p: 1, display: 'block' }}>{tr('i0Student', { count: data.total, v1: data.total > data.rows.length ? ` ${tr('firstNarrowTheSearch', { rows: data.rows.length })}` : '' })}</Typography>
        </Card>
      )}
      <Dialog open={Boolean(dlg)} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('recordAPaymentPayment', { no: dlg?.no })}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <Typography variant="body2">{dlg?.row.name} ({dlg?.row.universityId})</Typography>
          {limits && <Typography variant="body2" color={limits.blocked ? 'error' : 'text.secondary'}>{limitsText(limits)}</Typography>}
          {dlg && planOf(dlg.no) && <Typography variant="body2" color="text.secondary">{tr('deadlineIs', { dueDate: planOf(dlg.no)!.dueDate })}</Typography>}
          <TextField label={tr('amount')} type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} disabled={exact || Boolean(limits?.blocked)} autoFocus />
          <TextField select label={tr('paymentMethod2')} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>{Object.entries(PAY_METHODS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
          {boxes.length > 0 && <TextField select label={tr('cashbox')} value={form.cashboxId} onChange={(e) => setForm({ ...form, cashboxId: e.target.value })}><MenuItem value="">{tr('none')}</MenuItem>{boxes.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>}
          <TextField label={tr('receiptNumberLeaveItEmptyTo')} value={form.receiptNo} onChange={(e) => setForm({ ...form, receiptNo: e.target.value })} />
          <TextField label={tr('note')} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <FormControlLabel control={<Checkbox checked={form.allowLate} onChange={(e) => setForm({ ...form, allowLate: e.target.checked })} />} label={tr('acceptAfterTheDeadlineNeedsA')} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={!form.amount || Boolean(limits?.blocked)} onClick={pay}>{tr('recordAndPrintTheReceipt')}</Button></DialogActions>
      </Dialog>
      <Dialog open={Boolean(voidFor)} onClose={() => setVoidFor(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('cancelAPayment')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <Typography variant="body2">{voidFor?.label}</Typography>
          <TextField label={tr('cancellationReason2')} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </DialogContent>
        <DialogActions><Button onClick={() => setVoidFor(null)}>{tc('back')}</Button><Button color="error" variant="contained" disabled={reason.trim().length < 3} onClick={doVoid}>{tr('cancelThePayment')}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

// أيقونة دلالية لكل قسم (نفسها في القائمة الجانبية).
const SECTION_ICON: Record<string, ReactNode> = {
  students: <SchoolRoundedIcon />, treasury: <ReceiptLongRoundedIcon />, staff: <BadgeRoundedIcon />, assets: <InventoryRoundedIcon />,
  purchasing: <HandshakeRoundedIcon />, spending: <SavingsRoundedIcon />, reports: <AssessmentRoundedIcon />,
};
const NEEDS_SEMESTERS = ['payments', 'plan', 'reports', 'supply', 'receivables'];

// وحدة الشؤون المالية: بلا قسم = لوحة التحكم، وإلا الصفحة المختارة من القائمة الجانبية.
export default function FinancePage() {
  const [searchParams] = useSearchParams();
  const current = resolveFinancePath(searchParams.get('tab'));
  const subId = current?.sub.id ?? '';
  const [semesters, setSemesters] = useState<FinSemester[]>([]);
  const [err, setErr] = useState('');
  const needsSemesters = NEEDS_SEMESTERS.includes(subId);
  const reload = useCallback(() => { financeApi.semesters().then(setSemesters).catch((e) => setErr(accessError(e))); }, []);
  const access = useFinanceAccess();
  const allowed = Boolean(access && current && current.sub.perms.some((k) => access.keys.has(k)));
  useEffect(() => { if (needsSemesters && allowed) reload(); }, [needsSemesters, allowed, reload]);
  if (!access) return <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>;
  if (!current) {
    if (canOpenDashboard(access)) return <FinanceDashboardPage access={access} />;
    return <Alert severity="info">{tr('youDoNotHavePermissionFor')}</Alert>;
  }
  if (!allowed) return <Alert severity="info">{tr('youDoNotHavePermissionFor2')}</Alert>;
  const { section, sub } = current;
  return (
    <Box>
      <PageHeader icon={SECTION_ICON[section.id] ?? <PaymentsRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{sub.label}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>{tr('finance', { label: section.label })}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {/* key: كل صفحة تبدأ بحالة نظيفة (فلاتر، نماذج مفتوحة) */}
      <Box key={sub.id}>
        {sub.id === 'payments' && <PaymentsTab semesters={semesters} />}
        {sub.id === 'plan' && <PlanTab semesters={semesters} reload={reload} />}
        {sub.id === 'prices' && <PricesTab />}
        {sub.id === 'account' && <AccountTab />}
        {sub.id === 'adjustments' && <AdjustmentsTab />}
        {sub.id === 'receivables' && <ReceivablesTab semesters={semesters} canRemind={access.keys.has('finance.installments.manage') || access.keys.has('finance.charges.manage')} />}
        {sub.id === 'reports' && <ReportsTab semesters={semesters} />}
        {sub.id === 'vouchers' && <VouchersTab />}
        {sub.id === 'statement' && <PartyStatementTab />}
        {sub.id === 'supply' && <SupplyTab semesters={semesters} />}
        {sub.id === 'orders' && <OrdersTab />}
        {sub.id === 'budget' && <BudgetTab />}
        {sub.id === 'payroll' && <PayrollTab />}
        {sub.id === 'assets' && <AssetsTab />}
        {sub.id === 'suppliers' && <SuppliersTab />}
        {sub.id === 'contracts' && <ContractsTab />}
        {sub.id === 'expenses' && <ExpensesTab />}
        {sub.id === 'custody' && <CustodyTab />}
      </Box>
    </Box>
  );
}
